#!/usr/bin/env bash
# Local PostgreSQL for development and tests. Never used in production.
#
#   scripts/dev-db.sh start    # init (first run), start, create databases
#   scripts/dev-db.sh stop
#   scripts/dev-db.sh status
#
# Data lives in .pgdata/ (gitignored). Listens on 127.0.0.1 only, TCP only.
# Databases: stack_intel (real ingested data) and stack_intel_test (fixtures).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DATA="${SI_PGDATA:-$ROOT/.pgdata}"
PORT="${SI_PGPORT:-54329}"
BIN="$(pg_config --bindir 2>/dev/null || ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
[ -x "$BIN/pg_ctl" ] || { echo "PostgreSQL server binaries not found (need initdb/pg_ctl)." >&2; exit 1; }

# PostgreSQL refuses to run as root; use the postgres account when we are root.
as_pg() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
psql_local() { "$BIN/psql" -h 127.0.0.1 -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -qAt "$@"; }

case "${1:-start}" in
  start)
    if [ ! -f "$DATA/PG_VERSION" ]; then
      mkdir -p "$DATA"
      [ "$(id -u)" = 0 ] && chown postgres "$DATA"
      as_pg "$BIN/initdb" -D "$DATA" -U postgres --auth=trust -E UTF8 --locale=C.UTF-8 >/dev/null
    fi
    if ! as_pg "$BIN/pg_ctl" -D "$DATA" status >/dev/null 2>&1; then
      as_pg "$BIN/pg_ctl" -D "$DATA" -w -l "$DATA/server.log" \
        -o "-p $PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start >/dev/null
    fi
    for db in stack_intel stack_intel_test; do
      [ "$(psql_local -d postgres -c "select 1 from pg_database where datname = '$db'")" = 1 ] ||
        psql_local -d postgres -c "create database $db"
    done
    echo "DATABASE_URL=postgres://postgres@127.0.0.1:$PORT/stack_intel"
    echo "TEST_DATABASE_URL=postgres://postgres@127.0.0.1:$PORT/stack_intel_test"
    ;;
  stop) as_pg "$BIN/pg_ctl" -D "$DATA" -m fast stop ;;
  status) as_pg "$BIN/pg_ctl" -D "$DATA" status ;;
  *) echo "usage: $0 start|stop|status" >&2; exit 2 ;;
esac
