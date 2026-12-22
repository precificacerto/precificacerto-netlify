#!/bin/bash
# HARNESS da migração 20261222000100 (figuras refeitas dos códigos dos motores). NÃO TOCA PRODUÇÃO.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd); MIG=${1:-$R/supabase/migrations/20261222000100_figuras_refeitas_dos_motores.sql}
D=/tmp/harness-pg-fig; export PGHOST=$D PGPORT=54341
if ! pg_isready -q 2>/dev/null; then rm -rf $D; mkdir -p $D; chown postgres $D 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $D/data -A trust >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $D/data -o '-k $D -p 54341 -c listen_addresses=' -l $D/log start >/dev/null"; sleep 2; fi
P="psql -U postgres -q -X -v ON_ERROR_STOP=1"; ok=0; mal=0
v() { if [ "$2" = "$3" ]; then echo "ok  $1"; ok=$((ok+1)); else echo "FALHOU $1: esperava [$3] achei [$2]"; mal=$((mal+1)); fi; }
novo() { $P -d postgres -c "drop database if exists hfig" -c "create database hfig" 2>/dev/null && $P -d hfig -f $S/00_base.sql; }
q() { $P -d hfig -At -c "$1"; }
aborta() { echo "$($P -d hfig -f "$MIG" 2>&1)" | grep -q "ERROR:  guarda:"; }
novo; $P -d hfig -f "$MIG" 2>&1 | grep -E "ERROR" && { echo "a migração falhou na base"; exit 2; }
v "73 linhas na figura refeita" "$(q "select count(*) from orcamentista_tipologia_desenho where caminho_no_storage like 'tipologias/proprio-aluminio/%' and id::text not like '00000000%'")" 73
v "73 caminhos WVetro guardados (+1 de antes)" "$(q "select count(*) from orcamentista_tipologia_desenho_wvetro where caminho_no_storage like 'tipologias/aluminio/%' or caminho_no_storage like 'tipologias/portas-%' or caminho_no_storage like 'tipologias/portoes-%' or caminho_no_storage like 'tipologias/pvc/%' or caminho_no_storage like 'tipologias/blindex-%'")" 74
v "a de fora dos motores fica no WVetro" "$(q "select caminho_no_storage from orcamentista_tipologia_desenho where codigo='FORA-DOS-MOTORES'")" "tipologias/aluminio/00001__ESQ_999.jpg"
v "a refeita de antes fica" "$(q "select caminho_no_storage from orcamentista_tipologia_desenho where codigo='BL40-JC200'")" "tipologias/proprio-aluminio/BL65-JC200__padrao__5a10fc6b93.png"
v "a guarda de antes fica" "$(q "select caminho_no_storage from orcamentista_tipologia_desenho_wvetro where id='00000000-0000-0000-0000-000000000001'")" "tipologias/pvc/00001__PNG_JANELA_200_todas_moveis_correta.png"
v "o total do catálogo não muda" "$(q "select count(*) from orcamentista_tipologia_desenho")" 75
v "a BL40-PC201 na figura refeita" "$(q "select caminho_no_storage from orcamentista_tipologia_desenho where codigo='BL40-PC201'")" "tipologias/proprio-aluminio/BL40-PC201__padrao__a3f9f03685.png"
r=$($P -d hfig -f "$MIG" 2>&1 | grep -c ERROR); v "reaplicar não falha" "$r" 0
v "reaplicar não duplica a guarda" "$(q "select count(*) from orcamentista_tipologia_desenho_wvetro")" 74
novo; $P -d hfig -c "delete from storage.objects where name like '%BL40-PC201%'"; aborta && v "PNG ausente do Storage: aborta" 1 1 || v "PNG ausente do Storage: aborta" 0 1
v "  ... e nada gravado" "$(q "select count(*) from orcamentista_tipologia_desenho where caminho_no_storage like 'tipologias/proprio-aluminio/%'")" 1
novo; $P -d hfig -c "update orcamentista_tipologia_desenho set caminho_no_storage='tipologias/aluminio/outro.jpg' where codigo='BL40-PC201'"; aborta && v "linha mudou desde o mapa: aborta" 1 1 || v "linha mudou desde o mapa: aborta" 0 1
novo; $P -d hfig -c "delete from orcamentista_tipologia_desenho where codigo='BL40-PC201'"; aborta && v "linha ausente: aborta" 1 1 || v "linha ausente: aborta" 0 1
novo; $P -d hfig -c "insert into orcamentista_tipologia_desenho_wvetro (id, caminho_no_storage) select id, 'tipologias/aluminio/diferente.jpg' from orcamentista_tipologia_desenho where codigo='BL40-PC201'"; aborta && v "guarda WVetro diferente: aborta" 1 1 || v "guarda WVetro diferente: aborta" 0 1
novo; $P -d hfig -c "drop table orcamentista_tipologia_desenho_wvetro"; aborta && v "sem a tabela da guarda: aborta" 1 1 || v "sem a tabela da guarda: aborta" 0 1
echo "ok=$ok falhou=$mal"; [ $mal -eq 0 ]
