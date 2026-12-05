#!/bin/bash
# HARNESS da migração 20261205000300 (texto dos agentes por passo). NÃO TOCA PRODUÇÃO. Base mínima do harness do catálogo de agentes + a semente
# 20261204001300; depois a migração nova. Casos: (A) aplica e o texto montado de cada agente tem o md5 esperado; a 2ª aplicação aborta na guarda e não
# muda nada; (B) uma seção editada pelo super admin depois da semente faz a migração abortar, nomeada, sem gravar. Sai 1 se faltar ok.
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../../.." && pwd)
SEMENTE=$R/supabase/migrations/20261204001300_catalogo_de_agentes.sql; MIG=${1:-$R/supabase/migrations/20261205000300_textos_do_agente_por_passo.sql}
D=/tmp/harness-pg-agente-por-passo; export PGHOST=$D PGPORT=54337
if ! pg_isready -q 2>/dev/null; then rm -rf $D; mkdir -p $D; chown postgres $D 2>/dev/null; su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $D/data -A trust >/dev/null && /usr/lib/postgresql/16/bin/pg_ctl -D $D/data -o '-k $D -p 54337 -c listen_addresses=' -l $D/log start >/dev/null"; sleep 2; fi
P="psql -U postgres -q -X -v ON_ERROR_STOP=1"
OK=0; FALHA=0
ok() { echo "ok | $1"; OK=$((OK+1)); }; falhou() { echo "FALHOU | $1"; FALHA=$((FALHA+1)); }
novo_banco() { $P -d postgres -c "drop database if exists h_pp" -c "create database h_pp" >/dev/null || exit 2
  $P -d h_pp -f $R/scripts/harness/catalogo-de-agentes/00_base.sql >/dev/null || exit 2; $P -d h_pp -f "$SEMENTE" >/dev/null 2>&1 || { echo "SEMENTE FALHOU"; exit 2; }; }
MONTA="select agente||'/'||slot||'='||md5(string_agg(case when rn=1 then '' when em_branco_antes then E'\n\n' else E'\n' end || texto, '' order by ordem)) from (select *, row_number() over (partition by agente, slot order by ordem) rn from orcamentista_agente_secao) s group by agente, slot order by 1"
ESPERADO="BASE/UNICO=08ba089c54f324dd66f82e42c37d9c1e
LEVANTAMENTO/ANTES=0d99ef7bbe800be604aac632775d0410
LEVANTAMENTO/DEPOIS=1e4fcab443da5a68108711da3888a856
REDACAO/UNICO=81abe889a689c4aade094d718df980b3
REFERENCIA/UNICO=a7437b12e16edaf2dcf5784936edc1e7"
# (A)
novo_banco
ANTES=$($P -d h_pp -At -c "$MONTA")
echo "$ANTES" | grep -q "BASE/UNICO=f98c2652eb8cf2c5bb63c0855a95c96e" && ok "A0 a semente monta o texto de producao (md5 medido em 05/12/2026)" || falhou "A0 semente"
$P -d h_pp -f "$MIG" >/dev/null 2>/tmp/h_pp.err && ok "A1 aplica" || { falhou "A1 aplica"; cat /tmp/h_pp.err; }
[ "$($P -d h_pp -At -c "$MONTA")" = "$ESPERADO" ] && ok "A2 texto montado de cada agente = esperado" || falhou "A2 md5"
[ "$($P -d h_pp -At -c "select count(*) from orcamentista_agente_secao")" = 21 ] && ok "A3 21 secoes" || falhou "A3 contagem"
[ "$($P -d h_pp -At -c "select string_agg(agente||':'||ordem, ',' order by agente, ordem) from orcamentista_agente_secao")" = "BASE:1,BASE:2,BASE:3,BASE:4,BASE:5,BASE:6,BASE:7,BASE:8,BASE:9,BASE:10,LEVANTAMENTO:11,LEVANTAMENTO:12,LEVANTAMENTO:13,LEVANTAMENTO:14,LEVANTAMENTO:15,LEVANTAMENTO:16,LEVANTAMENTO:17,LEVANTAMENTO:18,LEVANTAMENTO:19,REDACAO:20,REFERENCIA:21" ] && ok "A4 ordem 1..21" || falhou "A4 ordem"
[ "$($P -d h_pp -At -c "select count(*) from superadmin_alteracao_log where chave='BASE+LEVANTAMENTO:por-passo' and antes is not null and depois is not null")" = 1 ] && ok "A5 log com antes e depois" || falhou "A5 log"
DEPOIS=$($P -d h_pp -At -c "$MONTA")
$P -d h_pp -f "$MIG" >/dev/null 2>/tmp/h_pp.err; grep -q "0140 guarda: esperava 19 secoes" /tmp/h_pp.err && ok "A6 2a aplicacao aborta na guarda" || falhou "A6 guarda"
[ "$($P -d h_pp -At -c "$MONTA")" = "$DEPOIS" ] && ok "A7 2a aplicacao nao muda nada" || falhou "A7"
# (B)
novo_banco
ID=$($P -d h_pp -At -c "select id from orcamentista_agente_secao where agente='BASE' and ordem=2")
$P -d h_pp -c "select superadmin_gravar_agente_secao('11111111-1111-1111-1111-111111111111', '$ID', 'texto editado pelo super admin')" >/dev/null
$P -d h_pp -f "$MIG" >/dev/null 2>/tmp/h_pp.err; grep -q "0140 guarda: ha secao editada" /tmp/h_pp.err && ok "B1 secao editada: aborta nomeada" || falhou "B1"
[ "$($P -d h_pp -At -c "select count(*)||':'||max(texto) filter (where ordem=2 and agente='BASE') from orcamentista_agente_secao")" = "19:texto editado pelo super admin" ] && ok "B2 nada gravado" || falhou "B2"
echo "ok=$OK falhou=$FALHA"; [ $FALHA -eq 0 ] && [ $OK -eq 10 ]
