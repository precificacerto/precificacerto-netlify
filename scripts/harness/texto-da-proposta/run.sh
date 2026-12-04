#!/bin/bash
# HARNESS da migração 20261204000200 (o texto da proposta por família e tipologia). NÃO TOCA PRODUÇÃO.
# Cria um banco novo com a base mínima (00_base.sql, o estado de produção de 04/12/2026), aplica a migração DUAS vezes e roda os casos.
# Contraste: num banco sem tenant_settings.orcamento_observacoes, a GUARDA aborta e nada é criado.
# Uso: run.sh [arquivo da migração]. Sai 1 se algum caso falhar; 2 se a base ou a migração abortarem.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd)
MIG=${1:-$R/supabase/migrations/20261204000200_texto_da_proposta_por_familia.sql}
P="psql -h ${PGHOST:-/tmp/harness-pg} -p ${PGPORT:-54329} -U postgres -q -X"
D=${HARNESS_DB:-harness_texto_da_proposta}; G=${D}_guarda
for x in $D $G; do $P -c "drop database if exists $x" >/dev/null 2>&1; $P -c "create database $x" >/dev/null || { echo "BANCO NAO CRIADO"; exit 2; }; done
$P -d $D -v ON_ERROR_STOP=1 -f $S/00_base.sql >/dev/null 2>&1 || { echo "BASE FALHOU"; exit 2; }
for i in 1 2; do OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "MIGRACAO ABORTOU (vez $i)"; echo "$OUT" | grep -E "ERROR|CONTEXT" | head -3; exit 2; }; done
OUT=$($P -d $D -v ON_ERROR_STOP=1 -f $S/10_casos.sql 2>&1); echo "$OUT" | grep -E "ok:|FALHOU|ERROR" | sed 's/^psql:[^ ]* //'
FALHA=0; echo "$OUT" | grep -q "FALHOU\|ERROR" && FALHA=1
# contraste da guarda: sem a coluna do padrão, aborta e não cria a tabela
$P -d $G -v ON_ERROR_STOP=1 -f $S/00_base.sql >/dev/null 2>&1 && $P -d $G -c "alter table public.tenant_settings drop column orcamento_observacoes" >/dev/null
SAI=$($P -d $G -v ON_ERROR_STOP=1 -f "$MIG" 2>&1)
if echo "$SAI" | grep -q "guarda: tenant_settings.orcamento_observacoes nao existe" && [ "$($P -d $G -At -c "select to_regclass('public.orcamentista_texto_da_proposta') is null")" = "t" ]; then
  echo "NOTICE:  ok: guarda - sem a coluna do padrao, aborta e nada e criado"
else echo "FALHOU guarda: $(echo "$SAI" | grep ERROR | head -1)"; FALHA=1; fi
exit $FALHA
