#!/bin/bash
# HARNESS da migração 20261224000002 (o parcelamento e os pedidos de compra). NÃO TOCA PRODUÇÃO.
# Base: a do PCP (../pcp/00_base.sql) + budget_installment_rows e duas vendas (00_base.sql), e a 20261224000001 aplicada (esta depende dela).
#   D  = base + 000001 + esta migração DUAS vezes -> os casos (10_casos.sql);
#   contraste 1: sem a 20261224000001 (sem a pcp_prazo_categoria) -> a guarda aborta nomeando-a, e nada muda;
#   contraste 2: budgets.parcelamento_com_entrada já existe como text -> a guarda aborta, e nada muda;
#   contraste 3: a tabela já existe com outra forma -> a guarda aborta, e nada muda (só a de antes existe);
#   contraste 4: o REVOKE só de PUBLIC -> a verificação 7 aborta (authenticated tem tudo pelo privilégio padrão), e nada muda;
#   contraste 5: pcp_prazo_categoria.dias_cotacao já existe como text -> a guarda aborta, e nada muda;
#   contraste 6: budgets.dias_instalacao já existe como text -> a guarda aborta, e nada muda;
#   contraste 7: a pcp_obra já existe com outra forma -> a guarda aborta, e nada muda (nem a pcp_pedido_de_compra nasce).
# Uso: run.sh [arquivo da migração]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261224000002_parcelamento_e_pedidos_de_compra.sql}
PCP=$R/supabase/migrations/20261224000001_previsao_de_entrega_e_pcp.sql
H=/tmp/harness-pg-pedidos-de-compra; export PGHOST=$H PGPORT=54344
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54344 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_pedidos}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3; C4=${D}_c4; C5=${D}_c5; C6=${D}_c6; C7=${D}_c7
for x in $D $C1 $C2 $C3 $C4 $C5 $C6 $C7; do
  $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; $P -d postgres -c "create database $x" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
  OUT=$($P -d $x -v ON_ERROR_STOP=1 -f $S/00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  if [ $x != $C1 ]; then OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$PCP" 2>&1) || { echo "BASE FALHOU: a 20261224000001 em $x"; exit 2; }; fi
done
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done

intacto() { $P -d $1 -At -c "select (select count(*) from information_schema.columns where table_name = 'budgets' and column_name = 'parcelamento_com_entrada' and data_type = 'boolean') + (case when to_regclass('public.pcp_pedido_de_compra') is null then 0 else 1 end)"; }
espera() { # $1 banco, $2 frase, $3 nome, $4 o que 'intacto' deve dar
  local SAI; SAI=$($P -d $1 -v ON_ERROR_STOP=1 -f "$MIG" 2>&1)
  if echo "$SAI" | grep -qF "ERROR:  $2" && [ "$(intacto $1)" = "$4" ]; then echo "NOTICE:  ok: $3"
  else echo "ERROR:  FALHOU $3: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $1)"; fi
}
contrastes() {
# CONTRASTE 1: sem a 20261224000001
espera $C1 "guarda: falta(m) public.pcp_prazo_categoria no banco $C1" "contraste 1 — sem a 20261224000001 a guarda aborta nomeando a pcp_prazo_categoria, e nada muda" 0
# CONTRASTE 2: a coluna com outro tipo
$P -d $C2 -c "alter table public.budgets add column parcelamento_com_entrada text" >/dev/null 2>&1
espera $C2 "guarda: budgets.parcelamento_com_entrada ja existe como text" "contraste 2 — a coluna como text aborta na guarda, e nada muda" 0
# CONTRASTE 3: a tabela com outra forma
$P -d $C3 -c "create table public.pcp_pedido_de_compra (id uuid primary key, tenant_id uuid, sale_id uuid, status text)" >/dev/null 2>&1
espera $C3 "guarda: a pcp_pedido_de_compra ja existe com outra forma" "contraste 3 — a tabela com outra forma aborta na guarda, e nada muda (so a de antes existe)" 1
# CONTRASTE 5: a coluna da cotação com outro tipo
$P -d $C5 -c "alter table public.pcp_prazo_categoria add column dias_cotacao text" >/dev/null 2>&1
espera $C5 "guarda: pcp_prazo_categoria.dias_cotacao ja existe como text" "contraste 5 — a cotacao como text aborta na guarda, e nada muda" 0
# CONTRASTE 6: a coluna da instalação com outro tipo
$P -d $C6 -c "alter table public.budgets add column dias_instalacao text" >/dev/null 2>&1
espera $C6 "guarda: budgets.dias_instalacao ja existe como text" "contraste 6 — a instalacao como text aborta na guarda, e nada muda" 0
# CONTRASTE 7: a pcp_obra com outra forma
$P -d $C7 -c "create table public.pcp_obra (id uuid primary key, sale_id uuid, fim_producao date)" >/dev/null 2>&1
espera $C7 "guarda: a pcp_obra ja existe com outra forma" "contraste 7 — a pcp_obra com outra forma aborta na guarda, e nada muda" 0
# CONTRASTE 4: o REVOKE só de PUBLIC (sem o bloco $verifica$ não há frase a esperar: quem pega é o caso 5a)
if ! grep -q '^DO \$verifica\$' "$MIG"; then echo "NOTICE:  ok: contraste 4 — sem o bloco \$verifica\$, nao se aplica (o caso 5a confere o privilegio)"; return; fi
local SO; SO=$(mktemp --suffix=.sql)
sed 's/^REVOKE ALL ON public.pcp_pedido_de_compra FROM PUBLIC, anon, authenticated;$/REVOKE ALL ON public.pcp_pedido_de_compra FROM PUBLIC;/' "$MIG" > "$SO"
if cmp -s "$MIG" "$SO"; then echo "ERROR:  FALHOU contraste 4: a linha do REVOKE nao foi achada"; return; fi
local SAI; SAI=$($P -d $C4 -v ON_ERROR_STOP=1 -f "$SO" 2>&1)
if echo "$SAI" | grep -qF "ERROR:  verificacao 7: a pcp_pedido_de_compra esta aberta a authenticated" && [ "$(intacto $C4)" = "0" ]; then
  echo "NOTICE:  ok: contraste 4 — o REVOKE so de PUBLIC aborta na verificacao 7 (o privilegio padrao), e nada muda"
else echo "ERROR:  FALHOU contraste 4: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $C4)"; fi
rm -f "$SO"
}
SAIDA=$( (cd $S && $P -d $D -f 10_casos.sql 2>&1; contrastes) \
  | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
# os casos 5, 6 e 12 tem 3, 2 e 2 linhas de ok (5a, 5b, 5c; 6a, 6b; 12a, 12b): +4
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + 4 + $(grep -c "^# CONTRASTE " $S/run.sh) ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
for x in $C1 $C2 $C3 $C4 $C5 $C6 $C7; do $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; done
[ "$OKS" = "$ESPERADO" ] || exit 1
