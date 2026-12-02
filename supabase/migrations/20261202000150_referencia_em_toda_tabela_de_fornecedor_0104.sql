-- 20261202000150_referencia_em_toda_tabela_de_fornecedor_0104 - a REFERENCIA (o codigo que a tipologia pede, sem /WOLFF, /VEZA, /CELSUS) passa a estar na MESMA coluna em toda
-- categoria: `referencia_perfil` (o nome e historico; o indice unico (tabela, referencia, cor) ja vale para todas). Regra do PO, 02/12/2026 (pedido 0104): o motor pede cada material
-- pela referencia, e a tabela do fornecedor devolve valor e descricao.
-- PREENCHE onde esta vazia, so nas tabelas VIGENTES de hoje:
--   - PVC: FERRAGENS Celsus 212, ACESSORIOS_VEDACAO Wolf 43, VEDACAO Wolf 13, PERSIANAS Wolf 21, INSTALACAO Wolf 1 = 290 linhas. Referencia = o codigo da linha sem o sufixo do
--     fornecedor, e SO na linha que um motor da MESMA familia pede por esse codigo (medido: sao as que o calculo ja acha hoje pelo codigo exato; todas concordam na descricao).
--   - VIDRO (Lajeadense e Estrela, PVC e ALUMINIO): 240 linhas, referencia = a referencia unica (`codigo_wvetro`, que continua como esta).
-- NAO PREENCHE (ficam sem referencia, listadas na resposta do 0104): a linha que nenhum motor da familia pede (Wolf acessorios 322, Celsus 39, reforco 8, vedacao 1) e 3 persianas
-- com COR no item (13229, 4569, 4799, PRETO): com referencia elas passariam a exigir a cor da esquadria, e hoje entram em qualquer cor - o PO decide.
-- SO UPDATE de preenchimento (referencia_perfil nula -> valor). Nenhum preco, cor, codigo ou credito muda. Reaplicar e seguro.
-- GUARDA (aborta): a contagem a preencher de cada tabela e a medida (ou zero, se ja entrou); nenhuma linha preenchida bateria no indice unico. VERIFICA (aborta): contagem por tabela.
BEGIN;

DO $guarda$
DECLARE n int;
BEGIN
  CREATE TEMP TABLE IF NOT EXISTS pedidos AS
  SELECT DISTINCT mf.familia, regexp_replace(x.cod, '\s*/\s*[A-Za-z]+\s*$', '') AS ref
    FROM (SELECT motor_id, insumo AS cod FROM public.orcamentista_motor_insumo
          UNION ALL SELECT motor_id, perfil FROM public.orcamentista_motor_perfil
          UNION ALL SELECT motor_id, baguete FROM public.orcamentista_motor_baguete) x
    JOIN public.orcamentista_motor m ON m.id = x.motor_id AND m.arquivado_em IS NULL
    JOIN public.orcamentista_motor_familia mf ON mf.motor_id = m.id;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id WHERE t.id = 'fd67284d-defd-4cd7-9fe4-12b3ce6094ff' AND i.referencia_perfil IS NULL AND i.cor IS NULL
     AND EXISTS (SELECT 1 FROM pedidos p WHERE p.familia = t.familia AND p.ref = regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', ''));
  IF n NOT IN (43, 0) THEN RAISE EXCEPTION 'guarda: ACESSORIOS_VEDACAO (Wolf): % linhas a preencher, esperadas 43 (ou 0 se ja entrou). Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id WHERE t.id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND i.referencia_perfil IS NULL AND i.cor IS NULL
     AND EXISTS (SELECT 1 FROM pedidos p WHERE p.familia = t.familia AND p.ref = regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', ''));
  IF n NOT IN (212, 0) THEN RAISE EXCEPTION 'guarda: FERRAGENS (Celsus): % linhas a preencher, esperadas 212 (ou 0 se ja entrou). Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id WHERE t.id = '5b66ec28-1ce9-4a20-adef-4446426da67c' AND i.referencia_perfil IS NULL AND i.cor IS NULL
     AND EXISTS (SELECT 1 FROM pedidos p WHERE p.familia = t.familia AND p.ref = regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', ''));
  IF n NOT IN (1, 0) THEN RAISE EXCEPTION 'guarda: INSTALACAO (Wolf): % linhas a preencher, esperadas 1 (ou 0 se ja entrou). Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id WHERE t.id = '8cf5bb03-8299-4740-a7b3-aef1c4d6663c' AND i.referencia_perfil IS NULL AND i.cor IS NULL
     AND EXISTS (SELECT 1 FROM pedidos p WHERE p.familia = t.familia AND p.ref = regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', ''));
  IF n NOT IN (21, 0) THEN RAISE EXCEPTION 'guarda: PERSIANAS (Wolf): % linhas a preencher, esperadas 21 (ou 0 se ja entrou). Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id WHERE t.id = '6baf605c-341b-4ca9-9385-0380720d4c3d' AND i.referencia_perfil IS NULL AND i.cor IS NULL
     AND EXISTS (SELECT 1 FROM pedidos p WHERE p.familia = t.familia AND p.ref = regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', ''));
  IF n NOT IN (13, 0) THEN RAISE EXCEPTION 'guarda: VEDACAO (Wolf): % linhas a preencher, esperadas 13 (ou 0 se ja entrou). Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id IN ('fa30c36d-30f3-4235-91d3-28f33f85eb53', '4cf12fb8-24dc-4277-87e6-f6f9739b8cfe', 'cfa6ce12-5228-50c3-aa04-ee72e2ce5e98', '82dfd305-eb20-5e60-819d-42c84e684b57') AND referencia_perfil IS NULL AND codigo_wvetro IS NOT NULL;
  IF n NOT IN (240, 0) THEN RAISE EXCEPTION 'guarda: vidro: % linhas a preencher, esperadas 240 (ou 0). Nada foi gravado.', n; END IF;
  -- nenhuma linha a preencher repete (tabela, referencia) entre si nem com uma que ja tem referencia
  SELECT count(*) INTO n FROM (
    SELECT i.tabela_id, regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', '') AS ref FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id
     WHERE t.id IN ('fd67284d-defd-4cd7-9fe4-12b3ce6094ff', '41049655-d22f-473c-be1d-2fea6ee5d348', '5b66ec28-1ce9-4a20-adef-4446426da67c', '8cf5bb03-8299-4740-a7b3-aef1c4d6663c', '6baf605c-341b-4ca9-9385-0380720d4c3d') AND i.referencia_perfil IS NULL AND i.cor IS NULL
     AND EXISTS (SELECT 1 FROM pedidos p WHERE p.familia = t.familia AND p.ref = regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', ''))
     GROUP BY 1, 2 HAVING count(*) > 1) d;
  IF n <> 0 THEN RAISE EXCEPTION 'guarda: % referencias repetiriam na mesma tabela. Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id
   WHERE t.id IN ('fd67284d-defd-4cd7-9fe4-12b3ce6094ff', '41049655-d22f-473c-be1d-2fea6ee5d348', '5b66ec28-1ce9-4a20-adef-4446426da67c', '8cf5bb03-8299-4740-a7b3-aef1c4d6663c', '6baf605c-341b-4ca9-9385-0380720d4c3d') AND i.referencia_perfil IS NULL AND i.cor IS NULL
     AND EXISTS (SELECT 1 FROM pedidos p WHERE p.familia = t.familia AND p.ref = regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', ''))
     AND EXISTS (SELECT 1 FROM public.orcamentista_tabela_item e WHERE e.tabela_id = i.tabela_id AND e.referencia_perfil = regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', '') AND e.cor IS NULL);
  IF n <> 0 THEN RAISE EXCEPTION 'guarda: % linhas bateriam numa referencia sem cor que ja existe. Nada foi gravado.', n; END IF;
  -- a referencia nao leva barra nem espaco nas pontas (a CHECK da coluna), e nao bate em referencia que a tabela ja tem (em qualquer cor)
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id
   WHERE t.id IN ('fd67284d-defd-4cd7-9fe4-12b3ce6094ff', '41049655-d22f-473c-be1d-2fea6ee5d348', '5b66ec28-1ce9-4a20-adef-4446426da67c', '8cf5bb03-8299-4740-a7b3-aef1c4d6663c', '6baf605c-341b-4ca9-9385-0380720d4c3d') AND i.referencia_perfil IS NULL AND i.cor IS NULL
     AND EXISTS (SELECT 1 FROM pedidos p WHERE p.familia = t.familia AND p.ref = regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', ''))
     AND (regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', '') = '' OR regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', '') <> btrim(regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', '')) OR position('/' in regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', '')) > 0
          OR EXISTS (SELECT 1 FROM public.orcamentista_tabela_item e WHERE e.tabela_id = i.tabela_id AND e.referencia_perfil = regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', '')));
  IF n <> 0 THEN RAISE EXCEPTION 'guarda: % linhas com referencia invalida (barra, espaco) ou ja usada na tabela. Nada foi gravado.', n; END IF;
END
$guarda$;

UPDATE public.orcamentista_tabela_item i
   SET referencia_perfil = regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', '')
  FROM public.orcamentista_tabela t
 WHERE t.id IN ('fd67284d-defd-4cd7-9fe4-12b3ce6094ff', '41049655-d22f-473c-be1d-2fea6ee5d348', '5b66ec28-1ce9-4a20-adef-4446426da67c', '8cf5bb03-8299-4740-a7b3-aef1c4d6663c', '6baf605c-341b-4ca9-9385-0380720d4c3d') AND i.tabela_id = t.id AND i.referencia_perfil IS NULL AND i.cor IS NULL
     AND EXISTS (SELECT 1 FROM pedidos p WHERE p.familia = t.familia AND p.ref = regexp_replace(i.codigo, '\s*/\s*[A-Za-z]+\s*$', ''));

UPDATE public.orcamentista_tabela_item
   SET referencia_perfil = codigo_wvetro
 WHERE tabela_id IN ('fa30c36d-30f3-4235-91d3-28f33f85eb53', '4cf12fb8-24dc-4277-87e6-f6f9739b8cfe', 'cfa6ce12-5228-50c3-aa04-ee72e2ce5e98', '82dfd305-eb20-5e60-819d-42c84e684b57') AND referencia_perfil IS NULL AND codigo_wvetro IS NOT NULL;

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = 'fd67284d-defd-4cd7-9fe4-12b3ce6094ff' AND referencia_perfil IS NOT NULL;
  IF n <> 43 THEN RAISE EXCEPTION 'verificacao: ACESSORIOS_VEDACAO (Wolf): % linhas com referencia, esperadas 43.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = '41049655-d22f-473c-be1d-2fea6ee5d348' AND referencia_perfil IS NOT NULL;
  IF n <> 212 THEN RAISE EXCEPTION 'verificacao: FERRAGENS (Celsus): % linhas com referencia, esperadas 212.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = '5b66ec28-1ce9-4a20-adef-4446426da67c' AND referencia_perfil IS NOT NULL;
  IF n <> 36 THEN RAISE EXCEPTION 'verificacao: INSTALACAO (Wolf): % linhas com referencia, esperadas 36.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = '8cf5bb03-8299-4740-a7b3-aef1c4d6663c' AND referencia_perfil IS NOT NULL;
  IF n <> 78 THEN RAISE EXCEPTION 'verificacao: PERSIANAS (Wolf): % linhas com referencia, esperadas 78.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = '6baf605c-341b-4ca9-9385-0380720d4c3d' AND referencia_perfil IS NOT NULL;
  IF n <> 13 THEN RAISE EXCEPTION 'verificacao: VEDACAO (Wolf): % linhas com referencia, esperadas 13.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = 'fa30c36d-30f3-4235-91d3-28f33f85eb53' AND referencia_perfil IS NOT NULL AND referencia_perfil = codigo_wvetro;
  IF n <> 98 THEN RAISE EXCEPTION 'verificacao: vidro Lajeadense PVC: % linhas com referencia = referencia unica, esperadas 98.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = '4cf12fb8-24dc-4277-87e6-f6f9739b8cfe' AND referencia_perfil IS NOT NULL AND referencia_perfil = codigo_wvetro;
  IF n <> 22 THEN RAISE EXCEPTION 'verificacao: vidro Estrela PVC: % linhas com referencia = referencia unica, esperadas 22.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = 'cfa6ce12-5228-50c3-aa04-ee72e2ce5e98' AND referencia_perfil IS NOT NULL AND referencia_perfil = codigo_wvetro;
  IF n <> 98 THEN RAISE EXCEPTION 'verificacao: vidro Lajeadense ALUMINIO: % linhas com referencia = referencia unica, esperadas 98.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = '82dfd305-eb20-5e60-819d-42c84e684b57' AND referencia_perfil IS NOT NULL AND referencia_perfil = codigo_wvetro;
  IF n <> 22 THEN RAISE EXCEPTION 'verificacao: vidro Estrela ALUMINIO: % linhas com referencia = referencia unica, esperadas 22.', n; END IF;
END
$verifica$;

COMMIT;
