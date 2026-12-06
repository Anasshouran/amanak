from rest_framework.throttling import UserRateThrottle


class ThreatIntelScanUserRateThrottle(UserRateThrottle):
    scope = "threat_intel_scan"
    rate = "30/min"
