#!/bin/bash
# HARNESS da migração 20261229000001 (os juros e a multa por atraso). NÃO TOCA PRODUÇÃO.
# Base: ../creditos-das-despesas/00_base.sql + as migrações 20261224000001, 20261224000002, 20261228000001, 20261228000002 e 20261228000003.
#   D  = base + as cinco + esta migração DUAS vezes -> os casos (10_casos.sql);
#   contraste 1: sem a 20261228000002 e a 20261228000003 (sem o livro) -> a guarda aborta nomeando-o, e nada muda;
#   contraste 2: já há lançamento com origin_type MULTA_POR_ATRASO -> a guarda aborta, e nada muda;
#   contraste 3: o REVOKE da função só de PUBLIC -> a verificação 2 aborta (authenticated tem EXECUTE pelo privilégio padrão), e nada muda;
#   contraste 4 (regressão): os casos da 20261228000003 (../creditos-das-despesas/10_casos.sql) rodam de novo com ESTA migração por cima.
# Uso: run.sh [arquivo da migração]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261229000001_juros_por_atraso.sql}
PCP=$R/supabase/migrations/20261224000001_previsao_de_entrega_e_pcp.sql
PED=$R/supabase/migrations/20261224000002_parcelamento_e_pedidos_de_compra.sql
EST=$R/supabase/migrations/20261228000001_estoque_por_lotes.sql
LIV=$R/supabase/migrations/20261228000002_contas_a_pagar_da_nota.sql
CRE=$R/supabase/migrations/20261228000003_creditos_das_despesas.sql
H=/tmp/harness-pg-juros-por-atraso; export PGHOST=$H PGPORT=54357
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54357 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_juros_por_atraso}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3; RG=${D}_rg
for x in $D $C1 $C2 $C3 $RG; do
  $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; $P -d postgres -c "create database $x" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
  OUT=$(cd $S && $P -d $x -v ON_ERROR_STOP=1 -f $S/00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  for m in "$PCP" "$PED" "$EST"; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$m" 2>&1) || { echo "BASE FALHOU: $(basename $m) em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; done
  if [ $x != $C1 ]; then for m in "$LIV" "$CRE"; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$m" 2>&1) || { echo "BASE FALHOU: $(basename $m) em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; done; fi
done
OUT=$($P -d $RG -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao na regressao"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done

intacto() { $P -d $1 -At -c "select count(*) from pg_proc where proname in ('registrar_pagamento_com_acrescimos', 'acrescimos_acompanham_a_conta')"; }
espera() { # $1 banco, $2 frase, $3 nome, $4 o que 'intacto' deve dar, $5 arquivo (opcional)
  local SAI; SAI=$($P -d $1 -v ON_ERROR_STOP=1 -f "${5:-$MIG}" 2>&1)
  if echo "$SAI" | grep -qF "ERROR:  $2" && [ "$(intacto $1)" = "$4" ]; then echo "NOTICE:  ok: $3"
  else echo "ERROR:  FALHOU $3: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $1)"; fi
}
contrastes() {
# CONTRASTE 1: sem o livro de créditos
espera $C1 "guarda: falta(m) o livro de creditos (20261228000002)" "contraste 1 — sem o livro de creditos a guarda aborta nomeando-o, e nada muda" 0
# CONTRASTE 2: lançamento de juros de antes
$P -d $C2 -c "insert into public.cash_entries (tenant_id, type, amount, origin_type) values ('20e08592-f957-4e72-b7eb-251387e34eb9', 'EXPENSE', 1, 'MULTA_POR_ATRASO')" >/dev/null 2>&1
espera $C2 "guarda: ja ha lancamento com origin_type JUROS_POR_ATRASO ou MULTA_POR_ATRASO" "contraste 2 — um lancamento de multa de antes aborta na guarda, e nada muda" 0
# CONTRASTE 3: o REVOKE só de PUBLIC
local SO; SO=$(mktemp --suffix=.sql)
sed "s/numeric, date, numeric, numeric) FROM PUBLIC, anon, authenticated;/numeric, date, numeric, numeric) FROM PUBLIC;/" "$MIG" > "$SO"
if cmp -s "$MIG" "$SO"; then echo "ERROR:  FALHOU contraste 3: a linha do REVOKE nao foi achada"; rm -f "$SO"; return; fi
espera $C3 "verificacao 2: o EXECUTE da funcao" "contraste 3 — o REVOKE so de PUBLIC aborta na verificacao 2 (o privilegio padrao), e nada muda" 0 "$SO"
rm -f "$SO"
# CONTRASTE 4 (a regressão): os casos da 20261228000003, com esta por cima, passam todos
local OLD=$R/scripts/harness/creditos-das-despesas/10_casos.sql; local N; N=$(cd $(dirname $OLD) && $P -d $RG -f $OLD 2>&1 | grep -c 'NOTICE:  ok: ')
if [ "$N" = "$(grep -c '^-- CASO ' $OLD)" ]; then echo "NOTICE:  ok: contraste 4 — regressao: os $N casos da 20261228000003 passam com esta migracao por cima"
else echo "ERROR:  FALHOU contraste 4: $N de $(grep -c '^-- CASO ' $OLD) casos da 20261228000003"; fi
}
SAIDA=$( (cd $S && $P -d $D -f 10_casos.sql 2>&1; contrastes) \
  | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^# CONTRASTE " $S/run.sh) ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
for x in $C1 $C2 $C3 $RG; do $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; done
[ "$OKS" = "$ESPERADO" ] || exit 1
