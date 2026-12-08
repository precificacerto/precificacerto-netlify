#!/usr/bin/env bash
# Prova da 20261204000700 (o perfil do vendedor por familia). Postgres local do harness; NAO toca producao. Sai com o numero de falhas.
set -u
cd "$(dirname "$0")"
M=${1:-../../../supabase/migrations/20261204000700_perfil_do_vendedor_por_familia.sql}
P="psql -h /tmp/harness-pg -p 54329 -U postgres -qAtX"
D=h_perfil_por_familia
F=0; ok(){ echo "ok   $1"; }; ruim(){ echo "FALHA $1"; F=$((F+1)); }
caso(){ [ "$2" = "$3" ] && ok "$1" || ruim "$1 — esperado [$3], veio [$2]"; }
base(){ $P -c "drop database if exists $D" postgres >/dev/null 2>&1; $P -c "create database $D" postgres >/dev/null; $P -d $D -v ON_ERROR_STOP=1 -f 00_base.sql >/dev/null 2>&1 || { echo BASE; exit 99; }; }
q(){ $P -d $D -c "$1" 2>&1 | tr '\n' ' ' | sed 's/ *$//'; }
erro(){ $P -d $D -c "$1" 2>&1 | grep -oE 'perfil do vendedor: [^.]*|violates check constraint "[a-z_0-9]+"' | head -1; }
T="'20e08592-f957-4e72-b7eb-251387e34eb9'"; E="'a4d39679-da09-43e2-b97e-f9f2b783e7a6'"; U="'7a32fbd1-2b58-4e12-89f1-6604d086f1a0'"
g(){ echo "select orcamentista_gravar_perfil_do_vendedor($1, $2, $3, $4, '$5'::jsonb)"; }

base
$P -d $D -v ON_ERROR_STOP=1 -f $M >/dev/null 2>&1 && ok aplica || ruim aplica
caso 'semeou 4 linhas, uma por familia da empresa' "$(q "select string_agg(familia, ',' order by familia) from orcamentista_vendedor_perfil_familia")" 'ALUMINIO,PORTA_INTERNA_MJ,PORTA_INTERNA_NV,PVC'
caso '... com os valores do perfil unico' "$(q "select count(*) from orcamentista_vendedor_perfil_familia where (comissao_percentual,comissao_modo,reserva_tecnica_percentual,lucro_projetado_percentual)=(5,'PROPORCIONAL',1,10)")" 4
caso '... e 4 linhas de log com a origem' "$(q "select count(*) from superadmin_alteracao_log where depois->>'origem' like 'semeio 20261204000700%' and antes is null and tenant_id=$T")" 4
caso 'a familia da outra empresa nao ganhou o perfil' "$(q "select count(*) from orcamentista_vendedor_perfil_familia where familia='OUTRA'")" 0
$P -d $D -v ON_ERROR_STOP=1 -f $M >/dev/null 2>&1 && ok reaplica || ruim reaplica
caso 'reaplicar nao semeia nem loga de novo' "$(q "select count(*) from orcamentista_vendedor_perfil_familia")|$(q "select count(*) from superadmin_alteracao_log")" '4|4'
caso 'RLS ligada' "$(q "select relrowsecurity from pg_class where relname='orcamentista_vendedor_perfil_familia'")" t
caso 'anon nao le a tabela (o privilegio padrao revogado)' "$(q "select has_table_privilege('anon','orcamentista_vendedor_perfil_familia','SELECT') or has_table_privilege('authenticated','orcamentista_vendedor_perfil_familia','SELECT')")" f
caso 'a funcao fechada a authenticated' "$(q "select has_function_privilege('authenticated','orcamentista_gravar_perfil_do_vendedor(uuid,uuid,uuid,text,jsonb)','EXECUTE')")" f
caso '... e aberta ao service_role' "$(q "select has_function_privilege('service_role','orcamentista_gravar_perfil_do_vendedor(uuid,uuid,uuid,text,jsonb)','EXECUTE')")" t

# a funcao
caso 'grava a comissao do PVC, mantem o resto' "$(q "$(g $T $U $E "'PVC'" '{"comissao_percentual": 7}')->>'comissao_percentual'"; q "select comissao_percentual||'/'||comissao_modo||'/'||reserva_tecnica_percentual||'/'||lucro_projetado_percentual from orcamentista_vendedor_perfil_familia where familia='PVC'")" '77/PROPORCIONAL/1/10'
caso '... o aluminio nao mudou' "$(q "select comissao_percentual from orcamentista_vendedor_perfil_familia where familia='ALUMINIO'")" 5
caso 'null limpa' "$(q "$(g $T $U $E "'PVC'" '{"lucro_projetado_percentual": null}')->>'lucro_projetado_percentual'" ; q "select lucro_projetado_percentual is null from orcamentista_vendedor_perfil_familia where familia='PVC'")" 't'
caso 'loga antes e depois' "$(q "select (antes->>'comissao_percentual')||'>'||(depois->>'comissao_percentual') from superadmin_alteracao_log where tabela='orcamentista_vendedor_perfil_familia' and antes is not null order by em, depois->>'atualizado_em' limit 1")" '5>7'
caso 'vendedor novo numa familia nasce a linha' "$(q "$(g $T $U "'b0000000-0000-0000-0000-000000000002'" "'ALUMINIO'" '{"comissao_modo": "CONGELADA"}')->>'comissao_modo'")" CONGELADA
caso 'super admin de fora grava' "$(q "$(g $T "'55555555-5555-5555-5555-555555555555'" $E "'ALUMINIO'" '{"comissao_percentual": 3}')->>'comissao_percentual'")" 3
caso 'usuario de outra empresa recusa' "$(erro "$(g $T "'99999999-9999-9999-9999-999999999999'" $E "'PVC'" '{"comissao_percentual": 1}')")" 'perfil do vendedor: o autor nao e desta empresa'
caso 'funcionario de outra empresa recusa' "$(erro "$(g $T $U "'c0000000-0000-0000-0000-000000000003'" "'PVC'" '{"comissao_percentual": 1}')")" 'perfil do vendedor: funcionario nao encontrado nesta empresa'
caso 'familia fora do catalogo recusa' "$(erro "$(g $T $U $E "'XYZ'" '{}')")" 'perfil do vendedor: a familia XYZ nao existe no catalogo'
caso 'familia que a empresa nao usa recusa' "$(erro "$(g $T $U $E "'OUTRA'" '{}')")" 'perfil do vendedor: a familia OUTRA nao e usada por esta empresa'
caso 'campo desconhecido recusa' "$(erro "$(g $T $U $E "'PVC'" '{"margem": 1}')")" 'perfil do vendedor: campo desconhecido "margem"'
caso 'texto no percentual recusa' "$(erro "$(g $T $U $E "'PVC'" '{"comissao_percentual": "5"}')")" 'perfil do vendedor: o valor de comissao_percentual esta no formato errado'
caso 'percentual acima de 100 recusa pela CHECK' "$(erro "$(g $T $U $E "'PVC'" '{"comissao_percentual": 101}')" | grep -c violates)" 1
caso 'modo fora da lista recusa pela CHECK' "$(erro "$(g $T $U $E "'PVC'" '{"comissao_modo": "OUTRO"}')" | grep -c violates)" 1

# guardas
base; $P -d $D -c "create table orcamentista_vendedor_perfil_familia (x int)" >/dev/null
caso 'guarda: tabela com outra forma aborta' "$($P -d $D -f $M 2>&1 | grep -oE 'guarda: [^.]*' | head -1)" 'guarda: a orcamentista_vendedor_perfil_familia ja existe com outra forma'
base; $P -d $D -c "drop table orcamentista_vendedor_perfil" >/dev/null
caso 'guarda: sem o perfil unico aborta' "$($P -d $D -f $M 2>&1 | grep -oE 'guarda: falta\(m\) [a-z_.]*' | head -1)" 'guarda: falta(m) public.orcamentista_vendedor_perfil'
caso '... e nada foi criado' "$(q "select to_regclass('public.orcamentista_vendedor_perfil_familia') is null")" t
echo "falhas=$F"; exit $F
