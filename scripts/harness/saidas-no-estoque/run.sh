#!/bin/bash
# SUPERADO (dono do produto, 31/12/2026): a nota de saida nao move o estoque. A 20261231000200 bloqueia as tabelas e as funcoes desta;
# este harness continua provando a 20261231000100 sozinha (aplicada e imutavel). O de agora e ../nota-nao-baixa-estoque/run.sh.
# HARNESS da migracao 20261231000100 (as saidas no estoque). NAO TOCA PRODUCAO.
# Base: a do harness da 20261230000100 (../sped-apuracao/00_base.sql); a pilha da main ate a 20261230000100 aplicada.
#   D  = base + pilha + esta migracao DUAS vezes -> os casos (10_casos.sql);
#   contraste 1: sem a 20261230000100 (sem a sped_nota_saida) -> a guarda aborta nomeando-a, e nada muda;
#   contraste 2: a estoque_fechar_mes com outro corpo -> a guarda aborta com o md5, e nada muda;
#   contraste 3: o REVOKE so de PUBLIC -> a verificacao 4 aborta (authenticated tem tudo pelo privilegio padrao), e nada muda;
#   contraste 4: sem o gatilho do mes fechado na estoque_saida (a linha do CREATE TRIGGER tirada) -> a verificacao 8 aborta, e nada muda;
#   contraste 5: a estoque_fechar_mes antiga (o bloco da funcao tirado) -> a verificacao 12 aborta, e nada muda;
#   contraste 6 (regressao): os casos do harness da 20261230000100 (sped-apuracao) passam com esta por cima;
#   contraste 7 (regressao): os casos do harness da 20261229000100 (sped-efd) passam com esta por cima;
#   contraste 8 (regressao): os casos do harness da 20261228000001 (estoque-por-lotes) passam com esta por cima.
# Uso: run.sh [arquivo da migracao]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261231000100_saidas_no_estoque.sql}
M=$R/supabase/migrations
PILHA="$M/20261224000001_previsao_de_entrega_e_pcp.sql $M/20261224000002_parcelamento_e_pedidos_de_compra.sql $M/20261228000001_estoque_por_lotes.sql"
SPED=$M/20261229000100_fechamento_do_mes_e_sped.sql
APUR=$M/20261230000100_apuracao_e_saidas_do_sped.sql
H=/tmp/harness-pg-saidas-no-estoque; export PGHOST=$H PGPORT=54363
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54363 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_saidas}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3; C4=${D}_c4; C5=${D}_c5; R6=${D}_r6; R7=${D}_r7; R8=${D}_r8
cria() { $P -d postgres -c "drop database if exists $1" >/dev/null 2>&1; $P -d postgres -c "create database $1 encoding 'UTF8' template template0" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }; }
aplica() { # $1 banco, $2 diretorio da base, o resto: as migracoes
  local x=$1 b=$2 OUT; shift 2
  OUT=$(cd $b && $P -d $x -v ON_ERROR_STOP=1 -f 00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  for m in "$@"; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$m" 2>&1) || { echo "BASE FALHOU: $(basename $m) em $x"; echo "$OUT" | grep -E "ERROR|CONTEXT" | head -3; exit 2; }; done
}
for x in $D $C1 $C2 $C3 $C4 $C5 $R6 $R7; do
  cria $x
  if [ $x = $C1 ]; then aplica $x $S $PILHA $SPED; else aplica $x $S $PILHA $SPED $APUR; fi
done
cria $R8; aplica $R8 $R/scripts/harness/estoque-por-lotes $PILHA $SPED $APUR "$MIG"
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done
for x in $R6 $R7; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; done

intacto() { $P -d $1 -At -c "select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'estoque\_saida%'"; }
corpo() { $P -d $1 -At -c "select md5(prosrc) from pg_proc where proname = 'estoque_fechar_mes'"; }
espera() { # $1 banco, $2 frase, $3 nome, $4 arquivo (opcional): a migracao aborta com a frase, nenhuma tabela nova existe e o fechamento e o antigo
  local SAI; SAI=$($P -d $1 -v ON_ERROR_STOP=1 -f "${4:-$MIG}" 2>&1)
  if echo "$SAI" | grep -qF "ERROR:  $2" && [ "$(intacto $1)" = "0" ] && [ "$(corpo $1)" != "1efe62ca1e9c2439c898d5352415bcf2" ]; then echo "NOTICE:  ok: $3"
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
contrastes() {
# CONTRASTE 1: sem a 20261230000100
espera $C1 "guarda: falta(m) public.sped_nota_saida no banco $C1" "contraste 1 — sem a 20261230000100 a guarda aborta nomeando a sped_nota_saida, e nada muda"
# CONTRASTE 2: a estoque_fechar_mes com outro corpo
$P -d $C2 -c "create or replace function public.estoque_fechar_mes(p_tenant uuid, p_por uuid, p_competencia date, p_movimentos integer, p_saldos jsonb) returns jsonb language plpgsql as \$f\$ begin return '{}'::jsonb; end \$f\$" >/dev/null 2>&1
espera $C2 "guarda: a estoque_fechar_mes tem um corpo que esta migracao nao conhece" "contraste 2 — a estoque_fechar_mes com outro corpo aborta na guarda, e nada muda"
local SO; SO=$(mktemp --suffix=.sql)
# CONTRASTE 3: o REVOKE so de PUBLIC
sed "s/EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);/EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', v_t);/" "$MIG" > "$SO"
if cmp -s "$MIG" "$SO"; then echo "ERROR:  FALHOU contraste 3: a linha do REVOKE nao foi achada"; else
espera $C3 "verificacao 4: a " "contraste 3 — o REVOKE so de PUBLIC aborta na verificacao 4 (o privilegio padrao), e nada muda" "$SO"; fi
# CONTRASTE 4: sem o gatilho do mes fechado na saida
grep -v "^CREATE OR REPLACE TRIGGER estoque_saida_mes_fechado " "$MIG" | grep -v "^  FOR EACH ROW WHEN (NEW.classe = 'ESTOQUE')" > "$SO"
if cmp -s "$MIG" "$SO"; then echo "ERROR:  FALHOU contraste 4: a linha do gatilho nao foi achada"; else
espera $C4 "verificacao 8: os gatilhos do mes fechado nas saidas sao 1" "contraste 4 — sem o gatilho do mes fechado na saida, a verificacao 8 aborta, e nada muda" "$SO"; fi
# CONTRASTE 5: sem a reescrita da estoque_fechar_mes (o bloco da funcao tirado)
python3 -I - "$MIG" "$SO" <<'EOF'
import sys
s = open(sys.argv[1], encoding='utf-8').read()
i = s.index('CREATE OR REPLACE FUNCTION public.estoque_fechar_mes'); f = s.index('$fn$;', s.index('AS $fn$', i) + 7) + 5
open(sys.argv[2], 'w', encoding='utf-8').write(s[:i] + s[f:])
EOF
if cmp -s "$MIG" "$SO"; then echo "ERROR:  FALHOU contraste 5: o bloco da funcao nao foi achado"; else
espera $C5 "verificacao 12: o corpo da estoque_fechar_mes nao e o desta migracao" "contraste 5 — sem a reescrita do fechamento, a verificacao 12 aborta (as saidas ficariam fora do K200), e nada muda" "$SO"; fi
rm -f "$SO"
# CONTRASTE 6: a regressao da apuracao
regressao 6 $R6 sped-apuracao "a 20261230000100 (sped-apuracao)"
# CONTRASTE 7: a regressao do SPED
regressao 7 $R7 sped-efd "a 20261229000100 (sped-efd)"
# CONTRASTE 8: a regressao do estoque
regressao 8 $R8 estoque-por-lotes "a 20261228000001 (estoque-por-lotes)"
}
SAIDA=$( (cd $S && $P -d $D -f 10_casos.sql 2>&1; contrastes) \
  | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^# CONTRASTE" $S/run.sh) ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
for x in $C1 $C2 $C3 $C4 $C5 $R6 $R7 $R8; do $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; done
[ "$OKS" = "$ESPERADO" ] || exit 1
