"""Login throttle keyed by the target account's email (QA-01).

The per-IP ``auth`` scope can be dodged by sending a new ``X-Forwarded-For`` on every request
(the onrender.com host is reachable directly, so no ``NUM_PROXIES`` value closes that). Keying
a second window on the normalised email caps guesses against one account no matter where they
come from. Trade-off: someone hammering a victim's email locks that email out of password
login until the window passes.
"""

from rest_framework.throttling import SimpleRateThrottle


class LoginEmailThrottle(SimpleRateThrottle):
    scope = "auth_email"

    def get_cache_key(self, request, view):
        email = request.data.get("email") if hasattr(request, "data") else None
        if not isinstance(email, str):
            return None
        email = email.strip().lower()
        if not email:
            return None
        return self.cache_format % {"scope": self.scope, "ident": email}
