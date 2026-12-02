-- 20261202000120_vidro_aluminio_0099 - VIDRO da familia ALUMINIO (pedido 0099, parte 2): cria as tabelas de vidro ALUMINIO da Lajeadense e da Estrela como COPIA das vigentes do PVC
-- (mesmos itens, referencias e precos: a leitura aceita a familia da conta ou nula, e as do PVC nao servem ao ALUMINIO) e REGRAVA o vidro padrao por formato (decisao do PO, 01/12/2026):
--   maxim-ar ............ MINI-BOREAL 04MM - COMUM  (VBO04)
--   fixo e pivotante .... INCOLOR 08MM - TEMPERADO (VTIN08)
--   demais formatos ..... INCOLOR 06MM - TEMPERADO (VTIN06)
-- A 20261201000072 nao gravou nenhum formato (a conta nao tem tabela ligada em orcamentista_conta_tabela): aqui a referencia (codigo_wvetro) e resolvida DIRETO na copia ALUMINIO da Lajeadense.
-- SO INSERT. O PVC nao e tocado. GUARDA: origens PVC vigentes com 98 e 22 itens; copias ainda nao existem (ou ja completas). VERIFICA: copias com 98 e 22 itens, vigentes; 11 linhas VIDRO ALUMINIO com referencia que existe na copia.
BEGIN;

DO $guarda$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = 'fa30c36d-30f3-4235-91d3-28f33f85eb53';
  IF n <> 98 THEN RAISE EXCEPTION 'guarda: a tabela de vidro Lajeadense (PVC) tem % itens, esperados 98. Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = '4cf12fb8-24dc-4277-87e6-f6f9739b8cfe';
  IF n <> 22 THEN RAISE EXCEPTION 'guarda: a tabela de vidro Estrela (PVC) tem % itens, esperados 22. Nada foi gravado.', n; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = '20e08592-f957-4e72-b7eb-251387e34eb9') THEN
    RAISE EXCEPTION 'guarda: a De Paula (20e08592-...) nao existe. Nada foi gravado.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_tabela WHERE fornecedor_id IN ('72fd55c2-f6cf-42c3-a798-ca53cbec8e3c', '520b1fb2-8834-421d-88ee-91790fa04bcb') AND familia = 'ALUMINIO' AND categoria_chave = 'VIDRO' AND id NOT IN ('cfa6ce12-5228-50c3-aa04-ee72e2ce5e98', '82dfd305-eb20-5e60-819d-42c84e684b57')) THEN
    RAISE EXCEPTION 'guarda: ja existe outra tabela de VIDRO ALUMINIO dessas vidracarias. Nada foi gravado.';
  END IF;
END
$guarda$;

INSERT INTO public.orcamentista_tabela (id, fornecedor_id, familia, categoria_chave, arquivo_path, arquivo_nome, vigencia, vigente, desconto_pct)
SELECT CASE t.id WHEN 'fa30c36d-30f3-4235-91d3-28f33f85eb53'::uuid THEN 'cfa6ce12-5228-50c3-aa04-ee72e2ce5e98'::uuid ELSE '82dfd305-eb20-5e60-819d-42c84e684b57'::uuid END, t.fornecedor_id, 'ALUMINIO', t.categoria_chave, t.arquivo_path, t.arquivo_nome, t.vigencia, false, t.desconto_pct
  FROM public.orcamentista_tabela t WHERE t.id IN ('fa30c36d-30f3-4235-91d3-28f33f85eb53', '4cf12fb8-24dc-4277-87e6-f6f9739b8cfe')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.orcamentista_tabela_item (tabela_id, codigo, descricao, medida_barra_m, unidade, ncm, peso, ipi, pacote, segmento, custo, secao, aliquota_interna_pct, vendido_por, valor_metro_interno, valor_barra_interno, valor_metro_12, valor_barra_12, cred_icms_pct, cred_pis_cofins_pct, cred_ibs_pct, cred_cbs_pct, cred_ipi_pct, nc_ipi_pct, nc_icms_st_pct, nc_difal_pct, nc_is_pct, credito_pct, credito_valor, custo_liquido, cor, codigo_wvetro, referencia_perfil)
SELECT CASE i.tabela_id WHEN 'fa30c36d-30f3-4235-91d3-28f33f85eb53'::uuid THEN 'cfa6ce12-5228-50c3-aa04-ee72e2ce5e98'::uuid ELSE '82dfd305-eb20-5e60-819d-42c84e684b57'::uuid END, i.codigo, i.descricao, i.medida_barra_m, i.unidade, i.ncm, i.peso, i.ipi, i.pacote, i.segmento, i.custo, i.secao, i.aliquota_interna_pct, i.vendido_por, i.valor_metro_interno, i.valor_barra_interno, i.valor_metro_12, i.valor_barra_12, i.cred_icms_pct, i.cred_pis_cofins_pct, i.cred_ibs_pct, i.cred_cbs_pct, i.cred_ipi_pct, i.nc_ipi_pct, i.nc_icms_st_pct, i.nc_difal_pct, i.nc_is_pct, i.credito_pct, i.credito_valor, i.custo_liquido, i.cor, i.codigo_wvetro, i.referencia_perfil
  FROM public.orcamentista_tabela_item i WHERE i.tabela_id IN ('fa30c36d-30f3-4235-91d3-28f33f85eb53', '4cf12fb8-24dc-4277-87e6-f6f9739b8cfe')
ON CONFLICT (tabela_id, codigo) DO NOTHING;

DO $conf$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = 'cfa6ce12-5228-50c3-aa04-ee72e2ce5e98';
  IF n <> 98 THEN RAISE EXCEPTION 'verificacao: copia Lajeadense ALUMINIO tem % itens, esperados 98.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = '82dfd305-eb20-5e60-819d-42c84e684b57';
  IF n <> 22 THEN RAISE EXCEPTION 'verificacao: copia Estrela ALUMINIO tem % itens, esperados 22.', n; END IF;
END
$conf$;

UPDATE public.orcamentista_tabela SET vigente = true WHERE id IN ('cfa6ce12-5228-50c3-aa04-ee72e2ce5e98', '82dfd305-eb20-5e60-819d-42c84e684b57');

DO $carga$
DECLARE
  v_tenant constant uuid := '20e08592-f957-4e72-b7eb-251387e34eb9';
  r record;
  v_id uuid;
  v_gravados jsonb := '[]'::jsonb;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('maxim-ar', 'VBO04', 'MINI-BOREAL 04MM - COMUM'),
      ('fixo', 'VTIN08', 'INCOLOR 08MM - TEMPERADO'),
      ('porta pivotante', 'VTIN08', 'INCOLOR 08MM - TEMPERADO'),
      ('janela correr', 'VTIN06', 'INCOLOR 06MM - TEMPERADO'),
      ('porta correr', 'VTIN06', 'INCOLOR 06MM - TEMPERADO'),
      ('porta abrir', 'VTIN06', 'INCOLOR 06MM - TEMPERADO'),
      ('abrir', 'VTIN06', 'INCOLOR 06MM - TEMPERADO'),
      ('porta porta', 'VTIN06', 'INCOLOR 06MM - TEMPERADO'),
      ('janela sanfonada', 'VTIN06', 'INCOLOR 06MM - TEMPERADO'),
      ('porta sanfonada', 'VTIN06', 'INCOLOR 06MM - TEMPERADO'),
      ('outro', 'VTIN06', 'INCOLOR 06MM - TEMPERADO')
    ) AS t(formato, ref, vidro)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela_item WHERE tabela_id = 'cfa6ce12-5228-50c3-aa04-ee72e2ce5e98' AND codigo_wvetro = r.ref) THEN
      RAISE EXCEPTION 'carga: a referencia % (%) nao existe na tabela de vidro Lajeadense ALUMINIO. Nada foi gravado.', r.ref, r.vidro;
    END IF;
    INSERT INTO public.orcamentista_natureza_da_variavel (tenant_id, familia, linha, formato, variavel, natureza, opcao_padrao)
    VALUES (v_tenant, 'ALUMINIO', NULL, r.formato, 'VIDRO', 'POLITICA', r.ref)
    ON CONFLICT ON CONSTRAINT orcamentista_natureza_uma_por_chave DO NOTHING
    RETURNING id INTO v_id;
    IF v_id IS NOT NULL THEN
      v_gravados := v_gravados || jsonb_build_object('formato', r.formato, 'vidro', r.vidro, 'referencia', r.ref);
    END IF;
    v_id := NULL;
  END LOOP;
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (v_tenant, 'orcamentista_natureza_da_variavel', 'vidro-aluminio-0099', NULL,
          jsonb_build_object('gravados', v_gravados, 'tabela_de_vidro', 'cfa6ce12-5228-50c3-aa04-ee72e2ce5e98', 'migracao', '20261202000120'), NULL);
END
$carga$;

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_tabela WHERE id IN ('cfa6ce12-5228-50c3-aa04-ee72e2ce5e98', '82dfd305-eb20-5e60-819d-42c84e684b57') AND vigente AND familia = 'ALUMINIO';
  IF n <> 2 THEN RAISE EXCEPTION 'verificacao: % copias vigentes, esperadas 2.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel = 'VIDRO' AND natureza = 'POLITICA'
     AND opcao_padrao IN (SELECT codigo_wvetro FROM public.orcamentista_tabela_item WHERE tabela_id = 'cfa6ce12-5228-50c3-aa04-ee72e2ce5e98');
  IF n <> 11 THEN RAISE EXCEPTION 'verificacao: % linhas VIDRO ALUMINIO com referencia na copia, esperadas 11.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'PVC' AND variavel = 'VIDRO';
  IF n <> 9 THEN RAISE EXCEPTION 'verificacao: o VIDRO do PVC tem % linhas, esperadas 9 (nao se mexe).', n; END IF;
END
$verifica$;

COMMIT;
