#!/bin/bash
# HARNESS da migração 20261128000001 (dicionário do agente). NÃO TOCA PRODUÇÃO. Postgres local (porta 54360, socket /tmp) com a base mínima
# (tenants, users, as três funções da RLS como em produção), a migração DUAS vezes, e 18 casos de RLS/isolamento/unicidade. Sai 1 se algum falhar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd)
P="psql -h ${PGHOST:-/tmp} -p ${PGPORT:-54360} -U postgres -q -X -v ON_ERROR_STOP=1"
$P -c "drop database if exists h60" -c "create database h60" || exit 2
$P -d h60 -f $S/00_base.sql || exit 2
for i in 1 2; do $P -d h60 -f $R/supabase/migrations/20261128000001_dicionario_do_agente.sql 2>&1 | grep -E "ERROR" && exit 2; done
OUT=$(psql -h ${PGHOST:-/tmp} -p ${PGPORT:-54360} -U postgres -d h60 -q -X -f $S/10_casos.sql 2>&1); echo "$OUT" | grep -E "=>|falhas="
echo "$OUT" | grep -q "falhas=0" || exit 1
