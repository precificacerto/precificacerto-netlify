#!/bin/bash
# HARNESS da migracao 20261231000500 (os itens reprecificados e a nota por cliente e familia; dono do produto, 30/12/2026). NAO TOCA PRODUCAO.
# Base: a do harness da 20261231000300 (../emissao-nfe/00_base.sql) + customers e sale_items na forma lida; a pilha da main ate a 20261231000200,
# a 20261231000300 (o rascunho) e esta migracao por cima.
#   D  = base + pilha + 000300 + esta migracao DUAS vezes -> os casos (10_casos.sql);
#   contraste 1: sem a 20261231000300 (sem a fiscal_nfe_rascunho) -> a guarda aborta nomeando-a, e nada e criado;
#   contraste 2: a sale_item_reprecificado ja existente com outra forma -> a guarda aborta, e nada muda;
#   contraste 3: o REVOKE da tabela nova sem o authenticated -> a verificacao 5 aborta (a tabela ficaria aberta), e nada e criado;
#   contraste 4: o GRANT com UPDATE na tabela nova (o fato historico mudaria) -> a verificacao 6 aborta, e nada e criado;
#   contraste 5: sem o gatilho do cliente -> a verificacao 11 aborta, e nada e criado;
#   contraste 6: o gatilho do cliente sem a conferencia do cliente da venda -> o caso 7 falha (a nota juntaria pedidos de outro cliente);
#   contraste 7 (regressao): os casos do harness da 20261231000300 (emissao-nfe) passam com esta por cima.
# Uso: run.sh [arquivo da migracao]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261231000500_itens_reprecificados_e_nota_por_cliente.sql}
M=$R/supabase/migrations
PILHA="$M/20261224000001_previsao_de_entrega_e_pcp.sql $M/20261224000002_parcelamento_e_pedidos_de_compra.sql $M/20261228000001_estoque_por_lotes.sql $M/20261229000100_fechamento_do_mes_e_sped.sql $M/20261230000100_apuracao_e_saidas_do_sped.sql $M/20261231000100_saidas_no_estoque.sql $M/20261231000200_nota_de_saida_nao_move_o_estoque.sql"
M300=$M/20261231000300_rascunho_da_nfe_de_saida.sql
H=/tmp/harness-pg-emissao-cliente; export PGHOST=$H PGPORT=54372
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54372 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_cliente}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3; C4=${D}_c4; C5=${D}_c5; C6=${D}_c6; R7=${D}_r7
cria() { $P -d postgres -c "drop database if exists $1" >/dev/null 2>&1; $P -d postgres -c "create database $1 encoding 'UTF8' template template0" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }; }
aplica() { # $1 banco, $2 diretorio da base, o resto: as migracoes
  local x=$1 b=$2 OUT; shift 2
  OUT=$(cd $b && $P -d $x -v ON_ERROR_STOP=1 -f 00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  for m in "$@"; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$m" 2>&1) || { echo "BASE FALHOU: $(basename $m) em $x"; echo "$OUT" | grep -E "ERROR|CONTEXT" | head -3; exit 2; }; done
}
for x in $D $C2 $C3 $C4 $C5 $C6 $R7; do cria $x; aplica $x $S $PILHA $M300; done
cria $C1; aplica $C1 $S $PILHA
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done
OUT=$($P -d $R7 -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao em $R7"; echo "$OUT" | grep ERROR | head -2; exit 2; }

nada() { $P -d $1 -At -c "select (to_regclass('public.sale_item_reprecificado') is null)::text || '/' || (select count(*) from information_schema.columns where table_name = 'fiscal_nfe_rascunho' and column_name in ('origem','vendas','customer_id'))"; }
espera() { # $1 banco, $2 frase, $3 nome, $4 arquivo (opcional), $5 estado esperado depois (opcional; padrao: nada criado)
  local SAI; SAI=$($P -d $1 -v ON_ERROR_STOP=1 -f "${4:-$MIG}" 2>&1)
  if echo "$SAI" | grep -qF "ERROR:  $2" && [ "$(nada $1)" = "${5:-true/0}" ]; then echo "NOTICE:  ok: $3"
  else echo "ERROR:  FALHOU $3: saida=$(echo "$SAI" | grep ERROR | head -1) estado=$(nada $1)"; fi
}
corta() { # $1 entrada, $2 saida, $3 python: o recorte; aborta o contraste se nada mudou
  python3 -I - "$1" "$2" "$3" <<'PY'
import sys
s = open(sys.argv[1], encoding='utf-8').read(); exec(sys.argv[3])
open(sys.argv[2], 'w', encoding='utf-8').write(s)
PY
  ! cmp -s "$1" "$2"
}
contrastes() {
local SO; SO=$(mktemp --suffix=.sql)
# CONTRASTE 1: sem a 20261231000300
espera $C1 "guarda: falta(m) public.fiscal_nfe_rascunho no banco $C1" "contraste 1 — sem a 20261231000300 a guarda aborta nomeando a fiscal_nfe_rascunho, e nada e criado" "" "true/0"
# CONTRASTE 2: a sale_item_reprecificado ja existente com outra forma
$P -d $C2 -c "create table public.sale_item_reprecificado (id uuid primary key, tenant_id uuid)" >/dev/null
espera $C2 "guarda: a sale_item_reprecificado ja existe com outra forma" "contraste 2 — a sale_item_reprecificado com outra forma aborta na guarda, e nada muda" "" "false/0"
# CONTRASTE 3: o REVOKE sem o authenticated
if corta "$MIG" "$SO" "a = 'REVOKE ALL ON public.sale_item_reprecificado FROM PUBLIC, anon, authenticated;'; assert s.count(a) == 1; s = s.replace(a, a.replace(', authenticated', ''))"; then
espera $C3 "verificacao 5: as tabelas estao abertas a authenticated" "contraste 3 — o REVOKE sem o authenticated aborta na verificacao 5, e nada e criado" "$SO"
else echo "ERROR:  FALHOU contraste 3: o REVOKE nao foi achado"; fi
# CONTRASTE 4: o GRANT com UPDATE (o fato historico mudaria)
if corta "$MIG" "$SO" "a = 'GRANT SELECT, INSERT ON public.sale_item_reprecificado TO service_role;'; assert s.count(a) == 1; s = s.replace(a, 'GRANT SELECT, INSERT, UPDATE ON public.sale_item_reprecificado TO service_role;')"; then
espera $C4 "verificacao 6: o service_role tem INSERT, SELECT, UPDATE na sale_item_reprecificado" "contraste 4 — o GRANT com UPDATE aborta na verificacao 6 (o fato historico mudaria), e nada e criado" "$SO"
else echo "ERROR:  FALHOU contraste 4: o GRANT nao foi achado"; fi
# CONTRASTE 5: sem o gatilho do cliente
if corta "$MIG" "$SO" "i = s.index('CREATE OR REPLACE TRIGGER fiscal_nfe_rascunho_confere_cliente'); f = s.index(';', i) + 1; s = s[:i] + s[f:]"; then
espera $C5 "verificacao 11: os gatilhos nao estao todos ligados" "contraste 5 — sem o gatilho do cliente, a verificacao 11 aborta, e nada e criado" "$SO"
else echo "ERROR:  FALHOU contraste 5: o gatilho nao foi achado"; fi
# CONTRASTE 6: o gatilho sem a conferencia do cliente da venda -> o caso 7 falha
if corta "$MIG" "$SO" "a = ' AND s.customer_id IS NOT DISTINCT FROM NEW.customer_id'; assert s.count(a) == 1; s = s.replace(a, '')"; then
  $P -d $C6 -v ON_ERROR_STOP=1 -f "$SO" >/dev/null 2>&1
  local SAI6; SAI6=$(cd $S && $P -d $C6 -f 10_casos.sql 2>&1 | grep -E 'caso 7')
  if echo "$SAI6" | grep -q 'FALHOU caso 7'; then echo "NOTICE:  ok: contraste 6 — sem a conferencia do cliente da venda, o caso 7 falha (a nota juntaria o pedido de outro cliente)"
  else echo "ERROR:  FALHOU contraste 6: o caso 7 passou sem a conferencia: $SAI6"; fi
else echo "ERROR:  FALHOU contraste 6: a conferencia nao foi achada"; fi
rm -f "$SO"
# CONTRASTE 7: a regressao da 20261231000300
local E N F SAI
E=$(grep -c '^-- CASO ' $R/scripts/harness/emissao-nfe/10_casos.sql)
SAI=$(cd $R/scripts/harness/emissao-nfe && $P -d $R7 -f 10_casos.sql 2>&1)
N=$(echo "$SAI" | grep -c 'NOTICE:  ok: '); F=$(echo "$SAI" | grep -oE '(FALHOU|ERROR:).*' | head -3 | tr '\n' ';')
if [ "$N" = "$E" ] && [ -z "$F" ]; then echo "NOTICE:  ok: contraste 7 — regressao: os $N casos da 20261231000300 (emissao-nfe) passam com esta por cima"
else echo "ERROR:  FALHOU contraste 7: $N de $E ${F}"; fi
}
SAIDA=$( (cd $S && $P -d $D -f 10_casos.sql 2>&1; contrastes) \
  | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^# CONTRASTE" $S/run.sh) ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
for x in $C1 $C2 $C3 $C4 $C5 $C6 $R7; do $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; done
[ "$OKS" = "$ESPERADO" ] || exit 1
