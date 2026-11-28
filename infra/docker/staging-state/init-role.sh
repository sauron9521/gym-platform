#!/bin/sh
# Runs only for a fresh disposable PostgreSQL cluster, never on an existing DB.
set -eu
test "$POSTGRES_USER" = ovranto_staging_bootstrap
test "$POSTGRES_DB" = ovranto_staging
test "${#STAGING_DB_PASSWORD}" -eq 64
case "$STAGING_DB_PASSWORD" in
  *[!0-9a-f]*) exit 1 ;;
esac
# psql reads the password from its environment; no literal secret in argv.
psql -X --set=ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv app_password STAGING_DB_PASSWORD
CREATE ROLE ovranto_staging LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'app_password';
ALTER DATABASE ovranto_staging OWNER TO ovranto_staging;
REVOKE CONNECT ON DATABASE ovranto_staging FROM PUBLIC;
SQL
