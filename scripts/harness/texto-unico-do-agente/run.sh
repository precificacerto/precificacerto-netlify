#!/bin/bash
# HARNESS da migração 20261221000100 (o texto único do agente). NÃO TOCA PRODUÇÃO.
# Base: as tabelas dos agentes e das instruções de família como em produção, com o conteúdo lido de produção em 21/12/2026 (00_base.sql).
#   D  = base + esta migração DUAS vezes -> os casos (10_casos.sql);
#   contraste 1: uma seção do BASE editada depois da medição -> a guarda aborta com a frase, e nada muda;
#   contraste 2: a instrução do PVC editada -> a guarda aborta, e nada muda;
#   contraste 3: o PVC com DUAS instruções no catálogo -> a guarda aborta, e nada muda.
# Uso: run.sh [arquivo da migração]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); M=$R/supabase/migrations
MIG=${1:-$M/20261221000100_texto_unico_do_agente.sql}
P="psql -h ${PGHOST:-/tmp/harness-pg} -p ${PGPORT:-54329} -U postgres -q -X"
D=${HARNESS_DB:-harness_texto_unico}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3
for x in $D $C1 $C2 $C3; do
  $P -c "drop database if exists $x" >/dev/null 2>&1; $P -c "create database $x" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
  OUT=$($P -d $x -v ON_ERROR_STOP=1 -f $S/00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
done
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done

intacto() { $P -d $1 -At -c "select (select count(*) from public.superadmin_alteracao_log) + (select count(*) from public.orcamentista_agente_secao where versao <> 1 and atualizado_em > now() - interval '1 hour') + (select count(*) from public.orcamentista_familia_instrucao_catalogo where atualizado_em > now() - interval '1 hour')"; }
contrastes() {
# CONTRASTE 1: uma seção do BASE editada depois da medição -> a guarda aborta com a frase, e nada muda
$P -d $C1 -v ON_ERROR_STOP=1 -c "update public.orcamentista_agente_secao set texto = texto || ' (editada)', atualizado_em = '2026-12-20' where agente = 'BASE' and ordem = 6" >/dev/null 2>&1
local SAI; SAI=$($P -d $C1 -v ON_ERROR_STOP=1 -f "$MIG" 2>&1)
if echo "$SAI" | grep -q "ERROR:  texto unico guarda: a secao BASE/UNICO/6 nao tem o texto medido em 21/12/2026" && [ "$(intacto $C1)" = "0" ]; then
  echo "NOTICE:  ok: contraste 1 — a secao editada aborta na guarda, e nada muda"
else echo "ERROR:  FALHOU contraste 1: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $C1)"; fi
# CONTRASTE 2: a instrução do PVC editada -> a guarda aborta, e nada muda
$P -d $C2 -v ON_ERROR_STOP=1 -c "update public.orcamentista_familia_instrucao_catalogo set instrucao = instrucao || ' (editada)', atualizado_em = '2026-12-20' where familia = 'PVC'" >/dev/null 2>&1
SAI=$($P -d $C2 -v ON_ERROR_STOP=1 -f "$MIG" 2>&1)
if echo "$SAI" | grep -q "ERROR:  texto unico guarda: a instrucao da familia PVC nao e a medida em 21/12/2026" && [ "$(intacto $C2)" = "0" ]; then
  echo "NOTICE:  ok: contraste 2 — a familia editada aborta na guarda, e nada muda"
else echo "ERROR:  FALHOU contraste 2: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $C2)"; fi
# CONTRASTE 3: o PVC com DUAS instruções no catálogo -> a guarda aborta, e nada muda
$P -d $C3 -v ON_ERROR_STOP=1 -c "insert into public.orcamentista_familia_instrucao_catalogo (familia, etapa_catalogo_id, instrucao, atualizado_em) values ('PVC', gen_random_uuid(), 'outra etapa', '2026-12-20')" >/dev/null 2>&1
SAI=$($P -d $C3 -v ON_ERROR_STOP=1 -f "$MIG" 2>&1)
if echo "$SAI" | grep -q "ERROR:  texto unico guarda: ALUMINIO e PVC devem ter uma instrucao cada no catalogo" && [ "$(intacto $C3)" = "0" ]; then
  echo "NOTICE:  ok: contraste 3 — duas instrucoes do PVC abortam na guarda, e nada muda"
else echo "ERROR:  FALHOU contraste 3: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $C3)"; fi
}
SAIDA=$( (cd $S && $P -d $D -f 10_casos.sql 2>&1; contrastes) \
  | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^# CONTRASTE " $S/run.sh) ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
for x in $C1 $C2 $C3; do $P -c "drop database if exists $x" >/dev/null 2>&1; done
[ "$OKS" = "$ESPERADO" ] || exit 1
