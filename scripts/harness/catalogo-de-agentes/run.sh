#!/bin/bash
# HARNESS da migração 20261204001300 (catálogo de agentes). NÃO TOCA PRODUÇÃO. Base mínima + o estado medido da De Paula; a migração DUAS vezes
# (a segunda tem de ABORTAR na guarda — é DDL de criação, não reaplicável); depois os casos. Sai 1 se faltar ok.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261204001300_catalogo_de_agentes.sql}
D=/tmp/harness-pg-agentes; export PGHOST=$D PGPORT=54331
if ! pg_isready -q 2>/dev/null; then rm -rf $D; mkdir -p $D; chown postgres $D 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $D/data -A trust >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $D/data -o '-k $D -p 54331 -c listen_addresses=' -l $D/log start >/dev/null"; sleep 2; fi
P="psql -U postgres -q -X -v ON_ERROR_STOP=1"
$P -d postgres -c "drop database if exists h_ag" -c "create database h_ag" || exit 2
$P -d h_ag -f $S/00_base.sql || { echo "BASE FALHOU"; exit 2; }
$P -d h_ag -f "$MIG" 2>&1 | grep -E "ERROR|DETAIL|CONTEXT" && { echo "MIGRACAO ABORTOU na 1a vez"; exit 2; }
OUT=$($P -d h_ag -f "$MIG" 2>&1); echo "$OUT" | grep -q "as tabelas do catalogo de agentes ja existem" || { echo "FALHOU: a 2a aplicacao nao abortou na guarda"; exit 1; }
$P -d h_ag -v ON_ERROR_STOP=0 -At -F' | ' -f $S/10_casos.sql | tee /tmp/h_ag.out
! grep -q FALHOU /tmp/h_ag.out && [ "$(grep -c ' | ok' /tmp/h_ag.out)" -ge 16 ]
