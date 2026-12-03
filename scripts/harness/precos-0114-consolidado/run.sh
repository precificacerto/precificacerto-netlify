#!/bin/bash
# HARNESS LOCAL da 20261203000300 (0114 consolidado). NÃO TOCA PRODUÇÃO.
# Subir o Postgres local: ver scripts/harness/baixa-com-valor-diferente/run.sh (porta 54329, socket /tmp/harness-pg). Produção é 17.6; aqui 16.x.
# Uso: run.sh <arquivo da migração>. Uma linha `ok:` ou `FALHOU:` por caso; sai 1 se algum falhar.
S=$(cd "$(dirname "$0")" && pwd); M=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
P="psql -h /tmp/harness-pg -p 54329 -U postgres -q -X"
falhas=0
caso() { if [ "$2" = "$3" ]; then echo "ok: $1"; else echo "FALHOU: $1 — esperado [$3], veio [$2]"; falhas=$((falhas + 1)); fi; }
base() { $P -c "drop database if exists $1" >/dev/null 2>&1; $P -c "create database $1" >/dev/null; $P -d $1 -v ON_ERROR_STOP=1 -f $S/00_schema.sql >/dev/null 2>&1 || { echo "SCHEMA FALHOU"; exit 2; }; }
aplica() { $P -d $1 -v ON_ERROR_STOP=1 -f "$M" >/dev/null 2>&1 && echo aplicou || echo abortou; }
q() { $P -d $1 -tA -c "$2" 2>&1 | tr '\n' ' ' | sed 's/ *$//'; }

# 1. aplica na base medida, e grava o que o pedido diz
base p1
caso 'aplica na base medida' "$(aplica p1)" 'aplicou'
caso 'reforços: barra = 6 × metro, custo = valor da barra' "$(q p1 "select string_agg(codigo||' '||custo||' '||valor_metro_interno||' '||valor_barra_interno||' '||vendido_por||' '||medida_barra_m, ', ' order by codigo) from orcamentista_tabela_item where codigo in ('8440','8441')")" '8440 58.80 9.80 58.80 barra 6, 8441 142.80 23.80 142.80 barra 6'
caso 'as 5 ferragens Celsus com o bruto' "$(q p1 "select string_agg(codigo||' '||custo, ', ' order by codigo) from orcamentista_tabela_item where tabela_id='41049655-d22f-473c-be1d-2fea6ee5d348' and codigo in ('17506','21500','21501','17725','12058')")" '12058 1.94, 17506 120.44, 17725 70.72, 21500 221.83, 21501 264.69'
caso 'a referência 8431 sobra só no reforço Wolff' "$(q p1 "select string_agg(tabela_id::text, ',') from orcamentista_tabela_item where referencia_perfil='8431'")" 'a3d82a15-e07e-4c47-8509-552b4d58b0e4'
caso 'a cremona 8431 mantém código e preço' "$(q p1 "select codigo||' '||custo||' '||coalesce(referencia_perfil,'(nula)') from orcamentista_tabela_item where tabela_id='41049655-d22f-473c-be1d-2fea6ee5d348' and codigo='8431'")" '8431 284.93 (nula)'
caso 'o tempo de 400 min da DP - L60 5 FOLHAS, no motor' "$(q p1 "select tempo_fabricacao_min||' '||coalesce(tabela_id::text,'-') from orcamentista_motor_tipologia_tempo where tipologia='DP - L60 5 FOLHAS'")" '400 -'
caso 'a DP-39 continua com 63' "$(q p1 "select tempo_fabricacao_min from orcamentista_motor_tipologia_tempo where tipologia='DP-39'")" '63'
caso 'ROL-129: líquido 51,03 pela cascata' "$(q p1 "select custo||' '||round(custo_liquido,2)||' '||credito_pct from orcamentista_tabela_item where codigo='ROL-129'")" '63.90 51.03 20.14'
caso 'os líquidos do pedido pela cascata 12 → 9,25' "$(q p1 "select string_agg(codigo||'='||round(custo*0.88*0.9075,2), ' ' order by codigo) from orcamentista_tabela_item where codigo in ('8440','8441','17506','21500','21501','12058','17725')")" '12058=1.55 17506=96.18 17725=56.48 21500=177.15 21501=211.38 8440=46.96 8441=114.04'
caso 'contagens: 74 / 256 / 33' "$(q p1 "select string_agg(n::text, ' ' order by t) from (select tabela_id t, count(*) n from orcamentista_tabela_item group by 1) x")" '256 74 33'
# 2. reaplicar: a guarda aborta e nada muda
caso 'reaplicar aborta pela guarda' "$(aplica p1)" 'abortou'
caso 'reaplicar não duplica' "$(q p1 "select count(*) from orcamentista_tabela_item")" '363'
# 3. a guarda pega cada estado inesperado, sem gravar nada
base p2; q p2 "update orcamentista_tabela set vigente=false where id='a3d82a15-e07e-4c47-8509-552b4d58b0e4'" >/dev/null
caso 'tabela REFORCO não vigente: aborta' "$(aplica p2)" 'abortou'
caso '... e nada foi gravado' "$(q p2 "select count(*) from orcamentista_tabela_item")" '355'
base p3; q p3 "update orcamentista_tabela_item set referencia_perfil=null where codigo='8431' and tabela_id='41049655-d22f-473c-be1d-2fea6ee5d348'" >/dev/null
caso 'cremona 8431 já corrigida: aborta' "$(aplica p3)" 'abortou'
base p4; q p4 "insert into orcamentista_motor_tipologia_tempo (motor_id, tipologia, tempo_fabricacao_min, tempo_origem) values ('259035a9-2448-4b2a-81fa-5626e5fa985b','DP - L60 5 FOLHAS',90,'x')" >/dev/null
caso 'tempo já gravado: aborta (não sobrescreve)' "$(aplica p4)" 'abortou'
caso '... e o tempo antigo fica' "$(q p4 "select tempo_fabricacao_min from orcamentista_motor_tipologia_tempo where tipologia='DP - L60 5 FOLHAS'")" '90'
base p5; q p5 "delete from orcamentista_motor_tipologia_detalhe where tipologia='DP - L60 5 FOLHAS'" >/dev/null
caso 'tipologia fora do motor: aborta' "$(aplica p5)" 'abortou'
base p6; q p6 "insert into orcamentista_tabela_item (tabela_id, codigo, custo) values ('df6ca6da-fce3-5b27-b57f-6639d030ceeb','ROL-129',1)" >/dev/null
caso 'ROL-129 já existe: aborta' "$(aplica p6)" 'abortou'

for d in p1 p2 p3 p4 p5 p6; do $P -c "drop database if exists $d" >/dev/null 2>&1; done
echo "falhas: $falhas"; [ $falhas -eq 0 ]
