#!/bin/bash
# HARNESS da migração 20261228000002 (as contas a pagar da nota de compra). NÃO TOCA PRODUÇÃO.
# Base: a do estoque (../estoque-por-lotes/00_base.sql) + a cash_entries de produção (00_base.sql), e as migrações 20261224000001,
# 20261224000002 e 20261228000001 aplicadas (esta depende do estoque por lotes).
#   D  = base + as três + esta migração DUAS vezes -> os casos (10_casos.sql);
#   contraste 1: sem a 20261228000001 (sem o estoque) -> a guarda aborta nomeando-o, e nada muda;
#   contraste 2: a estoque_nota_parcela já existe com outra forma -> a guarda aborta, e nada muda (só a de antes existe);
#   contraste 3: o REVOKE só de PUBLIC -> a verificação 4 aborta (authenticated tem tudo pelo privilégio padrão), e nada muda.
# Uso: run.sh [arquivo da migração]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261228000002_contas_a_pagar_da_nota.sql}
PCP=$R/supabase/migrations/20261224000001_previsao_de_entrega_e_pcp.sql
PED=$R/supabase/migrations/20261224000002_parcelamento_e_pedidos_de_compra.sql
EST=$R/supabase/migrations/20261228000001_estoque_por_lotes.sql
H=/tmp/harness-pg-contas-a-pagar-da-nota; export PGHOST=$H PGPORT=54352
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54352 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_contas_a_pagar}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3
for x in $D $C1 $C2 $C3; do
  $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; $P -d postgres -c "create database $x" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
  OUT=$(cd $S && $P -d $x -v ON_ERROR_STOP=1 -f $S/00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  for m in "$PCP" "$PED"; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$m" 2>&1) || { echo "BASE FALHOU: $(basename $m) em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; done
  if [ $x != $C1 ]; then OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$EST" 2>&1) || { echo "BASE FALHOU: a 20261228000001 em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; fi
done
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done

intacto() { $P -d $1 -At -c "select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('estoque_nota_financeiro', 'estoque_nota_parcela')"; }
espera() { # $1 banco, $2 frase, $3 nome, $4 o que 'intacto' deve dar, $5 arquivo (opcional)
  local SAI; SAI=$($P -d $1 -v ON_ERROR_STOP=1 -f "${5:-$MIG}" 2>&1)
  if echo "$SAI" | grep -qF "ERROR:  $2" && [ "$(intacto $1)" = "$4" ]; then echo "NOTICE:  ok: $3"
  else echo "ERROR:  FALHOU $3: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $1)"; fi
}
contrastes() {
# CONTRASTE 1: sem a 20261228000001
espera $C1 "guarda: falta(m) public.estoque_nota, public.estoque_fornecedor, public.estoque_lote no banco $C1" "contraste 1 — sem a 20261228000001 a guarda aborta nomeando as tabelas do estoque, e nada muda" 0
# CONTRASTE 2: a tabela da parcela com outra forma
$P -d $C2 -c "create table public.estoque_nota_parcela (id uuid primary key, tenant_id uuid, valor numeric)" >/dev/null 2>&1
espera $C2 "guarda: a estoque_nota_parcela ja existe com outra forma" "contraste 2 — a estoque_nota_parcela com outra forma aborta na guarda, e nada muda (so a de antes existe)" 1
# CONTRASTE 3: o REVOKE só de PUBLIC
local SO; SO=$(mktemp --suffix=.sql)
sed "s/EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);/EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', v_t);/" "$MIG" > "$SO"
if cmp -s "$MIG" "$SO"; then echo "ERROR:  FALHOU contraste 3: a linha do REVOKE nao foi achada"; rm -f "$SO"; return; fi
espera $C3 "verificacao 4: a estoque_nota_" "contraste 3 — o REVOKE so de PUBLIC aborta na verificacao 4 (o privilegio padrao), e nada muda" 0 "$SO"
rm -f "$SO"
}
SAIDA=$( (cd $S && $P -d $D -f 10_casos.sql 2>&1; contrastes) \
  | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^# CONTRASTE " $S/run.sh) ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
for x in $C1 $C2 $C3; do $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; done
[ "$OKS" = "$ESPERADO" ] || exit 1
