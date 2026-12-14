-- 20261214000500 -- dono do produto, 14/12/2026: "valor para cores: R$ 75,00 para todas".
--
-- GRAVA PRECO NO CATALOGO (sem tenant). As tabelas de perfil da VEZA precificam por kg: valor do metro = R$/kg x peso (kg/m), valor da barra =
-- valor do metro x medida da barra (medido em 14/12/2026: BRANCO 52,50/kg; NATURAL 43,90; GRAFITE PEROLIZADO CINZA 51,90; PRETO FOSCO 53,50;
-- CEREJEIRA 75,90). As 6 cores da conta sem preco (PINTURA BRONZE, ANODIZADO BRILHANTE, ANODIZADO FOSCO, ANODIZADO BRONZE, CARVALHO FIAMMATO,
-- MARROM RAL8014) entram a R$ 75,00/kg, em cada referencia COM PESO das tabelas vigentes de PERFIL (769f4aaf) e de INSTALACAO (2ea401c4) do
-- Aluminio da VEZA. A linha nova copia tudo da linha de modelo da referencia (a NATURAL; senao a de menor codigo) - peso, barra, NCM, descricao,
-- bloco tributario - e recalcula so o preco e o credito (credito_valor = custo x credito_pct / 100; custo_liquido = custo - credito_valor).
-- CL-006 e CL-011 ficam de fora: entram sempre em NATURAL (REFERENCIAS_SEMPRE_NATURAL). Nada e apagado nem alterado.
BEGIN;

DO $guarda$
BEGIN
  IF (SELECT count(*) FROM public.orcamentista_tabela WHERE id IN ('769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f', '2ea401c4-bc9b-5611-bbfe-43766fff7cfc')
        AND familia = 'ALUMINIO' AND categoria_chave IN ('PERFIL', 'INSTALACAO') AND vigente) <> 2 THEN
    RAISE EXCEPTION 'guarda: as tabelas de perfil e de instalacao do Aluminio da VEZA nao sao as medidas. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_tabela_item WHERE tabela_id IN ('769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f', '2ea401c4-bc9b-5611-bbfe-43766fff7cfc')
        AND cor IN ('PINTURA BRONZE', 'ANODIZADO BRILHANTE', 'ANODIZADO FOSCO', 'ANODIZADO BRONZE', 'CARVALHO FIAMMATO', 'MARROM RAL8014')) THEN
    RAISE EXCEPTION 'guarda: alguma das 6 cores ja tem preco nas tabelas. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_tabela_item WHERE tabela_id IN ('769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f', '2ea401c4-bc9b-5611-bbfe-43766fff7cfc')
        AND referencia_perfil IS NOT NULL AND (peso IS NULL OR peso <= 0 OR medida_barra_m IS NULL OR medida_barra_m <= 0 OR credito_pct IS NULL)) THEN
    RAISE EXCEPTION 'guarda: ha referencia sem peso, sem barra ou sem credito (medido: nenhuma). Nada foi gravado.'; END IF;
END
$guarda$;

WITH modelo AS (
  SELECT DISTINCT ON (i.tabela_id, i.referencia_perfil) i.*
    FROM public.orcamentista_tabela_item i
   WHERE i.tabela_id IN ('769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f', '2ea401c4-bc9b-5611-bbfe-43766fff7cfc')
     AND i.referencia_perfil IS NOT NULL AND i.referencia_perfil NOT IN ('CL-006', 'CL-011')
   ORDER BY i.tabela_id, i.referencia_perfil, (i.cor = 'NATURAL') DESC, i.codigo
), cores(cor) AS (VALUES ('PINTURA BRONZE'), ('ANODIZADO BRILHANTE'), ('ANODIZADO FOSCO'), ('ANODIZADO BRONZE'), ('CARVALHO FIAMMATO'), ('MARROM RAL8014'))
INSERT INTO public.orcamentista_tabela_item
  (tabela_id, codigo, descricao, unidade, segmento, secao, vendido_por, cor, ncm, peso, medida_barra_m, referencia_perfil, codigo_wvetro,
   valor_metro_interno, valor_barra_interno, custo, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, cred_ibs_pct, cred_cbs_pct,
   nc_ipi_pct, nc_icms_st_pct, nc_difal_pct, nc_is_pct, credito_pct, credito_valor, custo_liquido)
SELECT m.tabela_id, m.referencia_perfil || ' ' || c.cor, m.descricao, m.unidade, m.segmento,
       regexp_replace(m.secao, ' - [^-]*$', '') || ' - ' || c.cor || ' (R$ 75,00/kg, dono do produto 14/12/2026)', m.vendido_por, c.cor, m.ncm, m.peso, m.medida_barra_m,
       m.referencia_perfil, m.codigo_wvetro,
       round(75 * m.peso, 4), round(75 * m.peso * m.medida_barra_m, 4), round(75 * m.peso * m.medida_barra_m, 4),
       m.cred_icms_pct, m.cred_pis_cofins_pct, m.cred_ipi_pct, m.cred_ibs_pct, m.cred_cbs_pct, m.nc_ipi_pct, m.nc_icms_st_pct, m.nc_difal_pct, m.nc_is_pct,
       m.credito_pct, round(75 * m.peso * m.medida_barra_m, 4) * m.credito_pct / 100,
       round(75 * m.peso * m.medida_barra_m, 4) - round(75 * m.peso * m.medida_barra_m, 4) * m.credito_pct / 100
  FROM modelo m CROSS JOIN cores c;

DO $verifica$
DECLARE v_refs int; v_n int;
BEGIN
  SELECT count(DISTINCT (tabela_id, referencia_perfil)) INTO v_refs FROM public.orcamentista_tabela_item
   WHERE tabela_id IN ('769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f', '2ea401c4-bc9b-5611-bbfe-43766fff7cfc') AND referencia_perfil IS NOT NULL AND referencia_perfil NOT IN ('CL-006', 'CL-011');
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item
   WHERE tabela_id IN ('769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f', '2ea401c4-bc9b-5611-bbfe-43766fff7cfc')
     AND cor IN ('PINTURA BRONZE', 'ANODIZADO BRILHANTE', 'ANODIZADO FOSCO', 'ANODIZADO BRONZE', 'CARVALHO FIAMMATO', 'MARROM RAL8014')
     AND abs(valor_metro_interno - 75 * peso) < 0.0001 AND abs(custo - valor_metro_interno * medida_barra_m) < 0.001
     AND abs(credito_valor - custo * credito_pct / 100) < 0.0001 AND abs(custo_liquido - (custo - credito_valor)) < 0.0001;
  IF v_n <> v_refs * 6 THEN RAISE EXCEPTION 'verifica: esperava % linhas (% referencias x 6 cores), achei %', v_refs * 6, v_refs, v_n; END IF;
  RAISE NOTICE '20261214000500: % linhas (% referencias x 6 cores) a R$ 75,00/kg', v_n, v_refs;
END
$verifica$;

COMMIT;
