-- 20261201000081_natureza_aluminio_siglas_0096 - mais 28 linhas de NATUREZA da familia ALUMINIO da De Paula (pedido 0096, parte 2, 01/12/2026), depois do PO autorizar a troca
-- das regras da tabela (20261201000080) e do leitor aprender a natureza POR TIPOLOGIA.
--
--   1. POLITICA SEM PADRAO (opcao nula = "vale o padrao da tipologia no motor, o agente nao pergunta"), 4 linhas da familia: M (MARCO), TM (TIPO DE MARCO), MA (MAO DE AMIGO)
--      e MAIR (MAO DE AMIGO INTERNA COM REFORCO LG-021).
--   2. AS SIGLAS REPARTIDAS entre tipologias do motor VEZA (a mesma sigla, outra coisa em cada tipologia), com a natureza da planilha rev2 e as decisoes da 0095. A chave e a
--      TIPOLOGIA (coluna nova), porque AP e RL0O repartem DENTRO do mesmo formato e da mesma linha de produto:
--      AP  = ALTURA DO PEITORIL (BELMAX-100, BL65-JC230, MAXL-30-100, RO60-JC230, RO80-JCP310) e ALTURA DA PORTA (L30-PG202BCT): ITEM, sem padrao (o agente nao inventa a medida);
--            ACABAMENTO DA PORTA (L30-PG103CL, L30-PG104CL, L30-PG203CL, L30-PPILB-020, L42-PPVLB-020, L42-PPVLB-030): POLITICA = SEM ACABAMENTO.
--      R   = ROLDANA em toda a familia (POLITICA = ROLDANA DUPLA COM REGULAGEM; a tipologia que nao oferece esse rotulo fica com o padrao dela) e, nas 6 tipologias de
--            REVESTIMENTO/RIPADO/ACOPLE, o REVESTIMENTO ou o RIPADO: ITEM.
--      CC  = CANTONEIRA CONTORNO (REVESTIMENTO, REVESTIMENTO (V)): POLITICA = CT-209 (32 X 16,2 MM); COM CANTONEIRA NO CONTORNO? (RIPADO 2 /VEZA): POLITICA = NAO.
--      RL0O= RIPADO LB-075 OU LB-080 (L30-PPILB-075EI): ITEM (a planilha rev2); RIPADO JB-008 VERTICAL OU HORIZONTAL (L30-PPILB-008VIE, fora da planilha): ITEM, por analogia
--            (o vendedor informa o ripado). ATENCAO: esta ultima e decisao minha, a confirmar.
--
-- SO INSERT (ON CONFLICT DO NOTHING); nada e apagado; o PVC e as 47 linhas de antes nao sao tocados.
-- GUARDA (aborta, nada e gravado): a coluna tipologia nao existe (a 20261201000080 nao foi aplicada); a De Paula nao existe; as linhas ALUMINIO (fora o vidro) nao sao 47 nem 75.
-- VERIFICA (aborta): 75 linhas ALUMINIO fora o vidro (35 POLITICA, 36 ITEM, 4 CALCULO); as 4 sem padrao; as 28 desta carga; cada tipologia das siglas repartidas com a natureza dita.
-- Reaplicar e seguro.

BEGIN;

DO $guarda$
DECLARE
  n int;
BEGIN
  IF to_regclass('public.orcamentista_natureza_da_variavel') IS NULL OR to_regclass('public.superadmin_alteracao_log') IS NULL THEN
    RAISE EXCEPTION 'guarda: orcamentista_natureza_da_variavel ou superadmin_alteracao_log nao existe. Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_natureza_da_variavel' AND column_name = 'tipologia') THEN
    RAISE EXCEPTION 'guarda: a coluna tipologia nao existe (aplique a 20261201000080 antes). Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = '20e08592-f957-4e72-b7eb-251387e34eb9') THEN
    RAISE EXCEPTION 'guarda: a De Paula (20e08592-...) nao existe. Nada foi gravado.';
  END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel <> 'VIDRO';
  IF n NOT IN (47, 75) THEN
    RAISE EXCEPTION 'guarda: a De Paula tem % linhas ALUMINIO fora o vidro (esperado 47 de antes, ou 75 se esta carga ja entrou). Nada foi gravado.', n;
  END IF;
END
$guarda$;

DO $carga$
DECLARE
  v_tenant constant uuid := '20e08592-f957-4e72-b7eb-251387e34eb9';
  r record;
  v_id uuid;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      -- 1. POLITICA sem padrao (opcao nula), da familia
      ('M',    NULL::text,                 'POLITICA', NULL::text, 'MARCO'),
      ('TM',   NULL,                       'POLITICA', NULL,       'TIPO DE MARCO'),
      ('MA',   NULL,                       'POLITICA', NULL,       'MAO DE AMIGO'),
      ('MAIR', NULL,                       'POLITICA', NULL,       'MAO DE AMIGO INTERNA COM REFORCO LG-021'),
      -- 2. R: ROLDANA na familia; REVESTIMENTO/RIPADO (ITEM) nas 6 tipologias que nao sao de roldana
      ('R',    NULL,                       'POLITICA', 'ROLDANA DUPLA COM REGULAGEM', 'ROLDANA'),
      ('R',    'ACOPLE. PVNRIP04',         'ITEM',     NULL,       'RIPADO'),
      ('R',    'ACOPLE. PVNRIP04  AM',     'ITEM',     NULL,       'RIPADO'),
      ('R',    'REVESTIMENTO',             'ITEM',     NULL,       'REVESTIMENTO'),
      ('R',    'REVESTIMENTO (V)',         'ITEM',     NULL,       'REVESTIMENTO'),
      ('R',    'RIPADO 1 /VEZA',           'ITEM',     NULL,       'REVESTIMENTO'),
      ('R',    'RIPADO 2 /VEZA',           'ITEM',     NULL,       'REVESTIMENTO'),
      -- 3. CC
      ('CC',   'REVESTIMENTO',             'POLITICA', 'CT-209 (32 X 16,2 MM)', 'CANTONEIRA CONTORNO'),
      ('CC',   'REVESTIMENTO (V)',         'POLITICA', 'CT-209 (32 X 16,2 MM)', 'CANTONEIRA CONTORNO'),
      ('CC',   'RIPADO 2 /VEZA',           'POLITICA', 'N' || chr(195) || 'O',  'COM CANTONEIRA NO CONTORNO?'),
      -- 4. AP: altura do peitoril / altura da porta (ITEM) e acabamento da porta (POLITICA)
      ('AP',   'BELMAX-100',               'ITEM',     NULL,       'ALTURA DO PEITORIL'),
      ('AP',   'BL65-JC230',               'ITEM',     NULL,       'ALTURA DO PEITORIL'),
      ('AP',   'MAXL-30-100',              'ITEM',     NULL,       'ALTURA DO PEITORIL'),
      ('AP',   'RO60-JC230',               'ITEM',     NULL,       'ALTURA DO PEITORIL'),
      ('AP',   'RO80-JCP310',              'ITEM',     NULL,       'ALTURA DO PEITORIL'),
      ('AP',   'L30-PG202BCT',             'ITEM',     NULL,       'ALTURA DA PORTA'),
      ('AP',   'L30-PG103CL',              'POLITICA', 'SEM ACABAMENTO', 'ACABAMENTO DA PORTA'),
      ('AP',   'L30-PG104CL',              'POLITICA', 'SEM ACABAMENTO', 'ACABAMENTO DA PORTA'),
      ('AP',   'L30-PG203CL',              'POLITICA', 'SEM ACABAMENTO', 'ACABAMENTO DA PORTA'),
      ('AP',   'L30-PPILB-020',            'POLITICA', 'SEM ACABAMENTO', 'ACABAMENTO DA PORTA'),
      ('AP',   'L42-PPVLB-020',            'POLITICA', 'SEM ACABAMENTO', 'ACABAMENTO DA PORTA'),
      ('AP',   'L42-PPVLB-030',            'POLITICA', 'SEM ACABAMENTO', 'ACABAMENTO DA PORTA'),
      -- 5. RL0O
      ('RL0O', 'L30-PPILB-075EI',          'ITEM',     NULL,       'RIPADO LB-075 OU LB-080'),
      ('RL0O', 'L30-PPILB-008VIE',         'ITEM',     NULL,       'RIPADO JB-008 VERTICAL OU HORIZONTAL (por analogia, a confirmar)')
    ) AS t(variavel, tipologia, natureza, opcao, descricao)
  LOOP
    INSERT INTO public.orcamentista_natureza_da_variavel (tenant_id, familia, linha, formato, tipologia, variavel, natureza, opcao_padrao)
    VALUES (v_tenant, 'ALUMINIO', NULL, NULL, r.tipologia, r.variavel, r.natureza, r.opcao)
    ON CONFLICT ON CONSTRAINT orcamentista_natureza_uma_por_chave DO NOTHING
    RETURNING id INTO v_id;
    IF v_id IS NOT NULL THEN
      INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
      VALUES (v_tenant, 'orcamentista_natureza_da_variavel', v_id::text, NULL,
              jsonb_build_object('familia', 'ALUMINIO', 'variavel', r.variavel, 'tipologia', r.tipologia, 'natureza', r.natureza, 'opcao_padrao', r.opcao,
                                 'descricao_motor', r.descricao, 'origem', 'pedido 0096 parte 2', 'migracao', '20261201000081'), NULL);
    END IF;
    v_id := NULL;
  END LOOP;
END
$carga$;

DO $verifica$
DECLARE
  n int;
  t constant uuid := '20e08592-f957-4e72-b7eb-251387e34eb9';
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'ALUMINIO' AND variavel <> 'VIDRO';
  IF n <> 75 THEN RAISE EXCEPTION 'verificacao: % linhas ALUMINIO, esperadas 75.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'ALUMINIO' AND variavel <> 'VIDRO' AND natureza = 'POLITICA';
  IF n <> 35 THEN RAISE EXCEPTION 'verificacao: % POLITICA, esperadas 35.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'ALUMINIO' AND variavel <> 'VIDRO' AND natureza = 'ITEM';
  IF n <> 36 THEN RAISE EXCEPTION 'verificacao: % ITEM, esperadas 36.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'ALUMINIO' AND variavel <> 'VIDRO' AND natureza = 'CALCULO';
  IF n <> 4 THEN RAISE EXCEPTION 'verificacao: % CALCULO, esperadas 4.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'ALUMINIO' AND natureza = 'POLITICA' AND opcao_padrao IS NULL AND variavel IN ('M', 'TM', 'MA', 'MAIR');
  IF n <> 4 THEN RAISE EXCEPTION 'verificacao: % POLITICA sem padrao, esperadas 4 (M, TM, MA, MAIR).', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'ALUMINIO' AND tipologia IS NOT NULL;
  IF n <> 23 THEN RAISE EXCEPTION 'verificacao: % linhas por tipologia, esperadas 23.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'ALUMINIO' AND variavel = 'AP' AND tipologia = 'L30-PG202BCT' AND natureza = 'ITEM';
  IF n <> 1 THEN RAISE EXCEPTION 'verificacao: AP da L30-PG202BCT (altura da porta) devia ser ITEM.'; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'ALUMINIO' AND variavel = 'AP' AND tipologia = 'L30-PG103CL' AND natureza = 'POLITICA' AND opcao_padrao = 'SEM ACABAMENTO';
  IF n <> 1 THEN RAISE EXCEPTION 'verificacao: AP da L30-PG103CL (acabamento da porta) devia ser POLITICA = SEM ACABAMENTO.'; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'PVC';
  IF n < 14 THEN RAISE EXCEPTION 'verificacao: o PVC da De Paula tem % linhas, menos que as 14 de antes.', n; END IF;
END
$verifica$;

COMMIT;
