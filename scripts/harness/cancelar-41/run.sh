#!/bin/bash
# HARNESS da migração 20261205000400 (cancelar o levantamento 41 criado por engano). NÃO TOCA PRODUÇÃO.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261205000400_cancelar_levantamento_41_criado_por_engano.sql}
D=/tmp/harness-pg-39; export PGHOST=$D PGPORT=54339
if ! pg_isready -q 2>/dev/null; then rm -rf $D; mkdir -p $D; chown postgres $D 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $D/data -A trust >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $D/data -o '-k $D -p 54339 -c listen_addresses=' -l $D/log start >/dev/null"; sleep 2; fi
P="psql -U postgres -q -X -v ON_ERROR_STOP=1"; ok=0; mal=0
v() { if [ "$2" = "$3" ]; then echo "ok  $1"; ok=$((ok+1)); else echo "FALHOU $1: esperava [$3] achei [$2]"; mal=$((mal+1)); fi; }
novo() { $P -d postgres -c "drop database if exists h41" -c "create database h41" 2>/dev/null && $P -d h41 -f $S/00_base.sql; }
q() { $P -d h41 -At -c "$1"; }
aborta() { echo "$($P -d h41 -f "$MIG" 2>&1)" | grep -q "0140 guarda"; }
novo; $P -d h41 -f "$MIG" 2>&1 | grep ERROR && exit 2
v "o 41 fica CANCELADO" "$(q "select estado from orcamentista_levantamento")" CANCELADO
v "nada apagado (1 item)" "$(q "select count(*) from orcamentista_levantamento_item")" 1
v "1 linha de log" "$(q "select count(*) from superadmin_alteracao_log")" 1
aborta && v "reaplicar aborta na guarda" 1 1 || v "reaplicar aborta na guarda" 0 1
novo; $P -d h41 -c "update orcamentista_levantamento_item set tipologia='DP-01'"; aborta && v "item com tipologia: aborta" 1 1 || v "item com tipologia: aborta" 0 1
novo; $P -d h41 -c "insert into orcamentista_orcamento (levantamento_id) values ('2213cbe5-8357-459d-9ff9-5988a136c3e3')"; aborta && v "com orçamento: aborta" 1 1 || v "com orçamento: aborta" 0 1
echo "ok=$ok falhou=$mal"; [ $mal -eq 0 ]
