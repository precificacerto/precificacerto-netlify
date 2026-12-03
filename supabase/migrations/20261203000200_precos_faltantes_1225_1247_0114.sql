-- 20261203000200 — Pedido 0114 (PO, 03/12/2026): preços faltantes dos testes 1225 (39-PVC) e 1247. SÓ INSERT em orcamentista_tabela_item (catálogo da plataforma):
-- nada é apagado, nada é atualizado, nenhum item de levantamento ou orçamento já gravado é tocado ("nada recalculado para trás").
--   1) ACESSORIOS_VEDACAO Wolff (fd67284d-defd-4cd7-9fe4-12b3ce6094ff), sem cor (vale para todas), UN, créditos das linhas vizinhas (ICMS 12 / PIS-COFINS 9,25, sem IPI, resultado vazio como as vizinhas),
--      fonte WVetro tabela 31452, preço geral: PIV34GLB (pivô direito, polido) 974,25 e PIV33GLB (pivô esquerdo, polido) 974,25.
--   2) VIDRO Lajeadense PVC (fa30c36d-30f3-4235-91d3-28f33f85eb53), M2, cor REFLETIVO CINZA, ICMS 12 / PIS-COFINS 9,25 como os laminados Habitat; codigo_wvetro e referencia_perfil = o nome WVetro exato:
--      LJ-INS-T4C9L33RCZ 475,00 · LJ-INS-T6C9L33RCZ 480,00 · LJ-INS-T6C9L44RCZ 492,00 · LJ-INS-T8C9L44RCZ 456,00 (confirmado pelo PO).
--      O resultado (credito_pct 20,14 = a cascata de 12 + 9,25; credito_valor; custo_liquido) vai preenchido, como nas vizinhas do vidro. Sem IPI creditável: o pedido lista só ICMS e PIS-COFINS.
-- INFERÊNCIAS DO ASSISTENTE (a verificar pelo PO): NCM, segmento e seção do vidro ficam vazios (o pedido não os traz; as vizinhas Habitat têm NCM e seção); os laminados Habitat têm IPI creditável 6,5 e estes não.
-- GUARDA (aborta sem gravar): as duas tabelas existem, são da categoria e da família certas e vigentes; nenhum dos 6 códigos existe nelas. VERIFICA: 6 linhas novas, o resto das tabelas com a contagem de antes.

BEGIN;

DO $guarda$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela t WHERE t.id = 'fd67284d-defd-4cd7-9fe4-12b3ce6094ff' AND t.categoria_chave = 'ACESSORIOS_VEDACAO' AND t.familia = 'PVC' AND t.vigente;
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: a tabela vigente ACESSORIOS_VEDACAO PVC (fd67284d) nao existe como esperado (achei %). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela t WHERE t.id = 'fa30c36d-30f3-4235-91d3-28f33f85eb53' AND t.categoria_chave = 'VIDRO' AND t.familia = 'PVC' AND t.vigente;
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: a tabela vigente VIDRO PVC (fa30c36d) nao existe como esperado (achei %). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item i
   WHERE (i.tabela_id = 'fd67284d-defd-4cd7-9fe4-12b3ce6094ff' AND (i.codigo IN ('PIV34GLB', 'PIV33GLB') OR i.codigo_wvetro IN ('PIV34GLB', 'PIV33GLB') OR i.referencia_perfil IN ('PIV34GLB', 'PIV33GLB')))
      OR (i.tabela_id = 'fa30c36d-30f3-4235-91d3-28f33f85eb53' AND (i.codigo IN ('LJ-INS-T4C9L33RCZ', 'LJ-INS-T6C9L33RCZ', 'LJ-INS-T6C9L44RCZ', 'LJ-INS-T8C9L44RCZ')
          OR i.codigo_wvetro IN ('LJ-INS-T4C9L33RCZ', 'LJ-INS-T6C9L33RCZ', 'LJ-INS-T6C9L44RCZ', 'LJ-INS-T8C9L44RCZ')));
  IF v_n <> 0 THEN RAISE EXCEPTION 'guarda: algum dos 6 codigos ja existe nas tabelas (%). Nada foi gravado.', v_n; END IF;
END
$guarda$;

INSERT INTO public.orcamentista_tabela_item
  (tabela_id, codigo, descricao, unidade, segmento, secao, vendido_por, custo, cred_icms_pct, cred_pis_cofins_pct, cor, codigo_wvetro, referencia_perfil)
VALUES
  ('fd67284d-defd-4cd7-9fe4-12b3ce6094ff', 'PIV34GLB', 'CONJUNTO PIVÔ PORTA PIVOTANTE DIREITO - POLIDO', 'UN', 'Acessório', 'Acessório', 'unidade', 974.25, 12, 9.25, NULL, 'PIV34GLB', 'PIV34GLB'),
  ('fd67284d-defd-4cd7-9fe4-12b3ce6094ff', 'PIV33GLB', 'CONJUNTO PIVÔ PORTA PIVOTANTE ESQUERDO - POLIDO', 'UN', 'Acessório', 'Acessório', 'unidade', 974.25, 12, 9.25, NULL, 'PIV33GLB', 'PIV33GLB');

INSERT INTO public.orcamentista_tabela_item
  (tabela_id, codigo, descricao, unidade, custo, cred_icms_pct, cred_pis_cofins_pct, credito_pct, credito_valor, custo_liquido, cor, codigo_wvetro, referencia_perfil)
VALUES
  ('fa30c36d-30f3-4235-91d3-28f33f85eb53', 'LJ-INS-T4C9L33RCZ', 'TEMP 4+CAM 9+LAM 3+3 REFLETIVO HABITAT CINZA', 'M2', 475.00, 12, 9.25, 20.14, 95.665,  379.335,  'REFLETIVO CINZA', 'LJ-INS-T4C9L33RCZ', 'LJ-INS-T4C9L33RCZ'),
  ('fa30c36d-30f3-4235-91d3-28f33f85eb53', 'LJ-INS-T6C9L33RCZ', 'TEMP 6+CAM 9+LAM 3+3 REFLETIVO HABITAT CINZA', 'M2', 480.00, 12, 9.25, 20.14, 96.672,  383.328,  'REFLETIVO CINZA', 'LJ-INS-T6C9L33RCZ', 'LJ-INS-T6C9L33RCZ'),
  ('fa30c36d-30f3-4235-91d3-28f33f85eb53', 'LJ-INS-T6C9L44RCZ', 'TEMP 6+CAM 9+LAM 4+4 REFLETIVO HABITAT CINZA', 'M2', 492.00, 12, 9.25, 20.14, 99.0888, 392.9112, 'REFLETIVO CINZA', 'LJ-INS-T6C9L44RCZ', 'LJ-INS-T6C9L44RCZ'),
  ('fa30c36d-30f3-4235-91d3-28f33f85eb53', 'LJ-INS-T8C9L44RCZ', 'TEMP 8+CAM 9+LAM 4+4 REFLETIVO HABITAT CINZA', 'M2', 456.00, 12, 9.25, 20.14, 91.8384, 364.1616, 'REFLETIVO CINZA', 'LJ-INS-T8C9L44RCZ', 'LJ-INS-T8C9L44RCZ');

DO $verifica$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'fd67284d-defd-4cd7-9fe4-12b3ce6094ff' AND codigo IN ('PIV34GLB', 'PIV33GLB') AND custo = 974.25 AND cor IS NULL AND unidade = 'UN';
  IF v_n <> 2 THEN RAISE EXCEPTION 'verifica: os 2 pivos a 974,25 sem cor, achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'fa30c36d-30f3-4235-91d3-28f33f85eb53' AND codigo LIKE 'LJ-INS-T%RCZ' AND cor = 'REFLETIVO CINZA' AND unidade = 'M2' AND codigo = codigo_wvetro AND codigo = referencia_perfil;
  IF v_n <> 4 THEN RAISE EXCEPTION 'verifica: os 4 vidros insulados refletivos cinza, achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'fa30c36d-30f3-4235-91d3-28f33f85eb53' AND codigo LIKE 'LJ-INS-T%RCZ' AND abs(custo_liquido - (custo - credito_valor)) < 0.00005 AND abs(credito_valor - custo * credito_pct / 100) < 0.00005;
  IF v_n <> 4 THEN RAISE EXCEPTION 'verifica: custo liquido dos 4 vidros nao fecha com a cascata (achei %)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'fd67284d-defd-4cd7-9fe4-12b3ce6094ff'; IF v_n <> 367 THEN RAISE EXCEPTION 'verifica: ACESSORIOS_VEDACAO deveria ter 367 itens (365 + 2), achei %', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'fa30c36d-30f3-4235-91d3-28f33f85eb53'; IF v_n <> 102 THEN RAISE EXCEPTION 'verifica: VIDRO Lajeadense deveria ter 102 itens (98 + 4), achei %', v_n; END IF;
END
$verifica$;

COMMIT;
