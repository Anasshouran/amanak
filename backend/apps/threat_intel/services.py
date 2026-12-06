"""Threat intelligence lookups (URL scan + email breach).

This module wraps external APIs and caches results in Django cache (Redis in
production). Raw URLs/emails are never written to logs; cache keys use hashes.
"""

from __future__ import annotations

import base64
import hashlib
import json
from typing import Any, Dict, Optional
from urllib.parse import quote

import requests
from django.conf import settings
from django.core.cache import cache

URL_CACHE_TTL = 60 * 60 * 24  # 24h
EMAIL_CACHE_TTL = 60 * 60 * 24  # 24h


def _sha256(value: str) -> str:
    return hashlib.sha256(value.strip().lower().encode("utf-8")).hexdigest()


def _cache_key(prefix: str, value: str) -> str:
    return f"ti:{prefix}:{_sha256(value)}"


def _timeout() -> int:
    return int(getattr(settings, "THREAT_INTEL_TIMEOUT_SECONDS", 8) or 8)


class ThreatIntelError(Exception):
    def __init__(self, message: str, *, status_code: Optional[int] = None, code: str = "threat_intel_error"):
        super().__init__(message)
        self.status_code = status_code
        self.code = code


def _safe_browsing_enabled() -> bool:
    return bool(getattr(settings, "GOOGLE_SAFEBROWSING_API_KEY", ""))


def _virustotal_enabled() -> bool:
    return bool(getattr(settings, "VIRUSTOTAL_API_KEY", ""))


def get_provider_status() -> Dict[str, Any]:
    return {
        "google_safe_browsing": {"configured": _safe_browsing_enabled()},
        "virustotal": {"configured": _virustotal_enabled()},
        "urlscan": {"configured": bool(getattr(settings, "URLSCAN_API_KEY", ""))},
        "xposedornot": {"configured": True, "requires_key": False},
    }


def scan_url_google_safe_browsing(url: str) -> Dict[str, Any]:
    api_key = getattr(settings, "GOOGLE_SAFEBROWSING_API_KEY", "")
    if not api_key:
        raise ThreatIntelError("Google Safe Browsing API key not configured", code="provider_not_configured")

    endpoint = f"https://safebrowsing.googleapis.com/v4/threatMatches:find?key={quote(api_key)}"
    body = {
        "client": {"clientId": "amanak", "clientVersion": "1.0.0"},
        "threatInfo": {
            "threatTypes": [
                "MALWARE",
                "SOCIAL_ENGINEERING",
                "UNWANTED_SOFTWARE",
                "POTENTIALLY_HARMFUL_APPLICATION",
            ],
            "platformTypes": ["ANY_PLATFORM"],
            "threatEntryTypes": ["URL"],
            "threatEntries": [{"url": url}],
        },
    }
    resp = requests.post(endpoint, json=body, timeout=_timeout())
    if resp.status_code == 429:
        raise ThreatIntelError("Google Safe Browsing rate limited", status_code=429, code="rate_limited")
    if resp.status_code >= 400:
        raise ThreatIntelError("Google Safe Browsing request failed", status_code=resp.status_code, code="provider_error")

    data = resp.json() if resp.content else {}
    matches = data.get("matches") or []
    return {
        "provider": "google_safe_browsing",
        "matched": bool(matches),
        "matches": [
            {
                "threatType": m.get("threatType"),
                "platformType": m.get("platformType"),
                "threatEntryType": m.get("threatEntryType"),
            }
            for m in matches
        ],
    }


def scan_url_virustotal(url: str) -> Dict[str, Any]:
    api_key = getattr(settings, "VIRUSTOTAL_API_KEY", "")
    if not api_key:
        raise ThreatIntelError("VirusTotal API key not configured", code="provider_not_configured")

    headers = {"x-apikey": api_key}
    # VT v3 accepts form field `url`
    submit = requests.post(
        "https://www.virustotal.com/api/v3/urls",
        headers=headers,
        data={"url": url},
        timeout=_timeout(),
    )
    if submit.status_code == 429:
        raise ThreatIntelError("VirusTotal rate limited", status_code=429, code="rate_limited")
    if submit.status_code >= 400:
        raise ThreatIntelError("VirusTotal submit failed", status_code=submit.status_code, code="provider_error")

    submit_data = submit.json() if submit.content else {}
    analysis_id = ((submit_data.get("data") or {}).get("id"))
    if not analysis_id:
        return {"provider": "virustotal", "matched": False, "analysis_id": None, "stats": {}, "status": "unknown"}

    analysis = requests.get(
        f"https://www.virustotal.com/api/v3/analyses/{quote(str(analysis_id))}",
        headers=headers,
        timeout=_timeout(),
    )
    if analysis.status_code == 429:
        raise ThreatIntelError("VirusTotal rate limited", status_code=429, code="rate_limited")
    if analysis.status_code >= 400:
        raise ThreatIntelError("VirusTotal analysis fetch failed", status_code=analysis.status_code, code="provider_error")

    analysis_data = analysis.json() if analysis.content else {}
    attrs = ((analysis_data.get("data") or {}).get("attributes") or {})
    stats = attrs.get("stats") or {}
    malicious = int(stats.get("malicious") or 0)
    suspicious = int(stats.get("suspicious") or 0)
    return {
        "provider": "virustotal",
        "matched": (malicious + suspicious) > 0,
        "analysis_id": analysis_id,
        "status": attrs.get("status"),
        "stats": {
            "malicious": malicious,
            "suspicious": suspicious,
            "harmless": int(stats.get("harmless") or 0),
            "undetected": int(stats.get("undetected") or 0),
        },
    }


def scan_url(url: str, *, deep: bool = False, use_cache: bool = True) -> Dict[str, Any]:
    url = (url or "").strip()
    if not url:
        raise ValueError("url is required")

    cache_key = _cache_key("url", f"{'deep' if deep else 'quick'}:{url}")
    if use_cache:
        cached = cache.get(cache_key)
        if isinstance(cached, dict):
            return {**cached, "cached": True}

    result: Dict[str, Any] = {
        "url_hash": _sha256(url),
        "matched": False,
        "risk": "unknown",
        "sources": [],
        "cached": False,
    }

    errors = []

    # Primary: Google Safe Browsing
    if _safe_browsing_enabled():
        try:
            gsb = scan_url_google_safe_browsing(url)
            result["sources"].append(gsb)
            if gsb.get("matched"):
                result["matched"] = True
                result["risk"] = "high"
        except ThreatIntelError as e:
            errors.append({"provider": "google_safe_browsing", "code": e.code, "status_code": e.status_code})

    # Backup: VirusTotal when deep requested or when GSB not configured / no match but deep
    should_use_vt = _virustotal_enabled() and (deep or not _safe_browsing_enabled())
    # If GSB matched and deep not requested, skip VT to save quota.
    if result["matched"] and not deep:
        should_use_vt = False

    if should_use_vt:
        try:
            vt = scan_url_virustotal(url)
            result["sources"].append(vt)
            if vt.get("matched"):
                result["matched"] = True
                # escalate to high when malicious, medium when suspicious only
                stats = vt.get("stats") or {}
                if int(stats.get("malicious") or 0) > 0:
                    result["risk"] = "high"
                elif result["risk"] != "high":
                    result["risk"] = "medium"
        except ThreatIntelError as e:
            errors.append({"provider": "virustotal", "code": e.code, "status_code": e.status_code})

    if not result["sources"] and not errors:
        result["risk"] = "unknown"
        result["error"] = "no_providers_configured"
    elif not result["matched"] and result["sources"]:
        result["risk"] = "low"

    if errors:
        result["errors"] = errors

    cache.set(cache_key, result, timeout=URL_CACHE_TTL)
    return result


def check_email_breach(email: str, *, use_cache: bool = True) -> Dict[str, Any]:
    email = (email or "").strip().lower()
    if not email or "@" not in email:
        raise ValueError("valid email is required")

    cache_key = _cache_key("email", email)
    if use_cache:
        cached = cache.get(cache_key)
        if isinstance(cached, dict):
            return {**cached, "cached": True}

    # XposedOrNot (no key required)
    endpoint = f"https://api.xposedornot.com/v1/check-email/{quote(email)}"
    resp = requests.get(endpoint, timeout=_timeout(), headers={"User-Agent": "AMANAK/1.0"})
    if resp.status_code == 404:
        result = {"provider": "xposedornot", "email_hash": _sha256(email), "breached": False, "breaches": [], "cached": False}
        cache.set(cache_key, result, timeout=EMAIL_CACHE_TTL)
        return result
    if resp.status_code == 429:
        raise ThreatIntelError("XposedOrNot rate limited", status_code=429, code="rate_limited")
    if resp.status_code >= 400:
        raise ThreatIntelError("XposedOrNot request failed", status_code=resp.status_code, code="provider_error")

    data = resp.json() if resp.content else {}
    # XposedOrNot response shape can vary; normalize defensively.
    breaches = []
    if isinstance(data, dict):
        # Common shape: {"ExposedBreaches": {"breaches_details": [...]}} or {"breaches":[["..."]]}
        exposed = data.get("ExposedBreaches") or data.get("exposedBreaches")
        if isinstance(exposed, dict):
            details = exposed.get("breaches_details") or exposed.get("breaches") or []
            if isinstance(details, list):
                for item in details:
                    if isinstance(item, dict):
                        breaches.append({
                            "name": item.get("breach") or item.get("breachID") or item.get("domain") or "unknown",
                            "domain": item.get("domain"),
                            "industry": item.get("industry"),
                            "exposed_date": item.get("xposed_date") or item.get("breachedDate"),
                        })
                    elif isinstance(item, str):
                        breaches.append({"name": item})
        elif isinstance(data.get("breaches"), list):
            # sometimes nested list
            for item in data.get("breaches") or []:
                if isinstance(item, list):
                    for name in item:
                        if isinstance(name, str):
                            breaches.append({"name": name})
                elif isinstance(item, str):
                    breaches.append({"name": item})
    result = {
        "provider": "xposedornot",
        "email_hash": _sha256(email),
        "breached": len(breaches) > 0,
        "breaches": breaches[:100],
        "cached": False,
    }
    cache.set(cache_key, result, timeout=EMAIL_CACHE_TTL)
    return result
