#!/bin/bash
# HARNESS da migração 20261229000100 (o fechamento do mês e o SPED). NÃO TOCA PRODUÇÃO.
# Base: a do estoque por lotes (../estoque-por-lotes/00_base.sql, que reusa a do PCP) + um usuário comum; a 20261224000001, a 20261224000002 e a
# 20261228000001 aplicadas (esta depende da estoque_item e da estoque_movimento).
#   D  = base + as três + esta migração DUAS vezes -> os casos (10_casos.sql);
#   contraste 1: sem a 20261228000001 (sem o estoque) -> a guarda aborta nomeando a estoque_item, e nada muda;
#   contraste 2: a estoque_fechamento já existe com outra forma -> a guarda aborta, e nada muda (só a de antes existe);
#   contraste 3: o REVOKE só de PUBLIC -> a verificação 4 aborta (authenticated tem tudo pelo privilégio padrão), e nada muda;
#   contraste 4 (regressão): ESTA por cima da base do estoque (os casos da 20261228000001) e por cima da pilha inteira da main (base do
#   juros-por-atraso + as sete migrações até a 20261229000002, a guarda do XML: os casos dela); todos passam (sem fechamento, o gatilho não muda nada).
# Uso: run.sh [arquivo da migração]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261229000100_fechamento_do_mes_e_sped.sql}
PCP=$R/supabase/migrations/20261224000001_previsao_de_entrega_e_pcp.sql
PED=$R/supabase/migrations/20261224000002_parcelamento_e_pedidos_de_compra.sql
EST=$R/supabase/migrations/20261228000001_estoque_por_lotes.sql
H=/tmp/harness-pg-sped-efd; export PGHOST=$H PGPORT=54361
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54361 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_sped}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3; R4=${D}_r4; R5=${D}_r5
M=$R/supabase/migrations
PILHA="$PCP $PED $EST $M/20261228000002_contas_a_pagar_da_nota.sql $M/20261228000003_creditos_das_despesas.sql $M/20261229000001_juros_por_atraso.sql $M/20261229000002_guarda_do_xml.sql"
for x in $D $C1 $C2 $C3; do
  $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; $P -d postgres -c "create database $x" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
  OUT=$($P -d $x -v ON_ERROR_STOP=1 -f $S/00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  for M in "$PCP" "$PED"; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$M" 2>&1) || { echo "BASE FALHOU: $(basename $M) em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; done
  if [ $x != $C1 ]; then OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$EST" 2>&1) || { echo "BASE FALHOU: a 20261228000001 em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; fi
done
for x in $R4 $R5; do
  $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; $P -d postgres -c "create database $x encoding 'UTF8' template template0" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
  # R4: a base e as migracoes do harness do estoque (os casos dele conferem os privilegios da forma de 20261228000001); R5: a pilha da main
  if [ $x = $R4 ]; then BH=estoque-por-lotes; LST="$PCP $PED $EST"; else BH=juros-por-atraso; LST="$PILHA"; fi
  OUT=$(cd $R/scripts/harness/$BH && $P -d $x -v ON_ERROR_STOP=1 -f 00_base.sql 2>&1) || { echo "BASE FALHOU (pilha) em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  for m in $LST "$MIG"; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$m" 2>&1) || { echo "BASE FALHOU (pilha): $(basename $m) em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; done
done
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done

intacto() { $P -d $1 -At -c "select count(*) from information_schema.tables where table_schema = 'public' and (table_name like 'sped\_%' or table_name like 'estoque\_fechamento%' or table_name = 'estoque_item_fiscal')"; }
espera() { # $1 banco, $2 frase, $3 nome, $4 o que 'intacto' deve dar, $5 arquivo (opcional)
  local SAI; SAI=$($P -d $1 -v ON_ERROR_STOP=1 -f "${5:-$MIG}" 2>&1)
  if echo "$SAI" | grep -qF "ERROR:  $2" && [ "$(intacto $1)" = "$4" ]; then echo "NOTICE:  ok: $3"
  else echo "ERROR:  FALHOU $3: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $1)"; fi
}
contrastes() {
# CONTRASTE 1: sem a 20261228000001
espera $C1 "guarda: falta(m) public.estoque_item, public.estoque_movimento no banco $C1" "contraste 1 — sem a 20261228000001 a guarda aborta nomeando a estoque_item, e nada muda" 0
# CONTRASTE 2: a tabela do fechamento com outra forma
$P -d $C2 -c "create table public.estoque_fechamento (id uuid primary key, tenant_id uuid, mes date)" >/dev/null 2>&1
espera $C2 "guarda: a estoque_fechamento ja existe com outra forma" "contraste 2 — a estoque_fechamento com outra forma aborta na guarda, e nada muda (so a de antes existe)" 1
# CONTRASTE 3: o REVOKE só de PUBLIC
local SO; SO=$(mktemp --suffix=.sql)
sed "s/EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);/EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', v_t);/" "$MIG" > "$SO"
if cmp -s "$MIG" "$SO"; then echo "ERROR:  FALHOU contraste 3: a linha do REVOKE nao foi achada"; rm -f "$SO"; return; fi
espera $C3 "verificacao 4: a " "contraste 3 — o REVOKE so de PUBLIC aborta na verificacao 4 (o privilegio padrao), e nada muda" 0 "$SO"
rm -f "$SO"
# CONTRASTE 4: a regressão na pilha inteira
local N1 N2 E1 E2
E1=$(grep -c '^-- CASO ' $R/scripts/harness/estoque-por-lotes/10_casos.sql); E2=$(grep -c '^-- CASO ' $R/scripts/harness/guarda-do-xml/10_casos.sql)
# o caso 15 do estoque conta TODAS as funcoes public.estoque_% (5 na 20261228000001); esta acrescenta tres (estoque_fechar_mes,
# estoque_reabrir_mes, estoque_recusar_mes_fechado), e o caso passa a dar "4 recusas" so por essa contagem. O que ele prova (nenhuma funcao
# executavel por authenticated/anon) esta no caso 22 daqui para as tres novas. Entao: 18 de 19, e a UNICA falha e essa, com essa frase.
local SAI1; SAI1=$(cd $R/scripts/harness/estoque-por-lotes && $P -d $R4 -f 10_casos.sql 2>&1)
N1=$(echo "$SAI1" | grep -c 'NOTICE:  ok: '); local F1; F1=$(echo "$SAI1" | grep -oE 'FALHOU caso [0-9]+: .*' | tr '\n' ';')
N2=$(cd $R/scripts/harness/guarda-do-xml && $P -d $R5 -f 10_casos.sql 2>&1 | grep -c 'NOTICE:  ok: ')
if [ "$N1" = "$((E1 - 1))" ] && [ "$F1" = "FALHOU caso 15: 4 recusas;" ] && [ "$N2" = "$E2" ]; then N1="$N1 (o caso 15 so pela contagem das funcoes estoque_%)"; echo "NOTICE:  ok: contraste 4 — regressao na pilha da main: $N1 casos da 20261228000001 e $N2 da 20261229000002 passam com esta por cima"
else echo "ERROR:  FALHOU contraste 4: $N1 de $E1 (estoque) e $N2 de $E2 (guarda do XML)"; fi
}
SAIDA=$( (cd $S && $P -d $D -f 10_casos.sql 2>&1; contrastes) \
  | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^# CONTRASTE " $S/run.sh) ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
for x in $C1 $C2 $C3 $R4 $R5; do $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; done
[ "$OKS" = "$ESPERADO" ] || exit 1
