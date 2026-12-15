#!/bin/bash
# HARNESS da migração 20261216000300 (a Wolf, PVC, sem série no organograma). NÃO TOCA PRODUÇÃO.
# Base: o banco do harness organograma-do-fornecedor depois da 20261216000200 (o organograma do VEZA e da Wolf como aplicado em produção em 15/12/2026).
# Casos: a Wolf por linha e sem série; o VEZA igual; a série aceita nula e a CHECK continua; o arrasto do fornecedor Wolf continua levando o organograma.
# Guardas: reaplicar; a Wolf fora do medido; o VEZA fora do medido; sem a 20261216000200. Uso: run.sh [arquivo]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); H=$R/scripts/harness; M=$R/supabase/migrations
MIG=${1:-$M/20261216000300_organograma_wolf_sem_serie.sql}
P="psql -h ${PGHOST:-/tmp/harness-pg} -p ${PGPORT:-54329} -U postgres -q -X"
D=${HARNESS_DB:-harness_wolf_sem_serie}; BASE=harness_organograma; GC=${D}_guarda
# a base e sempre reconstruida (os casos e as mutacoes do organograma reusam o mesmo banco e podem deixa-lo diferente do de producao)
[ -n "$NAO_RECONSTROI" ] || REUSA_BASE=1 bash $H/organograma-do-fornecedor/run.sh >/dev/null 2>&1
$P -At -c "select 1 from pg_database where datname = '$BASE'" | grep -q 1 || { echo "BASE FALHOU: o banco do organograma"; exit 2; }
$P -c "drop database if exists $D" >/dev/null 2>&1; $P -c "create database $D template $BASE" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "A MIGRACAO ABORTOU"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
guarda() {
  $P -c "drop database if exists $GC" >/dev/null 2>&1; $P -c "create database $GC template ${2:-$BASE}" >/dev/null
  [ -n "$3" ] && { $P -d $GC -v ON_ERROR_STOP=1 -c "$3" >/dev/null 2>&1 || { echo "ERROR:  FALHOU guarda $1: o estado nao montou"; return; }; }
  local ANTES; ANTES=$($P -d $GC -At -c "select coalesce(md5(string_agg(tipologia||linha||coalesce(serie,'~'), ',' order by tipologia)), '-') || (select is_nullable from information_schema.columns where table_name = 'orcamentista_fornecedor_tipologia' and column_name = 'serie') from public.orcamentista_fornecedor_tipologia" 2>/dev/null)
  local SAI; SAI=$($P -d $GC -v ON_ERROR_STOP=1 -f "$MIG" 2>&1)
  local DEPOIS; DEPOIS=$($P -d $GC -At -c "select coalesce(md5(string_agg(tipologia||linha||coalesce(serie,'~'), ',' order by tipologia)), '-') || (select is_nullable from information_schema.columns where table_name = 'orcamentista_fornecedor_tipologia' and column_name = 'serie') from public.orcamentista_fornecedor_tipologia" 2>/dev/null)
  if echo "$SAI" | grep -q "$4" && [ "$ANTES" = "$DEPOIS" ]; then echo "NOTICE:  ok: guarda $1 — $5"; else echo "ERROR:  FALHOU guarda $1: saida=$(echo "$SAI" | grep ERROR | head -1)"; fi
}
guardas() {
guarda 1 $D "" "a serie ja aceita nula" "reaplicar: aborta, nada muda"
guarda 2 "" "update public.orcamentista_fornecedor_tipologia set serie = '42' where tipologia = 'DS-001';" "a Wolf no organograma = DESIGN/42=1" "a Wolf fora do medido: aborta nomeando o que achou"
guarda 3 "" "delete from public.orcamentista_fornecedor_tipologia where tipologia = 'BL40-001';" "o VEZA nao tem as 263" "o VEZA fora do medido: aborta"
guarda 4 harness_organograma_base "" "orcamentista_fornecedor_tipologia nao existe" "sem a 20261216000200: aborta"
}
SAIDA=$( ($P -d $D -f $S/10_casos.sql 2>&1; guardas) | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*WARNING:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^guarda [0-9]" $S/run.sh) ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
$P -c "drop database if exists $GC" >/dev/null 2>&1
[ "$OKS" = "$ESPERADO" ] || exit 1
