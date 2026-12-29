#!/bin/bash
# HARNESS da migracao 20261231000400 (o cadastro fiscal para emitir; dono do produto, 29/12/2026). NAO TOCA PRODUCAO. Dados ficticios.
#   D  = base + a migracao DUAS vezes -> os casos (10_casos.sql);
#   contraste 1: products sem as colunas fiscais -> a guarda aborta nomeando-as, e nada e criado;
#   contraste 2: product_sections.ncm_code ja existente como integer -> a guarda aborta, e nada muda;
#   contraste 3: a migracao sem a CHECK do NCM -> a verificacao 3 aborta (11 de 12), e nada e criado;
#   contraste 4: a product_sections sem RLS -> a verificacao 4 aborta, e nada e criado.
# Uso: run.sh [arquivo da migracao]. Sai 1 se faltar ok; 2 se a base abortar.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261231000400_cadastro_fiscal_para_emitir.sql}
H=/tmp/harness-pg-cadastro-fiscal; export PGHOST=$H PGPORT=54372
if ! pg_isready -q 2>/dev/null; then rm -rf $H; mkdir -p $H; chown postgres $H 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $H/data -A trust -U postgres >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $H/data -o '-k $H -p 54372 -c listen_addresses=' -l $H/log start >/dev/null"; for _ in $(seq 1 20); do pg_isready -q && break; sleep 0.5; done; fi
P="psql -U postgres -q -X"
D=${HARNESS_DB:-harness_cadastro_fiscal}; C1=${D}_c1; C2=${D}_c2; C3=${D}_c3; C4=${D}_c4
cria() { $P -d postgres -c "drop database if exists $1" >/dev/null 2>&1; $P -d postgres -c "create database $1 encoding 'UTF8' template template0" >/dev/null || { echo "COPIA NAO CRIADA"; exit 2; }
  OUT=$(cd $S && $P -d $1 -v ON_ERROR_STOP=1 -f 00_base.sql 2>&1) || { echo "BASE FALHOU em $1"; echo "$OUT" | grep -E "ERROR" | head -3; exit 2; }; }
for x in $D $C1 $C2 $C3 $C4; do cria $x; done
for i in 1 2; do
  OUT=$($P -d $D -v ON_ERROR_STOP=1 -f "$MIG" 2>&1) || { echo "BASE FALHOU: a migracao (vez $i)"; echo "$OUT" | grep -E "ERROR|DETAIL|CONTEXT" | head -4; exit 2; }
done
nada() { $P -d $1 -At -c "select count(*) from information_schema.columns where table_schema='public' and ((table_name='product_sections' and column_name in ('cest','cclass_trib','cst_icms')) or (table_name='tenant_settings' and column_name='crt_do_simples_hibrido'))"; }
espera() { # $1 banco, $2 frase, $3 nome, $4 arquivo (opcional), $5 estado esperado (padrao 0: nada criado)
  local SAI; SAI=$($P -d $1 -v ON_ERROR_STOP=1 -f "${4:-$MIG}" 2>&1)
  if echo "$SAI" | grep -qF "ERROR:  $2" && [ "$(nada $1)" = "${5:-0}" ]; then echo "NOTICE:  ok: $3"
  else echo "ERROR:  FALHOU $3: saida=$(echo "$SAI" | grep ERROR | head -1) estado=$(nada $1)"; fi
}
SO=$(mktemp --suffix=.sql)
{
$P -d $D -v ON_ERROR_STOP=1 -f "$S/10_casos.sql" 2>&1 || echo "ERROR:  FALHOU os casos"
$P -d $C1 -c "alter table public.products drop column cst_icms, drop column cclass_trib" >/dev/null
espera $C1 "guarda: products nao tem a(s) coluna(s) fiscal(is) cclass_trib, cst_icms" "contraste 1 — products sem as colunas fiscais: a guarda aborta nomeando-as, e nada e criado"
$P -d $C2 -c "alter table public.product_sections add column ncm_code integer" >/dev/null
espera $C2 "guarda: product_sections.ncm_code ja existe com outro tipo" "contraste 2 — o ncm_code ja existente como integer aborta na guarda, e nada muda"
python3 -I - "$MIG" "$SO" <<'PY'
import sys
s = open(sys.argv[1], encoding='utf-8').read()
a = "    ('product_sections', 'product_sections_ncm_forma', 'ncm_code IS NULL OR ncm_code ~ ''^[0-9]{8}$'''),\n"
assert s.count(a) == 1, 'o recorte nao achou a CHECK do NCM'
open(sys.argv[2], 'w', encoding='utf-8').write(s.replace(a, ''))
PY
espera $C3 "verificacao 3: 11 das 12 CHECKs" "contraste 3 — sem a CHECK do NCM a verificacao 3 aborta, e nada e criado" "$SO"
$P -d $C4 -c "alter table public.product_sections disable row level security" >/dev/null
espera $C4 "verificacao 4: a product_sections esta sem RLS" "contraste 4 — a product_sections sem RLS: a verificacao 4 aborta, e nada e criado"
} | tee /tmp/harness-cadastro-fiscal.out | grep -E "ok:|FALHOU"
rm -f "$SO"
OK=$(grep -c "ok:" /tmp/harness-cadastro-fiscal.out); F=$(grep -c "FALHOU" /tmp/harness-cadastro-fiscal.out)
echo "== $OK ok, $F falha(s) (esperado: 10 ok — 6 casos e 4 contrastes)"
[ "$F" = 0 ] && [ "$OK" = 10 ] || exit 1
