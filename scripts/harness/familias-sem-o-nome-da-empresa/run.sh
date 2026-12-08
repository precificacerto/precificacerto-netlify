#!/usr/bin/env bash
# Prova da 20261204000600: aplica duas vezes, confere o log e a guarda de colisão. Postgres local do harness (porta 54329).
set -u
cd "$(dirname "$0")"
M=../../../supabase/migrations/20261204000600_familias_sem_o_nome_da_empresa.sql
PSQL="psql -h /tmp/harness-pg -p 54329 -U postgres -v ON_ERROR_STOP=1 -qAt"
DB=h_familias_sem_empresa
falhas=0
ok(){ echo "ok   $1"; }; ruim(){ echo "FALHA $1"; falhas=$((falhas+1)); }
base(){ $PSQL -c "DROP DATABASE IF EXISTS $DB" postgres && $PSQL -c "CREATE DATABASE $DB" postgres && $PSQL -d $DB -f 00_base.sql; }

base
$PSQL -d $DB -f $M >/dev/null 2>&1 && ok "aplica" || ruim "aplica"
r=$($PSQL -d $DB -c "select string_agg(chave||'='||rotulo||'/'||ordem, ', ' order by ordem) from orcamentista_familia_catalogo")
[ "$r" = "PVC=PVC Wolf/1, ALUMINIO=Alumínio VEZA/2, PORTA_INTERNA_MJ=Porta Interna MJ/3, PORTA_INTERNA_NV=Porta Interna NV/4" ] && ok "rótulos sem o prefixo, chaves e ordem iguais" || ruim "rótulos: $r"
n=$($PSQL -d $DB -c "select count(*) from superadmin_alteracao_log where tabela='orcamentista_familia_catalogo' and antes->>'rotulo' like 'De Paula - %' and tenant_id is null")
[ "$n" = 4 ] && ok "4 linhas de log com o antes" || ruim "log: $n"
$PSQL -d $DB -f $M >/dev/null 2>&1 && ok "reaplica" || ruim "reaplica"
n=$($PSQL -d $DB -c "select count(*) from superadmin_alteracao_log")
[ "$n" = 4 ] && ok "reaplicar não loga de novo" || ruim "log depois de reaplicar: $n"

base
$PSQL -d $DB -c "insert into orcamentista_familia_catalogo values ('PVC2','PVC Wolf',5,'PVW')"
out=$($PSQL -d $DB -f $M 2>&1); rc=$?
[ $rc -ne 0 ] && echo "$out" | grep -q "ja e de outra familia: PVC -> PVC Wolf" && ok "guarda: colisão aborta nomeando" || ruim "guarda colisão: $out"
n=$($PSQL -d $DB -c "select count(*) from orcamentista_familia_catalogo where rotulo like 'De Paula - %'")
[ "$n" = 4 ] && ok "guarda: nada alterado" || ruim "guarda alterou: $n"

base
$PSQL -d $DB -c "drop table superadmin_alteracao_log"
out=$($PSQL -d $DB -f $M 2>&1); [ $? -ne 0 ] && echo "$out" | grep -q "nao existe no banco" && ok "guarda: banco sem o log aborta" || ruim "guarda banco: $out"

echo "falhas=$falhas"; exit $falhas
