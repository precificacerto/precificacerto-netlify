-- CASOS do harness da 20261208000400. Cada caso é um bloco que levanta 'FALHOU ...' se o esperado não acontece.
-- O executor roda cada caso numa transação própria e desfaz no fim, então um caso não vê o que o outro gravou.
-- Separador: a linha "-- CASO <n>: <nome>". A: aaaaaaaa-…-001; B: bbbbbbbb-…-002.

-- CASO 1: a principal guarda só o rótulo; com minutos próprios é recusada
do $c$ begin
  insert into public.mao_de_obra_produtiva (tenant_id, nome, principal) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Esquadrias', true);
  begin
    insert into public.mao_de_obra_produtiva (tenant_id, nome, principal, funcionarios, horas_mensais_por_funcionario)
    values ('bbbbbbbb-0000-0000-0000-000000000002', 'Principal', true, 2, 176);
    raise exception 'FALHOU caso 1: aceitou principal com minutos proprios';
  exception when check_violation then null;
  end;
end $c$;

-- CASO 2: a secundária sem funcionários ou sem horas é recusada; com os dois, aceita
do $c$ begin
  begin
    insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Alumínio', 3);
    raise exception 'FALHOU caso 2: aceitou secundaria sem horas';
  exception when check_violation then null;
  end;
  begin
    insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios, horas_mensais_por_funcionario) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Alumínio', 0, 176);
    raise exception 'FALHOU caso 2: aceitou secundaria com zero funcionarios';
  exception when check_violation then null;
  end;
  insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios, horas_mensais_por_funcionario) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Alumínio', 3, 176);
end $c$;

-- CASO 3: duas principais na mesma empresa são recusadas; uma em cada empresa, aceitas
do $c$ begin
  insert into public.mao_de_obra_produtiva (tenant_id, nome, principal) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Principal', true);
  insert into public.mao_de_obra_produtiva (tenant_id, nome, principal) values ('bbbbbbbb-0000-0000-0000-000000000002', 'Principal', true);
  begin
    insert into public.mao_de_obra_produtiva (tenant_id, nome, principal) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Outra', true);
    raise exception 'FALHOU caso 3: aceitou duas principais';
  exception when unique_violation then null;
  end;
end $c$;

-- CASO 4: rótulo repetido (sem diferença de maiúscula) é recusado; arquivada libera o rótulo; espaço na ponta é recusado
do $c$ begin
  insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios, horas_mensais_por_funcionario) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Vidro', 1, 100);
  begin
    insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios, horas_mensais_por_funcionario) values ('aaaaaaaa-0000-0000-0000-000000000001', 'VIDRO', 1, 100);
    raise exception 'FALHOU caso 4: aceitou rotulo repetido';
  exception when unique_violation then null;
  end;
  update public.mao_de_obra_produtiva set arquivada_em = now() where nome = 'Vidro';
  insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios, horas_mensais_por_funcionario) values ('aaaaaaaa-0000-0000-0000-000000000001', 'VIDRO', 1, 100);
  begin
    insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios, horas_mensais_por_funcionario) values ('aaaaaaaa-0000-0000-0000-000000000001', ' Serralheria', 1, 100);
    raise exception 'FALHOU caso 4: aceitou rotulo com espaco na ponta';
  exception when check_violation then null;
  end;
end $c$;

-- CASO 5: lançamento aponta vertente da própria empresa; de OUTRA empresa é recusado pela FK composta
do $c$ declare v uuid; begin
  insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios, horas_mensais_por_funcionario)
  values ('bbbbbbbb-0000-0000-0000-000000000002', 'Alumínio B', 2, 160) returning id into v;
  begin
    update public.cash_entries set mao_de_obra_id = v where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000001' and expense_group = 'MAO_DE_OBRA_PRODUTIVA';
    raise exception 'FALHOU caso 5: aceitou vertente de outra empresa';
  exception when foreign_key_violation then null;
  end;
  insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios, horas_mensais_por_funcionario)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'Alumínio', 2, 160) returning id into v;
  update public.cash_entries set mao_de_obra_id = v where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000001' and expense_group = 'MAO_DE_OBRA_PRODUTIVA';
  if (select count(*) from public.cash_entries where mao_de_obra_id = v) <> 1 then raise exception 'FALHOU caso 5: nao gravou a vertente propria'; end if;
end $c$;

-- CASO 6: vertente em lançamento de outro grupo é recusada
do $c$ declare v uuid; begin
  insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios, horas_mensais_por_funcionario)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'Alumínio', 2, 160) returning id into v;
  begin
    update public.cash_entries set mao_de_obra_id = v where expense_group = 'DESPESA_FIXA';
    raise exception 'FALHOU caso 6: aceitou vertente na despesa fixa';
  exception when check_violation then null;
  end;
end $c$;

-- CASO 7: vertente com lançamento não se apaga (arquiva-se)
do $c$ declare v uuid; begin
  insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios, horas_mensais_por_funcionario)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'Alumínio', 2, 160) returning id into v;
  update public.cash_entries set mao_de_obra_id = v where expense_group = 'MAO_DE_OBRA_PRODUTIVA';
  begin
    delete from public.mao_de_obra_produtiva where id = v;
    raise exception 'FALHOU caso 7: apagou vertente com lancamento';
  exception when restrict_violation then null;  -- ON DELETE RESTRICT levanta 23001, não 23503
  end;
end $c$;

-- CASO 8: a família aponta vertente da própria empresa; de outra empresa é recusada
do $c$ declare v uuid; w uuid; begin
  insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios, horas_mensais_por_funcionario)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'Alumínio', 2, 160) returning id into v;
  insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios, horas_mensais_por_funcionario)
  values ('bbbbbbbb-0000-0000-0000-000000000002', 'Alumínio', 2, 160) returning id into w;
  update public.orcamentista_materia_prima set mao_de_obra_id = v where id = 'aaaaaaaa-0000-0000-0000-0000000000f1';
  begin
    update public.orcamentista_materia_prima set mao_de_obra_id = w where id = 'aaaaaaaa-0000-0000-0000-0000000000f1';
    raise exception 'FALHOU caso 8: aceitou vertente de outra empresa na familia';
  exception when foreign_key_violation then null;
  end;
end $c$;

-- CASO 9: authenticated lê só as vertentes da própria empresa
do $c$ begin
  insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios, horas_mensais_por_funcionario) values
    ('aaaaaaaa-0000-0000-0000-000000000001', 'Alumínio', 2, 160), ('bbbbbbbb-0000-0000-0000-000000000002', 'Vidro B', 1, 100);
  perform set_config('harness.tenant', 'aaaaaaaa-0000-0000-0000-000000000001', true);
  set local role authenticated;
  if (select string_agg(nome, ',') from public.mao_de_obra_produtiva) is distinct from 'Alumínio' then
    raise exception 'FALHOU caso 9: authenticated de A leu %', (select string_agg(nome, ',') from public.mao_de_obra_produtiva);
  end if;
  reset role;
end $c$;

-- CASO 10: authenticated não grava (só a rota, com service_role)
do $c$ begin
  perform set_config('harness.tenant', 'aaaaaaaa-0000-0000-0000-000000000001', true);
  set local role authenticated;
  begin
    insert into public.mao_de_obra_produtiva (tenant_id, nome, funcionarios, horas_mensais_por_funcionario) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Alumínio', 2, 160);
    raise exception 'FALHOU caso 10: authenticated gravou';
  exception when insufficient_privilege then null;
  end;
  reset role;
end $c$;

-- CASO 11: anon não lê
do $c$ begin
  set local role anon;
  begin
    perform count(*) from public.mao_de_obra_produtiva;
    raise exception 'FALHOU caso 11: anon leu';
  exception when insufficient_privilege then null;
  end;
  reset role;
end $c$;

-- CASO 12: os lançamentos e famílias de antes continuam sem vertente (= principal)
do $c$ begin
  if exists (select 1 from public.cash_entries where mao_de_obra_id is not null) then raise exception 'FALHOU caso 12: lancamento ganhou vertente'; end if;
  if exists (select 1 from public.orcamentista_materia_prima where mao_de_obra_id is not null) then raise exception 'FALHOU caso 12: familia ganhou vertente'; end if;
end $c$;
