-- As vertentes dos casos (depois da 000400 aplicada).
insert into public.mao_de_obra_produtiva (id, tenant_id, nome, principal, ordem, funcionarios, horas_mensais_por_funcionario, arquivada_em) values
  ('aaaaaaaa-0000-0000-0000-0000000000a0', 'aaaaaaaa-0000-0000-0000-000000000001', 'Esquadrias', true, 1, null, null, null),
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000001', 'Alumínio', false, 2, 2, 200, null),
  ('aaaaaaaa-0000-0000-0000-0000000000a2', 'aaaaaaaa-0000-0000-0000-000000000001', 'Arquivada', false, 3, 1, 100, now()),
  ('bbbbbbbb-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-000000000002', 'Vidro', false, 2, 1, 100, null);
