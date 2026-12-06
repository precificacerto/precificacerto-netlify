-- CASOS do harness da 20261206000300. Cada caso é um bloco que levanta 'FALHOU ...' se o esperado não acontece.
-- O executor roda cada caso numa transação própria e desfaz no fim, então um caso não vê o que o outro gravou.
-- Separador: a linha "-- CASO <n>: <nome>".

-- CASO 1: o catálogo tem os 4 setores e só o COMERCIAL nasce implantado
do $c$ begin
  if (select string_agg(chave || ':' || implantado, ',' order by ordem) from public.orquestrador_setor)
     is distinct from 'COMERCIAL:true,PRODUCAO:false,FISCAL:false,FINANCEIRO:false' then
    raise exception 'FALHOU caso 1: catalogo = %', (select string_agg(chave || ':' || implantado, ',' order by ordem) from public.orquestrador_setor);
  end if;
end $c$;

-- CASO 2: o padrão tem os 4 setores, e o COMERCIAL traz os gatilhos medidos nas conversas ("atualizar", "complemento")
do $c$ begin
  if (select count(*) from public.orquestrador_setor_padrao) <> 4 then raise exception 'FALHOU caso 2: padrao sem 4 linhas'; end if;
  if not (select gatilhos @> array['atualizar', 'complemento'] from public.orquestrador_setor_padrao where setor = 'COMERCIAL') then
    raise exception 'FALHOU caso 2: gatilhos do COMERCIAL sem atualizar/complemento';
  end if;
end $c$;

-- CASO 3: atribuição no COMERCIAL é recusada (o Comercial lê a autorização de sempre)
do $c$ begin
  begin
    insert into public.orquestrador_atribuicao (tenant_id, setor, remetente_id, nivel)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'COMERCIAL', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'CONSULTAR');
    raise exception 'FALHOU caso 3: aceitou atribuicao no COMERCIAL';
  exception when check_violation then null;
  end;
end $c$;

-- CASO 4: nível fora da lista é recusado; nível da lista é aceito
do $c$ begin
  begin
    insert into public.orquestrador_atribuicao (tenant_id, setor, remetente_id, nivel)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'FISCAL', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'ADMIN');
    raise exception 'FALHOU caso 4: aceitou nivel ADMIN';
  exception when check_violation then null;
  end;
  insert into public.orquestrador_atribuicao (tenant_id, setor, remetente_id, nivel)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'FISCAL', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'PREPARAR');
end $c$;

-- CASO 5: remetente de OUTRA empresa não pode ser atribuído (FK composta)
do $c$ begin
  begin
    insert into public.orquestrador_atribuicao (tenant_id, setor, remetente_id, nivel)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'FISCAL', 'bbbbbbbb-0000-0000-0000-0000000000a1', 'CONSULTAR');
    raise exception 'FALHOU caso 5: aceitou remetente da empresa B na empresa A';
  exception when foreign_key_violation then null;
  end;
end $c$;

-- CASO 6: responsável de OUTRA empresa é recusado; o da mesma empresa é aceito
do $c$ begin
  begin
    insert into public.orquestrador_setor_empresa (tenant_id, setor, habilitado, responsavel_employee_id)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'FISCAL', true, 'bbbbbbbb-0000-0000-0000-0000000000e1');
    raise exception 'FALHOU caso 6: aceitou responsavel da empresa B';
  exception when foreign_key_violation then null;
  end;
  insert into public.orquestrador_setor_empresa (tenant_id, setor, habilitado, responsavel_employee_id)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'FISCAL', true, 'aaaaaaaa-0000-0000-0000-0000000000e1');
end $c$;

-- CASO 7: excluir o funcionário responsável deixa o setor sem responsável, mas a linha da empresa fica
do $c$ begin
  insert into public.orquestrador_setor_empresa (tenant_id, setor, habilitado, responsavel_employee_id, substituto_employee_id)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'PRODUCAO', true, 'aaaaaaaa-0000-0000-0000-0000000000e1', 'aaaaaaaa-0000-0000-0000-0000000000e2');
  delete from public.employees where id = 'aaaaaaaa-0000-0000-0000-0000000000e1';
  if (select responsavel_employee_id is null and substituto_employee_id is not null and habilitado
        from public.orquestrador_setor_empresa where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000001' and setor = 'PRODUCAO') is not true then
    raise exception 'FALHOU caso 7: a exclusao do responsavel nao deixou so ele nulo';
  end if;
end $c$;

-- CASO 8: substituto igual ao responsável é recusado
do $c$ begin
  begin
    insert into public.orquestrador_setor_empresa (tenant_id, setor, responsavel_employee_id, substituto_employee_id)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'FINANCEIRO', 'aaaaaaaa-0000-0000-0000-0000000000e2', 'aaaaaaaa-0000-0000-0000-0000000000e2');
    raise exception 'FALHOU caso 8: aceitou substituto igual ao responsavel';
  exception when check_violation then null;
  end;
end $c$;

-- CASO 9: setor_pretendido só com SEM_PERMISSAO; confiança fora de 0..1 recusada; modo fora da lista recusado
do $c$ begin
  begin
    insert into public.orquestrador_roteamento (mensagem_id, tenant_id, setor, regra, setor_pretendido, modo)
    values ('aaaaaaaa-0000-0000-0000-0000000000d1', 'aaaaaaaa-0000-0000-0000-000000000001', 'COMERCIAL', 'GATILHO', 'FISCAL', 'SOMBRA');
    raise exception 'FALHOU caso 9: aceitou setor_pretendido com regra GATILHO';
  exception when check_violation then null;
  end;
  begin
    insert into public.orquestrador_roteamento (mensagem_id, tenant_id, setor, regra, confianca, modo)
    values ('aaaaaaaa-0000-0000-0000-0000000000d1', 'aaaaaaaa-0000-0000-0000-000000000001', 'COMERCIAL', 'CLASSIFICADOR', 1.5, 'SOMBRA');
    raise exception 'FALHOU caso 9: aceitou confianca 1.5';
  exception when check_violation or numeric_value_out_of_range then null;
  end;
  begin
    insert into public.orquestrador_roteamento (mensagem_id, tenant_id, setor, regra, modo)
    values ('aaaaaaaa-0000-0000-0000-0000000000d1', 'aaaaaaaa-0000-0000-0000-000000000001', 'COMERCIAL', 'UNICO', 'TESTE');
    raise exception 'FALHOU caso 9: aceitou modo TESTE';
  exception when check_violation then null;
  end;
  insert into public.orquestrador_roteamento (mensagem_id, tenant_id, setor, regra, setor_pretendido, modo)
  values ('aaaaaaaa-0000-0000-0000-0000000000d1', 'aaaaaaaa-0000-0000-0000-000000000001', null, 'SEM_PERMISSAO', 'FINANCEIRO', 'SOMBRA');
end $c$;

-- CASO 10: o roteamento não tem coluna de texto, e excluir a mensagem leva a decisão junto
do $c$ begin
  if exists (select 1 from information_schema.columns where table_name = 'orquestrador_roteamento' and data_type = 'text'
              and column_name not in ('setor', 'regra', 'setor_pretendido', 'modo')) then
    raise exception 'FALHOU caso 10: o roteamento tem coluna de texto livre';
  end if;
  insert into public.orquestrador_roteamento (mensagem_id, tenant_id, setor, regra, modo)
  values ('aaaaaaaa-0000-0000-0000-0000000000d1', 'aaaaaaaa-0000-0000-0000-000000000001', 'COMERCIAL', 'UNICO', 'SOMBRA');
  delete from public.orcamentista_mensagem where id = 'aaaaaaaa-0000-0000-0000-0000000000d1';
  if exists (select 1 from public.orquestrador_roteamento) then raise exception 'FALHOU caso 10: a decisao ficou orfa'; end if;
end $c$;

-- CASO 11: passagem com envio precisa de destinatário; motivo fora da lista recusado; assunto vazio recusado
do $c$ begin
  begin
    insert into public.orquestrador_passagem (tenant_id, setor, remetente_id, assunto, motivo, enviado_em)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'COMERCIAL', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'levantamento 39', 'LACO', now());
    raise exception 'FALHOU caso 11: aceitou envio sem destinatario';
  exception when check_violation then null;
  end;
  begin
    insert into public.orquestrador_passagem (tenant_id, setor, remetente_id, assunto, motivo)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'COMERCIAL', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'levantamento 39', 'QUALQUER');
    raise exception 'FALHOU caso 11: aceitou motivo fora da lista';
  exception when check_violation then null;
  end;
  begin
    insert into public.orquestrador_passagem (tenant_id, setor, remetente_id, assunto, motivo)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'COMERCIAL', 'aaaaaaaa-0000-0000-0000-0000000000a1', '', 'LACO');
    raise exception 'FALHOU caso 11: aceitou assunto vazio';
  exception when check_violation then null;
  end;
  insert into public.orquestrador_passagem (tenant_id, setor, remetente_id, assunto, motivo, enviado_para_employee_id, enviado_em)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'COMERCIAL', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'levantamento 39', 'LACO',
          'aaaaaaaa-0000-0000-0000-0000000000e2', now());
end $c$;

-- CASO 12: anon e authenticated não leem nem gravam nenhuma das seis tabelas
do $c$
declare t text;
begin
  foreach t in array array['orquestrador_setor', 'orquestrador_setor_padrao', 'orquestrador_setor_empresa',
                           'orquestrador_atribuicao', 'orquestrador_roteamento', 'orquestrador_passagem'] loop
    if has_table_privilege('anon', 'public.' || t, 'SELECT') or has_table_privilege('authenticated', 'public.' || t, 'SELECT')
       or has_table_privilege('authenticated', 'public.' || t, 'INSERT') then
      raise exception 'FALHOU caso 12: % acessivel por anon ou authenticated', t;
    end if;
  end loop;
end $c$;

-- CASO 13: excluir o remetente leva as atribuições dele
do $c$ begin
  insert into public.orquestrador_atribuicao (tenant_id, setor, remetente_id, nivel)
  values ('bbbbbbbb-0000-0000-0000-000000000002', 'FINANCEIRO', 'bbbbbbbb-0000-0000-0000-0000000000a1', 'CONSULTAR');
  delete from public.orcamentista_remetente_autorizado where id = 'bbbbbbbb-0000-0000-0000-0000000000a1';
  if exists (select 1 from public.orquestrador_atribuicao where tenant_id = 'bbbbbbbb-0000-0000-0000-000000000002') then
    raise exception 'FALHOU caso 13: a atribuicao ficou sem remetente';
  end if;
end $c$;
