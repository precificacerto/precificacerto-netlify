#!/bin/bash
# HARNESS da migração 20261231000700 (a coluna `parede_abaixo_mm` do item). NÃO TOCA PRODUÇÃO: um Postgres 16 local, num diretório próprio,
# com orcamentista_levantamento_item nas colunas que importam e duas linhas de antes.
#   (A) aplica: a coluna integer nula sem default, as linhas de antes intactas e sem parede;
#   (B) a CHECK: 99 e 20001 recusados; 0 recusado (ausente é NULL, nunca zero); 100, 1200 e 20000 aceitos;
#   (C) reaplicar segue sem erro e não mexe na parede gravada;
#   (D) a guarda aborta sem alterar: a tabela ausente; a coluna com outro tipo.
# Uso: bash scripts/harness/parede-abaixo-da-janela/run.sh [caminho do .sql]   (Postgres 16 em /usr/lib/postgresql/16/bin)
set -u
# o initdb não roda como root: o harness se reexecuta como o usuário postgres
if [ "$(id -u)" = 0 ]; then exec runuser -u postgres -- bash "$0" "$@"; fi
R=$(cd "$(dirname "$0")/../../.." && pwd)
SQL=${1:-$R/supabase/migrations/20261231000700_parede_abaixo_da_janela.sql}
B=/usr/lib/postgresql/16/bin
D=$(mktemp -d /tmp/harness-parede-abaixo-XXXXXX)
PORTA=$((55000 + RANDOM % 5000))
"$B/initdb" -D "$D/data" -U postgres >/dev/null 2>&1 || { echo "initdb falhou"; exit 2; }
"$B/pg_ctl" -D "$D/data" -o "-k $D -p $PORTA -c listen_addresses=" -l "$D/log" -w start >/dev/null 2>&1 || { echo "pg_ctl falhou"; exit 2; }
trap '"$B/pg_ctl" -D "$D/data" -m immediate stop >/dev/null 2>&1; rm -rf "$D"' EXIT
P() { psql -X -q -h "$D" -p "$PORTA" -U postgres -v ON_ERROR_STOP=1 -tA "$@"; }
OK=0; FALHOU=0
caso() { if [ "$2" = "$3" ]; then OK=$((OK+1)); else FALHOU=$((FALHOU+1)); echo "FALHOU: $1 (esperado '$3', veio '$2')"; fi; }
TABELA="CREATE TABLE orcamentista_levantamento_item (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, levantamento_id uuid NOT NULL,
    ordem int NOT NULL, tipologia text, largura_mm int, altura_mm int, obs text);
  INSERT INTO orcamentista_levantamento_item (tenant_id, levantamento_id, ordem, tipologia, largura_mm, altura_mm) VALUES
    ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 1, 'BL40-JC200', 1600, 900),
    ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 2, null, 600, 1700);"
novo() { P -d postgres -c "DROP DATABASE IF EXISTS h" -c "CREATE DATABASE h" >/dev/null; [ -n "${1:-}" ] && P -d h -c "$1" >/dev/null; }
recusa() { P -d h -c "UPDATE orcamentista_levantamento_item SET parede_abaixo_mm = $1 WHERE ordem = 1" >/dev/null 2>"$D/err"; if grep -q parede_abaixo_faixa "$D/err"; then echo sim; else echo nao; fi; }
# (A) (B) (C)
novo "$TABELA"
P -d h -f "$SQL" >/dev/null 2>"$D/err"; caso 'A: aplica sem erro' "$(cat "$D/err" | grep -c ERROR)" 0
caso 'A: integer nula sem default' "$(P -d h -c "SELECT data_type||'|'||is_nullable||'|'||coalesce(column_default,'-') FROM information_schema.columns WHERE table_name='orcamentista_levantamento_item' AND column_name='parede_abaixo_mm'")" 'integer|YES|-'
caso 'A: as linhas de antes intactas e sem parede' "$(P -d h -c "SELECT count(*) FROM orcamentista_levantamento_item WHERE parede_abaixo_mm IS NULL AND largura_mm IN (1600, 600)")" 2
caso 'B: 99 recusado' "$(recusa 99)" sim
caso 'B: 20001 recusado' "$(recusa 20001)" sim
caso 'B: 0 recusado (ausente é NULL)' "$(recusa 0)" sim
caso 'B: -1200 recusado' "$(recusa -1200)" sim
for v in 100 1200 20000; do P -d h -c "UPDATE orcamentista_levantamento_item SET parede_abaixo_mm = $v WHERE ordem = 1" >/dev/null 2>&1; caso "B: $v aceito" "$(P -d h -c "SELECT parede_abaixo_mm FROM orcamentista_levantamento_item WHERE ordem = 1")" "$v"; done
P -d h -c "UPDATE orcamentista_levantamento_item SET parede_abaixo_mm = 400 WHERE ordem = 2" >/dev/null
P -d h -f "$SQL" >/dev/null 2>"$D/err"; caso 'C: reaplicar segue' "$(grep -c ERROR "$D/err")" 0
caso 'C: reaplicar não mexe na parede' "$(P -d h -c "SELECT string_agg(parede_abaixo_mm::text, ',' ORDER BY ordem) FROM orcamentista_levantamento_item")" '20000,400'
caso 'C: uma CHECK só' "$(P -d h -c "SELECT count(*) FROM pg_constraint WHERE conname = 'orcamentista_levantamento_item_parede_abaixo_faixa'")" 1
# (D)
novo ""
P -d h -f "$SQL" >/dev/null 2>"$D/err"; caso 'D: a tabela ausente aborta' "$(grep -c 'dependencia ausente' "$D/err")" 1
novo "$TABELA ALTER TABLE orcamentista_levantamento_item ADD COLUMN parede_abaixo_mm numeric;"
P -d h -f "$SQL" >/dev/null 2>"$D/err"; caso 'D: a coluna com outro tipo aborta' "$(grep -c 'ja existe com o tipo numeric' "$D/err")" 1
caso 'D: nada foi alterado (sem a CHECK)' "$(P -d h -c "SELECT count(*) FROM pg_constraint WHERE conname = 'orcamentista_levantamento_item_parede_abaixo_faixa'")" 0
echo "$OK/$((OK + FALHOU))"
[ "$FALHOU" = 0 ]
