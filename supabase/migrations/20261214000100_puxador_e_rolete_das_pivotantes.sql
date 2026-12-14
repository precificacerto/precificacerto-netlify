-- 20261214000100 — PUXADOR E ROLETE NAS PORTAS PIVOTANTES DO MOTOR VEZA (dono do produto, 14/12/2026):
--   "o padrao e o rolete 1710, que vai em uma folha [...] quando necessita um perfil mais robusto [...] se usa a 4910, mas e muito raramente [...]
--    O puxador deve estar por unidade na precificacao [...] mas e a unidade do par. O puxador sempre anda em par. Demais acabamentos entram depois."
-- Regra: docs/regras-do-agente/REGRA_Puxador_Variavel_da_Pivotante.md (o puxador e variavel do item da pivotante).
--
-- (A) TABELA NOVA da PERFIX (fornecedor 206da2df), categoria FERRAGENS, familia ALUMINIO, vigente: 9 puxadores GOLDEN inox polido do orcamento
--     Perfix 003656 (14/12/2026, valido ate 21/12/2026), unidade PAR (o par e a unidade), custo = o preco do orcamento. Sem bloco tributario: o
--     credito sai "nao apurado", nomeado (nao se inventa aliquota).
-- (B) TABELA NOVA de "Diversos" (a054fa8c), FERRAGENS, ALUMINIO, vigente: as 2 fechaduras rolete (1710 R$ 111,45 e 4910 R$ 394,26) — o fornecedor
--     delas nao foi informado; "Diversos" ja e o 2o fornecedor de FERRAGENS da familia Aluminio da De Paula.
-- (C) DADO DE CONTA — GRAVA 1 LINHA DA DE PAULA (tenant 20e08592-f957-4e72-b7eb-251387e34eb9): a Perfix entra como 4o fornecedor da categoria FERRAGENS da materia-prima
--     Aluminio (mp_categoria d2bc7948-cb44-42d1-9f67-14b029fe8198), nao principal. A busca do insumo desce principal -> seguintes (custo-do-orcamento-servidor.ts).
-- (D) MOTOR VEZA v2 (f0c69f9a), nas 11 pivotantes (L30-PPILB-020, L30-PPILB-075, L30-PPILB-075EI, L30-PPIVVID, L30-PV201ST, L30-PPILB-008VIE, L42-PPVLB-010, L42-PPVLB-020, L42-PPVLB-030, MINIMALISTAPIVO HV, MINIMALISTAPIVO HV08):
--     - variaveis FPP (1 = rolete + puxador, padrao; 2 = fechadura com macaneta), TPX (tamanho do puxador: 300 a 2000 mm, SEM padrao — o
--       agente pergunta sempre) e RLT (1 = rolete 1710, padrao; 2 = rolete 4910, so quando informado);
--     - insumos: o rolete do RLT (1 por porta) e o puxador do TPX (1 PAR por folha: 2 na L30-PV201ST), quando FPP = 1;
--     - a FRA-323 (fechadura para porta de giro) que ja estava nas pivotantes passa a valer SO com FPP = 2 (a condicao recebe "and (FPP=2)");
--       sem isso, a porta levaria fechadura E rolete. So UPDATE da condicao, com o antes e o depois no log.
-- Sem DROP, sem DELETE.
-- GUARDA: fornecedores, motor e materia-prima existem; as tabelas novas e o vinculo ainda nao existem; nenhuma pivotante tem FPP/TPX/RLT; as 8 linhas
-- da FRA-323 sao as medidas em 14/12/2026 (condicoes sempre, (RP=1), (RP=2)).
-- VERIFICA: 9 + 2 itens, o vinculo, 33 variaveis, 121 insumos e as 8 condicoes da FRA-323.

BEGIN;

DO $guarda$
DECLARE v_n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_fornecedor WHERE id = '206da2df-9e0a-49ce-bee3-30955ccf852d') THEN RAISE EXCEPTION 'puxador guarda: fornecedor Perfix nao existe. Nada foi gravado.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_fornecedor WHERE id = 'a054fa8c-4b45-4012-8837-a495e83bfe51') THEN RAISE EXCEPTION 'puxador guarda: fornecedor Diversos nao existe. Nada foi gravado.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_mp_categoria WHERE id = 'd2bc7948-cb44-42d1-9f67-14b029fe8198' AND tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND categoria_chave = 'FERRAGENS') THEN
    RAISE EXCEPTION 'puxador guarda: a categoria FERRAGENS da materia-prima Aluminio da De Paula nao e a medida. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_mp_categoria_fornecedor WHERE mp_categoria_id = 'd2bc7948-cb44-42d1-9f67-14b029fe8198' AND fornecedor_id = '206da2df-9e0a-49ce-bee3-30955ccf852d') THEN
    RAISE EXCEPTION 'puxador guarda: a Perfix ja esta na categoria. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_tabela WHERE id IN ('b285e9f0-e1e9-5c1f-8671-86c052bfac0e', '75af7497-e2d9-5149-b774-d92f4d200a71')) THEN RAISE EXCEPTION 'puxador guarda: as tabelas ja existem. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_tabela WHERE vigente AND familia = 'ALUMINIO' AND categoria_chave = 'FERRAGENS' AND fornecedor_id IN ('206da2df-9e0a-49ce-bee3-30955ccf852d', 'a054fa8c-4b45-4012-8837-a495e83bfe51')) THEN
    RAISE EXCEPTION 'puxador guarda: ja ha tabela vigente de FERRAGENS ALUMINIO da Perfix ou de Diversos. Nada foi gravado.'; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia IN ('L30-PPILB-020', 'L30-PPILB-075', 'L30-PPILB-075EI', 'L30-PPIVVID', 'L30-PV201ST', 'L30-PPILB-008VIE', 'L42-PPVLB-010', 'L42-PPVLB-020', 'L42-PPVLB-030', 'MINIMALISTAPIVO HV', 'MINIMALISTAPIVO HV08');
  IF v_n <> 11 THEN RAISE EXCEPTION 'puxador guarda: esperava as 11 pivotantes no motor, achei %. Nada foi gravado.', v_n; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_motor_variavel WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia IN ('L30-PPILB-020', 'L30-PPILB-075', 'L30-PPILB-075EI', 'L30-PPIVVID', 'L30-PV201ST', 'L30-PPILB-008VIE', 'L42-PPVLB-010', 'L42-PPVLB-020', 'L42-PPVLB-030', 'MINIMALISTAPIVO HV', 'MINIMALISTAPIVO HV08') AND variavel IN ('FPP', 'TPX', 'RLT')) THEN
    RAISE EXCEPTION 'puxador guarda: alguma pivotante ja tem FPP, TPX ou RLT. Nada foi gravado.'; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia IN ('L30-PPILB-020', 'L30-PPILB-075', 'L30-PPILB-075EI', 'L30-PPIVVID', 'L30-PV201ST', 'L30-PPILB-008VIE', 'L42-PPVLB-010', 'L42-PPVLB-020', 'L42-PPVLB-030', 'MINIMALISTAPIVO HV', 'MINIMALISTAPIVO HV08') AND insumo = 'FRA-323/VEZA'
    AND condicao IN ('sempre', '(RP=1)', '(RP=2)');
  IF v_n <> 8 THEN RAISE EXCEPTION 'puxador guarda: esperava 8 linhas da FRA-323 nas pivotantes (medido em 14/12/2026), achei %. Nada foi gravado.', v_n; END IF;
END
$guarda$;

DO $carga$
DECLARE v_por uuid; v_vinc uuid; r record; v_antes jsonb;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;
  -- (A) e (B) as tabelas e os itens
  INSERT INTO public.orcamentista_tabela (id, fornecedor_id, familia, categoria_chave, arquivo_path, arquivo_nome, vigencia, vigente) VALUES
    ('b285e9f0-e1e9-5c1f-8671-86c052bfac0e', '206da2df-9e0a-49ce-bee3-30955ccf852d', 'ALUMINIO', 'FERRAGENS', '206da2df-9e0a-49ce-bee3-30955ccf852d/arquivo/registro-orcamento-perfix-003656-14-12-2026', 'Perfix orcamento 003656 (14/12/2026) - puxadores Golden inox polido', '14/12/2026', true),
    ('75af7497-e2d9-5149-b774-d92f4d200a71', 'a054fa8c-4b45-4012-8837-a495e83bfe51', 'ALUMINIO', 'FERRAGENS', 'a054fa8c-4b45-4012-8837-a495e83bfe51/arquivo/registro-fechaduras-rolete-14-12-2026', 'Fechaduras rolete 1710 e 4910 (dono do produto, 14/12/2026)', '14/12/2026', true);
  INSERT INTO public.orcamentista_tabela_item (tabela_id, codigo, descricao, unidade, vendido_por, custo, segmento, codigo_wvetro)
  SELECT 'b285e9f0-e1e9-5c1f-8671-86c052bfac0e', x.codigo, x.descricao, x.unidade, x.vendido_por, x.custo, x.segmento, x.wv FROM (VALUES
      ('21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', 'PAR', 'unidade', 87.33, 'Ferragem', '21977'),
      ('21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', 'PAR', 'unidade', 99.045, 'Ferragem', '21990'),
      ('22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', 'PAR', 'unidade', 122.475, 'Ferragem', '22015'),
      ('22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', 'PAR', 'unidade', 138.45, 'Ferragem', '22027'),
      ('22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', 'PAR', 'unidade', 154.425, 'Ferragem', '22039'),
      ('22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', 'PAR', 'unidade', 209.805, 'Ferragem', '22053'),
      ('22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', 'PAR', 'unidade', 316.305, 'Ferragem', '22064'),
      ('22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', 'PAR', 'unidade', 351.45, 'Ferragem', '22198'),
      ('22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', 'PAR', 'unidade', 585.75, 'Ferragem', '22466')
  ) AS x(codigo, descricao, unidade, vendido_por, custo, segmento, wv);
  INSERT INTO public.orcamentista_tabela_item (tabela_id, codigo, descricao, unidade, vendido_por, custo, segmento, codigo_wvetro) VALUES
    ('75af7497-e2d9-5149-b774-d92f4d200a71', 'ROLETE-1710', 'FECHADURA ROLETE 1710', 'UN', 'unidade', 111.45, 'Ferragem', 'ROLETE-1710'),
    ('75af7497-e2d9-5149-b774-d92f4d200a71', 'ROLETE-4910', 'FECHADURA ROLETE 4910', 'UN', 'unidade', 394.26, 'Ferragem', 'ROLETE-4910');
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  SELECT NULL, 'orcamentista_tabela', t.id::text, NULL, jsonb_build_object('orcamentista_tabela', to_jsonb(t), 'origem', '20261214000100'), v_por
    FROM public.orcamentista_tabela t WHERE t.id IN ('b285e9f0-e1e9-5c1f-8671-86c052bfac0e', '75af7497-e2d9-5149-b774-d92f4d200a71');
  -- (C) o vinculo da conta
  INSERT INTO public.orcamentista_mp_categoria_fornecedor (tenant_id, mp_categoria_id, fornecedor_id, principal, ordem)
  VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'd2bc7948-cb44-42d1-9f67-14b029fe8198', '206da2df-9e0a-49ce-bee3-30955ccf852d', false, 4) RETURNING id INTO v_vinc;
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  SELECT '20e08592-f957-4e72-b7eb-251387e34eb9', 'orcamentista_mp_categoria_fornecedor', v_vinc::text, NULL, jsonb_build_object('orcamentista_mp_categoria_fornecedor', to_jsonb(c), 'origem', '20261214000100'), v_por
    FROM public.orcamentista_mp_categoria_fornecedor c WHERE c.id = v_vinc;
  -- (D) as variaveis e os insumos, cada um depois da ultima ordem da tipologia
  INSERT INTO public.orcamentista_motor_variavel (motor_id, ordem, linha, tipologia, variavel, descricao, padrao, min_max, condicao, opcoes)
  SELECT d.motor_id, (SELECT coalesce(max(v.ordem), 1) FROM public.orcamentista_motor_variavel v WHERE v.motor_id = d.motor_id AND v.tipologia = d.tipologia) + x.k,
         d.linha, d.tipologia, x.variavel, x.descricao, x.padrao, '—', 'sempre', x.opcoes
    FROM (SELECT row_number() OVER (PARTITION BY y.tipologia ORDER BY y.n) AS k, y.* FROM (SELECT row_number() OVER () AS n, z.* FROM (VALUES
    ('L30-PPILB-020', 'FPP', 'FECHAMENTO DA PORTA PIVOTANTE', '1', '1 = ROLETE + PUXADOR [1]; 2 = FECHADURA COM MAÇANETA [2]'),
    ('L30-PPILB-020', 'TPX', 'TAMANHO DO PUXADOR', NULL, '300 = 300 MM [300]; 400 = 400 MM [400]; 600 = 600 MM [600]; 800 = 800 MM [800]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]; 1400 = 1400 MM [1400]; 1500 = 1500 MM [1500]; 2000 = 2000 MM [2000]'),
    ('L30-PPILB-020', 'RLT', 'FECHADURA ROLETE', '1', '1 = FECHADURA ROLETE 1710 [1]; 2 = FECHADURA ROLETE 4910 (PERFIL ROBUSTO, 40/45) [2]'),
    ('L30-PPILB-075', 'FPP', 'FECHAMENTO DA PORTA PIVOTANTE', '1', '1 = ROLETE + PUXADOR [1]; 2 = FECHADURA COM MAÇANETA [2]'),
    ('L30-PPILB-075', 'TPX', 'TAMANHO DO PUXADOR', NULL, '300 = 300 MM [300]; 400 = 400 MM [400]; 600 = 600 MM [600]; 800 = 800 MM [800]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]; 1400 = 1400 MM [1400]; 1500 = 1500 MM [1500]; 2000 = 2000 MM [2000]'),
    ('L30-PPILB-075', 'RLT', 'FECHADURA ROLETE', '1', '1 = FECHADURA ROLETE 1710 [1]; 2 = FECHADURA ROLETE 4910 (PERFIL ROBUSTO, 40/45) [2]'),
    ('L30-PPILB-075EI', 'FPP', 'FECHAMENTO DA PORTA PIVOTANTE', '1', '1 = ROLETE + PUXADOR [1]; 2 = FECHADURA COM MAÇANETA [2]'),
    ('L30-PPILB-075EI', 'TPX', 'TAMANHO DO PUXADOR', NULL, '300 = 300 MM [300]; 400 = 400 MM [400]; 600 = 600 MM [600]; 800 = 800 MM [800]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]; 1400 = 1400 MM [1400]; 1500 = 1500 MM [1500]; 2000 = 2000 MM [2000]'),
    ('L30-PPILB-075EI', 'RLT', 'FECHADURA ROLETE', '1', '1 = FECHADURA ROLETE 1710 [1]; 2 = FECHADURA ROLETE 4910 (PERFIL ROBUSTO, 40/45) [2]'),
    ('L30-PPIVVID', 'FPP', 'FECHAMENTO DA PORTA PIVOTANTE', '1', '1 = ROLETE + PUXADOR [1]; 2 = FECHADURA COM MAÇANETA [2]'),
    ('L30-PPIVVID', 'TPX', 'TAMANHO DO PUXADOR', NULL, '300 = 300 MM [300]; 400 = 400 MM [400]; 600 = 600 MM [600]; 800 = 800 MM [800]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]; 1400 = 1400 MM [1400]; 1500 = 1500 MM [1500]; 2000 = 2000 MM [2000]'),
    ('L30-PPIVVID', 'RLT', 'FECHADURA ROLETE', '1', '1 = FECHADURA ROLETE 1710 [1]; 2 = FECHADURA ROLETE 4910 (PERFIL ROBUSTO, 40/45) [2]'),
    ('L30-PV201ST', 'FPP', 'FECHAMENTO DA PORTA PIVOTANTE', '1', '1 = ROLETE + PUXADOR [1]; 2 = FECHADURA COM MAÇANETA [2]'),
    ('L30-PV201ST', 'TPX', 'TAMANHO DO PUXADOR', NULL, '300 = 300 MM [300]; 400 = 400 MM [400]; 600 = 600 MM [600]; 800 = 800 MM [800]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]; 1400 = 1400 MM [1400]; 1500 = 1500 MM [1500]; 2000 = 2000 MM [2000]'),
    ('L30-PV201ST', 'RLT', 'FECHADURA ROLETE', '1', '1 = FECHADURA ROLETE 1710 [1]; 2 = FECHADURA ROLETE 4910 (PERFIL ROBUSTO, 40/45) [2]'),
    ('L30-PPILB-008VIE', 'FPP', 'FECHAMENTO DA PORTA PIVOTANTE', '1', '1 = ROLETE + PUXADOR [1]; 2 = FECHADURA COM MAÇANETA [2]'),
    ('L30-PPILB-008VIE', 'TPX', 'TAMANHO DO PUXADOR', NULL, '300 = 300 MM [300]; 400 = 400 MM [400]; 600 = 600 MM [600]; 800 = 800 MM [800]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]; 1400 = 1400 MM [1400]; 1500 = 1500 MM [1500]; 2000 = 2000 MM [2000]'),
    ('L30-PPILB-008VIE', 'RLT', 'FECHADURA ROLETE', '1', '1 = FECHADURA ROLETE 1710 [1]; 2 = FECHADURA ROLETE 4910 (PERFIL ROBUSTO, 40/45) [2]'),
    ('L42-PPVLB-010', 'FPP', 'FECHAMENTO DA PORTA PIVOTANTE', '1', '1 = ROLETE + PUXADOR [1]; 2 = FECHADURA COM MAÇANETA [2]'),
    ('L42-PPVLB-010', 'TPX', 'TAMANHO DO PUXADOR', NULL, '300 = 300 MM [300]; 400 = 400 MM [400]; 600 = 600 MM [600]; 800 = 800 MM [800]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]; 1400 = 1400 MM [1400]; 1500 = 1500 MM [1500]; 2000 = 2000 MM [2000]'),
    ('L42-PPVLB-010', 'RLT', 'FECHADURA ROLETE', '1', '1 = FECHADURA ROLETE 1710 [1]; 2 = FECHADURA ROLETE 4910 (PERFIL ROBUSTO, 40/45) [2]'),
    ('L42-PPVLB-020', 'FPP', 'FECHAMENTO DA PORTA PIVOTANTE', '1', '1 = ROLETE + PUXADOR [1]; 2 = FECHADURA COM MAÇANETA [2]'),
    ('L42-PPVLB-020', 'TPX', 'TAMANHO DO PUXADOR', NULL, '300 = 300 MM [300]; 400 = 400 MM [400]; 600 = 600 MM [600]; 800 = 800 MM [800]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]; 1400 = 1400 MM [1400]; 1500 = 1500 MM [1500]; 2000 = 2000 MM [2000]'),
    ('L42-PPVLB-020', 'RLT', 'FECHADURA ROLETE', '1', '1 = FECHADURA ROLETE 1710 [1]; 2 = FECHADURA ROLETE 4910 (PERFIL ROBUSTO, 40/45) [2]'),
    ('L42-PPVLB-030', 'FPP', 'FECHAMENTO DA PORTA PIVOTANTE', '1', '1 = ROLETE + PUXADOR [1]; 2 = FECHADURA COM MAÇANETA [2]'),
    ('L42-PPVLB-030', 'TPX', 'TAMANHO DO PUXADOR', NULL, '300 = 300 MM [300]; 400 = 400 MM [400]; 600 = 600 MM [600]; 800 = 800 MM [800]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]; 1400 = 1400 MM [1400]; 1500 = 1500 MM [1500]; 2000 = 2000 MM [2000]'),
    ('L42-PPVLB-030', 'RLT', 'FECHADURA ROLETE', '1', '1 = FECHADURA ROLETE 1710 [1]; 2 = FECHADURA ROLETE 4910 (PERFIL ROBUSTO, 40/45) [2]'),
    ('MINIMALISTAPIVO HV', 'FPP', 'FECHAMENTO DA PORTA PIVOTANTE', '1', '1 = ROLETE + PUXADOR [1]; 2 = FECHADURA COM MAÇANETA [2]'),
    ('MINIMALISTAPIVO HV', 'TPX', 'TAMANHO DO PUXADOR', NULL, '300 = 300 MM [300]; 400 = 400 MM [400]; 600 = 600 MM [600]; 800 = 800 MM [800]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]; 1400 = 1400 MM [1400]; 1500 = 1500 MM [1500]; 2000 = 2000 MM [2000]'),
    ('MINIMALISTAPIVO HV', 'RLT', 'FECHADURA ROLETE', '1', '1 = FECHADURA ROLETE 1710 [1]; 2 = FECHADURA ROLETE 4910 (PERFIL ROBUSTO, 40/45) [2]'),
    ('MINIMALISTAPIVO HV08', 'FPP', 'FECHAMENTO DA PORTA PIVOTANTE', '1', '1 = ROLETE + PUXADOR [1]; 2 = FECHADURA COM MAÇANETA [2]'),
    ('MINIMALISTAPIVO HV08', 'TPX', 'TAMANHO DO PUXADOR', NULL, '300 = 300 MM [300]; 400 = 400 MM [400]; 600 = 600 MM [600]; 800 = 800 MM [800]; 1000 = 1000 MM [1000]; 1200 = 1200 MM [1200]; 1400 = 1400 MM [1400]; 1500 = 1500 MM [1500]; 2000 = 2000 MM [2000]'),
    ('MINIMALISTAPIVO HV08', 'RLT', 'FECHADURA ROLETE', '1', '1 = FECHADURA ROLETE 1710 [1]; 2 = FECHADURA ROLETE 4910 (PERFIL ROBUSTO, 40/45) [2]')
    ) AS z(tipologia, variavel, descricao, padrao, opcoes)) y) x
    JOIN public.orcamentista_motor_tipologia_detalhe d ON d.motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND d.tipologia = x.tipologia;
  INSERT INTO public.orcamentista_motor_insumo (motor_id, ordem, linha, tipologia, insumo, descricao, qtd, condicao, obs)
  SELECT d.motor_id, (SELECT coalesce(max(i.ordem), 1) FROM public.orcamentista_motor_insumo i WHERE i.motor_id = d.motor_id AND i.tipologia = d.tipologia) + x.k,
         d.linha, d.tipologia, x.insumo, x.descricao, x.qtd, x.condicao, x.obs
    FROM (SELECT row_number() OVER (PARTITION BY y.tipologia ORDER BY y.n) AS k, y.* FROM (SELECT row_number() OVER () AS n, z.* FROM (VALUES
    ('L30-PPILB-020', 'ROLETE-1710', 'FECHADURA ROLETE 1710', '1', '(FPP=1) and (RLT=1)', '1 por porta (vai em uma folha)'),
    ('L30-PPILB-020', 'ROLETE-4910', 'FECHADURA ROLETE 4910', '1', '(FPP=1) and (RLT=2)', '1 por porta; perfil robusto, so quando informado'),
    ('L30-PPILB-020', '21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', '1', '(FPP=1) and (TPX=300)', '1 par por folha (1 folha)'),
    ('L30-PPILB-020', '21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', '1', '(FPP=1) and (TPX=400)', '1 par por folha (1 folha)'),
    ('L30-PPILB-020', '22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', '1', '(FPP=1) and (TPX=600)', '1 par por folha (1 folha)'),
    ('L30-PPILB-020', '22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', '1', '(FPP=1) and (TPX=800)', '1 par por folha (1 folha)'),
    ('L30-PPILB-020', '22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', '1', '(FPP=1) and (TPX=1000)', '1 par por folha (1 folha)'),
    ('L30-PPILB-020', '22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', '1', '(FPP=1) and (TPX=1200)', '1 par por folha (1 folha)'),
    ('L30-PPILB-020', '22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1400)', '1 par por folha (1 folha)'),
    ('L30-PPILB-020', '22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1500)', '1 par por folha (1 folha)'),
    ('L30-PPILB-020', '22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', '1', '(FPP=1) and (TPX=2000)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075', 'ROLETE-1710', 'FECHADURA ROLETE 1710', '1', '(FPP=1) and (RLT=1)', '1 por porta (vai em uma folha)'),
    ('L30-PPILB-075', 'ROLETE-4910', 'FECHADURA ROLETE 4910', '1', '(FPP=1) and (RLT=2)', '1 por porta; perfil robusto, so quando informado'),
    ('L30-PPILB-075', '21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', '1', '(FPP=1) and (TPX=300)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075', '21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', '1', '(FPP=1) and (TPX=400)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075', '22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', '1', '(FPP=1) and (TPX=600)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075', '22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', '1', '(FPP=1) and (TPX=800)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075', '22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', '1', '(FPP=1) and (TPX=1000)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075', '22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', '1', '(FPP=1) and (TPX=1200)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075', '22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1400)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075', '22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1500)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075', '22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', '1', '(FPP=1) and (TPX=2000)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075EI', 'ROLETE-1710', 'FECHADURA ROLETE 1710', '1', '(FPP=1) and (RLT=1)', '1 por porta (vai em uma folha)'),
    ('L30-PPILB-075EI', 'ROLETE-4910', 'FECHADURA ROLETE 4910', '1', '(FPP=1) and (RLT=2)', '1 por porta; perfil robusto, so quando informado'),
    ('L30-PPILB-075EI', '21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', '1', '(FPP=1) and (TPX=300)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075EI', '21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', '1', '(FPP=1) and (TPX=400)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075EI', '22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', '1', '(FPP=1) and (TPX=600)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075EI', '22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', '1', '(FPP=1) and (TPX=800)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075EI', '22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', '1', '(FPP=1) and (TPX=1000)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075EI', '22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', '1', '(FPP=1) and (TPX=1200)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075EI', '22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1400)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075EI', '22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1500)', '1 par por folha (1 folha)'),
    ('L30-PPILB-075EI', '22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', '1', '(FPP=1) and (TPX=2000)', '1 par por folha (1 folha)'),
    ('L30-PPIVVID', 'ROLETE-1710', 'FECHADURA ROLETE 1710', '1', '(FPP=1) and (RLT=1)', '1 por porta (vai em uma folha)'),
    ('L30-PPIVVID', 'ROLETE-4910', 'FECHADURA ROLETE 4910', '1', '(FPP=1) and (RLT=2)', '1 por porta; perfil robusto, so quando informado'),
    ('L30-PPIVVID', '21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', '1', '(FPP=1) and (TPX=300)', '1 par por folha (1 folha)'),
    ('L30-PPIVVID', '21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', '1', '(FPP=1) and (TPX=400)', '1 par por folha (1 folha)'),
    ('L30-PPIVVID', '22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', '1', '(FPP=1) and (TPX=600)', '1 par por folha (1 folha)'),
    ('L30-PPIVVID', '22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', '1', '(FPP=1) and (TPX=800)', '1 par por folha (1 folha)'),
    ('L30-PPIVVID', '22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', '1', '(FPP=1) and (TPX=1000)', '1 par por folha (1 folha)'),
    ('L30-PPIVVID', '22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', '1', '(FPP=1) and (TPX=1200)', '1 par por folha (1 folha)'),
    ('L30-PPIVVID', '22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1400)', '1 par por folha (1 folha)'),
    ('L30-PPIVVID', '22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1500)', '1 par por folha (1 folha)'),
    ('L30-PPIVVID', '22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', '1', '(FPP=1) and (TPX=2000)', '1 par por folha (1 folha)'),
    ('L30-PV201ST', 'ROLETE-1710', 'FECHADURA ROLETE 1710', '1', '(FPP=1) and (RLT=1)', '1 por porta (vai em uma folha)'),
    ('L30-PV201ST', 'ROLETE-4910', 'FECHADURA ROLETE 4910', '1', '(FPP=1) and (RLT=2)', '1 por porta; perfil robusto, so quando informado'),
    ('L30-PV201ST', '21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', '2', '(FPP=1) and (TPX=300)', '1 par por folha (2 folhas)'),
    ('L30-PV201ST', '21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', '2', '(FPP=1) and (TPX=400)', '1 par por folha (2 folhas)'),
    ('L30-PV201ST', '22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', '2', '(FPP=1) and (TPX=600)', '1 par por folha (2 folhas)'),
    ('L30-PV201ST', '22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', '2', '(FPP=1) and (TPX=800)', '1 par por folha (2 folhas)'),
    ('L30-PV201ST', '22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', '2', '(FPP=1) and (TPX=1000)', '1 par por folha (2 folhas)'),
    ('L30-PV201ST', '22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', '2', '(FPP=1) and (TPX=1200)', '1 par por folha (2 folhas)'),
    ('L30-PV201ST', '22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', '2', '(FPP=1) and (TPX=1400)', '1 par por folha (2 folhas)'),
    ('L30-PV201ST', '22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', '2', '(FPP=1) and (TPX=1500)', '1 par por folha (2 folhas)'),
    ('L30-PV201ST', '22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', '2', '(FPP=1) and (TPX=2000)', '1 par por folha (2 folhas)'),
    ('L30-PPILB-008VIE', 'ROLETE-1710', 'FECHADURA ROLETE 1710', '1', '(FPP=1) and (RLT=1)', '1 por porta (vai em uma folha)'),
    ('L30-PPILB-008VIE', 'ROLETE-4910', 'FECHADURA ROLETE 4910', '1', '(FPP=1) and (RLT=2)', '1 por porta; perfil robusto, so quando informado'),
    ('L30-PPILB-008VIE', '21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', '1', '(FPP=1) and (TPX=300)', '1 par por folha (1 folha)'),
    ('L30-PPILB-008VIE', '21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', '1', '(FPP=1) and (TPX=400)', '1 par por folha (1 folha)'),
    ('L30-PPILB-008VIE', '22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', '1', '(FPP=1) and (TPX=600)', '1 par por folha (1 folha)'),
    ('L30-PPILB-008VIE', '22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', '1', '(FPP=1) and (TPX=800)', '1 par por folha (1 folha)'),
    ('L30-PPILB-008VIE', '22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', '1', '(FPP=1) and (TPX=1000)', '1 par por folha (1 folha)'),
    ('L30-PPILB-008VIE', '22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', '1', '(FPP=1) and (TPX=1200)', '1 par por folha (1 folha)'),
    ('L30-PPILB-008VIE', '22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1400)', '1 par por folha (1 folha)'),
    ('L30-PPILB-008VIE', '22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1500)', '1 par por folha (1 folha)'),
    ('L30-PPILB-008VIE', '22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', '1', '(FPP=1) and (TPX=2000)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-010', 'ROLETE-1710', 'FECHADURA ROLETE 1710', '1', '(FPP=1) and (RLT=1)', '1 por porta (vai em uma folha)'),
    ('L42-PPVLB-010', 'ROLETE-4910', 'FECHADURA ROLETE 4910', '1', '(FPP=1) and (RLT=2)', '1 por porta; perfil robusto, so quando informado'),
    ('L42-PPVLB-010', '21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', '1', '(FPP=1) and (TPX=300)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-010', '21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', '1', '(FPP=1) and (TPX=400)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-010', '22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', '1', '(FPP=1) and (TPX=600)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-010', '22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', '1', '(FPP=1) and (TPX=800)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-010', '22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', '1', '(FPP=1) and (TPX=1000)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-010', '22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', '1', '(FPP=1) and (TPX=1200)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-010', '22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1400)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-010', '22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1500)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-010', '22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', '1', '(FPP=1) and (TPX=2000)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-020', 'ROLETE-1710', 'FECHADURA ROLETE 1710', '1', '(FPP=1) and (RLT=1)', '1 por porta (vai em uma folha)'),
    ('L42-PPVLB-020', 'ROLETE-4910', 'FECHADURA ROLETE 4910', '1', '(FPP=1) and (RLT=2)', '1 por porta; perfil robusto, so quando informado'),
    ('L42-PPVLB-020', '21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', '1', '(FPP=1) and (TPX=300)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-020', '21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', '1', '(FPP=1) and (TPX=400)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-020', '22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', '1', '(FPP=1) and (TPX=600)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-020', '22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', '1', '(FPP=1) and (TPX=800)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-020', '22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', '1', '(FPP=1) and (TPX=1000)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-020', '22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', '1', '(FPP=1) and (TPX=1200)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-020', '22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1400)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-020', '22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1500)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-020', '22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', '1', '(FPP=1) and (TPX=2000)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-030', 'ROLETE-1710', 'FECHADURA ROLETE 1710', '1', '(FPP=1) and (RLT=1)', '1 por porta (vai em uma folha)'),
    ('L42-PPVLB-030', 'ROLETE-4910', 'FECHADURA ROLETE 4910', '1', '(FPP=1) and (RLT=2)', '1 por porta; perfil robusto, so quando informado'),
    ('L42-PPVLB-030', '21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', '1', '(FPP=1) and (TPX=300)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-030', '21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', '1', '(FPP=1) and (TPX=400)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-030', '22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', '1', '(FPP=1) and (TPX=600)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-030', '22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', '1', '(FPP=1) and (TPX=800)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-030', '22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', '1', '(FPP=1) and (TPX=1000)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-030', '22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', '1', '(FPP=1) and (TPX=1200)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-030', '22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1400)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-030', '22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1500)', '1 par por folha (1 folha)'),
    ('L42-PPVLB-030', '22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', '1', '(FPP=1) and (TPX=2000)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV', 'ROLETE-1710', 'FECHADURA ROLETE 1710', '1', '(FPP=1) and (RLT=1)', '1 por porta (vai em uma folha)'),
    ('MINIMALISTAPIVO HV', 'ROLETE-4910', 'FECHADURA ROLETE 4910', '1', '(FPP=1) and (RLT=2)', '1 por porta; perfil robusto, so quando informado'),
    ('MINIMALISTAPIVO HV', '21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', '1', '(FPP=1) and (TPX=300)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV', '21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', '1', '(FPP=1) and (TPX=400)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV', '22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', '1', '(FPP=1) and (TPX=600)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV', '22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', '1', '(FPP=1) and (TPX=800)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV', '22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', '1', '(FPP=1) and (TPX=1000)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV', '22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', '1', '(FPP=1) and (TPX=1200)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV', '22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1400)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV', '22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1500)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV', '22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', '1', '(FPP=1) and (TPX=2000)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV08', 'ROLETE-1710', 'FECHADURA ROLETE 1710', '1', '(FPP=1) and (RLT=1)', '1 por porta (vai em uma folha)'),
    ('MINIMALISTAPIVO HV08', 'ROLETE-4910', 'FECHADURA ROLETE 4910', '1', '(FPP=1) and (RLT=2)', '1 por porta; perfil robusto, so quando informado'),
    ('MINIMALISTAPIVO HV08', '21977', 'PUX. GOLDEN 40X10 X 300/200MM INOX POLIDO', '1', '(FPP=1) and (TPX=300)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV08', '21990', 'PUX. GOLDEN 40X10 X 400/300MM INOX POLIDO', '1', '(FPP=1) and (TPX=400)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV08', '22015', 'PUX. GOLDEN 40X10 X 600/400MM INOX POLIDO', '1', '(FPP=1) and (TPX=600)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV08', '22027', 'PUX. GOLDEN 40X10 X 800/600MM INOX POLIDO', '1', '(FPP=1) and (TPX=800)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV08', '22039', 'PUX. GOLDEN 40X10 X 1000/800MM INOX POLIDO', '1', '(FPP=1) and (TPX=1000)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV08', '22053', 'PUX. GOLDEN 40X10 X 1200/1000MM INOX POLIDO', '1', '(FPP=1) and (TPX=1200)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV08', '22064', 'PUX. GOLDEN 40X10 X 1400/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1400)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV08', '22198', 'PUX. GOLDEN 50X20 X 1500/1100MM INOX POLIDO', '1', '(FPP=1) and (TPX=1500)', '1 par por folha (1 folha)'),
    ('MINIMALISTAPIVO HV08', '22466', 'PUX. GOLDEN 60X30 X 2000/1600MM INOX POLIDO', '1', '(FPP=1) and (TPX=2000)', '1 par por folha (1 folha)')
    ) AS z(tipologia, insumo, descricao, qtd, condicao, obs)) y) x
    JOIN public.orcamentista_motor_tipologia_detalhe d ON d.motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND d.tipologia = x.tipologia;
  UPDATE public.orcamentista_motor_tipologia t SET variaveis = (SELECT array_agg(DISTINCT v) FROM unnest(t.variaveis || ARRAY['FPP', 'TPX', 'RLT']) v)
   WHERE t.motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND t.tipologia IN ('L30-PPILB-020', 'L30-PPILB-075', 'L30-PPILB-075EI', 'L30-PPIVVID', 'L30-PV201ST', 'L30-PPILB-008VIE', 'L42-PPVLB-010', 'L42-PPVLB-020', 'L42-PPVLB-030', 'MINIMALISTAPIVO HV', 'MINIMALISTAPIVO HV08');
  -- a FRA-323 so com a fechadura com macaneta (FPP = 2)
  FOR r IN SELECT i.* FROM public.orcamentista_motor_insumo i WHERE i.motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND i.tipologia IN ('L30-PPILB-020', 'L30-PPILB-075', 'L30-PPILB-075EI', 'L30-PPIVVID', 'L30-PV201ST', 'L30-PPILB-008VIE', 'L42-PPVLB-010', 'L42-PPVLB-020', 'L42-PPVLB-030', 'MINIMALISTAPIVO HV', 'MINIMALISTAPIVO HV08') AND i.insumo = 'FRA-323/VEZA' FOR UPDATE LOOP
    v_antes := to_jsonb(r);
    UPDATE public.orcamentista_motor_insumo SET condicao = CASE WHEN r.condicao = 'sempre' THEN '(FPP=2)' ELSE r.condicao || ' and (FPP=2)' END WHERE id = r.id;
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    SELECT NULL, 'orcamentista_motor_insumo', r.id::text, jsonb_build_object('orcamentista_motor_insumo', v_antes),
           jsonb_build_object('orcamentista_motor_insumo', to_jsonb(i), 'origem', '20261214000100'), v_por FROM public.orcamentista_motor_insumo i WHERE i.id = r.id;
  END LOOP;
END
$carga$;

DO $verifica$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = 'b285e9f0-e1e9-5c1f-8671-86c052bfac0e'; IF v_n <> 9 THEN RAISE EXCEPTION 'puxador verifica: % puxadores', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item WHERE tabela_id = '75af7497-e2d9-5149-b774-d92f4d200a71'; IF v_n <> 2 THEN RAISE EXCEPTION 'puxador verifica: % roletes', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_mp_categoria_fornecedor WHERE mp_categoria_id = 'd2bc7948-cb44-42d1-9f67-14b029fe8198' AND fornecedor_id = '206da2df-9e0a-49ce-bee3-30955ccf852d' AND NOT principal AND ordem = 4) THEN
    RAISE EXCEPTION 'puxador verifica: o vinculo da Perfix'; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_variavel WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia IN ('L30-PPILB-020', 'L30-PPILB-075', 'L30-PPILB-075EI', 'L30-PPIVVID', 'L30-PV201ST', 'L30-PPILB-008VIE', 'L42-PPVLB-010', 'L42-PPVLB-020', 'L42-PPVLB-030', 'MINIMALISTAPIVO HV', 'MINIMALISTAPIVO HV08') AND variavel IN ('FPP', 'TPX', 'RLT');
  IF v_n <> 33 THEN RAISE EXCEPTION 'puxador verifica: % variaveis', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia IN ('L30-PPILB-020', 'L30-PPILB-075', 'L30-PPILB-075EI', 'L30-PPIVVID', 'L30-PV201ST', 'L30-PPILB-008VIE', 'L42-PPVLB-010', 'L42-PPVLB-020', 'L42-PPVLB-030', 'MINIMALISTAPIVO HV', 'MINIMALISTAPIVO HV08') AND condicao LIKE '(FPP=1)%';
  IF v_n <> 121 THEN RAISE EXCEPTION 'puxador verifica: % insumos do puxador e do rolete', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia IN ('L30-PPILB-020', 'L30-PPILB-075', 'L30-PPILB-075EI', 'L30-PPIVVID', 'L30-PV201ST', 'L30-PPILB-008VIE', 'L42-PPVLB-010', 'L42-PPVLB-020', 'L42-PPVLB-030', 'MINIMALISTAPIVO HV', 'MINIMALISTAPIVO HV08') AND insumo = 'FRA-323/VEZA' AND condicao LIKE '%(FPP=2)';
  IF v_n <> 8 THEN RAISE EXCEPTION 'puxador verifica: % linhas da FRA-323 com FPP=2', v_n; END IF;
  RAISE NOTICE 'puxador: 9 puxadores Perfix, 2 roletes, 33 variaveis, 121 insumos, 8 FRA-323 so com fechadura';
END
$verifica$;

COMMIT;
