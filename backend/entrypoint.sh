#!/bin/sh
set -e

# Wait for Postgres to accept connections (best-effort; skipped if host unset).
if [ -n "$POSTGRES_HOST" ]; then
  echo "Waiting for database at $POSTGRES_HOST:${POSTGRES_PORT:-5432}…"
  until python -c "import socket,sys; s=socket.socket(); s.settimeout(2); \
    sys.exit(0) if s.connect_ex(('$POSTGRES_HOST', int('${POSTGRES_PORT:-5432}')))==0 else sys.exit(1)" 2>/dev/null; do
    sleep 1
  done
  echo "Database is up."
fi

echo "Applying migrations…"
python manage.py migrate --noinput

# Shared throttle/cache table (idempotent: a no-op when it already exists).
echo "Ensuring cache table…"
python manage.py createcachetable

# Drop expired refresh tokens so the token_blacklist tables stop growing with every login.
echo "Flushing expired refresh tokens…"
python manage.py flushexpiredtokens || true

echo "Seeding scenario catalog…"
python manage.py seed_scenarios || true
python manage.py apply_content_updates || true

echo "Ensuring billing plans (not for sale until priced in admin)…"
python manage.py seed_plans || true

echo "Ensuring admin account…"
python manage.py ensure_admin || true

echo "Collecting static files…"
python manage.py collectstatic --noinput || true

# Legislation corpus → Knowledge Base, in the background so the web server starts at once.
# Unchanged documents are skipped, so only the first deploy (or a new corpus file) embeds.
LEGAL_CORPUS=knowledge/data/govbot_core.jsonl.gz
if [ "${KB_LEGAL_AUTOIMPORT:-1}" = "1" ] && [ -f "$LEGAL_CORPUS" ]; then
  echo "Importing legislation corpus in the background…"
  (nice python manage.py import_legal_corpus "$LEGAL_CORPUS" \
    || echo "Legislation import failed; it retries on the next deploy.") &
fi

exec "$@"
