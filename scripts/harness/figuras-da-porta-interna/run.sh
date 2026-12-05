#!/bin/bash
# HARNESS da migração 20261205000500 (figuras da porta interna por cor). NÃO TOCA PRODUÇÃO.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261205000500_figuras_da_porta_interna_por_cor.sql}
D=/tmp/harness-pg-39; export PGHOST=$D PGPORT=54339
if ! pg_isready -q 2>/dev/null; then rm -rf $D; mkdir -p $D; chown postgres $D 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $D/data -A trust >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $D/data -o '-k $D -p 54339 -c listen_addresses=' -l $D/log start >/dev/null"; sleep 2; fi
P="psql -U postgres -q -X -v ON_ERROR_STOP=1"; ok=0; mal=0
v() { if [ "$2" = "$3" ]; then echo "ok  $1"; ok=$((ok+1)); else echo "FALHOU $1: esperava [$3] achei [$2]"; mal=$((mal+1)); fi; }
novo() { $P -d postgres -c "drop database if exists h141" -c "create database h141" 2>/dev/null && $P -d h141 -f $S/00_base.sql; }
q() { $P -d h141 -At -c "$1"; }
aborta() { echo "$($P -d h141 -f "$MIG" 2>&1)" | grep -q "guarda"; }
novo; $P -d h141 -f "$MIG" 2>&1 | grep ERROR && exit 2
v "4 linhas por cor" "$(q "select count(*) from orcamentista_tipologia_desenho where fonte='por_variavel'")" 4
v "as 5 principais intactas" "$(q "select count(*) from orcamentista_tipologia_desenho where fonte='principal'")" 5
v "1 linha de log" "$(q "select count(*) from superadmin_alteracao_log")" 1
aborta && v "reaplicar aborta" 1 1 || v "reaplicar aborta" 0 1
novo; $P -d h141 -c "delete from storage.objects where name like '%PI-GIRO-PRETO%'"; aborta && v "arquivo ausente do Storage: aborta" 1 1 || v "arquivo ausente do Storage: aborta" 0 1
novo; $P -d h141 -c "delete from orcamentista_tipologia_desenho where codigo='PI-GIRO'"; aborta && v "principal ausente: aborta" 1 1 || v "principal ausente: aborta" 0 1
echo "ok=$ok falhou=$mal"; [ $mal -eq 0 ]
