"""Data models for Phishing Awareness (P11)."""

from django.conf import settings
from django.db import models
from django.utils import timezone


class AwarenessAttempt(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="awareness_attempts",
    )
    scenario_id = models.CharField(max_length=64)
    category = models.CharField(max_length=16)
    difficulty = models.PositiveSmallIntegerField()
    is_correct = models.BooleanField()
    answered_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [
            models.Index(fields=["user", "scenario_id"]),
            models.Index(fields=["user", "category", "difficulty"]),
        ]
        ordering = ["-answered_at"]

    def __str__(self):
        return f"{self.user_id}:{self.scenario_id} -> {1 if self.is_correct else 0}"


class AwarenessProgress(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="awareness_progress",
    )
    total_attempts = models.PositiveIntegerField(default=0)
    correct_attempts = models.PositiveIntegerField(default=0)
    streak_current = models.PositiveIntegerField(default=0)
    streak_best = models.PositiveIntegerField(default=0)
    last_attempt_at = models.DateTimeField(null=True, blank=True)
    badges = models.JSONField(default=list, blank=True)  # list of badge ids

    class Meta:
        ordering = ["-user_id"]

    def __str__(self):
        return f"Progress({self.user_id}): {self.correct_attempts}/{self.total_attempts}"

class TrainingCourse(models.Model):
    """Org-optional training course (global or org-specific)."""

    STATUS = [("draft", "Draft"), ("published", "Published"), ("archived", "Archived")]

    organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="training_courses",
    )
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    content = models.TextField(blank=True)
    estimated_duration = models.PositiveIntegerField(default=5, help_text="Minutes")
    status = models.CharField(max_length=16, choices=STATUS, default="published")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["id"]
        indexes = [models.Index(fields=["organization", "status"])]

    def __str__(self):
        return self.title


class TrainingProgress(models.Model):
    STATUS = [
        ("not_started", "Not started"),
        ("in_progress", "In progress"),
        ("completed", "Completed"),
    ]

    employee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="training_progress",
    )
    organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.CASCADE,
        related_name="training_progress",
    )
    course = models.ForeignKey(
        TrainingCourse,
        on_delete=models.CASCADE,
        related_name="progress_records",
    )
    status = models.CharField(max_length=16, choices=STATUS, default="not_started")
    progress_percentage = models.PositiveSmallIntegerField(default=0)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = [("employee", "organization", "course")]
        indexes = [
            models.Index(fields=["organization", "employee"]),
            models.Index(fields=["employee", "status"]),
        ]

    def __str__(self):
        return f"{self.employee_id}:{self.course_id}:{self.status}"


class EmployeePhishingReport(models.Model):
    STATUS = [
        ("open", "Open"),
        ("reviewing", "Reviewing"),
        ("resolved", "Resolved"),
        ("dismissed", "Dismissed"),
    ]

    organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.CASCADE,
        related_name="phishing_reports",
    )
    employee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="phishing_reports",
    )
    subject = models.CharField(max_length=255, blank=True)
    suspicious_url = models.URLField(max_length=2048, blank=True)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=16, choices=STATUS, default="open")
    reported_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-reported_at"]
        indexes = [
            models.Index(fields=["organization", "-reported_at"]),
            models.Index(fields=["employee", "-reported_at"]),
        ]

    def __str__(self):
        return f"phish-report:{self.organization_id}:{self.employee_id}"


class AwarenessScoreSnapshot(models.Model):
    organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.CASCADE,
        related_name="awareness_score_snapshots",
    )
    employee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="awareness_score_snapshots",
    )
    score = models.PositiveSmallIntegerField(default=0)
    scoring_version = models.CharField(max_length=16, default="v1")
    scoring_breakdown = models.JSONField(default=dict, blank=True)
    calculated_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-calculated_at"]
        indexes = [
            models.Index(fields=["organization", "employee", "-calculated_at"]),
        ]

    def __str__(self):
        return f"score:{self.employee_id}:{self.score}"
