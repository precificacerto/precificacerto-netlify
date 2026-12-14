-- 20261214000600 -- precos lidos no WVetro (tabela 31452, 14/12/2026), regra do dono do produto: "preco por pacote: divide pela quantidade de unidades".
--
-- GRAVA DADO DO CATALOGO (sem tenant): 10 linhas na VEZA FERRAGENS vigente (df6ca6da-fce3-5b27-b57f-6639d030ceeb). So INSERT; nada e apagado.
-- FEC-320 (UNI) 64,75; GUI-400 (2PR = 4 unidades; o motor conta 4 por esquadria) 12,23/4; GUI-450 (4UNI) 12,13/4; NYL-336 (04 UNI, so PRETO) 3,50/4;
-- NYL-401 (20 UNI) 4,75/20; PAR4232 (parafuso unitario, NATURAL = sem cor) 0,01. Bloco: ICMS 12 + PIS/COFINS 9,25 = 20,14%, IPI 0.
BEGIN;

DO $guarda$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela WHERE id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND categoria_chave = 'FERRAGENS' AND familia = 'ALUMINIO' AND vigente) THEN
    RAISE EXCEPTION 'guarda: a VEZA FERRAGENS vigente nao e a medida. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id WHERE t.vigente
             AND (i.referencia_perfil IN ('FEC-320','GUI-400','GUI-450','NYL-336','NYL-401','PAR4232') OR i.codigo IN ('FEC-320','GUI-400','GUI-450','NYL-336','NYL-401','PAR4232'))) THEN
    RAISE EXCEPTION 'guarda: um dos 6 codigos ja tem preco numa tabela vigente. Nada foi gravado.'; END IF;
END
$guarda$;

INSERT INTO public.orcamentista_tabela_item
  (tabela_id, codigo, descricao, unidade, segmento, secao, vendido_por, cor, custo, pacote, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, credito_pct, credito_valor, custo_liquido, referencia_perfil)
SELECT 'df6ca6da-fce3-5b27-b57f-6639d030ceeb', v.codigo, v.descricao, 'UN', 'Ferragem', 'WVetro tabela 31452 (Produtos da Tabela), lida em 14/12/2026', 'unidade', v.cor, round(v.pacote / v.n, 6),
       CASE WHEN v.n = 1 THEN NULL ELSE v.n || ' por embalagem (WVetro ' || replace(to_char(v.pacote, 'FM999990.00'), '.', ',') || ' o pacote)' END,
       12, 9.25, 0, 20.14, round(v.pacote / v.n, 6) * 20.14 / 100, round(v.pacote / v.n, 6) - round(v.pacote / v.n, 6) * 20.14 / 100, v.ref
  FROM (VALUES
  ('FEC320B', 'FECHO CONCHA BRANCO (UNI)', 'BRANCO', 64.75::numeric, 1, 'FEC-320'),
  ('FEC320P', 'FECHO CONCHA PRETO (UNI)', 'PRETO', 64.75::numeric, 1, 'FEC-320'),
  ('GUI400B', 'GUIA DIR/ESQ MÃO AMIGO STRONGLINE BRANCO', 'BRANCO', 12.23::numeric, 4, 'GUI-400'),
  ('GUI400P', 'GUIA DIR/ESQ MÃO AMIGO STRONGLINE PRETO', 'PRETO', 12.23::numeric, 4, 'GUI-400'),
  ('GUI450B', 'GUIA CENTRAL BATENTE STRONGLINE BRANCO', 'BRANCO', 12.13::numeric, 4, 'GUI-450'),
  ('GUI450P', 'GUIA CENTRAL BATENTE STRONGLINE PRETO', 'PRETO', 12.13::numeric, 4, 'GUI-450'),
  ('NYL336P', 'GUIA PONTEIRA JAN CAMARÃO PRETO', 'PRETO', 3.50::numeric, 4, 'NYL-336'),
  ('NYL401B', 'TAMPA PARA RO-322 BRANCO', 'BRANCO', 4.75::numeric, 20, 'NYL-401'),
  ('NYL401P', 'TAMPA PARA RO-322 PRETO', 'PRETO', 4.75::numeric, 20, 'NYL-401'),
  ('PAR4232', 'C.P. 4,2X32/ATARR.', NULL, 0.01::numeric, 1, 'PAR4232')
  ) AS v(codigo, descricao, cor, pacote, n, ref);

DO $verifica$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND referencia_perfil IN ('FEC-320','GUI-400','GUI-450','NYL-336','NYL-401','PAR4232')
     AND abs(credito_valor - custo * credito_pct / 100) < 0.00005 AND abs(custo_liquido - (custo - credito_valor)) < 0.00005;
  IF v_n <> 10 THEN RAISE EXCEPTION 'verifica: % de 10 linhas', v_n; END IF;
  IF (SELECT custo FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND codigo = 'GUI400B') <> 3.0575 THEN RAISE EXCEPTION 'verifica: GUI-400 nao foi dividido por 4'; END IF;
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
