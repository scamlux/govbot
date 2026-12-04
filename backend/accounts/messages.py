"""Localized (uz / ru / en) messages for the sign-up form.

Django ships no Uzbek translation for its password validators and DRF's field errors are
English-only, so the registration endpoint picks its own wording here. The language comes
from the form's ``preferred_language`` (the UI language at sign-up), then the
``Accept-Language`` header, then the project default ``uz``.
"""

LANGS = ("uz", "ru", "en")
DEFAULT_LANG = "uz"

MESSAGES = {
    "email_required": {
        "uz": "Elektron pochtani kiriting.",
        "ru": "Введите email.",
        "en": "Enter your email.",
    },
    "email_invalid": {
        "uz": "Elektron pochta manzili noto'g'ri. Masalan: ism@gmail.com",
        "ru": "Неверный адрес email. Пример: name@gmail.com",
        "en": "That email address doesn't look right. Example: name@gmail.com",
    },
    "email_taken": {
        "uz": "Bu elektron pochta bilan hisob allaqachon bor. Kirish sahifasidan kiring.",
        "ru": "Аккаунт с этим email уже есть. Войдите через страницу входа.",
        "en": "An account with this email already exists. Please sign in instead.",
    },
    "password_required": {
        "uz": "Parolni kiriting.",
        "ru": "Введите пароль.",
        "en": "Enter a password.",
    },
    "password_short": {
        "uz": "Parol juda qisqa: kamida 8 ta belgi bo'lishi kerak.",
        "ru": "Пароль слишком короткий: нужно не менее 8 символов.",
        "en": "The password is too short: use at least 8 characters.",
    },
    "password_long": {
        "uz": "Parol juda uzun: ko'pi bilan 128 ta belgi.",
        "ru": "Пароль слишком длинный: не более 128 символов.",
        "en": "The password is too long: at most 128 characters.",
    },
    "password_numeric": {
        "uz": "Parol faqat raqamlardan iborat bo'lmasligi kerak — harf qo'shing.",
        "ru": "Пароль не должен состоять только из цифр — добавьте буквы.",
        "en": "The password can't be only digits — add some letters.",
    },
    "password_common": {
        "uz": "Bu parol juda oddiy va keng tarqalgan. Boshqasini tanlang.",
        "ru": "Этот пароль слишком простой и распространённый. Выберите другой.",
        "en": "This password is too common. Please choose another one.",
    },
    "password_similar": {
        "uz": "Parol elektron pochtangizga juda o'xshash. Boshqasini tanlang.",
        "ru": "Пароль слишком похож на ваш email. Выберите другой.",
        "en": "The password is too similar to your email. Please choose another one.",
    },
    "name_long": {
        "uz": "Ism juda uzun: ko'pi bilan 255 ta belgi.",
        "ru": "Имя слишком длинное: не более 255 символов.",
        "en": "The name is too long: at most 255 characters.",
    },
}


def normalize_lang(value) -> str | None:
    """``"ru-RU"`` -> ``"ru"``; anything unsupported -> ``None``."""
    if not value or not isinstance(value, str):
        return None
    code = value.strip().lower().replace("_", "-").split("-")[0]
    return code if code in LANGS else None


def request_lang(request, data=None) -> str:
    """The language to answer a sign-up request in."""
    if data is not None and hasattr(data, "get"):
        lang = normalize_lang(data.get("preferred_language"))
        if lang:
            return lang
    if request is not None:
        header = request.META.get("HTTP_ACCEPT_LANGUAGE", "")
        for part in header.split(","):
            lang = normalize_lang(part.split(";")[0])
            if lang:
                return lang
    return DEFAULT_LANG


def msg(key: str, lang: str) -> str:
    texts = MESSAGES[key]
    return texts.get(lang) or texts[DEFAULT_LANG]
