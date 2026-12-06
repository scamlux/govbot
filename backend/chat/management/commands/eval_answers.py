"""Answer-quality spot check: run fixed uz/ru/en questions through the real reply pipeline.

    python manage.py eval_answers                      # current model + settings
    python manage.py eval_answers --effort low,medium  # compare reasoning efforts
    python manage.py eval_answers --lang uz --limit 3

For each question it retrieves grounding exactly as the chat does, calls ``generate_reply``
with the production prompt, and prints a Markdown report: the question, which sources were
found, the answer, the model label, tokens and seconds. Nothing is stored. Run it in the
Render Shell (the key is already there) and paste the output into a review.

The set mixes ordinary questions with *trap* questions (marked ``trap``) where a specific fee
or deadline is unlikely to be in the catalog — a good answer says what it cannot confirm
instead of inventing a number.
"""
import time

from django.conf import settings
from django.core.management.base import BaseCommand

from chat import services

QUESTIONS = [
    {"lang": "uz", "q": "Biometrik pasportni qanday almashtiraman?"},
    {"lang": "uz", "q": "Yakka tartibdagi tadbirkor sifatida qanday roʻyxatdan oʻtaman?"},
    {"lang": "uz", "q": "Farzandim tugʻildi, tugʻilganlik haqida guvohnoma olish uchun nima kerak?"},
    {"lang": "uz", "q": "Haydovchilik guvohnomasini almashtirish uchun davlat boji aniq qancha?", "trap": True},
    {"lang": "uz", "q": "Chet el fuqarosi Oʻzbekistonda vaqtincha roʻyxatdan qanday oʻtadi?"},
    {"lang": "ru", "q": "Как физическому лицу получить ИНН?"},
    {"lang": "ru", "q": "Какие документы нужны для регистрации ООО?"},
    {"lang": "ru", "q": "Сколько точно стоит замена паспорта и сколько дней ждать?", "trap": True},
    {"lang": "ru", "q": "Я турист, как продлить электронную визу?"},
    {"lang": "en", "q": "How do I get a residence permit in Uzbekistan?"},
    {"lang": "en", "q": "I lost my passport in Tashkent. What should I do first?"},
    {"lang": "en", "q": "What exactly is the fine for registering my address late?", "trap": True},
]


class Command(BaseCommand):
    help = "Print answers to fixed uz/ru/en questions from the live reply pipeline (nothing stored)."

    def add_arguments(self, parser):
        parser.add_argument("--lang", choices=["uz", "ru", "en"], help="Only this language.")
        parser.add_argument("--limit", type=int, default=0, help="At most N questions.")
        parser.add_argument(
            "--effort",
            default="",
            help="Comma-separated reasoning efforts to compare (e.g. low,medium). "
            "Default: the configured OPENAI_REASONING_EFFORT.",
        )

    def handle(self, *args, **options):
        cases = [c for c in QUESTIONS if not options["lang"] or c["lang"] == options["lang"]]
        if options["limit"]:
            cases = cases[: options["limit"]]
        efforts = [e.strip() for e in options["effort"].split(",") if e.strip()] or [
            getattr(settings, "OPENAI_REASONING_EFFORT", "")
        ]
        out = self.stdout.write
        out(f"# GovBot answer check — model `{settings.OPENAI_MODEL}`\n")
        if services.is_mock_mode():
            out("> OPENAI_API_KEY is not set: these are the canned demo replies, not model output.\n")
        original = getattr(settings, "OPENAI_REASONING_EFFORT", "")
        try:
            for effort in efforts:
                settings.OPENAI_REASONING_EFFORT = effort
                out(f"\n## reasoning_effort = `{effort or '(classic params)'}`\n")
                for case in cases:
                    out(self._run(case))
        finally:
            settings.OPENAI_REASONING_EFFORT = original

    @staticmethod
    def _run(case: dict) -> str:
        messages = [{"role": "user", "content": case["q"]}]
        started = time.perf_counter()
        snippets = services.retrieve_snippets(messages, case["lang"])
        reply = services.generate_reply(messages, case["lang"], snippets=snippets)
        seconds = time.perf_counter() - started
        sources = ", ".join(s.get("title", "") for s in services.sources_from_snippets(snippets))
        flags = " · trap" if case.get("trap") else ""
        degraded = " · DEGRADED (catalog fallback)" if reply.get("degraded") else ""
        return (
            f"\n### [{case['lang']}{flags}] {case['q']}\n"
            f"*sources:* {sources or '— none (ungrounded)'}  \n"
            f"*model:* `{reply.get('model')}` · *tokens:* {reply.get('tokens')} · "
            f"*{seconds:.1f} s*{degraded}\n\n"
            f"{reply.get('content', '').strip()}\n"
        )
