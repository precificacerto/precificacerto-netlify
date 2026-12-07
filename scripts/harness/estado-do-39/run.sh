#!/bin/bash
# HARNESS da migração 20261205000200 (devolver o estado do levantamento 39). NÃO TOCA PRODUÇÃO. Aplica; reaplicar aborta; contrastes: item incompleto, 14 itens, já COMPLETO.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261205000200_devolver_o_estado_do_levantamento_39.sql}
D=/tmp/harness-pg-39; export PGHOST=$D PGPORT=54339
if ! pg_isready -q 2>/dev/null; then rm -rf $D; mkdir -p $D; chown postgres $D 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $D/data -A trust >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $D/data -o '-k $D -p 54339 -c listen_addresses=' -l $D/log start >/dev/null"; sleep 2; fi
P="psql -U postgres -q -X -v ON_ERROR_STOP=1"; ok=0; mal=0
v() { if [ "$2" = "$3" ]; then echo "ok  $1"; ok=$((ok+1)); else echo "FALHOU $1: esperava [$3] achei [$2]"; mal=$((mal+1)); fi; }
novo() { $P -d postgres -c "drop database if exists h39b" -c "create database h39b" 2>/dev/null && $P -d h39b -f $S/00_base.sql; }
q() { $P -d h39b -At -c "$1"; }
aborta() { echo "$($P -d h39b -f "$MIG" 2>&1)" | grep -q "0139 guarda"; }
novo; $P -d h39b -f "$MIG" 2>&1 | grep -E "ERROR" && exit 2
v "o 39 fica COMPLETO" "$(q "select estado from orcamentista_levantamento")" COMPLETO
v "a linha de log" "$(q "select count(*) from superadmin_alteracao_log where antes->>'estado'='EM_MONTAGEM' and depois->>'estado'='COMPLETO'")" 1
v "os 15 itens intactos" "$(q "select count(*) from orcamentista_levantamento_item")" 15
aborta && v "reaplicar aborta na guarda" 1 1 || v "reaplicar aborta na guarda" 0 1
novo; $P -d h39b -c "update orcamentista_levantamento_item set largura_mm=null where ordem=3"; aborta && v "item incompleto: aborta" 1 1 || v "item incompleto: aborta" 0 1
v "  e o estado não mudou" "$(q "select estado from orcamentista_levantamento")" EM_MONTAGEM
novo; $P -d h39b -c "delete from orcamentista_levantamento_item where ordem=3"; aborta && v "14 itens: aborta" 1 1 || v "14 itens: aborta" 0 1
echo "ok=$ok falhou=$mal"; [ $mal -eq 0 ]
