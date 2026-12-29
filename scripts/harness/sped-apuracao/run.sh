#!/bin/bash
# HARNESS da migracao 20261230000100 (a apuracao, o 1010 e as notas de saida do SPED). NAO TOCA PRODUCAO.
# Base: a do harness da 20261229000100 (../sped-efd/00_base.sql) mais tenants.cnpj_cpf; a pilha da main ate a 20261229000100 aplicada.
#   D  = base + pilha + esta migracao DUAS vezes -> os casos (10_casos.sql);
#   contraste 1: sem a 20261229000100 (sem a sped_configuracao) -> a guarda aborta nomeando-a, e nada muda;
#   contraste 2: a sped_nota_saida ja existe com outra forma -> a guarda aborta, e nada muda (so a de antes existe);
#   contraste 3: o REVOKE so de PUBLIC -> a verificacao 4 aborta (authenticated tem tudo pelo privilegio padrao), e nada muda;
#   contraste 4: sem o gatilho que confere o CNPJ (a linha do CREATE TRIGGER tirada) -> a verificacao 11 aborta, e nada muda;
#   contraste 5 (regressao): os casos do harness da 20261229000100 (sped-efd) passam com esta por cima.
# Uso: run.sh [arquivo da migracao]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261230000100_apuracao_e_saidas_do_sped.sql}
M=$R/supabase/migrations
PILHA="$M/20261224000001_previsao_de_entrega_e_pcp.sql $M/20261224000002_parcelamento_e_pedidos_de_compra.sql $M/20261228000001_estoque_por_lotes.sql"
SPED=$M/20261229000100_fechamento_do_mes_e_sped.sql
H=/tmp/harness-pg-sped-apuracao; export PGHOST=$H PGPORT=54362
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54362 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_apuracao}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3; C4=${D}_c4; R5=${D}_r5
for x in $D $C1 $C2 $C3 $C4 $R5; do
  $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; $P -d postgres -c "create database $x encoding 'UTF8' template template0" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
  OUT=$(cd $S && $P -d $x -v ON_ERROR_STOP=1 -f 00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  LST="$PILHA"; [ $x != $C1 ] && LST="$PILHA $SPED"
  for m in $LST; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$m" 2>&1) || { echo "BASE FALHOU: $(basename $m) em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; done
done
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done
OUT=$($P -d $R5 -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao em $R5"; echo "$OUT" | grep ERROR | head -2; exit 2; }

intacto() { $P -d $1 -At -c "select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('sped_nota_saida', 'sped_declaracao_sem_saidas')"
  }
colunas() { $P -d $1 -At -c "select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'sped_configuracao' and column_name = 'ind_exp'"; }
espera() { # $1 banco, $2 frase, $3 nome, $4 o que 'intacto' deve dar, $5 arquivo (opcional)
  local SAI; SAI=$($P -d $1 -v ON_ERROR_STOP=1 -f "${5:-$MIG}" 2>&1)
  if echo "$SAI" | grep -qF "ERROR:  $2" && [ "$(intacto $1)" = "$4" ] && [ "$(colunas $1)" != "1" ]; then echo "NOTICE:  ok: $3"
  else echo "ERROR:  FALHOU $3: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $1)/$(colunas $1)"; fi
}
contrastes() {
# CONTRASTE 1: sem a 20261229000100
espera $C1 "guarda: falta(m) public.sped_configuracao, public.sped_geracao no banco $C1" "contraste 1 — sem a 20261229000100 a guarda aborta nomeando a sped_configuracao, e nada muda" 0
# CONTRASTE 2: a tabela das notas de saida com outra forma
$P -d $C2 -c "create table public.sped_nota_saida (id uuid primary key, tenant_id uuid, xml text)" >/dev/null 2>&1
espera $C2 "guarda: a sped_nota_saida ja existe com outra forma" "contraste 2 — a sped_nota_saida com outra forma aborta na guarda, e nada muda (so a de antes existe)" 1
# CONTRASTE 3: o REVOKE so de PUBLIC
local SO; SO=$(mktemp --suffix=.sql)
sed "s/EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);/EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', v_t);/" "$MIG" > "$SO"
if cmp -s "$MIG" "$SO"; then echo "ERROR:  FALHOU contraste 3: a linha do REVOKE nao foi achada"; else
espera $C3 "verificacao 4: a " "contraste 3 — o REVOKE so de PUBLIC aborta na verificacao 4 (o privilegio padrao), e nada muda" 0 "$SO"; fi
# CONTRASTE 4: sem o gatilho que confere o CNPJ e o mes
grep -v "^CREATE OR REPLACE TRIGGER sped_nota_saida_confere " "$MIG" > "$SO"
if cmp -s "$MIG" "$SO"; then echo "ERROR:  FALHOU contraste 4: a linha do gatilho nao foi achada"; else
espera $C4 "verificacao 11: os gatilhos das tabelas novas sao 2" "contraste 4 — sem o gatilho que confere o CNPJ da chave, a verificacao 11 aborta, e nada muda" 0 "$SO"; fi
rm -f "$SO"
# CONTRASTE 5: a regressao — os casos da 20261229000100 com esta por cima
local E5 N5 F5 SAI5
E5=$(grep -c '^-- CASO ' $R/scripts/harness/sped-efd/10_casos.sql)
SAI5=$(cd $R/scripts/harness/sped-efd && $P -d $R5 -f 10_casos.sql 2>&1)
N5=$(echo "$SAI5" | grep -c 'NOTICE:  ok: '); F5=$(echo "$SAI5" | grep -oE 'FALHOU caso [0-9]+: .*' | tr '\n' ';')
if [ "$N5" = "$E5" ] && [ -z "$F5" ]; then echo "NOTICE:  ok: contraste 5 — regressao: os $N5 casos da 20261229000100 passam com esta por cima"
else echo "ERROR:  FALHOU contraste 5: $N5 de $E5 ${F5}"; fi
}
SAIDA=$( (cd $S && $P -d $D -f 10_casos.sql 2>&1; contrastes) \
  | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^# CONTRASTE " $S/run.sh) ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
for x in $C1 $C2 $C3 $C4 $R5; do $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; done
[ "$OKS" = "$ESPERADO" ] || exit 1
