#!/bin/bash
# HARNESS da migração 20261228000003 (a seção Créditos das contas a pagar). NÃO TOCA PRODUÇÃO.
# Base: a da 20261228000002 (../contas-a-pagar-da-nota/00_base.sql) e as migrações 20261224000001, 20261224000002, 20261228000001 e
# 20261228000002 aplicadas.
#   D  = base + as quatro + esta migração DUAS vezes -> os casos (10_casos.sql);
#   contraste 1: sem a 20261228000002 (sem o livro) -> a guarda aborta nomeando-o, e nada muda;
#   contraste 2: a documento_fiscal já existe com outra forma -> a guarda aborta, e nada muda (só a de antes existe);
#   contraste 3: o REVOKE só de PUBLIC -> a verificação 4 aborta (authenticated tem tudo pelo privilégio padrão), e nada muda;
#   regressão: os casos da 20261228000002 (../contas-a-pagar-da-nota/10_casos.sql) rodam de novo com ESTA migração aplicada por cima (o corpo
#   novo do gatilho da baixa não muda nada do que a nota fazia).
# Uso: run.sh [arquivo da migração]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261228000003_creditos_das_despesas.sql}
PCP=$R/supabase/migrations/20261224000001_previsao_de_entrega_e_pcp.sql
PED=$R/supabase/migrations/20261224000002_parcelamento_e_pedidos_de_compra.sql
EST=$R/supabase/migrations/20261228000001_estoque_por_lotes.sql
LIV=$R/supabase/migrations/20261228000002_contas_a_pagar_da_nota.sql
H=/tmp/harness-pg-creditos-das-despesas; export PGHOST=$H PGPORT=54353
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54353 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_creditos_das_despesas}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3; RG=${D}_rg
for x in $D $C1 $C2 $C3 $RG; do
  $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; $P -d postgres -c "create database $x" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
  OUT=$(cd $S && $P -d $x -v ON_ERROR_STOP=1 -f $S/00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  for m in "$PCP" "$PED" "$EST"; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$m" 2>&1) || { echo "BASE FALHOU: $(basename $m) em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; done
  if [ $x != $C1 ]; then OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$LIV" 2>&1) || { echo "BASE FALHOU: a 20261228000002 em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; fi
done
OUT=$($P -d $RG -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao na regressao"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done

intacto() { $P -d $1 -At -c "select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('documento_fiscal', 'despesa_documento')"; }
espera() { # $1 banco, $2 frase, $3 nome, $4 o que 'intacto' deve dar, $5 arquivo (opcional)
  local SAI; SAI=$($P -d $1 -v ON_ERROR_STOP=1 -f "${5:-$MIG}" 2>&1)
  if echo "$SAI" | grep -qF "ERROR:  $2" && [ "$(intacto $1)" = "$4" ]; then echo "NOTICE:  ok: $3"
  else echo "ERROR:  FALHOU $3: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $1)"; fi
}
contrastes() {
# CONTRASTE 1: sem a 20261228000002
espera $C1 "guarda: falta(m) public.estoque_nota_financeiro, public.estoque_nota_parcela, public.credito_lancamento no banco $C1" "contraste 1 — sem a 20261228000002 a guarda aborta nomeando o livro e as parcelas, e nada muda" 0
# CONTRASTE 2: a tabela do documento com outra forma
$P -d $C2 -c "create table public.documento_fiscal (id uuid primary key, tenant_id uuid, numero text)" >/dev/null 2>&1
espera $C2 "guarda: a documento_fiscal ja existe com outra forma" "contraste 2 — a documento_fiscal com outra forma aborta na guarda, e nada muda (so a de antes existe)" 1
# CONTRASTE 3: o REVOKE só de PUBLIC
local SO; SO=$(mktemp --suffix=.sql)
sed "s/EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);/EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', v_t);/" "$MIG" > "$SO"
if cmp -s "$MIG" "$SO"; then echo "ERROR:  FALHOU contraste 3: a linha do REVOKE nao foi achada"; rm -f "$SO"; return; fi
espera $C3 "verificacao 4: a " "contraste 3 — o REVOKE so de PUBLIC aborta na verificacao 4 (o privilegio padrao), e nada muda" 0 "$SO"
rm -f "$SO"
# CONTRASTE 4 (a regressão): os casos da 20261228000002, com esta por cima, passam todos
local OLD=$R/scripts/harness/contas-a-pagar-da-nota/10_casos.sql; local N; N=$(cd $(dirname $OLD) && $P -d $RG -f $OLD 2>&1 | grep -c 'NOTICE:  ok: ')
if [ "$N" = "$(grep -c '^-- CASO ' $OLD)" ]; then echo "NOTICE:  ok: contraste 4 — regressao: os $N casos da 20261228000002 passam com esta migracao por cima"
else echo "ERROR:  FALHOU contraste 4: $N de $(grep -c '^-- CASO ' $OLD) casos da 20261228000002"; fi
}
SAIDA=$( (cd $S && $P -d $D -f 10_casos.sql 2>&1; contrastes) \
  | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^# CONTRASTE " $S/run.sh) ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
for x in $C1 $C2 $C3 $RG; do $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; done
[ "$OKS" = "$ESPERADO" ] || exit 1
