#!/bin/bash
# HARNESS da migracao 20261231000200 (a nota de saida nao move o estoque; dono do produto, 31/12/2026). NAO TOCA PRODUCAO.
# Base: a do harness da 20261230000100 (../sped-apuracao/00_base.sql); a pilha da main ate a 20261231000100 aplicada.
#   D  = base + pilha + esta migracao DUAS vezes -> os casos (10_casos.sql);
#   contraste 1: sem a 20261231000100 (sem as tabelas da saida) -> a guarda aborta nomeando-as, e nada muda;
#   contraste 2: a estoque_fechar_mes com outro corpo -> a guarda aborta com o md5, e nada muda;
#   contraste 3: uma linha gravada na estoque_saida_vinculo antes -> a guarda aborta nomeando a tabela e a contagem, e nada muda;
#   contraste 4: sem o gatilho da recusa na estoque_saida (as linhas do CREATE TRIGGER tiradas) -> a verificacao 1 aborta, e nada muda;
#   contraste 5: o REVOKE das funcoes sem o service_role -> a verificacao 3 aborta, e nada muda;
#   contraste 6: sem a volta da estoque_fechar_mes (o bloco da funcao tirado) -> a verificacao 4 aborta, e nada muda;
#   contraste 7: a funcao do gatilho com outra frase -> a verificacao 6 (a recusa exercitada) aborta, e nada muda;
#   contraste 8 (regressao): os casos do harness da 20261230000100 (sped-apuracao) passam com esta por cima;
#   contraste 9 (regressao): os casos do harness da 20261229000100 (sped-efd) passam com esta por cima;
#   contraste 10 (regressao): os casos do harness da 20261228000001 (estoque-por-lotes) passam com esta por cima.
# Uso: run.sh [arquivo da migracao]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261231000200_nota_de_saida_nao_move_o_estoque.sql}
M=$R/supabase/migrations
PILHA="$M/20261224000001_previsao_de_entrega_e_pcp.sql $M/20261224000002_parcelamento_e_pedidos_de_compra.sql $M/20261228000001_estoque_por_lotes.sql"
SPED=$M/20261229000100_fechamento_do_mes_e_sped.sql
APUR=$M/20261230000100_apuracao_e_saidas_do_sped.sql
SAID=$M/20261231000100_saidas_no_estoque.sql
H=/tmp/harness-pg-nota-nao-baixa-estoque; export PGHOST=$H PGPORT=54364
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54364 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_nota}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3; C4=${D}_c4; C5=${D}_c5; C6=${D}_c6; C7=${D}_c7; R8=${D}_r8; R9=${D}_r9; R10=${D}_r10
cria() { $P -d postgres -c "drop database if exists $1" >/dev/null 2>&1; $P -d postgres -c "create database $1 encoding 'UTF8' template template0" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }; }
aplica() { # $1 banco, $2 diretorio da base, o resto: as migracoes
  local x=$1 b=$2 OUT; shift 2
  OUT=$(cd $b && $P -d $x -v ON_ERROR_STOP=1 -f 00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  for m in "$@"; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$m" 2>&1) || { echo "BASE FALHOU: $(basename $m) em $x"; echo "$OUT" | grep -E "ERROR|CONTEXT" | head -3; exit 2; }; done
}
for x in $D $C1 $C2 $C3 $C4 $C5 $C6 $C7 $R8 $R9; do
  cria $x
  if [ $x = $C1 ]; then aplica $x $S $PILHA $SPED $APUR; else aplica $x $S $PILHA $SPED $APUR $SAID; fi
done
cria $R10; aplica $R10 $R/scripts/harness/estoque-por-lotes $PILHA $SPED $APUR $SAID "$MIG"
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done
for x in $R8 $R9; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; done

intacto() { $P -d $1 -At -c "select count(*) from pg_proc where proname = 'estoque_saida_recusar_gravacao'"; }
corpo() { $P -d $1 -At -c "select md5(prosrc) from pg_proc where proname = 'estoque_fechar_mes'"; }
espera() { # $1 banco, $2 frase, $3 nome, $4 arquivo (opcional): a migracao aborta com a frase, a funcao da recusa nao existe e o corpo do fechamento e o de antes
  local SAI ANTES; ANTES=$(corpo $1); SAI=$($P -d $1 -v ON_ERROR_STOP=1 -f "${4:-$MIG}" 2>&1)
  if echo "$SAI" | grep -qF "ERROR:  $2" && [ "$(intacto $1)" = "0" ] && [ "$(corpo $1)" = "$ANTES" ]; then echo "NOTICE:  ok: $3"
  else echo "ERROR:  FALHOU $3: saida=$(echo "$SAI" | grep ERROR | head -1) resto=$(intacto $1)/$(corpo $1)"; fi
}
regressao() { # $1 numero, $2 banco, $3 harness, $4 nome
  local E N F SAI
  E=$(grep -c '^-- CASO ' $R/scripts/harness/$3/10_casos.sql)
  SAI=$(cd $R/scripts/harness/$3 && $P -d $2 -f 10_casos.sql 2>&1)
  N=$(echo "$SAI" | grep -c 'NOTICE:  ok: '); F=$(echo "$SAI" | grep -oE '(FALHOU|ERROR:).*' | head -3 | tr '\n' ';')
  if [ "$N" = "$E" ] && [ -z "$F" ]; then echo "NOTICE:  ok: contraste $1 — regressao: os $N casos de $4 passam com esta por cima"
  else echo "ERROR:  FALHOU contraste $1: $N de $E ${F}"; fi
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
# CONTRASTE 1: sem a 20261231000100
espera $C1 "guarda: falta(m) public.estoque_saida, public.estoque_saida_vinculo, public.estoque_saida_estorno no banco $C1" "contraste 1 — sem a 20261231000100 a guarda aborta nomeando as tres tabelas, e nada muda"
# CONTRASTE 2: a estoque_fechar_mes com outro corpo
$P -d $C2 -c "create or replace function public.estoque_fechar_mes(p_tenant uuid, p_por uuid, p_competencia date, p_movimentos integer, p_saldos jsonb) returns jsonb language plpgsql as \$f\$ begin return '{}'::jsonb; end \$f\$" >/dev/null 2>&1
espera $C2 "guarda: a estoque_fechar_mes tem um corpo que esta migracao nao conhece" "contraste 2 — a estoque_fechar_mes com outro corpo aborta na guarda, e nada muda"
# CONTRASTE 3: uma linha gravada pela baixa da nota antes
$P -d $C3 -c "set role service_role; select public.estoque_classificar_saida('20e08592-f957-4e72-b7eb-251387e34eb9', null, 'FRETE', 'SEM_ESTOQUE', null, 'frete')" >/dev/null 2>&1
espera $C3 "guarda: ha linhas gravadas pela baixa da nota (estoque_saida_vinculo 1)" "contraste 3 — com uma linha gravada pela baixa da nota, a guarda aborta nomeando-a, e nada muda"
# CONTRASTE 4: sem o gatilho da recusa na estoque_saida
if corta "$MIG" "$SO" "i = s.index('CREATE OR REPLACE TRIGGER estoque_saida_bloqueada '); f = s.index(';', i) + 1; s = s[:i] + s[f:]"; then
espera $C4 "verificacao 1: os gatilhos da recusa sao 2" "contraste 4 — sem o gatilho da recusa na estoque_saida, a verificacao 1 aborta, e nada muda" "$SO"
else echo "ERROR:  FALHOU contraste 4: o gatilho nao foi achado"; fi
# CONTRASTE 5: o REVOKE das funcoes sem o service_role
if corta "$MIG" "$SO" "a = \"EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', v_f);\"; assert s.count(a) == 1; s = s.replace(a, a.replace(', service_role', ''))"; then
espera $C5 "verificacao 3: a public.estoque_classificar_saida" "contraste 5 — o REVOKE sem o service_role aborta na verificacao 3, e nada muda" "$SO"
else echo "ERROR:  FALHOU contraste 5: a linha do REVOKE nao foi achada"; fi
# CONTRASTE 6: sem a volta da estoque_fechar_mes
if corta "$MIG" "$SO" "i = s.index('CREATE OR REPLACE FUNCTION public.estoque_fechar_mes'); f = s.index('\$fn\$;', s.index('AS \$fn\$', i) + 7) + 5; s = s[:i] + s[f:]"; then
espera $C6 "verificacao 4: o corpo da estoque_fechar_mes nao e o da 20261229000100" "contraste 6 — sem a volta do fechamento, a verificacao 4 aborta (as saidas continuariam no K200), e nada muda" "$SO"
else echo "ERROR:  FALHOU contraste 6: o bloco da funcao nao foi achado"; fi
# CONTRASTE 7: a funcao do gatilho com outra frase
if corta "$MIG" "$SO" "a = \"RAISE EXCEPTION 'a nota de saída não move o estoque (decisão do dono, 31/12/2026)'\"; assert s.count(a) == 1; s = s.replace(a, \"RAISE EXCEPTION 'recusado'\")"; then
espera $C7 "verificacao 6: a estoque_saida nao recusou a gravacao com a frase da decisao" "contraste 7 — com outra frase no gatilho, a recusa exercitada (verificacao 6) aborta, e nada muda" "$SO"
else echo "ERROR:  FALHOU contraste 7: a frase nao foi achada"; fi
rm -f "$SO"
# CONTRASTE 8: a regressao da apuracao
regressao 8 $R8 sped-apuracao "a 20261230000100 (sped-apuracao)"
# CONTRASTE 9: a regressao do SPED
regressao 9 $R9 sped-efd "a 20261229000100 (sped-efd)"
# CONTRASTE 10: a regressao do estoque
regressao 10 $R10 estoque-por-lotes "a 20261228000001 (estoque-por-lotes)"
}
SAIDA=$( (cd $S && $P -d $D -f 10_casos.sql 2>&1; contrastes) \
  | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^# CONTRASTE" $S/run.sh) ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
for x in $C1 $C2 $C3 $C4 $C5 $C6 $C7 $R8 $R9 $R10; do $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; done
[ "$OKS" = "$ESPERADO" ] || exit 1
