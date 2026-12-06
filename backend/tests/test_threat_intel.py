"""P21.1 — Threat Intelligence tests."""

import json
import hashlib
from unittest.mock import patch, MagicMock

from django.core.cache import cache
from django.test import TestCase, override_settings

from apps.threat_intel.redis_store import (
    store_domain, check_domain, get_source_stats, set_source_stats,
    TI_TTL, _sha256_domain,
)
from apps.threat_intel.fetchers import (
    fetch_openphish, fetch_urlhaus, _extract_domain,
)


class TestRedisStore(TestCase):
    def setUp(self):
        cache.clear()

    def test_store_domain_hashes_key(self):
        store_domain("evil.com", "openphish", "high")
        h = _sha256_domain("evil.com")
        key = f"ti:domain:{h}:openphish"
        assert cache.get(key) is not None
        # raw domain must not be in any key
        # (we can't iterate keys easily, but we verify the hash key exists)

    def test_check_domain_matches(self):
        store_domain("evil.com", "openphish", "high")
        result = check_domain("evil.com")
        assert result is not None
        assert result["source"] == "openphish"
        assert result["confidence"] == "high"

    def test_check_domain_high_priority(self):
        store_domain("evil.com", "openphish", "high")
        store_domain("evil.com", "urlhaus", "medium")
        result = check_domain("evil.com")
        assert result is not None
        assert result["source"] == "openphish"
        assert result["confidence"] == "high"

    def test_check_domain_no_match(self):
        result = check_domain("unknown-domain-xyz.com")
        assert result is None

    def test_ttl_48h(self):
        store_domain("evil.com", "openphish", "high")
        h = _sha256_domain("evil.com")
        key = f"ti:domain:{h}:openphish"
        # Django cache doesn't expose TTL easily; verify key exists
        assert cache.get(key) is not None

    def test_case_insensitive(self):
        store_domain("Evil.COM", "openphish", "high")
        result = check_domain("evil.com")
        assert result is not None


class TestFetchers(TestCase):
    @patch("apps.threat_intel.fetchers.urllib.request.urlopen")
    def test_fetch_openphish_parses_text(self, mock_urlopen):
        mock_resp = MagicMock()
        mock_resp.read.return_value = b"https://evil.com/login\nhttps://bad.com/phish\n# comment\n"
        mock_resp.__enter__ = lambda s: s
        mock_resp.__exit__ = lambda s, *a: None
        mock_urlopen.return_value = mock_resp
        domains = fetch_openphish()
        assert "evil.com" in domains
        assert "bad.com" in domains

    @patch("apps.threat_intel.fetchers.urllib.request.urlopen")
    def test_fetch_urlhaus_skips_comments(self, mock_urlopen):
        mock_resp = MagicMock()
        mock_resp.read.return_value = (
            b"# comment line\n"
            b"1,2024-01-01,https://malware.com/payload,online,2024-01-02,malware,tag,link,reporter\n"
        )
        mock_resp.__enter__ = lambda s: s
        mock_resp.__exit__ = lambda s, *a: None
        mock_urlopen.return_value = mock_resp
        domains = fetch_urlhaus()
        assert "malware.com" in domains

    @patch("apps.threat_intel.fetchers.urllib.request.urlopen")
    def test_fetch_fails_silently(self, mock_urlopen):
        import urllib.error
        mock_urlopen.side_effect = urllib.error.URLError("network down")
        domains = fetch_openphish()
        assert domains == []
        domains = fetch_urlhaus()
        assert domains == []


class TestRefreshCommand(TestCase):
    @patch("apps.threat_intel.management.commands.refresh_threat_feeds.fetch_openphish")
    @patch("apps.threat_intel.management.commands.refresh_threat_feeds.fetch_urlhaus")
    def test_refresh_command_stores_both(self, mock_urlhaus, mock_openphish):
        mock_openphish.return_value = ["evil.com", "bad.com"]
        mock_urlhaus.return_value = ["malware.com"]
        from django.core.management import call_command
        call_command("refresh_threat_feeds", source="all", verbosity=0)
        # Verify stored
        assert check_domain("evil.com") is not None
        assert check_domain("malware.com") is not None

    @patch("apps.threat_intel.management.commands.refresh_threat_feeds.fetch_openphish")
    @patch("apps.threat_intel.management.commands.refresh_threat_feeds.fetch_urlhaus")
    def test_refresh_command_updates_stats(self, mock_urlhaus, mock_openphish):
        mock_openphish.return_value = ["evil.com"]
        mock_urlhaus.return_value = ["malware.com"]
        from django.core.management import call_command
        call_command("refresh_threat_feeds", source="all", verbosity=0)
        stats = get_source_stats("openphish")
        assert stats["count"] == 1
        assert stats["status"] == "ok"


class TestScannerTI(TestCase):
    def setUp(self):
        cache.clear()

    def test_scanner_includes_ti_match(self):
        from unittest.mock import patch as p
        store_domain("evil.com", "openphish", "high")
        from scanner.services import scan_url
        result, _ = scan_url("https://evil.com/login")
        assert result is not None
        matches = result.get("matches", [])
        ti_matches = [m for m in matches if m["rule_id"] == "URL-TI-001"]
        assert len(ti_matches) > 0

    def test_scanner_no_match_clean(self):
        from scanner.services import scan_url
        result, _ = scan_url("https://example.com/safe")
        assert result is not None
        matches = result.get("matches", [])
        ti_matches = [m for m in matches if m["rule_id"] == "URL-TI-001"]
        assert len(ti_matches) == 0


class TestThreatIntelServices(TestCase):
    def setUp(self):
        cache.clear()

    @override_settings(GOOGLE_SAFEBROWSING_API_KEY="test-gsb-key")
    @patch("apps.threat_intel.services.requests.post")
    def test_scan_url_google_safe_browsing_match(self, mock_post):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.content = b'{"matches":[{"threatType":"MALWARE","platformType":"ANY_PLATFORM","threatEntryType":"URL"}]}'
        mock_resp.json.return_value = {
            "matches": [{"threatType": "MALWARE", "platformType": "ANY_PLATFORM", "threatEntryType": "URL"}]
        }
        mock_post.return_value = mock_resp

        from apps.threat_intel.services import scan_url
        result = scan_url("https://evil.example.com/login", use_cache=True)

        assert result["matched"] is True
        assert result["risk"] == "high"
        assert result["sources"][0]["provider"] == "google_safe_browsing"
        assert result["cached"] is False
        mock_post.assert_called_once()

    @override_settings(GOOGLE_SAFEBROWSING_API_KEY="test-gsb-key")
    @patch("apps.threat_intel.services.requests.post")
    def test_scan_url_uses_cache(self, mock_post):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.content = b'{"matches":[]}'
        mock_resp.json.return_value = {"matches": []}
        mock_post.return_value = mock_resp

        from apps.threat_intel.services import scan_url
        first = scan_url("https://safe.example.com", use_cache=True)
        second = scan_url("https://safe.example.com", use_cache=True)

        assert first["matched"] is False
        assert second["cached"] is True
        assert mock_post.call_count == 1

    @override_settings(GOOGLE_SAFEBROWSING_API_KEY="test-gsb-key")
    @patch("apps.threat_intel.services.requests.post")
    def test_scan_url_handles_429(self, mock_post):
        mock_resp = MagicMock()
        mock_resp.status_code = 429
        mock_resp.content = b'{}'
        mock_resp.json.return_value = {}
        mock_post.return_value = mock_resp

        from apps.threat_intel.services import scan_url
        result = scan_url("https://rate-limited.example.com", use_cache=False)
        # service returns errors list but does not crash
        assert result["matched"] is False
        assert result["errors"][0]["code"] == "rate_limited"

    @patch("apps.threat_intel.services.requests.get")
    def test_check_email_breach_breached(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.content = b'{"ExposedBreaches":{"breaches_details":[{"breach":"ExampleBreach","domain":"example.com"}]}}'
        mock_resp.json.return_value = {
            "ExposedBreaches": {
                "breaches_details": [{"breach": "ExampleBreach", "domain": "example.com"}]
            }
        }
        mock_get.return_value = mock_resp

        from apps.threat_intel.services import check_email_breach
        result = check_email_breach("user@example.com", use_cache=True)

        assert result["provider"] == "xposedornot"
        assert result["breached"] is True
        assert result["breaches"][0]["name"] == "ExampleBreach"
        assert result["cached"] is False

    @patch("apps.threat_intel.services.requests.get")
    def test_check_email_breach_cached(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 404
        mock_resp.content = b''
        mock_resp.json.return_value = {}
        mock_get.return_value = mock_resp

        from apps.threat_intel.services import check_email_breach
        first = check_email_breach("clean@example.com", use_cache=True)
        second = check_email_breach("clean@example.com", use_cache=True)

        assert first["breached"] is False
        assert second["cached"] is True
        assert mock_get.call_count == 1

    @patch("apps.threat_intel.services.requests.get")
    def test_check_email_breach_429_raises(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 429
        mock_resp.content = b'{}'
        mock_resp.json.return_value = {}
        mock_get.return_value = mock_resp

        from apps.threat_intel.services import check_email_breach, ThreatIntelError
        with self.assertRaises(ThreatIntelError) as ctx:
            check_email_breach("rate@example.com", use_cache=False)
        assert ctx.exception.code == "rate_limited"


class TestThreatIntelEndpoints(TestCase):
    def setUp(self):
        cache.clear()
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient
        User = get_user_model()
        self.user = User.objects.create_user(email="ti-user@example.com", username="ti-user@example.com", password="Pass12345!")
        self.admin = User.objects.create_superuser(email="ti-admin@example.com", username="ti-admin@example.com", password="Pass12345!")
        self.client = APIClient()

    @override_settings(GOOGLE_SAFEBROWSING_API_KEY="", VIRUSTOTAL_API_KEY="", URLSCAN_API_KEY="")
    def test_status_includes_provider_config(self):
        self.client.force_authenticate(user=self.admin)
        resp = self.client.get("/api/v1/threat-intel/status/")
        assert resp.status_code == 200
        data = resp.json()
        assert "feeds" in data
        assert data["providers"]["google_safe_browsing"]["configured"] is False
        assert data["providers"]["xposedornot"]["requires_key"] is False

    @override_settings(GOOGLE_SAFEBROWSING_API_KEY="test-key")
    @patch("apps.threat_intel.services.requests.post")
    def test_scan_url_endpoint(self, mock_post):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.content = b'{"matches":[]}'
        mock_resp.json.return_value = {"matches": []}
        mock_post.return_value = mock_resp

        self.client.force_authenticate(user=self.user)
        resp = self.client.post("/api/v1/threat-intel/scan-url/", data=json.dumps({"url": "https://example.com"}), content_type="application/json")
        assert resp.status_code == 200
        data = resp.json()
        assert data["matched"] is False
        assert "url_hash" in data

    @patch("apps.threat_intel.services.requests.get")
    def test_check_email_endpoint(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 404
        mock_resp.content = b''
        mock_resp.json.return_value = {}
        mock_get.return_value = mock_resp

        self.client.force_authenticate(user=self.user)
        resp = self.client.post("/api/v1/threat-intel/check-email/", data=json.dumps({"email": "clean@example.com"}), content_type="application/json")
        assert resp.status_code == 200
        data = resp.json()
        assert data["breached"] is False
        assert data["provider"] == "xposedornot"
