#!/bin/bash
# HARNESS da migracao 20261231000300 (o rascunho da NF-e de saida e a numeracao; dono do produto, 29/12/2026). NAO TOCA PRODUCAO.
# Base: a do harness da 20261230000100 (../sped-apuracao/00_base.sql) + a fiscal_notas_saida na forma lida; a pilha da main ate a 20261231000200.
#   D  = base + pilha + esta migracao DUAS vezes -> os casos (10_casos.sql);
#   contraste 1: sem a fiscal_notas_saida -> a guarda aborta nomeando-a, e nada e criado;
#   contraste 2: a fiscal_nfe_rascunho ja existente com outra forma -> a guarda aborta, e nada muda;
#   contraste 3: sem o CREATE TRIGGER -> a verificacao 8 aborta, e nada e criado;
#   contraste 4: o REVOKE das tabelas sem o authenticated -> a verificacao 4 aborta (a tabela ficaria aberta), e nada e criado;
#   contraste 5: sem a CHECK "PRONTA so sem pendencia" -> a verificacao 6 aborta, e nada e criado;
#   contraste 6 (regressao): os casos do harness da 20261231000200 (nota-nao-baixa-estoque) passam com esta por cima;
#   contraste 7: o indice da venda UNICO de novo (um rascunho aberto por venda) -> a verificacao 7 aborta (o faturamento parcial), e nada e criado;
#   contraste 8: o gatilho sem a conferencia do historico -> o caso 13 falha (o historico seria reescrito).
# Uso: run.sh [arquivo da migracao]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261231000300_rascunho_da_nfe_de_saida.sql}
M=$R/supabase/migrations
PILHA="$M/20261224000001_previsao_de_entrega_e_pcp.sql $M/20261224000002_parcelamento_e_pedidos_de_compra.sql $M/20261228000001_estoque_por_lotes.sql $M/20261229000100_fechamento_do_mes_e_sped.sql $M/20261230000100_apuracao_e_saidas_do_sped.sql $M/20261231000100_saidas_no_estoque.sql $M/20261231000200_nota_de_saida_nao_move_o_estoque.sql"
H=/tmp/harness-pg-emissao-nfe; export PGHOST=$H PGPORT=54371
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54371 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_emissao}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3; C4=${D}_c4; C5=${D}_c5; R6=${D}_r6; C7=${D}_c7; C8=${D}_c8
cria() { $P -d postgres -c "drop database if exists $1" >/dev/null 2>&1; $P -d postgres -c "create database $1 encoding 'UTF8' template template0" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }; }
aplica() { # $1 banco, $2 diretorio da base, o resto: as migracoes
  local x=$1 b=$2 OUT; shift 2
  OUT=$(cd $b && $P -d $x -v ON_ERROR_STOP=1 -f 00_base.sql 2>&1) || { echo "BASE FALHOU em $x"; echo "$OUT" | grep -E "ERROR|DETAIL" | head -3; exit 2; }
  for m in "$@"; do OUT=$($P -d $x -v ON_ERROR_STOP=1 -f "$m" 2>&1) || { echo "BASE FALHOU: $(basename $m) em $x"; echo "$OUT" | grep -E "ERROR|CONTEXT" | head -3; exit 2; }; done
}
for x in $D $C1 $C2 $C3 $C4 $C5 $C7 $C8; do cria $x; aplica $x $S $PILHA; done
$P -d $C1 -c "drop table public.fiscal_notas_saida" >/dev/null
cria $R6; aplica $R6 $R/scripts/harness/sped-apuracao $PILHA
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done
# a regressao precisa da fiscal_notas_saida (a guarda): a mesma forma da base deste harness
$P -d $R6 -c "create table public.fiscal_notas_saida (id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants(id), situacao text, constraint fns_id_tenant_key unique (id, tenant_id))" >/dev/null
OUT=$($P -d $R6 -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao em $R6"; echo "$OUT" | grep ERROR | head -2; exit 2; }

nada() { $P -d $1 -At -c "select (to_regclass('public.fiscal_nfe_configuracao') is null)::text || '/' || (select count(*) from pg_proc where proname = 'fiscal_nfe_rascunho_confere')"; }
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
# CONTRASTE 1: sem a fiscal_notas_saida
espera $C1 "guarda: falta(m) public.fiscal_notas_saida no banco $C1" "contraste 1 — sem a fiscal_notas_saida a guarda aborta nomeando-a, e nada e criado"
# CONTRASTE 2: a fiscal_nfe_rascunho ja existente com outra forma
$P -d $C2 -c "create table public.fiscal_nfe_rascunho (id uuid primary key, tenant_id uuid)" >/dev/null
espera $C2 "guarda: a fiscal_nfe_rascunho ja existe com outra forma" "contraste 2 — a fiscal_nfe_rascunho com outra forma aborta na guarda, e nada muda"
# CONTRASTE 3: sem o gatilho
if corta "$MIG" "$SO" "i = s.index('CREATE OR REPLACE TRIGGER fiscal_nfe_rascunho_confere'); f = s.index(';', i) + 1; s = s[:i] + s[f:]"; then
espera $C3 "verificacao 8: o gatilho do rascunho nao esta ligado" "contraste 3 — sem o gatilho (a venda de outra empresa entraria), a verificacao 8 aborta, e nada e criado" "$SO"
else echo "ERROR:  FALHOU contraste 3: o gatilho nao foi achado"; fi
# CONTRASTE 4: o REVOKE das tabelas sem o authenticated (o privilegio padrao de producao a deixaria aberta)
if corta "$MIG" "$SO" "a = \"EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);\"; assert s.count(a) == 1; s = s.replace(a, a.replace(', authenticated', ''))"; then
espera $C4 "verificacao 4: a fiscal_nfe_rascunho esta aberta a authenticated" "contraste 4 — o REVOKE sem o authenticated aborta na verificacao 4, e nada e criado" "$SO"
else echo "ERROR:  FALHOU contraste 4: a linha do REVOKE nao foi achada"; fi
# CONTRASTE 5: sem a CHECK "PRONTA so sem pendencia"
if corta "$MIG" "$SO" "a = \"  CONSTRAINT fiscal_nfe_rascunho_pronta_sem_pendencia CHECK (situacao <> 'PRONTA' OR jsonb_array_length(pendencias) = 0),\n\"; assert s.count(a) == 1; s = s.replace(a, '')"; then
espera $C5 "verificacao 6: as CHECKs da situacao e do historico sao outras" "contraste 5 — sem a CHECK da PRONTA, a verificacao 6 aborta, e nada e criado" "$SO"
else echo "ERROR:  FALHOU contraste 5: a CHECK nao foi achada"; fi
# CONTRASTE 7: o indice da venda unico de novo (o "um rascunho aberto por venda" que o faturamento parcial tirou)
if corta "$MIG" "$SO" "a = 'CREATE INDEX IF NOT EXISTS fiscal_nfe_rascunho_por_venda'; assert s.count(a) == 1; s = s.replace(a, 'CREATE UNIQUE INDEX IF NOT EXISTS fiscal_nfe_rascunho_por_venda')"; then
espera $C7 "verificacao 7: o indice da venda e outro" "contraste 7 — o indice da venda UNICO (uma nota aberta por venda) aborta na verificacao 7, e nada e criado" "$SO"
else echo "ERROR:  FALHOU contraste 7: o indice nao foi achado"; fi
# CONTRASTE 8: o gatilho sem a conferencia do historico -> o caso 13 falha
if corta "$MIG" "$SO" "i = s.index('    -- a auditoria: as entradas antigas'); f = s.index('    END IF;', i) + len('    END IF;\n'); s = s[:i] + s[f:]"; then
  $P -d $C8 -v ON_ERROR_STOP=1 -f "$SO" >/dev/null 2>&1
  local SAI8; SAI8=$(cd $S && $P -d $C8 -f 10_casos.sql 2>&1 | grep -E 'caso 13')
  if echo "$SAI8" | grep -q 'FALHOU caso 13'; then echo "NOTICE:  ok: contraste 8 — sem a conferencia do historico no gatilho, o caso 13 falha (o historico seria reescrito)"
  else echo "ERROR:  FALHOU contraste 8: o caso 13 passou sem a conferencia: $SAI8"; fi
else echo "ERROR:  FALHOU contraste 8: a conferencia do historico nao foi achada"; fi
rm -f "$SO"
# CONTRASTE 6: a regressao da 20261231000200
local E N F SAI
E=$(grep -c '^-- CASO ' $R/scripts/harness/nota-nao-baixa-estoque/10_casos.sql)
SAI=$(cd $R/scripts/harness/nota-nao-baixa-estoque && $P -d $R6 -f 10_casos.sql 2>&1)
N=$(echo "$SAI" | grep -c 'NOTICE:  ok: '); F=$(echo "$SAI" | grep -oE '(FALHOU|ERROR:).*' | head -3 | tr '\n' ';')
if [ "$N" = "$E" ] && [ -z "$F" ]; then echo "NOTICE:  ok: contraste 6 — regressao: os $N casos da 20261231000200 (nota-nao-baixa-estoque) passam com esta por cima"
else echo "ERROR:  FALHOU contraste 6: $N de $E ${F}"; fi
}
SAIDA=$( (cd $S && $P -d $D -f 10_casos.sql 2>&1; contrastes) \
  | sed -nE 's/^.*NOTICE:  (ok: .*)$/\1/p; s/^.*ERROR:  (FALHOU.*)$/\1/p; s/^.*ERROR:  (.*)$/ERRO NAO PREVISTO: \1/p')
echo "$SAIDA"
ESPERADO=$(( $(grep -c "^-- CASO " $S/10_casos.sql) + $(grep -c "^# CONTRASTE" $S/run.sh) ))
OKS=$(echo "$SAIDA" | grep -c '^ok: ')
echo "$OKS de $ESPERADO casos ok"
for x in $C1 $C2 $C3 $C4 $C5 $R6 $C7 $C8; do $P -d postgres -c "drop database if exists $x" >/dev/null 2>&1; done
[ "$OKS" = "$ESPERADO" ] || exit 1
