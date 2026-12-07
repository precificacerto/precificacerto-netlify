#!/bin/bash
# HARNESS das migrações 20261206000300, 000400 e 000500 (CNPJ da empresa, vínculo da família e CNPJ da conta com Anexo e faturamento). NÃO TOCA PRODUÇÃO: Postgres local, base mínima do esquema medido.
# Uso: run.sh [arquivo da migração]. VEZES=1 aplica uma vez (mutações). Sai 1 se faltar ok; 2 se a base ou a migração abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd)
MIG=${1:-$R/supabase/migrations/20261206000300_cnpj_da_empresa_e_vinculo_da_familia.sql}
MIG2=${MIG2:-$R/supabase/migrations/20261206000400_funcoes_do_cnpj_da_empresa.sql}
MIG3=${MIG3:-$R/supabase/migrations/20261206000500_cnpj_da_conta_anexo_e_faturamento.sql}
P="psql -h ${PGHOST:-/var/run/postgresql} -p ${PGPORT:-5432} -U postgres -q -X"
D=${HARNESS_DB:-harness_cnpj}; B=${D}_base; G=${D}_g
rec() { $P -c "drop database if exists $1" >/dev/null 2>&1; $P -c "create database $1" >/dev/null; }
rec $D; $P -d $D -v ON_ERROR_STOP=1 -f $S/00_base.sql >/dev/null 2>&1 || { echo "BASE FALHOU"; exit 2; }
$P -c "drop database if exists $B" >/dev/null 2>&1; $P -c "create database $B template $D" >/dev/null
for i in $(seq 1 ${VEZES:-2}); do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done
for i in $(seq 1 ${VEZES:-2}); do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG2" 2>&1) || { echo "BASE FALHOU: a migracao das funcoes (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done
for i in $(seq 1 ${VEZES:-2}); do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG3" 2>&1) || { echo "BASE FALHOU: a migracao da conta (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done
# a 000400 sem a 000300 aborta com a frase
$P -c "drop database if exists ${D}_sem" >/dev/null 2>&1; $P -c "create database ${D}_sem template $B" >/dev/null
SEM=$($P -d ${D}_sem -v ON_ERROR_STOP=1 -f "$MIG2" 2>&1); echo "$SEM" | grep -q "falta a 20261206000300" && PRE="NOTICE:  ok: a 000400 sem a 000300 aborta nomeando a dependencia" || PRE="ERROR:  FALHOU: a 000400 sem a 000300: $(echo "$SEM" | grep ERROR | head -1)"
guarda() { # $1 n, $2 SQL que monta o estado, $3 frase, $4 descrição
  $P -c "drop database if exists $G" >/dev/null 2>&1; $P -c "create database $G template $B" >/dev/null
  $P -d $G -v ON_ERROR_STOP=1 -c "$2" >/dev/null 2>&1 || { echo "ERROR:  FALHOU guarda $1: estado nao montou"; return; }
  local SAI; SAI=$($P -d $G -v ON_ERROR_STOP=1 -f "$MIG" 2>&1)
  if echo "$SAI" | grep -qF "$3" && [ "$($P -d $G -At -c "select to_regclass('public.orcamentista_empresa_cnpj') is null")" = "t" ]; then echo "NOTICE:  ok: guarda $1 — $4"; else echo "ERROR:  FALHOU guarda $1: $(echo "$SAI" | grep ERROR | head -1)"; fi
}
SAIDA=$( (echo "$PRE"; cd $S && $P -d $D -f 10_casos.sql 2>&1 | sed 's/^ *//'; $P -d $D -f 20_funcoes.sql 2>&1 | sed 's/^ *//'; $P -d $D -f 30_conta.sql 2>&1 | sed 's/^ *//'
  guarda 1 "update tenants set cnpj_cpf='00000000000000'" "nao tem o CNPJ 94328960000129" "CNPJ da De Paula diferente do medido: aborta, nada criado"
  guarda 2 "update tenant_settings set tax_regime='SIMPLES_NACIONAL'" "nao e LUCRO_REAL" "regime diferente do medido: aborta, nada criado"
  guarda 3 "delete from orcamentista_materia_prima where familia='PORTA_INTERNA_NV'" "nao sao as duas medidas" "uma familia de porta sumiu: aborta, nada criado") | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
OKS=$(echo "$SAIDA" | grep -c '^ok:'); BAD=$(echo "$SAIDA" | grep -c -E 'FALHOU|ERRO NAO')
echo "ok=$OKS falhas=$BAD"; [ "$BAD" = 0 ] && [ "$OKS" -ge 40 ] || exit 1
