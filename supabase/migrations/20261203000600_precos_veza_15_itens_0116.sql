-- 20261203000600 -- pedido 0116 (parte VEZA), dono do produto, 03/12/2026: precos VEZA dos 29 itens sem preco (preto e branco).
--
-- GRAVA DADO DO CATALOGO (sem tenant): ate 29 linhas na tabela vigente VEZA FERRAGENS aluminio (df6ca6da-fce3-5b27-b57f-6639d030ceeb). So INSERT se nao
-- existe (mesmo codigo, ou mesma referencia_perfil + cor). Nada e apagado, nada e recalculado para tras. A ALUMICONTE BRA-208 provisoria (20261203000500)
-- fica como esta; a VEZA e principal na cascata e passa a valer primeiro.
-- Fonte: cotacao VEZA enviada pelo PO em 03/12/2026. Preco BRUTO em `custo`, POR UNIDADE do motor (embalagem: custo = preco da embalagem / quantidade, e
-- `pacote` diz "N por embalagem na NF"). Cascata: ICMS 12 + PIS/COFINS 9,25 sobre o saldo = 20,14%, IPI 0. Unidade do motor ALU v2 conferida: braco = par
-- (qtd 1 ou Mh), tampa/contratesta/fecho/dobradica/fechadura = unidade (qtd 1 a 6 por esquadria).
BEGIN;

DO $guarda$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela WHERE id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND categoria_chave = 'FERRAGENS' AND familia = 'ALUMINIO' AND vigente) THEN
    RAISE EXCEPTION 'guarda: a tabela VEZA FERRAGENS vigente (df6ca6da-...) nao existe como esperado. Nada foi alterado.';
  END IF;
  IF (SELECT count(*) FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND codigo IN ('CON13287P', 'CON13287B', 'ROL295P', 'ROL295B')) <> 4 THEN
    RAISE EXCEPTION 'guarda: CON13287P/B e ROL295P/B (o formato de referencia) nao estao na VEZA FERRAGENS. Nada foi alterado.';
  END IF;
END
$guarda$;

INSERT INTO public.orcamentista_tabela_item
  (tabela_id, codigo, descricao, unidade, segmento, secao, vendido_por, cor, custo, pacote, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, credito_pct, credito_valor, custo_liquido, referencia_perfil)
SELECT 'df6ca6da-fce3-5b27-b57f-6639d030ceeb', v.codigo, v.descricao, 'UN', 'Ferragem', 'Cotacao VEZA enviada pelo PO em 03/12/2026', 'unidade', v.cor, v.custo, v.pacote,
       12, 9.25, 0, 20.14, v.custo * 20.14 / 100, v.custo - v.custo * 20.14 / 100, v.ref
  FROM (VALUES
  ('BRA2080000', U&'BRA\00C7O 400MM PRETO LINHA 25 (PAR)', 'PRETO', 41.00::numeric, 'BRA-208', NULL::text),
  ('BRA208B', U&'BRA\00C7O 400MM BRANCO LINHA 25 (PAR)', 'BRANCO', 41.00::numeric, 'BRA-208', NULL::text),
  ('BRA2110000', U&'BRA\00C7O 600MM PRETO LINHA 25 (PAR)', 'PRETO', 69.38::numeric, 'BRA-211', NULL::text),
  ('BRA211B', U&'BRA\00C7O 600MM BRANCO LINHA 25 (PAR)', 'BRANCO', 69.38::numeric, 'BRA-211', NULL::text),
  ('BRA4420000', U&'BRA\00C7O MAXIM-AR 900 MM REFOR\00C7ADO PRETO (PAR)', 'PRETO', 142.00::numeric, 'BRA-442', NULL::text),
  ('BRA442B', U&'BRA\00C7O MAXIM-AR 900 MM REFOR\00C7ADO BRANCO (PAR)', 'BRANCO', 142.00::numeric, 'BRA-442', NULL::text),
  ('BRA7020000', U&'BRA\00C7O MAXIM-AR SUPREMA 500MM PRETO (PAR)', 'PRETO', 55.00::numeric, 'BRA-702', NULL::text),
  ('BRA702B', U&'BRA\00C7O MAXIM-AR SUPREMA 500MM BRANCO (PAR)', 'BRANCO', 55.00::numeric, 'BRA-702', NULL::text),
  ('BRA7030000', U&'BRA\00C7O MAXIM-AR SUPREMA 750MM PRETO (PAR)', 'PRETO', 68.10::numeric, 'BRA-703', NULL::text),
  ('BRA703B', U&'BRA\00C7O MAXIM-AR SUPREMA 750MM BRANCO (PAR)', 'BRANCO', 68.10::numeric, 'BRA-703', NULL::text),
  ('BRA7250000', U&'BRA\00C7O MAXIM-AR SUPREMA 810MM PRETO (PAR)', 'PRETO', 86.60::numeric, 'BRA-725', NULL::text),
  ('BRA725B', U&'BRA\00C7O MAXIM-AR SUPREMA 810MM BRANCO (PAR)', 'BRANCO', 86.60::numeric, 'BRA-725', NULL::text),
  ('CON250P', 'CONTRATESTA P/FEC250 PRETO', 'PRETO', 4.507::numeric, 'CON-250', '10 por embalagem na NF (45,07)'),
  ('CON250B', 'CONTRATESTA P/FEC250 BRANCO', 'BRANCO', 4.507::numeric, 'CON-250', '10 por embalagem na NF (45,07)'),
  ('CON2980000', U&'CONTRATESTA DE ALUM\00CDNIO LINHA 30 PRETO', 'PRETO', 9.735::numeric, 'CON-298', '2 por embalagem na NF (19,47)'),
  ('CON298B', U&'CONTRATESTA DE ALUM\00CDNIO LINHA 30 BRANCO', 'BRANCO', 9.45::numeric, 'CON-298', '2 por embalagem na NF (18,90)'),
  ('DOB500', U&'DOBRADI\00C7A REFOR\00C7ADA PORT\00C3O JUMBO PRETO', 'PRETO', 159.00::numeric, 'DOB-500', NULL::text),
  ('DOB500B', U&'DOBRADI\00C7A REFOR\00C7ADA PORT\00C3O JUMBO BRANCO', 'BRANCO', 159.00::numeric, 'DOB-500', NULL::text),
  ('FEC250-PT', U&'FECHO CONCHA C/TRAVA AUTOM\00C1TICO PRETO', 'PRETO', 23.50::numeric, 'FEC-250', NULL::text),
  ('FEC250B', U&'FECHO CONCHA C/TRAVA AUTOM\00C1TICO BRANCO', 'BRANCO', 21.00::numeric, 'FEC-250', NULL::text),
  ('FRA820P', 'FECHADURA BICO DE PAPAGAIO PRETO', 'PRETO', 139.90::numeric, 'FRA-820', NULL::text),
  ('FRA820B', 'FECHADURA BICO DE PAPAGAIO BRANCO', 'BRANCO', 147.85::numeric, 'FRA-820', NULL::text),
  ('NYL038P', U&'TAMPA DO MONTANTE BEL\00CDSSIMA PRETO', 'PRETO', 3.262::numeric, 'NYL-038', '20 por embalagem na NF (10 pares, 65,24)'),
  ('NYL038B', U&'TAMPA DO MONTANTE BEL\00CDSSIMA BRANCO', 'BRANCO', 3.262::numeric, 'NYL-038', '20 por embalagem na NF (10 pares, 65,24)'),
  ('NYL238P', U&'TAMPA DO MONTANTE BEL\00CDSSIMA PORTA PRETO', 'PRETO', 5.365::numeric, 'NYL-238', '20 por embalagem na NF (10 pares, 107,30)'),
  ('NYL238B', U&'TAMPA DO MONTANTE BEL\00CDSSIMA PORTA BRANCO', 'BRANCO', 5.365::numeric, 'NYL-238', '20 por embalagem na NF (10 pares, 107,30)'),
  ('NYL3570000', 'TAMPA DE TOPO P/PUXADOR SUPREMA', NULL::text, 5.073::numeric, 'NYL-357', '20 por embalagem na NF (101,46)'),
  ('NYL399P', 'TAMPA DO MONTANTE LG052 PRETO', 'PRETO', 6.80::numeric, 'NYL-399', '20 por embalagem na NF (136,00)'),
  ('NYL399B', 'TAMPA DO MONTANTE LG052 BRANCO', 'BRANCO', 6.80::numeric, 'NYL-399', '20 por embalagem na NF (136,00)')
  ) AS v(codigo, descricao, cor, custo, ref, pacote)
 WHERE NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela_item i WHERE i.tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb'
                    AND (i.codigo = v.codigo OR (i.referencia_perfil = v.ref AND i.cor IS NOT DISTINCT FROM v.cor)));

DO $verifica$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item
   WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND unidade = 'UN' AND vendido_por = 'unidade' AND cred_icms_pct = 12 AND cred_pis_cofins_pct = 9.25 AND cred_ipi_pct = 0 AND credito_pct = 20.14
     AND codigo IN ('BRA2080000','BRA208B','BRA2110000','BRA211B','BRA4420000','BRA442B','BRA7020000','BRA702B','BRA7030000','BRA703B','BRA7250000','BRA725B','CON250P','CON250B','CON2980000','CON298B','DOB500','DOB500B','FEC250-PT','FEC250B','FRA820P','FRA820B','NYL038P','NYL038B','NYL238P','NYL238B','NYL3570000','NYL399P','NYL399B')
     AND abs(credito_valor - custo * credito_pct / 100) < 0.00005 AND abs(custo_liquido - (custo - credito_valor)) < 0.00005;
  IF v_n < 29 THEN RAISE EXCEPTION 'verifica: esperava 29 linhas VEZA gravadas (ou ja existentes), achei %', v_n; END IF;
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
