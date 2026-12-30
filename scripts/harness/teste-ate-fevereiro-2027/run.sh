#!/bin/bash
# HARNESS da migração 20261231000600 (o CBS e o IBS em teste até 28/02/2027). NÃO TOCA PRODUÇÃO.
# Base: ../juros-por-atraso/00_base.sql + as migrações 20261224000001, 20261224000002, 20261228000001, 20261228000002, 20261228000003,
# 20261229000001, 20261229000002, 20261229000100, 20261230000100, 20261231000100 e 20261231000200 (as que vêm antes desta e aplicam sobre a base).
#   D  = base + as onze + esta migração DUAS vezes -> os casos (10_casos.sql), num banco UTF8 (como produção);
#   contraste 1: SEM esta migração (a regra do ano, a da main) -> os casos 1, 2, 3 e 5 FALHAM (o caso 4 depende da marca de 15/01/2027): os casos exercitam a mudança;
#   contraste 2: sem a 20261229000002 (sem a nota_fiscal_xml) -> a guarda aborta nomeando-a, e nada muda;
#   contraste 3: a credito_registrar_documento com outro corpo -> a guarda aborta pelo md5, e nada muda;
#   contraste 4: o REVOKE só de PUBLIC -> a verificação 5 aborta (authenticated tem EXECUTE pelo privilégio padrão), e nada muda;
#   contraste 5 (regressão): os casos da 20261228000002 (contas-a-pagar-da-nota), da 20261228000003 (creditos-das-despesas) e da 20261229000002
#   (guarda-do-xml) rodam de novo com ESTA migração por cima. Mudam SÓ os dois casos que afirmavam "o documento de jan/2027 não é teste" (a regra
#   que esta migração troca): contas-a-pagar-da-nota caso 17 (NF-e de 10/01/2027) e creditos-das-despesas caso 4 (NFCom de 02/01/2027) — e o
#   caso 21 da creditos-das-despesas, em cascata (o caso 4 aborta e o documento dele não fica, e o 21 conta os documentos). Prova de que a
#   ÚNICA diferença é a marca: os mesmos casos, com só a linha da marca virada de false para true (sed de uma linha), passam TODOS com esta
#   migração; e os originais passam todos sem ela.
# Uso: run.sh [arquivo da migração]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261231000600_teste_ate_fevereiro_2027.sql}
M=$R/supabase/migrations
ANTES="20261224000001_previsao_de_entrega_e_pcp 20261224000002_parcelamento_e_pedidos_de_compra 20261228000001_estoque_por_lotes 20261228000002_contas_a_pagar_da_nota 20261228000003_creditos_das_despesas 20261229000001_juros_por_atraso"
XML=20261229000002_guarda_do_xml
DEPOIS="20261229000100_fechamento_do_mes_e_sped 20261230000100_apuracao_e_saidas_do_sped 20261231000100_saidas_no_estoque 20261231000200_nota_de_saida_nao_move_o_estoque"
H=/tmp/harness-pg-teste-ate-fevereiro-2027; export PGHOST=$H PGPORT=54369
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -E UTF8 --locale=C.UTF-8 -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54369 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_teste_ate_fevereiro_2027}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3; C4=${D}_c4; RA=${D}_ra; RB=${D}_rb; RC=${D}_rc; SA=${D}_sa; SB=${D}_sb; SC=${D}_sc
for x in $D $C1 $C2 $C3 $C4 $RA $RB $RC $SA $SB $SC; do
  $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; $P -d postgres -c "create database $x encoding 'UTF8' template template0" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
  OUT=$(cd $R/scripts/harness/juros-por-atraso && $P -d $x -v ON_ERROR_STOP=1 -f 00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  LISTA="$ANTES"; [ $x != $C2 ] && LISTA="$LISTA $XML $DEPOIS"
  for m in $LISTA; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$M/$m.sql" 2>&1) || { echo "BASE FALHOU: $m em $x"; echo "$OUT" | grep ERROR | head -2; exit 2; }; done
done
for x in $RA $RB $RC; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao na regressao ($x)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }; done
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done

corpos() { $P -d $1 -At -c "select string_agg(md5(prosrc), ',' order by proname) from pg_proc where proname in ('credito_registrar_documento', 'estoque_registrar_nota_com_financeiro')"; }
ANTIGOS=$(corpos $C1)
espera() { # $1 banco, $2 frase, $3 nome, $4 arquivo (opcional): aborta com a frase, e os dois corpos continuam os de antes
  local SAI; SAI=$($P -d $1 -v ON_ERROR_STOP=1 -f "${4:-$MIG}" 2>&1)
  if echo "$SAI" | grep -qF "ERROR:  $2" && [ "$(corpos $1)" = "$5" ]; then echo "NOTICE:  ok: $3"
  else echo "ERROR:  FALHOU $3: saida=$(echo "$SAI" | grep ERROR | head -1) corpos=$(corpos $1)"; fi
}
falhas() { # $1 banco, $2 arquivo de casos: os 'FALHOU caso N' que ele dá, ordenados
  (cd $(dirname $2) && $P -d $1 -f $2 2>&1) | sed -nE 's/^.*ERROR:  FALHOU (caso [0-9]+).*$/\1/p' | sort -u | paste -sd, -
}
regressao() { # $1 banco com esta migração, $2 banco sem ela, $3 diretório do harness antigo, $4 a migração que ele prova, $5 os casos que DEVEM mudar,
              # $6 a troca (sed) que vira a marca nesses casos de false para true, e nada mais
  local OLD=$R/scripts/harness/$3/10_casos.sql; local COM; local SEM; local TROCADO; local T; T=$(mktemp --suffix=.sql)
  $P -d postgres -c "drop database if exists ${1}_t" >/dev/null 2>&1; $P -d postgres -c "create database ${1}_t template $1" >/dev/null
  sed "$6" "$OLD" > "$T"
  local DIF; DIF=$(diff "$OLD" "$T" | grep -c '^>')
  COM=$(falhas $1 $OLD); SEM=$(falhas $2 $OLD); TROCADO=$(falhas ${1}_t $T)
  $P -d postgres -c "drop database if exists ${1}_t" >/dev/null 2>&1; rm -f "$T"
  if [ "$COM" = "$5" ] && [ -z "$SEM" ] && [ -z "$TROCADO" ] && [ "$DIF" = "$([ -n "$5" ] && echo 1 || echo 0)" ]; then
    echo "NOTICE:  ok: contraste 5 — regressao da $4: sem esta migracao todos passam; com ela muda(m) so [${5:-nenhum}], e com a marca virada ($DIF linha) todos passam"
  else echo "ERROR:  FALHOU contraste 5 ($4): com esta migracao falham [$COM] (esperado [$5]); sem ela [$SEM]; com a marca virada [$TROCADO]; linhas trocadas $DIF"; fi
}
contrastes() {
# CONTRASTE 1: sem esta migração, os casos falham (eles exercitam a mudança)
local F1; F1=$(cd $S && $P -d $C1 -f 10_casos.sql 2>&1 | sed -nE 's/^.*ERROR:  FALHOU (caso [0-9]+).*$/\1/p' | paste -sd, -)
if [ "$F1" = "caso 1,caso 2,caso 3,caso 4,caso 5" ]; then echo "NOTICE:  ok: contraste 1 — sem esta migracao (a regra do ano) os cinco casos falham"
else echo "ERROR:  FALHOU contraste 1: sem a migracao falharam [$F1]"; fi
# CONTRASTE 2: sem a 20261229000002
espera $C2 "guarda: falta(m) public.nota_fiscal_xml no banco" "contraste 2 — sem a 20261229000002 a guarda aborta nomeando a nota_fiscal_xml, e nada muda" "$MIG" "$(corpos $C2)"
# CONTRASTE 3: a credito_registrar_documento com outro corpo
$P -d $C3 -c "create or replace function public.credito_registrar_documento(p_tenant uuid, p_por uuid, p_conta uuid, p_doc jsonb) returns jsonb language plpgsql as \$f\$ begin return '{}'::jsonb; end \$f\$" >/dev/null
espera $C3 "guarda: o corpo da credito_registrar_documento (md5" "contraste 3 — a credito_registrar_documento com outro corpo aborta na guarda pelo md5, e nada muda" "$MIG" "$(corpos $C3)"
# CONTRASTE 4: o REVOKE só de PUBLIC
local SO; SO=$(mktemp --suffix=.sql)
sed "s/ON FUNCTION public.credito_registrar_documento(uuid, uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;/ON FUNCTION public.credito_registrar_documento(uuid, uuid, uuid, jsonb) FROM PUBLIC;/" "$MIG" > "$SO"
if cmp -s "$MIG" "$SO"; then echo "ERROR:  FALHOU contraste 4: a linha do REVOKE nao foi achada"; rm -f "$SO"; return; fi
$P -d $C4 -c "grant execute on function public.credito_registrar_documento(uuid, uuid, uuid, jsonb) to authenticated" >/dev/null
espera $C4 "verificacao 5: o EXECUTE da public.credito_registrar_documento" "contraste 4 — o REVOKE so de PUBLIC (com authenticated no EXECUTE) aborta na verificacao 5, e nada muda" "$SO" "$ANTIGOS"
rm -f "$SO"
# CONTRASTE 5 (a regressão): os bancos R* têm esta migração; os S*, não
regressao $RA $SA contas-a-pagar-da-nota 20261228000002 "caso 17" "s/AND tributo = 'CBS') = '9:false'/AND tributo = 'CBS') = '9:true'/"
regressao $RB $SB creditos-das-despesas 20261228000003 "caso 21,caso 4" "s/= 'CBS:2:LIQUIDACAO:A_APROPRIAR:-:false'/= 'CBS:2:LIQUIDACAO:A_APROPRIAR:-:true'/"
regressao $RC $SC guarda-do-xml 20261229000002 "" "s/^$//"
}
SAIDA=$( (cd $S && $P -d $D -f 10_casos.sql 2>&1; contrastes) \
  | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^# CONTRASTE " $S/run.sh) + 2 ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
for x in $C1 $C2 $C3 $C4 $RA $RB $RC $SA $SB $SC; do $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; done
[ "$OKS" = "$ESPERADO" ] || exit 1
