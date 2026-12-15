#!/bin/bash
# HARNESS da migração 20261216000200 (o organograma do fornecedor: fornecedor, linha, série e tipologia). NÃO TOCA PRODUÇÃO.
# Base: a do harness da categorias-do-catalogo (as migrações REAIS até a 20261102000001, com o privilégio padrão de produção) + a 20261102000002 (o arrasto
# com as 6 raízes, md5 6a7f7376..., como em produção em 15/12/2026) + as colunas geradas pasta_linha e serie da 20261216000100 (extraídas do arquivo) + o estado
# do VEZA e da Wolf (09_estado.sql). Os casos (10_casos.sql) rodam depois da migração; as guardas, cada uma numa cópia da base com o estado que a dispara.
# Uso: run.sh [arquivo da migração]. REUSA_BASE=1 não reconstrói a base (as mutações). Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); H=$R/scripts/harness; M=$R/supabase/migrations
MIG=${1:-$M/20261216000200_organograma_do_fornecedor.sql}; CAT=$H/categorias-do-catalogo
P="psql -h ${PGHOST:-/tmp/harness-pg} -p ${PGPORT:-54329} -U postgres -q -X"
D=${HARNESS_DB:-harness_organograma}; BASE=${D}_base; CB=harness_categorias_base; GC=${D}_guarda
if [ -z "$REUSA_BASE" ] || ! $P -At -c "select 1 from pg_database where datname = '$BASE'" | grep -q 1; then
  if ! $P -At -c "select 1 from pg_database where datname = '$CB'" | grep -q 1; then bash $CAT/run.sh >/dev/null 2>&1; fi
  $P -At -c "select 1 from pg_database where datname = '$CB'" | grep -q 1 || { echo "BASE FALHOU: a base da categorias-do-catalogo"; exit 2; }
  $P -c "drop database if exists $BASE" >/dev/null 2>&1; $P -c "create database $BASE template $CB" >/dev/null || { echo "BASE FALHOU: copia"; exit 2; }
  for f in $M/20261102000002_categorias_do_catalogo.sql $S/09_colunas.sql $S/09_estado.sql; do
    [ -f "$f" ] || { echo "BASE FALHOU: $f nao existe"; exit 2; }
    OUT=$($P -d $BASE -v ON_ERROR_STOP=1 -f "$f" 2>&1) || { echo "BASE FALHOU: $f"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  done
fi
H0=$($P -d $BASE -At -c "select md5(replace(prosrc, E'\r', '')) from pg_proc where proname = 'orcamentista_arrasto_passos'")
[ "$H0" = "6a7f73765b7d6f459905d569df9daefe" ] || { echo "BASE FALHOU: o corpo do arrasto na base nao e o de producao ($H0)"; exit 2; }
# a foto dos passos de cada tipo ANTES da migração (a prova de que os outros cinco tipos nao mudam)
$P -d $BASE -v ON_ERROR_STOP=1 -c "create table public.h_passos_antes as select tp, public.orcamentista_arrasto_passos(tp) p from unnest(array['categoria','etapa','familia','fornecedor','motor','tabela']) tp" >/dev/null 2>&1 \
  || [ "$($P -d $BASE -At -c "select count(*) from public.h_passos_antes")" = "6" ] || { echo "BASE FALHOU: a foto dos passos"; exit 2; }
$P -c "drop database if exists $D" >/dev/null 2>&1; $P -c "create database $D template $BASE" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "A MIGRACAO ABORTOU (vez 1)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
echo "$OUT" | grep -q "organograma: VEZA 263" || { echo "A VERIFICACAO NAO IMPRIMIU O AVISO FINAL"; exit 2; }
guarda() { # $1 número, $2 o SQL que monta o estado, $3 a frase esperada, $4 a descrição
  $P -c "drop database if exists $GC" >/dev/null 2>&1; $P -c "create database $GC template $BASE" >/dev/null
  [ -n "$2" ] && { $P -d $GC -v ON_ERROR_STOP=1 -c "$2" >/dev/null 2>&1 || { echo "ERROR:  FALHOU guarda $1: o estado nao montou"; return; }; }
  local ANTES; ANTES=$($P -d $GC -At -c "select md5(replace(prosrc, E'\r', '')) from pg_proc where proname = 'orcamentista_arrasto_passos'")
  local SAI; SAI=$($P -d $GC -v ON_ERROR_STOP=1 -f "$MIG" 2>&1)
  # nada mudou: o arrasto e o que era, e a tabela nova nao ganhou a coluna que so a migracao cria (a do estado da guarda 2 e uma casca de uma coluna)
  if echo "$SAI" | grep -q "$3" && [ "$($P -d $GC -At -c "select count(*) from information_schema.columns where table_name = 'orcamentista_fornecedor_tipologia' and column_name = 'rotulo'")" = "0" ] \
     && [ "$($P -d $GC -At -c "select md5(replace(prosrc, E'\r', '')) from pg_proc where proname = 'orcamentista_arrasto_passos'")" = "$ANTES" ]; then
    echo "NOTICE:  ok: guarda $1 — $4"; else echo "ERROR:  FALHOU guarda $1: saida=$(echo "$SAI" | grep ERROR | head -1)"; fi
}
guardas() {
guarda 1 "create or replace function public.orcamentista_arrasto_passos(p_tipo text) returns jsonb language sql immutable as \$x\$ select '[]'::jsonb \$x\$;" \
  "o corpo de orcamentista_arrasto_passos tem md5" "o corpo do arrasto diferente do de producao: aborta nomeando o md5 achado e o esperado, e nada muda"
guarda 2 "create table public.orcamentista_fornecedor_tipologia (i int);" "ja existe no banco" "a tabela ja existe (a migracao ja foi aplicada): aborta"
guarda 3 "update public.orcamentista_motor set arquivado_em = now() where id = 'f0c69f9a-a650-49d7-a430-0401bb72779f';" "nao esta ativo no fornecedor medido" "o motor do VEZA arquivado: aborta"
guarda 4 "alter table public.orcamentista_motor_tipologia drop column serie;" "faltam as colunas pasta_linha e serie" "sem as colunas da 20261216000100: aborta"
guarda 5 "delete from public.orcamentista_motor_tipologia_detalhe where tipologia = 'BL40-001';" "262 tipologias do VEZA com descricao" "uma tipologia do VEZA sem descricao: aborta (o rotulo precisa dela)"
guarda 6 "insert into public.orcamentista_motor_tipologia (motor_id, tipologia, linha, n_regras, n_condicionais, variaveis) values ('f0c69f9a-a650-49d7-a430-0401bb72779f', 'FIXO NOVO', 'VEZA | FIXO', 1, 0, ARRAY[]::text[]); insert into public.orcamentista_motor_tipologia_detalhe (motor_id, tipologia, linha, descricao, ordem) values ('f0c69f9a-a650-49d7-a430-0401bb72779f', 'FIXO NOVO', 'VEZA | FIXO', 'FIXO NOVO', 999);" \
  "264 tipologias do VEZA com descricao" "uma tipologia a mais no VEZA: aborta (o organograma confirmado nao a conhece)"
}
SAIDA=$( ($P -d $D -f $S/10_casos.sql 2>&1; guardas) | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*WARNING:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^guarda [0-9]" $S/run.sh) ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
$P -c "drop database if exists $GC" >/dev/null 2>&1
[ "$OKS" = "$ESPERADO" ] || exit 1
