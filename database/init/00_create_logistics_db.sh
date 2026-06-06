#!/bin/bash
# Creates logistics_db alongside axymix_platform on first postgres startup.
# This file runs BEFORE schema.sql (alphabetical order).
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "postgres" <<-EOSQL
    CREATE DATABASE logistics_db OWNER "$POSTGRES_USER";
EOSQL
