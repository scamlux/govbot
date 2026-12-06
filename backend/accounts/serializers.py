from functools import lru_cache

from django.contrib.auth.password_validation import (
    CommonPasswordValidator,
    UserAttributeSimilarityValidator,
)
from django.contrib.auth.password_validation import (
    validate_password as django_validate_password,
)
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email as django_validate_email
from django.db import IntegrityError, transaction
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .messages import DEFAULT_LANG, msg, normalize_lang
from .models import User

MIN_PASSWORD_LENGTH = 8


@lru_cache(maxsize=1)
def _common_passwords() -> frozenset:
    """Django's list of 20k common passwords (lower-cased), loaded once."""
    return frozenset(CommonPasswordValidator().passwords)


class UserSerializer(serializers.ModelSerializer):
    display_name = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "full_name",
            "display_name",
            "avatar_url",
            "preferred_language",
            "is_staff",
            "created_at",
        ]
        read_only_fields = ["id", "email", "avatar_url", "is_staff", "created_at"]


class AdminUserSerializer(serializers.ModelSerializer):
    """Read-only user listing for the admin dashboard."""

    display_name = serializers.CharField(read_only=True)
    conversation_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "full_name",
            "display_name",
            "preferred_language",
            "is_staff",
            "is_active",
            "conversation_count",
            "created_at",
            "last_login",
        ]
        read_only_fields = ["id", "email", "created_at", "last_login"]


class RegisterSerializer(serializers.Serializer):
    """Create a new account with email + password.

    Errors keep DRF's ``{field: [message]}`` shape (the web app and the Android app both
    read it) but the messages are localized — see ``accounts/messages.py``. The view passes
    the language in ``context["lang"]``.
    """

    email = serializers.CharField(max_length=254, trim_whitespace=True)
    password = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)
    full_name = serializers.CharField(
        required=False, allow_blank=True, allow_null=True, max_length=255
    )
    # Lenient on purpose: "ru-RU" -> "ru", anything unknown -> the default. A bad value here
    # must never block a sign-up.
    preferred_language = serializers.CharField(
        required=False, allow_blank=True, allow_null=True, max_length=16
    )

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        lang = self.lang
        self.fields["email"].error_messages.update(
            required=msg("email_required", lang),
            blank=msg("email_required", lang),
            null=msg("email_required", lang),
            invalid=msg("email_invalid", lang),
            max_length=msg("email_invalid", lang),
        )
        self.fields["password"].error_messages.update(
            required=msg("password_required", lang),
            blank=msg("password_required", lang),
            null=msg("password_required", lang),
            invalid=msg("password_required", lang),
            max_length=msg("password_long", lang),
        )
        self.fields["full_name"].error_messages.update(max_length=msg("name_long", lang))

    @property
    def lang(self) -> str:
        return self.context.get("lang") or DEFAULT_LANG

    def validate_email(self, value):
        value = value.strip().lower()
        try:
            django_validate_email(value)
        except DjangoValidationError:
            raise serializers.ValidationError(msg("email_invalid", self.lang))
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(msg("email_taken", self.lang), code="unique")
        return value

    def validate_password(self, value):
        if len(value) < MIN_PASSWORD_LENGTH:
            raise serializers.ValidationError(msg("password_short", self.lang))
        if value.isdigit():
            raise serializers.ValidationError(msg("password_numeric", self.lang))
        if value.lower().strip() in _common_passwords():
            raise serializers.ValidationError(msg("password_common", self.lang))
        return value

    def validate_full_name(self, value):
        return (value or "").strip()

    def validate_preferred_language(self, value):
        return normalize_lang(value) or DEFAULT_LANG

    def validate(self, attrs):
        email, password = attrs.get("email", ""), attrs.get("password", "")
        local = email.split("@")[0]
        if len(local) >= 3 and (password.lower() == local or password.lower() == email):
            raise serializers.ValidationError({"password": [msg("password_similar", self.lang)]})
        # QA-03 — near copies too ("name" + "domain", "name2026"…), with our localized text
        # instead of Django's English one.
        try:
            UserAttributeSimilarityValidator(user_attributes=("email",)).validate(
                password, user=User(email=email)
            )
        except DjangoValidationError:
            raise serializers.ValidationError({"password": [msg("password_similar", self.lang)]})
        # Run Django's configured validators too (AUTH_PASSWORD_VALIDATORS), so the API
        # can never be looser than the admin. Their messages are only a fallback.
        try:
            django_validate_password(password, user=User(email=email))
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        validated_data.setdefault("full_name", "")
        validated_data.setdefault("preferred_language", DEFAULT_LANG)
        try:
            # Two quick submits of the same form race past validate_email(); the unique
            # index catches the second one — answer it as "already exists", not a 500.
            with transaction.atomic():
                return User.objects.create_user(password=password, **validated_data)
        except IntegrityError:
            raise serializers.ValidationError({"email": [msg("email_taken", self.lang)]})


class LoginSerializer(TokenObtainPairSerializer):
    """Email + password -> JWT pair, with the user profile attached to the response."""

    def validate(self, attrs):
        data = super().validate(attrs)  # {"access", "refresh"}
        data["user"] = UserSerializer(self.user).data
        return data
