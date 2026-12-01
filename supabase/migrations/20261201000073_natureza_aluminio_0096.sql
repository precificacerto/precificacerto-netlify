-- 20261201000073_natureza_aluminio_0096 — mais 11 linhas de NATUREZA da familia ALUMINIO da De Paula (pedido 0096, 01/12/2026), depois do leitor aprender tres coisas.
--
--   1. COR DO PERFIL (8 variaveis de cor do ripado e do lambri: CRL0, CRL02, CRL03, CRL04, CRJ0, CRJ02, CLEJ, CLIJ) = POLITICA com a opcao "COR DO PERFIL": o leitor
--      escolhe a opcao cuja cor e a do perfil da esquadria; sem a cor, ou sem a opcao, vale o padrao do motor e a falta vai ao rastro. (A planilha rev2 tem 10 descricoes de
--      cor; o motor VEZA tem 8 siglas: as duas "COR DO RIPADO LB-075 EXTERNO/INTERNO" sem "VERTICAL" nao existem no motor.)
--   2. FCOC = "FECHO OCULTO + MACANETA" e TC = "CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM)" (POLITICA): o leitor passou a dar prioridade ao ROTULO EXATO sobre o "comeca com".
--   3. KMCP (no motor, "KIT MORTOR CONTRA PESO", com a digitacao do motor) = ITEM, como a KSMC (planilha rev2: "KIT MOTOR CONTRA PESO", ITEM).
--
-- NAO ENTRA aqui o que exige trocar CHECK da tabela (ALTER ... DROP CONSTRAINT): POLITICA com opcao nula (MARCO, TIPO DE MARCO, MAO DE AMIGO, MAIR) e linha/formato fora do
-- VIDRO (siglas repartidas AP, R, CC, RL0O). O executor nao escreve a linha de autorizacao do PO (regras/AUTORIZACOES.md, item 3): ficam como proposta para o PO confirmar.
--
-- SO INSERT; nada e apagado; o PVC e as 36 linhas da 0095 nao sao tocados.
-- GUARDA (aborta, nada e gravado): a tabela ou o log nao existem; a De Paula nao existe; ha linhas ALUMINIO fora das 36 da 0095 que nao sao estas 11.
-- VERIFICA (aborta): 47 linhas ALUMINIO (21 POLITICA, 22 ITEM, 4 CALCULO); as 8 de cor com "COR DO PERFIL"; o PVC com as 14 de antes.
-- Reaplicar e seguro (ON CONFLICT DO NOTHING; o log so sai da linha criada).

BEGIN;

DO $guarda$
DECLARE
  n int;
BEGIN
  IF to_regclass('public.orcamentista_natureza_da_variavel') IS NULL OR to_regclass('public.superadmin_alteracao_log') IS NULL THEN
    RAISE EXCEPTION 'guarda: orcamentista_natureza_da_variavel ou superadmin_alteracao_log nao existe. Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = '20e08592-f957-4e72-b7eb-251387e34eb9') THEN
    RAISE EXCEPTION 'guarda: a De Paula (20e08592-...) nao existe. Nada foi gravado.';
  END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel <> 'VIDRO';
  IF n NOT IN (36, 47) THEN
    RAISE EXCEPTION 'guarda: a De Paula tem % linhas ALUMINIO fora o vidro (esperado 36 da 0095, ou 47 se esta carga ja entrou). Nada foi gravado.', n;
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
      ('CRL0',  'POLITICA', 'COR DO PERFIL', 'COR DO RIPADO LB-075 EXTERNO VERTICAL'),
      ('CRL02', 'POLITICA', 'COR DO PERFIL', 'COR DO RIPADO LB-075 INTERNO VERTICAL'),
      ('CRL03', 'POLITICA', 'COR DO PERFIL', 'COR DO RIPADO LB-080 EXTERNO VERTICAL'),
      ('CRL04', 'POLITICA', 'COR DO PERFIL', 'COR DO RIPADO LB-080 INTERNO VERTICAL'),
      ('CRJ0',  'POLITICA', 'COR DO PERFIL', 'COR DO RIPADO JB-008 EXTERNO VERTICAL'),
      ('CRJ02', 'POLITICA', 'COR DO PERFIL', 'COR DO RIPADO JB-008 INTERNO VERTICAL'),
      ('CLEJ',  'POLITICA', 'COR DO PERFIL', 'COR DO LAMBRI EXTERNO JB-008 HORIZONTAL'),
      ('CLIJ',  'POLITICA', 'COR DO PERFIL', 'COR DO LAMBRI INTERNO JB-008 HORIZONTAL'),
      ('FCOC',  'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA', 'FECHO CONCHA OU CREMONA'),
      ('TC',    'POLITICA', 'CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM)', 'TIPO DE CAIXA'),
      ('KMCP',  'ITEM', NULL, 'KIT MORTOR CONTRA PESO (descricao do motor)')
    ) AS t(variavel, natureza, opcao, descricao)
  LOOP
    INSERT INTO public.orcamentista_natureza_da_variavel (tenant_id, familia, linha, formato, variavel, natureza, opcao_padrao)
    VALUES (v_tenant, 'ALUMINIO', NULL, NULL, r.variavel, r.natureza, r.opcao)
    ON CONFLICT ON CONSTRAINT orcamentista_natureza_uma_por_chave DO NOTHING
    RETURNING id INTO v_id;
    IF v_id IS NOT NULL THEN
      INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
      VALUES (v_tenant, 'orcamentista_natureza_da_variavel', v_id::text, NULL,
              jsonb_build_object('familia', 'ALUMINIO', 'variavel', r.variavel, 'natureza', r.natureza, 'opcao_padrao', r.opcao,
                                 'descricao_motor', r.descricao, 'origem', 'pedido 0096', 'migracao', '20261201000073'), NULL);
    END IF;
    v_id := NULL;
  END LOOP;
END
$carga$;

DO $verifica$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel <> 'VIDRO';
  IF n <> 47 THEN RAISE EXCEPTION 'verificacao: % linhas ALUMINIO, esperadas 47.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel <> 'VIDRO' AND natureza = 'POLITICA';
  IF n <> 21 THEN RAISE EXCEPTION 'verificacao: % POLITICA, esperadas 21.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel <> 'VIDRO' AND natureza = 'ITEM';
  IF n <> 22 THEN RAISE EXCEPTION 'verificacao: % ITEM, esperadas 22.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel <> 'VIDRO' AND natureza = 'CALCULO';
  IF n <> 4 THEN RAISE EXCEPTION 'verificacao: % CALCULO, esperadas 4.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND opcao_padrao = 'COR DO PERFIL'
     AND variavel IN ('CRL0', 'CRL02', 'CRL03', 'CRL04', 'CRJ0', 'CRJ02', 'CLEJ', 'CLIJ');
  IF n <> 8 THEN RAISE EXCEPTION 'verificacao: % linhas COR DO PERFIL, esperadas 8.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'PVC';
  IF n < 14 THEN RAISE EXCEPTION 'verificacao: o PVC da De Paula tem % linhas, menos que as 14 de antes.', n; END IF;
  RAISE NOTICE 'natureza ALUMINIO 0096: 47 linhas (21 POLITICA, 22 ITEM, 4 CALCULO); 8 com COR DO PERFIL';
END
$verifica$;

COMMIT;
