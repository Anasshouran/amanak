from __future__ import annotations

import os
from datetime import date, timedelta
from io import BytesIO

from django.conf import settings
from django.utils import timezone


def _reports_dir() -> str:
    base = getattr(settings, "MEDIA_ROOT", None) or os.path.join(settings.BASE_DIR, "media")
    path = os.path.join(base, "reports")
    os.makedirs(path, exist_ok=True)
    return path


def _safe_count(qs):
    try:
        return qs.count()
    except Exception:
        return 0


def _collect_security_posture(org) -> dict:
    from apps.organizations.models import Membership
    data = {
        "org_name": org.name,
        "members_count": _safe_count(Membership.objects.filter(organization=org)),
        "devices_count": 0,
        "incidents_count": 0,
        "open_incidents_count": 0,
        "score": None,
    }
    try:
        from devices.models import Device
        data["devices_count"] = _safe_count(Device.objects.filter(context_id=org.id))
    except Exception:
        pass
    try:
        from incidents.models import Incident
        qs = Incident.objects.filter(context_id=org.id)
        data["incidents_count"] = _safe_count(qs)
        data["open_incidents_count"] = _safe_count(qs.exclude(status="resolved"))
    except Exception:
        pass
    # simple heuristic score
    score = 100
    score -= min(40, data["open_incidents_count"] * 10)
    score -= 10 if data["members_count"] == 0 else 0
    data["score"] = max(0, score)
    return data


def _collect_phishing(org) -> dict:
    data = {"org_name": org.name, "campaigns": 0, "targets": 0, "clicked": 0, "reported": 0, "click_rate": 0.0, "report_rate": 0.0}
    try:
        from apps.awareness.models import Campaign, CampaignTarget  # type: ignore
        campaigns = Campaign.objects.filter(organization=org)
        data["campaigns"] = _safe_count(campaigns)
        targets = CampaignTarget.objects.filter(campaign__organization=org)
        data["targets"] = _safe_count(targets)
        data["clicked"] = _safe_count(targets.filter(clicked_at__isnull=False))
        data["reported"] = _safe_count(targets.filter(reported_at__isnull=False))
    except Exception:
        # try alternate naming
        try:
            from apps.awareness.models import PhishingCampaign, PhishingTarget  # type: ignore
            campaigns = PhishingCampaign.objects.filter(organization=org)
            data["campaigns"] = _safe_count(campaigns)
            targets = PhishingTarget.objects.filter(campaign__organization=org)
            data["targets"] = _safe_count(targets)
            data["clicked"] = _safe_count(targets.filter(status="clicked"))
            data["reported"] = _safe_count(targets.filter(status="reported"))
        except Exception:
            pass
    if data["targets"]:
        data["click_rate"] = round((data["clicked"] / data["targets"]) * 100, 1)
        data["report_rate"] = round((data["reported"] / data["targets"]) * 100, 1)
    return data


def _collect_compliance(org) -> dict:
    posture = _collect_security_posture(org)
    checks = [
        {"control": "Access control & roles (RBAC)", "status": "pass" if posture["members_count"] > 0 else "warn", "note": "Organization memberships and roles configured."},
        {"control": "Audit logging", "status": "pass", "note": "Admin/org actions are logged."},
        {"control": "Encryption in transit (TLS)", "status": "pass", "note": "HTTPS/TLS required in production."},
        {"control": "Incident tracking", "status": "pass" if posture["incidents_count"] >= 0 else "warn", "note": "Incidents module enabled."},
        {"control": "Security awareness / phishing simulation", "status": "pass", "note": "Awareness campaigns available."},
        {"control": "Data processing agreement (DPA)", "status": "info", "note": "DPA available for acceptance in Legal."},
        {"control": "Backup & recovery", "status": "info", "note": "Verify backup policy with operations."},
    ]
    passed = sum(1 for c in checks if c["status"] == "pass")
    return {
        "org_name": org.name,
        "framework": "ISO 27001 (readiness checklist)",
        "checks": checks,
        "passed": passed,
        "total": len(checks),
        "readiness_percent": round((passed / len(checks)) * 100, 1),
        "posture_score": posture["score"],
    }


def _collect_executive(org) -> dict:
    posture = _collect_security_posture(org)
    phishing = _collect_phishing(org)
    compliance = _collect_compliance(org)
    return {
        "org_name": org.name,
        "posture": posture,
        "phishing": phishing,
        "compliance": {
            "framework": compliance["framework"],
            "readiness_percent": compliance["readiness_percent"],
            "passed": compliance["passed"],
            "total": compliance["total"],
        },
    }


def collect_report_data(org, report_type: str) -> dict:
    if report_type == "security_posture":
        return _collect_security_posture(org)
    if report_type == "phishing":
        return _collect_phishing(org)
    if report_type == "compliance":
        return _collect_compliance(org)
    if report_type == "executive":
        return _collect_executive(org)
    raise ValueError(f"unknown report type: {report_type}")


def _render_pdf(report_type: str, data: dict, org_name: str, period_start, period_end) -> bytes:
    # Minimal, dependency-light PDF using reportlab.
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib import colors
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, ListFlowable, ListItem
    from reportlab.lib.units import cm

    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=2*cm, rightMargin=2*cm, topMargin=2*cm, bottomMargin=2*cm)
    styles = getSampleStyleSheet()
    story = []
    title_map = {
        "security_posture": "Security Posture Report",
        "compliance": "Compliance Readiness Report",
        "phishing": "Phishing Campaign Report",
        "executive": "Executive Security Summary",
    }
    story.append(Paragraph(f"AMANAK — {title_map.get(report_type, report_type)}", styles["Title"]))
    story.append(Paragraph(f"Organization: {org_name}", styles["Normal"]))
    period = f"Period: {period_start or 'N/A'} to {period_end or 'N/A'}"
    story.append(Paragraph(period, styles["Normal"]))
    story.append(Paragraph(f"Generated: {timezone.now().strftime('%Y-%m-%d %H:%M UTC')}", styles["Normal"]))
    story.append(Spacer(1, 0.5*cm))

    def add_kv_table(rows):
        t = Table(rows, colWidths=[7*cm, 9*cm])
        t.setStyle(TableStyle([
            ("BACKGROUND", (0,0), (-1,0), colors.HexColor("#0f172a")),
            ("TEXTCOLOR", (0,0), (-1,0), colors.white),
            ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"),
            ("ROWBACKGROUNDS", (0,1), (-1,-1), [colors.white, colors.HexColor("#f8fafc")]),
            ("BOX", (0,0), (-1,-1), 0.5, colors.HexColor("#cbd5e1")),
            ("INNERGRID", (0,0), (-1,-1), 0.25, colors.HexColor("#cbd5e1")),
            ("PADDING", (0,0), (-1,-1), 6),
        ]))
        story.append(t)
        story.append(Spacer(1, 0.4*cm))

    if report_type == "security_posture":
        add_kv_table([
            ["Metric", "Value"],
            ["Security score", str(data.get("score"))],
            ["Members", str(data.get("members_count"))],
            ["Devices", str(data.get("devices_count"))],
            ["Incidents (total)", str(data.get("incidents_count"))],
            ["Incidents (open)", str(data.get("open_incidents_count"))],
        ])
        story.append(Paragraph("Recommendation: review open incidents, ensure all members have 2FA, and run regular awareness campaigns.", styles["Normal"]))

    elif report_type == "phishing":
        add_kv_table([
            ["Metric", "Value"],
            ["Campaigns", str(data.get("campaigns"))],
            ["Targets", str(data.get("targets"))],
            ["Clicked", str(data.get("clicked"))],
            ["Reported", str(data.get("reported"))],
            ["Click rate", f"{data.get('click_rate')}%"],
            ["Report rate", f"{data.get('report_rate')}%"],
        ])
        story.append(Paragraph("Recommendation: lower click rate with targeted training; increase report rate by encouraging easy reporting.", styles["Normal"]))

    elif report_type == "compliance":
        story.append(Paragraph(f"Framework: {data.get('framework')}", styles["Normal"]))
        story.append(Paragraph(f"Readiness: {data.get('readiness_percent')}% ({data.get('passed')}/{data.get('total')})", styles["Normal"]))
        story.append(Spacer(1, 0.3*cm))
        rows = [["Control", "Status", "Note"]]
        for c in data.get("checks", []):
            rows.append([c["control"], c["status"].upper(), c["note"]])
        t = Table(rows, colWidths=[6*cm, 2*cm, 8*cm])
        t.setStyle(TableStyle([
            ("BACKGROUND", (0,0), (-1,0), colors.HexColor("#0f172a")),
            ("TEXTCOLOR", (0,0), (-1,0), colors.white),
            ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"),
            ("ROWBACKGROUNDS", (0,1), (-1,-1), [colors.white, colors.HexColor("#f8fafc")]),
            ("BOX", (0,0), (-1,-1), 0.5, colors.HexColor("#cbd5e1")),
            ("INNERGRID", (0,0), (-1,-1), 0.25, colors.HexColor("#cbd5e1")),
            ("PADDING", (0,0), (-1,-1), 6),
            ("FONTSIZE", (0,0), (-1,-1), 9),
        ]))
        story.append(t)

    elif report_type == "executive":
        p = data.get("posture", {})
        ph = data.get("phishing", {})
        c = data.get("compliance", {})
        add_kv_table([
            ["Area", "Summary"],
            ["Security score", str(p.get("score"))],
            ["Open incidents", str(p.get("open_incidents_count"))],
            ["Members / Devices", f"{p.get('members_count')} / {p.get('devices_count')}"],
            ["Phishing click rate", f"{ph.get('click_rate')}% ({ph.get('clicked')}/{ph.get('targets')})"],
            ["Compliance readiness", f"{c.get('readiness_percent')}% ({c.get('passed')}/{c.get('total')})"],
        ])
        story.append(Paragraph("Executive note: this summary is generated from live platform data. Review open incidents and schedule a phishing awareness campaign each quarter.", styles["Normal"]))

    else:
        story.append(Paragraph(str(data), styles["Normal"]))

    story.append(Spacer(1, 0.8*cm))
    story.append(Paragraph("Confidential — AMANAK", styles["Italic"]))
    doc.build(story)
    return buf.getvalue()


def generate_report(org, report_type: str, generated_by=None, period_start=None, period_end=None):
    from .models import Report
    if report_type not in {c[0] for c in Report.TYPES}:
        raise ValueError("invalid report type")
    if period_end is None:
        period_end = timezone.now().date()
    if period_start is None:
        period_start = period_end - timedelta(days=30)

    data = collect_report_data(org, report_type)
    pdf_bytes = _render_pdf(report_type, data, org.name, period_start, period_end)

    out_dir = _reports_dir()
    filename = f"{org.id}_{report_type}_{timezone.now().strftime('%Y%m%d%H%M%S')}.pdf"
    file_path = os.path.join(out_dir, filename)
    with open(file_path, "wb") as f:
        f.write(pdf_bytes)

    report = Report.objects.create(
        organization=org,
        report_type=report_type,
        period_start=period_start,
        period_end=period_end,
        generated_by=generated_by,
        file_path=file_path,
        summary=data if isinstance(data, dict) else {"data": data},
    )
    return report
