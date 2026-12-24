#!/bin/bash
# HARNESS da migração 20261224000001 (a previsão de entrega e o PCP). NÃO TOCA PRODUÇÃO.
# Base: as tabelas que a migração lê, os papéis do Supabase e o privilégio padrão de produção (00_base.sql).
#   D  = base + esta migração DUAS vezes -> os casos (10_casos.sql);
#   contraste 1: sem o catálogo de categorias -> a guarda aborta nomeando-o, e nada muda;
#   contraste 2: budgets.delivery_forecast já existe como text -> a guarda aborta, e nada muda;
#   contraste 3: sem a FK sales_budget_id_fkey (a ligação que o PCP lê) -> a guarda aborta, e nada muda;
#   contraste 4: a tabela já existe com outra forma -> a guarda aborta, e nada muda;
#   contraste 5: o REVOKE só de PUBLIC -> a verificação 7 aborta (authenticated tem tudo pelo privilégio padrão), e nada muda.
# Uso: run.sh [arquivo da migração]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261224000001_previsao_de_entrega_e_pcp.sql}
H=/tmp/harness-pg-pcp; export PGHOST=$H PGPORT=54343
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54343 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_pcp}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3; C4=${D}_c4; C5=${D}_c5
for x in $D $C1 $C2 $C3 $C4 $C5; do
  $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; $P -d postgres -c "create database $x" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
  OUT=$($P -d $x -v ON_ERROR_STOP=1 -f $S/00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
done
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done

intacto() { $P -d $1 -At -c "select (select count(*) from information_schema.columns where table_name = 'budgets' and column_name = 'delivery_forecast' and data_type = 'date') + (case when to_regclass('public.pcp_prazo_categoria') is null then 0 else 1 end)"; }
espera() { # $1 banco, $2 frase, $3 nome, $4 o que 'intacto' deve dar
  local SAI; SAI=$($P -d $1 -v ON_ERROR_STOP=1 -f "$MIG" 2>&1)
  if echo "$SAI" | grep -qF "ERROR:  $2" && [ "$(intacto $1)" = "$4" ]; then echo "NOTICE:  ok: $3"
  else echo "ERROR:  FALHOU $3: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $1)"; fi
}
contrastes() {
# CONTRASTE 1: sem o catálogo de categorias
$P -d $C1 -c "drop table public.orcamentista_categoria_catalogo" >/dev/null 2>&1
espera $C1 "guarda: falta(m) public.orcamentista_categoria_catalogo no banco $C1" "contraste 1 — sem o catalogo de categorias a guarda aborta nomeando-o, e nada muda" 0
# CONTRASTE 2: a coluna com outro tipo
$P -d $C2 -c "alter table public.budgets add column delivery_forecast text" >/dev/null 2>&1
espera $C2 "guarda: budgets.delivery_forecast ja existe como text" "contraste 2 — a coluna como text aborta na guarda, e nada muda" 0
# CONTRASTE 3: sem a ligação sales.budget_id -> budgets
$P -d $C3 -c "alter table public.sales drop constraint sales_budget_id_fkey" >/dev/null 2>&1
espera $C3 "guarda: falta(m) a FK sales_budget_id_fkey" "contraste 3 — sem a ligacao da venda ao orcamento a guarda aborta, e nada muda" 0
# CONTRASTE 4: a tabela com outra forma
$P -d $C4 -c "create table public.pcp_prazo_categoria (id uuid primary key, tenant_id uuid, categoria_chave text, dias int)" >/dev/null 2>&1
espera $C4 "guarda: a pcp_prazo_categoria ja existe com outra forma" "contraste 4 — a tabela com outra forma aborta na guarda, e nada muda (so a de antes existe)" 1
# CONTRASTE 5: o REVOKE só de PUBLIC (sem o bloco $verifica$ não há frase a esperar: quem pega é o caso 5)
if ! grep -q '^DO \$verifica\$' "$MIG"; then echo "NOTICE:  ok: contraste 5 — sem o bloco \$verifica\$, nao se aplica (o caso 5 confere o privilegio)"; return; fi
local SO; SO=$(mktemp --suffix=.sql)
sed 's/^REVOKE ALL ON public.pcp_prazo_categoria FROM PUBLIC, anon, authenticated;$/REVOKE ALL ON public.pcp_prazo_categoria FROM PUBLIC;/' "$MIG" > "$SO"
if cmp -s "$MIG" "$SO"; then echo "ERROR:  FALHOU contraste 5: a linha do REVOKE nao foi achada"; return; fi
local SAI; SAI=$($P -d $C5 -v ON_ERROR_STOP=1 -f "$SO" 2>&1)
if echo "$SAI" | grep -qF "ERROR:  verificacao 7: a pcp_prazo_categoria esta aberta a authenticated" && [ "$(intacto $C5)" = "0" ]; then
  echo "NOTICE:  ok: contraste 5 — o REVOKE so de PUBLIC aborta na verificacao 7 (o privilegio padrao), e nada muda"
else echo "ERROR:  FALHOU contraste 5: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $C5)"; fi
}
SAIDA=$( (cd $S && $P -d $D -f 10_casos.sql 2>&1; contrastes) \
  | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^# CONTRASTE " $S/run.sh) ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
for x in $C1 $C2 $C3 $C4 $C5; do $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; done
[ "$OKS" = "$ESPERADO" ] || exit 1
