#!/bin/bash
# HARNESS da migração 20261229000002 (a guarda do XML e os totais destacados). NÃO TOCA PRODUÇÃO.
# Base: ../juros-por-atraso/00_base.sql + as migrações 20261224000001, 20261224000002, 20261228000001, 20261228000002, 20261228000003 e 20261229000001.
#   D  = base + as seis + esta migração DUAS vezes -> os casos (10_casos.sql), num banco UTF8 (como produção);
#   contraste 1: sem a 20261228000003 (sem o documento_fiscal) -> a guarda aborta nomeando-a, e nada muda;
#   contraste 2: a estoque_registrar_nota_com_financeiro com outro corpo -> a guarda aborta pelo md5, e nada muda;
#   contraste 3: o REVOKE do anexar só de PUBLIC -> a verificação 10 aborta (authenticated tem EXECUTE pelo privilégio padrão), e nada muda;
#   contraste 4 (regressão): os casos da 20261228000002, da 20261228000003 e da 20261229000001 rodam de novo com ESTA migração por cima.
# Uso: run.sh [arquivo da migração]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261229000002_guarda_do_xml.sql}
M=$R/supabase/migrations
BASE_MIGS="$M/20261224000001_previsao_de_entrega_e_pcp.sql $M/20261224000002_parcelamento_e_pedidos_de_compra.sql $M/20261228000001_estoque_por_lotes.sql"
LIV=$M/20261228000002_contas_a_pagar_da_nota.sql; CRE=$M/20261228000003_creditos_das_despesas.sql; JUR=$M/20261229000001_juros_por_atraso.sql
H=/tmp/harness-pg-guarda-do-xml; export PGHOST=$H PGPORT=54358
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -E UTF8 --locale=C.UTF-8 -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54358 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_guarda_do_xml}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3; R2=${D}_r2; R3=${D}_r3; R4=${D}_r4
for x in $D $C1 $C2 $C3 $R2 $R3 $R4; do
  $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; $P -d postgres -c "create database $x encoding 'UTF8' template template0" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
  OUT=$(cd $R/scripts/harness/juros-por-atraso && $P -d $x -v ON_ERROR_STOP=1 -f 00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  LISTA="$BASE_MIGS $LIV"; [ $x != $C1 ] && LISTA="$LISTA $CRE $JUR"
  for m in $LISTA; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$m" 2>&1) || { echo "BASE FALHOU: $(basename $m) em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; done
done
for x in $R2 $R3 $R4; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao na regressao ($x)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }; done
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done

intacto() { $P -d $1 -At -c "select (to_regclass('public.nota_fiscal_xml') is not null)::int + (select count(*) from pg_proc where proname in ('estoque_anexar_xml', 'credito_registrar_documento_com_xml')) + (select count(*) from information_schema.columns where table_name = 'estoque_nota_financeiro' and column_name = 'ipi_destacado')"; }
espera() { # $1 banco, $2 frase, $3 nome, $4 o que 'intacto' deve dar, $5 arquivo (opcional)
  local SAI; SAI=$($P -d $1 -v ON_ERROR_STOP=1 -f "${5:-$MIG}" 2>&1)
  if echo "$SAI" | grep -qF "ERROR:  $2" && [ "$(intacto $1)" = "$4" ]; then echo "NOTICE:  ok: $3"
  else echo "ERROR:  FALHOU $3: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $1)"; fi
}
regressao() { # $1 banco, $2 diretório do harness antigo, $3 a migração que ele prova
  local OLD=$R/scripts/harness/$2/10_casos.sql; local N; N=$(cd $(dirname $OLD) && $P -d $1 -f $OLD 2>&1 | grep -c 'NOTICE:  ok: ')
  if [ "$N" = "$(grep -c '^-- CASO ' $OLD)" ]; then echo "NOTICE:  ok: contraste 4 — regressao: os $N casos da $3 passam com esta migracao por cima"
  else echo "ERROR:  FALHOU contraste 4: $N de $(grep -c '^-- CASO ' $OLD) casos da $3"; fi
}
contrastes() {
# CONTRASTE 1: sem o documento_fiscal (a 20261228000003)
espera $C1 "guarda: falta(m) public.documento_fiscal, public.despesa_documento" "contraste 1 — sem a 20261228000003 a guarda aborta nomeando o que falta, e nada muda" 0
# CONTRASTE 2: a função do aceite com outro corpo
$P -d $C2 -c "create or replace function public.estoque_registrar_nota_com_financeiro(p_tenant uuid, p_por uuid, p_nota jsonb, p_financeiro jsonb) returns jsonb language plpgsql as \$f\$ begin return '{}'::jsonb; end \$f\$" >/dev/null
espera $C2 "guarda: o corpo da estoque_registrar_nota_com_financeiro (md5" "contraste 2 — o aceite com outro corpo aborta na guarda pelo md5, e nada muda" 0
# CONTRASTE 3: o REVOKE do anexar só de PUBLIC
local SO; SO=$(mktemp --suffix=.sql)
sed "s/ON FUNCTION public.estoque_anexar_xml(uuid, uuid, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;/ON FUNCTION public.estoque_anexar_xml(uuid, uuid, uuid, text, jsonb) FROM PUBLIC;/" "$MIG" > "$SO"
if cmp -s "$MIG" "$SO"; then echo "ERROR:  FALHOU contraste 3: a linha do REVOKE nao foi achada"; rm -f "$SO"; return; fi
espera $C3 "verificacao 10: o EXECUTE da public.estoque_anexar_xml" "contraste 3 — o REVOKE so de PUBLIC aborta na verificacao 10 (o privilegio padrao), e nada muda" 0 "$SO"
rm -f "$SO"
# CONTRASTE 4 (a regressão): os casos das três migrações anteriores, cada um num banco com esta por cima
regressao $R2 contas-a-pagar-da-nota 20261228000002
regressao $R3 creditos-das-despesas 20261228000003
regressao $R4 juros-por-atraso 20261229000001
}
SAIDA=$( (cd $S && $P -d $D -f 10_casos.sql 2>&1; contrastes) \
  | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^# CONTRASTE " $S/run.sh) + 2 ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
for x in $C1 $C2 $C3 $R2 $R3 $R4; do $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; done
[ "$OKS" = "$ESPERADO" ] || exit 1
