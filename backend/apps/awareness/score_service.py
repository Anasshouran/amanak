"""Server-side Awareness Score (v1).

Transparent formula (scoring_version='v1'):
- training (0-40): completed_published / total_published * 40.
  If no published courses exist, neutral = 20.
- quiz (0-40): accuracy * 40 when attempts >= MIN_ATTEMPTS (5).
  If attempts < MIN_ATTEMPTS, neutral = 20 (insufficient data, not punitive).
- phishing behavior (0-20): neutral = 10 when no simulation/report data.
  - clicked simulated phishing: -5 each up to -10 (never below 0 for this component)
  - reported simulated phishing: +5 each up to +10
  - employee phishing reports (submitted): +2 each up to +4 (capped to avoid rewarding spam)
  Final component clamped to [0, 20].

Total score = round(training + quiz + phishing_behavior), clamped to [0,100].

Notes:
- A single click is not a disproportionate penalty (max -5 from neutral 10).
- Insufficient data does NOT produce a misleading high/low score; neutral values used.
- Score is computed server-side only; client input is never trusted.
"""
from __future__ import annotations

from dataclasses import dataclass

from django.db.models import Q

from .models import AwarenessProgress, TrainingCourse, TrainingProgress, AwarenessScoreSnapshot, EmployeePhishingReport

SCORING_VERSION = "v1"
MIN_QUIZ_ATTEMPTS = 5


def _clamp(v, lo, hi):
    return max(lo, min(hi, v))


def compute_awareness_score(*, organization, employee) -> dict:
    # Training component
    courses_qs = TrainingCourse.objects.filter(status="published").filter(
        Q(organization=organization) | Q(organization__isnull=True)
    )
    total_courses = courses_qs.count()
    completed_courses = TrainingProgress.objects.filter(
        organization=organization,
        employee=employee,
        course__in=courses_qs,
        status="completed",
    ).count()
    if total_courses > 0:
        training_score = (completed_courses / total_courses) * 40.0
        training_neutral = False
    else:
        training_score = 20.0
        training_neutral = True

    # Quiz component
    progress = AwarenessProgress.objects.filter(user=employee).first()
    attempts = progress.total_attempts if progress else 0
    correct = progress.correct_attempts if progress else 0
    accuracy = (correct / attempts) if attempts > 0 else 0.0
    if attempts >= MIN_QUIZ_ATTEMPTS:
        quiz_score = accuracy * 40.0
        quiz_neutral = False
    else:
        quiz_score = 20.0
        quiz_neutral = True

    # Phishing behavior component
    # Use campaign targets by matching employee email (existing simulation model)
    clicked = 0
    reported_sim = 0
    try:
        from apps.organizations.models import PhishingTarget
        targets = PhishingTarget.objects.filter(campaign__organization=organization, email__iexact=getattr(employee, "email", ""))
        clicked = targets.filter(status="clicked").count() + targets.filter(clicked_at__isnull=False, status__in=["sent", "pending"]).count()
        # reported status or reported_at
        reported_sim = targets.filter(status="reported").count() + targets.filter(reported_at__isnull=False).exclude(status="reported").count()
        # normalize possible overlap by using distinct conditions
        clicked = targets.exclude(clicked_at__isnull=True).count()
        reported_sim = targets.exclude(reported_at__isnull=True).count()
    except Exception:
        clicked = 0
        reported_sim = 0

    employee_reports = EmployeePhishingReport.objects.filter(organization=organization, employee=employee).count()
    phishing_score = 10.0
    phishing_score -= min(clicked * 5.0, 10.0)
    phishing_score += min(reported_sim * 5.0, 10.0)
    phishing_score += min(employee_reports * 2.0, 4.0)  # capped to avoid spam reward
    phishing_score = _clamp(phishing_score, 0.0, 20.0)

    total = _clamp(round(training_score + quiz_score + phishing_score), 0, 100)

    breakdown = {
        "version": SCORING_VERSION,
        "training": {
            "score": round(training_score, 2),
            "max": 40,
            "completed_courses": completed_courses,
            "total_courses": total_courses,
            "neutral_insufficient_data": training_neutral,
        },
        "quiz": {
            "score": round(quiz_score, 2),
            "max": 40,
            "attempts": attempts,
            "correct": correct,
            "accuracy": round(accuracy, 4),
            "min_attempts_for_full_weight": MIN_QUIZ_ATTEMPTS,
            "neutral_insufficient_data": quiz_neutral,
        },
        "phishing_behavior": {
            "score": round(phishing_score, 2),
            "max": 20,
            "simulated_clicked": clicked,
            "simulated_reported": reported_sim,
            "employee_reports_submitted": employee_reports,
            "notes": "Single click capped at -5; employee report bonus capped to limit spam incentive.",
        },
        "total": total,
    }
    return breakdown


def snapshot_awareness_score(*, organization, employee) -> AwarenessScoreSnapshot:
    breakdown = compute_awareness_score(organization=organization, employee=employee)
    return AwarenessScoreSnapshot.objects.create(
        organization=organization,
        employee=employee,
        score=breakdown["total"],
        scoring_version=SCORING_VERSION,
        scoring_breakdown=breakdown,
    )
