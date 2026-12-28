#!/bin/bash
# HARNESS da migração 20261228000001 (o estoque por lotes). NÃO TOCA PRODUÇÃO.
# Base: a do PCP (../pcp/00_base.sql) + duas vendas (00_base.sql), a 20261224000001 e a 20261224000002 aplicadas (esta depende da pcp_obra).
#   D  = base + as duas + esta migração DUAS vezes -> os casos (10_casos.sql);
#   contraste 1: sem a 20261224000002 (sem a pcp_obra) -> a guarda aborta nomeando-a, e nada muda;
#   contraste 2: a estoque_lote já existe com outra forma -> a guarda aborta, e nada muda (só a de antes existe);
#   contraste 3: o REVOKE só de PUBLIC -> a verificação 4 aborta (authenticated tem tudo pelo privilégio padrão), e nada muda.
# Uso: run.sh [arquivo da migração]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261228000001_estoque_por_lotes.sql}
PCP=$R/supabase/migrations/20261224000001_previsao_de_entrega_e_pcp.sql
PED=$R/supabase/migrations/20261224000002_parcelamento_e_pedidos_de_compra.sql
H=/tmp/harness-pg-estoque-por-lotes; export PGHOST=$H PGPORT=54351
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54351 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_estoque}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3
for x in $D $C1 $C2 $C3; do
  $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; $P -d postgres -c "create database $x" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
  OUT=$($P -d $x -v ON_ERROR_STOP=1 -f $S/00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$PCP" 2>&1) || { echo "BASE FALHOU: a 20261224000001 em $x"; exit 2; }
  if [ $x != $C1 ]; then OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$PED" 2>&1) || { echo "BASE FALHOU: a 20261224000002 em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; fi
done
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done

intacto() { $P -d $1 -At -c "select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'estoque\_%'"; }
espera() { # $1 banco, $2 frase, $3 nome, $4 o que 'intacto' deve dar, $5 arquivo (opcional)
  local SAI; SAI=$($P -d $1 -v ON_ERROR_STOP=1 -f "${5:-$MIG}" 2>&1)
  if echo "$SAI" | grep -qF "ERROR:  $2" && [ "$(intacto $1)" = "$4" ]; then echo "NOTICE:  ok: $3"
  else echo "ERROR:  FALHOU $3: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $1)"; fi
}
contrastes() {
# CONTRASTE 1: sem a 20261224000002
espera $C1 "guarda: falta(m) public.pcp_obra no banco $C1" "contraste 1 — sem a 20261224000002 a guarda aborta nomeando a pcp_obra, e nada muda" 0
# CONTRASTE 2: a tabela do lote com outra forma
$P -d $C2 -c "create table public.estoque_lote (id uuid primary key, tenant_id uuid, custo numeric)" >/dev/null 2>&1
espera $C2 "guarda: a estoque_lote ja existe com outra forma" "contraste 2 — a estoque_lote com outra forma aborta na guarda, e nada muda (so a de antes existe)" 1
# CONTRASTE 3: o REVOKE só de PUBLIC (sem o bloco $verifica$ não há frase a esperar: quem pega é o caso 15)
if ! grep -q '^DO \$verifica\$' "$MIG"; then echo "NOTICE:  ok: contraste 3 — sem o bloco \$verifica\$, nao se aplica (o caso 15 confere o privilegio)"; return; fi
local SO; SO=$(mktemp --suffix=.sql)
sed "s/EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);/EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', v_t);/" "$MIG" > "$SO"
if cmp -s "$MIG" "$SO"; then echo "ERROR:  FALHOU contraste 3: a linha do REVOKE nao foi achada"; rm -f "$SO"; return; fi
espera $C3 "verificacao 4: a estoque_" "contraste 3 — o REVOKE so de PUBLIC aborta na verificacao 4 (o privilegio padrao), e nada muda" 0 "$SO"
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
