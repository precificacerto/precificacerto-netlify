-- 20261202000160_ferragens_do_aluminio_0103 - fecha as ferragens do ALUMINIO (pedido 0103, 02/12/2026). SO INSERT.
--   1. ALUMICONTE (7b4a777a-...) entra como fornecedor NAO principal da categoria FERRAGENS da materia-prima ALUMINIO da De Paula, na proxima ordem livre (3: VEZA 1, Diversos 2),
--      com a tabela vigente ALUMICONTE / ALUMINIO / FERRAGENS: DOB-751 e FEC-170, em PRETO e em BRANCO (4 linhas, preco BRUTO por unidade).
--   2. VEZA / ALUMINIO / FERRAGENS (rev2 vigente) ganha BRA-202 (30,00 o par) e FRA-323 (80,00), cor unica, valor informado pelo PO em 02/12/2026; codigo = a propria referencia.
--   3. Nas 6 linhas: referencia_perfil = a referencia; creditos em cascata pela regra geral (ICMS 12, PIS/COFINS 9,25, IPI 0). Os da Alumiconte sao PROVISORIOS ate o PO confirmar.
-- GUARDA (aborta): fornecedor, categoria e tabela VEZA rev2 existem; a VEZA nao tem BRA-202 nem FRA-323; a ordem 3 esta livre (ou a Alumiconte ja esta la). VERIFICA: contagens.
BEGIN;

DO $guarda$
DECLARE n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_fornecedor WHERE id = '7b4a777a-239c-4229-b8b3-d9a79f613c6f') THEN RAISE EXCEPTION 'guarda: o fornecedor ALUMICONTE nao existe. Nada foi gravado.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_mp_categoria c JOIN public.orcamentista_materia_prima mp ON mp.id = c.materia_prima_id
                  WHERE c.id = 'd2bc7948-cb44-42d1-9f67-14b029fe8198' AND c.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND c.categoria_chave = 'FERRAGENS' AND mp.familia = 'ALUMINIO') THEN
    RAISE EXCEPTION 'guarda: a categoria FERRAGENS da materia-prima ALUMINIO da De Paula nao existe. Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela WHERE id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND vigente AND familia = 'ALUMINIO' AND categoria_chave = 'FERRAGENS') THEN
    RAISE EXCEPTION 'guarda: a tabela VEZA / ALUMINIO / FERRAGENS rev2 nao esta vigente. Nada foi gravado.';
  END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb';
  IF n NOT IN (30, 32) THEN RAISE EXCEPTION 'guarda: a tabela VEZA FERRAGENS rev2 tem % itens, esperados 30 (ou 32 se esta carga ja entrou). Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_mp_categoria_fornecedor WHERE mp_categoria_id = 'd2bc7948-cb44-42d1-9f67-14b029fe8198' AND ordem >= 3 AND fornecedor_id <> '7b4a777a-239c-4229-b8b3-d9a79f613c6f';
  IF n <> 0 THEN RAISE EXCEPTION 'guarda: a ordem 3 da categoria ja esta ocupada por outro fornecedor. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_tabela WHERE fornecedor_id = '7b4a777a-239c-4229-b8b3-d9a79f613c6f' AND familia = 'ALUMINIO' AND categoria_chave = 'FERRAGENS' AND id <> '8de15b1a-8593-571c-b204-355633a77f2d') THEN
    RAISE EXCEPTION 'guarda: a ALUMICONTE ja tem outra tabela ALUMINIO / FERRAGENS. Nada foi gravado.';
  END IF;
END
$guarda$;

INSERT INTO public.orcamentista_mp_categoria_fornecedor (tenant_id, mp_categoria_id, fornecedor_id, principal, ordem)
VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'd2bc7948-cb44-42d1-9f67-14b029fe8198', '7b4a777a-239c-4229-b8b3-d9a79f613c6f', false, 3)
ON CONFLICT (mp_categoria_id, fornecedor_id) DO NOTHING;

INSERT INTO public.orcamentista_tabela (id, fornecedor_id, familia, categoria_chave, arquivo_path, arquivo_nome, vigencia, vigente)
VALUES ('8de15b1a-8593-571c-b204-355633a77f2d', '7b4a777a-239c-4229-b8b3-d9a79f613c6f', 'ALUMINIO', 'FERRAGENS', '7b4a777a-239c-4229-b8b3-d9a79f613c6f/arquivo/d2845495-591a-5465-98f3-17f7ed357504-ALUMICONTE_Aluminio_FERRAGENS_PO_02-12-2026.txt', 'ALUMICONTE_Aluminio_FERRAGENS_PO_02-12-2026 (valores informados pelo PO)', '02/12/2026', true)
ON CONFLICT (id) DO NOTHING;

-- @@LISTA ALUMICONTE 4
INSERT INTO public.orcamentista_tabela_item (tabela_id, codigo, descricao, unidade, segmento, custo, secao, vendido_por, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, credito_pct, credito_valor, custo_liquido, cor, codigo_wvetro, referencia_perfil)
SELECT '8de15b1a-8593-571c-b204-355633a77f2d', codigo, descricao, unidade, segmento, custo, secao, vendido_por, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, credito_pct, credito_valor, custo_liquido, cor, codigo_wvetro, referencia_perfil
  FROM jsonb_to_recordset($veza$[{"codigo":"DOB751C","descricao":"DOBRADIÇA L-30 (UNI)","unidade":"UN","segmento":"Ferragem","custo":15.9559,"secao":"PO 02/12/2026 (créditos provisórios até o PO confirmar)","vendido_por":"unidade","cor":"PRETO","referencia_perfil":"DOB-751","cred_icms_pct":12,"cred_pis_cofins_pct":9.25,"cred_ipi_pct":0,"credito_pct":20.14,"credito_valor":3.213518,"custo_liquido":12.742382},{"codigo":"DOB751EBC","descricao":"DOBRADIÇA L-30 (UNI)","unidade":"UN","segmento":"Ferragem","custo":17.1654,"secao":"PO 02/12/2026 (créditos provisórios até o PO confirmar)","vendido_por":"unidade","cor":"BRANCO","referencia_perfil":"DOB-751","cred_icms_pct":12,"cred_pis_cofins_pct":9.25,"cred_ipi_pct":0,"credito_pct":20.14,"credito_valor":3.457112,"custo_liquido":13.708288},{"codigo":"FEC170C","descricao":"FECHO MAXIM-AR L-25/30(UNI)","unidade":"UN","segmento":"Ferragem","custo":10.0137,"secao":"PO 02/12/2026 (créditos provisórios até o PO confirmar)","vendido_por":"unidade","cor":"PRETO","referencia_perfil":"FEC-170","cred_icms_pct":12,"cred_pis_cofins_pct":9.25,"cred_ipi_pct":0,"credito_pct":20.14,"credito_valor":2.016759,"custo_liquido":7.996941},{"codigo":"FEC170EBC","descricao":"FECHO MAXIM-AR L-25/30(UNI)","unidade":"UN","segmento":"Ferragem","custo":11.3388,"secao":"PO 02/12/2026 (créditos provisórios até o PO confirmar)","vendido_por":"unidade","cor":"BRANCO","referencia_perfil":"FEC-170","cred_icms_pct":12,"cred_pis_cofins_pct":9.25,"cred_ipi_pct":0,"credito_pct":20.14,"credito_valor":2.283634,"custo_liquido":9.055166}]$veza$::jsonb) AS x(codigo text, descricao text, unidade text, segmento text, custo numeric, secao text, vendido_por text, cred_icms_pct numeric, cred_pis_cofins_pct numeric, cred_ipi_pct numeric, credito_pct numeric, credito_valor numeric, custo_liquido numeric, cor text, codigo_wvetro text, referencia_perfil text)
ON CONFLICT (tabela_id, codigo) DO NOTHING;

-- @@LISTA VEZA 2
INSERT INTO public.orcamentista_tabela_item (tabela_id, codigo, descricao, unidade, segmento, custo, secao, vendido_por, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, credito_pct, credito_valor, custo_liquido, cor, codigo_wvetro, referencia_perfil)
SELECT 'df6ca6da-fce3-5b27-b57f-6639d030ceeb', codigo, descricao, unidade, segmento, custo, secao, vendido_por, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, credito_pct, credito_valor, custo_liquido, cor, codigo_wvetro, referencia_perfil
  FROM jsonb_to_recordset($veza$[{"codigo":"BRA-202","descricao":"BRAÇO MAXIM-AR 250 L-25 (PAR)","unidade":"PAR","segmento":"Ferragem","custo":30.0,"secao":"PO 02/12/2026","vendido_por":"unidade","referencia_perfil":"BRA-202","cred_icms_pct":12,"cred_pis_cofins_pct":9.25,"cred_ipi_pct":0,"credito_pct":20.14,"credito_valor":6.042,"custo_liquido":23.958,"codigo_wvetro":"BRA-202"},{"codigo":"FRA-323","descricao":"FECHADURA PARA PORTA DE GIRO (UNI)","unidade":"UN","segmento":"Ferragem","custo":80.0,"secao":"PO 02/12/2026","vendido_por":"unidade","referencia_perfil":"FRA-323","cred_icms_pct":12,"cred_pis_cofins_pct":9.25,"cred_ipi_pct":0,"credito_pct":20.14,"credito_valor":16.112,"custo_liquido":63.888,"codigo_wvetro":"FRA-323"}]$veza$::jsonb) AS x(codigo text, descricao text, unidade text, segmento text, custo numeric, secao text, vendido_por text, cred_icms_pct numeric, cred_pis_cofins_pct numeric, cred_ipi_pct numeric, credito_pct numeric, credito_valor numeric, custo_liquido numeric, cor text, codigo_wvetro text, referencia_perfil text)
ON CONFLICT (tabela_id, codigo) DO NOTHING;

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_mp_categoria_fornecedor WHERE mp_categoria_id = 'd2bc7948-cb44-42d1-9f67-14b029fe8198' AND fornecedor_id = '7b4a777a-239c-4229-b8b3-d9a79f613c6f' AND NOT principal AND ordem = 3;
  IF n <> 1 THEN RAISE EXCEPTION 'verificacao: a ALUMICONTE nao ficou como nao principal, ordem 3, na FERRAGENS do ALUMINIO.'; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_mp_categoria_fornecedor WHERE mp_categoria_id = 'd2bc7948-cb44-42d1-9f67-14b029fe8198' AND principal;
  IF n <> 1 THEN RAISE EXCEPTION 'verificacao: a categoria tem % principais, esperado 1 (a VEZA).', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id
   WHERE t.id = '8de15b1a-8593-571c-b204-355633a77f2d' AND t.vigente AND i.referencia_perfil IN ('DOB-751', 'FEC-170') AND i.cor IN ('PRETO', 'BRANCO') AND i.custo > 0 AND i.cred_icms_pct = 12 AND i.cred_pis_cofins_pct = 9.25;
  IF n <> 4 THEN RAISE EXCEPTION 'verificacao: % linhas na tabela ALUMICONTE, esperadas 4.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb';
  IF n <> 32 THEN RAISE EXCEPTION 'verificacao: a VEZA FERRAGENS rev2 tem % itens, esperados 32.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND referencia_perfil IN ('BRA-202', 'FRA-323') AND cor IS NULL AND custo IN (30, 80);
  IF n <> 2 THEN RAISE EXCEPTION 'verificacao: BRA-202 e FRA-323 nao estao na VEZA FERRAGENS com o valor do PO.'; END IF;
END
$verifica$;

COMMIT;
