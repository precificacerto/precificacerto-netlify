#!/bin/bash
# HARNESS da migração 20261205000100 (limpar os itens 16 e 17 do levantamento 39). NÃO TOCA PRODUÇÃO. Base mínima com o estado medido; a migração
# aplica, a 2ª vez ABORTA na guarda, e três contrastes provam que a guarda segura: item com família, item com data diferente, item de orçamento apontando.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261205000100_limpar_itens_16_17_do_levantamento_39.sql}
D=/tmp/harness-pg-39; export PGHOST=$D PGPORT=54339
if ! pg_isready -q 2>/dev/null; then rm -rf $D; mkdir -p $D; chown postgres $D 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $D/data -A trust >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $D/data -o '-k $D -p 54339 -c listen_addresses=' -l $D/log start >/dev/null"; sleep 2; fi
P="psql -U postgres -q -X -v ON_ERROR_STOP=1"; ok=0; mal=0
verifica() { if [ "$2" = "$3" ]; then echo "ok  $1"; ok=$((ok+1)); else echo "FALHOU $1: esperava [$3] achei [$2]"; mal=$((mal+1)); fi; }
novo() { $P -d postgres -c "drop database if exists h39" -c "create database h39" && $P -d h39 -f $S/00_base.sql; }
q() { $P -d h39 -At -c "$1"; }
# 1) aplica
novo || exit 2
$P -d h39 -f "$MIG" 2>&1 | grep -E "ERROR|DETAIL" && { echo "MIGRACAO ABORTOU na 1a vez"; exit 2; }
verifica "o 39 fica com 15 itens" "$(q "select count(*) from orcamentista_levantamento_item")" 15
verifica "os itens 14 e 15 de porta interna intactos" "$(q "select count(*) from orcamentista_levantamento_item where ordem in (14,15) and familia='PORTA_INTERNA_MJ' and tipologia='PI-GIRO'")" 2
verifica "os 13 de PVC intactos" "$(q "select count(*) from orcamentista_levantamento_item where familia='PVC'")" 13
verifica "2 linhas de log com o antes inteiro" "$(q "select count(*) from superadmin_alteracao_log where antes->>'remocao'='20261205000100' and antes->>'ordem' in ('16','17') and depois is null")" 2
# 2) reaplicar aborta na guarda
OUT=$($P -d h39 -f "$MIG" 2>&1); echo "$OUT" | grep -q "0137 guarda" && verifica "a 2a aplicacao aborta na guarda" 1 1 || verifica "a 2a aplicacao aborta na guarda" 0 1
# 3) contrastes
novo; $P -d h39 -c "update orcamentista_levantamento_item set familia='PVC' where ordem=16"
OUT=$($P -d h39 -f "$MIG" 2>&1); echo "$OUT" | grep -q "0137 guarda" && verifica "item 16 com familia: aborta" 1 1 || verifica "item 16 com familia: aborta" 0 1
verifica "  e nada foi apagado" "$(q "select count(*) from orcamentista_levantamento_item")" 17
novo; $P -d h39 -c "update orcamentista_levantamento_item set criado_em='2026-12-05 02:50:44+00' where ordem=17"
OUT=$($P -d h39 -f "$MIG" 2>&1); echo "$OUT" | grep -q "0137 guarda" && verifica "item 17 de outra data: aborta" 1 1 || verifica "item 17 de outra data: aborta" 0 1
novo; $P -d h39 -c "insert into orcamentista_orcamento_item (tenant_id, levantamento_item_id) values ('20e08592-f957-4e72-b7eb-251387e34eb9','c7a299b5-0d8f-47e2-96e1-c02d9cccf724')"
OUT=$($P -d h39 -f "$MIG" 2>&1); echo "$OUT" | grep -q "0137 guarda" && verifica "item de orcamento apontando: aborta" 1 1 || verifica "item de orcamento apontando: aborta" 0 1
novo; $P -d h39 -c "delete from orcamentista_levantamento_item where ordem=5"
OUT=$($P -d h39 -f "$MIG" 2>&1); echo "$OUT" | grep -q "0137 guarda" && verifica "39 sem 17 itens: aborta" 1 1 || verifica "39 sem 17 itens: aborta" 0 1
echo "ok=$ok falhou=$mal"; [ $mal -eq 0 ]
