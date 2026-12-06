"""Content negotiation for the SSE chat endpoints (QA-02).

The stream views answer with a ``StreamingHttpResponse`` that is never passed through a DRF
renderer; DRF only renders their *errors* (400, 402, 404, 429). The default negotiation runs
before authentication and has no renderer for ``text/event-stream``, so a client that sends an
honest ``Accept: text/event-stream`` got ``406 Not Acceptable`` before the view ran. This class
always picks the first configured renderer (JSON), so errors stay JSON and streams start.
Parsing is untouched: a non-JSON body still gets 415.
"""

from rest_framework.negotiation import DefaultContentNegotiation


class StreamContentNegotiation(DefaultContentNegotiation):
    def select_renderer(self, request, renderers, format_suffix=None):
        renderer = renderers[0]
        return renderer, renderer.media_type
