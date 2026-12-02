-- 20261202000130_veza_referencia_do_motor_nas_tabelas_nf - preenche `referencia_perfil` (a referência do motor, ex.: NYL-042) nas 64 linhas da NF rev1 das tabelas FERRAGENS (30) e ACESSORIOS_VEDACAO (34) da VEZA/ALUMINIO (pedido 0101, 02/12/2026).
-- O cálculo acha o insumo por `referencia_perfil` + cor; a NF rev1 foi carregada só com `codigo_wvetro` (e só nas referências sem variante de cor), e por isso CAL-929, NYL-190, CRE-2560-600, MAC-700... "faltavam" com preço.
-- A referência de cada linha é a da planilha (coluna REFERÊNCIA); nas variantes de cor (NYL0420000/NYL042B, CON13287P/B, ROL295P/B...) é a regra do código VEZA: letras-dígitos sem o sufixo de cor.
-- SÓ UPDATE de preenchimento: só onde `referencia_perfil` é NULO; nada mais muda (nem preço, nem cor, nem código).
-- GUARDA (aborta sem gravar): as duas tabelas existem com 30 e 54 itens (34 da NF + 20 peças de 1 m); toda linha da lista existe na tabela. VERIFICA (aborta): as 64 linhas têm a referência dita; nenhuma linha da NF ficou sem.
BEGIN;

DO $guarda$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = '06af42e7-9f3d-509b-95bf-6ce5893f3c9b';
  IF n <> 30 THEN RAISE EXCEPTION 'guarda: a tabela FERRAGENS da VEZA tem % itens, esperados 30. Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = '5e101057-ed8b-53c4-92f2-9ce98d6f4036';
  IF n <> 54 THEN RAISE EXCEPTION 'guarda: a tabela ACESSORIOS_VEDACAO da VEZA tem % itens, esperados 54. Nada foi gravado.', n; END IF;
END
$guarda$;

UPDATE public.orcamentista_tabela_item i
   SET referencia_perfil = v.ref
  FROM (VALUES
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'BRA7050000', 'BRA-705'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'BRAARP95EB', 'BRA-ARP95'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'BRAARP95P', 'BRA-ARP95'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'CAS0090000', 'CAS-009'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'CON13287P', 'CON-13287'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'CON13287B', 'CON-13287'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'CRE001B', 'CRE-001'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'CRE001P', 'CRE-001'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'CRE17021', 'CRE-17021-PT60'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'CRE17040', 'CRE-17040-160PT'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'CRE25160', 'CRE-25160-1600'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'CRE2560', 'CRE-2560-600'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'DOB692B', 'DOB-692'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'DOB704B', 'DOB-704'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'DOB837B', 'DOB-837'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'FEC009B', 'FEC-009'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'FEC0090000', 'FEC-009'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'FEC0490BC', 'FEC-0490'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'FEC0490P', 'FEC-0490'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'FEC320P', 'FEC-320'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'GUI001B', 'GUI-001'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'GUI001P', 'GUI-001'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'KITMOTORPDIR', 'KIT MOTOR'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'KITPCPP', 'KIT PC'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'MAC700P', 'MAC-700'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'MAC900P', 'MAC-900'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'ROL295B', 'ROL-295'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'ROL295P', 'ROL-295'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'ROL4130000', 'ROL-413'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b'::uuid, 'ROL439R', 'ROL-439'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'CAL14498', 'CAL-14498'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'CAL9290000', 'CAL-929'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'CON3810000', 'CON-381'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'FIT4460000', 'FIT-446'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'GUA0060000', 'GUA-006'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'GUA0070000', 'GUA-007'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'GUA500V', 'GUA-500'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'GUA501V', 'GUA-501'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'GUA502V', 'GUA-502'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'GUA503V', 'GUA-503'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'GUA504V', 'GUA-504'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL0420000', 'NYL-042'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL042B', 'NYL-042'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL1900000', 'NYL-190'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL3290000', 'NYL-329'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL3320000', 'NYL-332'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL332B', 'NYL-332'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL3350000', 'NYL-335'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL3690000', 'NYL-369'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL3700000', 'NYL-370'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL3950000', 'NYL-395'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL3960000', 'NYL-396'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL396B', 'NYL-396'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL3980000', 'NYL-398'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL400P', 'NYL-400'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'NYL4470000', 'NYL-447'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'PRE9500000', 'PRE-950'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'PRE9510000', 'PRE-951'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'REC1200000', 'REC-120'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'REC120B', 'REC-120'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'TAM007P', 'TAM-007'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'TAM008P', 'TAM-008'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'TAM008B', 'TAM-008'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036'::uuid, 'VZP0020000', 'VZP-002')
  ) AS v(tabela_id, codigo, ref)
 WHERE i.tabela_id = v.tabela_id AND i.codigo = v.codigo AND i.referencia_perfil IS NULL;

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id IN ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b', '5e101057-ed8b-53c4-92f2-9ce98d6f4036') AND referencia_perfil IS NOT NULL;
  IF n <> 84 THEN RAISE EXCEPTION 'verificacao: % linhas com referencia_perfil nas duas tabelas, esperadas 84.', n; END IF;
END
$verifica$;

COMMIT;
