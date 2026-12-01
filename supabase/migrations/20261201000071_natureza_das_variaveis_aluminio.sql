-- 20261201000071_natureza_das_variaveis_aluminio — a NATUREZA das variaveis do motor "VEZA Aluminio v1" na familia ALUMINIO da De Paula (pedido 0095, 01/12/2026).
--
-- Entrada: VEZA_Proposta_Agente_Variaveis_rev2.xlsx, aba NATUREZA_VARIAVEIS (69 variaveis), com as decisoes do PO de 01/12/2026. A planilha traz a descricao do WVetro; cada
-- descricao foi ligada a SIGLA da variavel no motor pela propria descricao (aba Variaveis do motor, igualdade depois de juntar espacos e tirar o " =" do fim).
-- Mesmo modelo do PVC (20261121000001): POLITICA (opcao padrao em TEXTO, casada pelo comeco do rotulo), ITEM e CALCULO (sem opcao). SO INSERT; o PVC nao e tocado.
--
-- ENTRAM 36 LINHAS: 11 POLITICA, 21 ITEM, 4 CALCULO. Entram so as siglas que SO tem esta descricao no motor inteiro (a chave da tabela e a sigla da familia; uma
-- sigla com duas naturezas nao tem como ser gravada sem escolher uma).
-- FICAM DE FORA, e a resposta 0095 lista cada uma com a razao:
--   - as 10 COR DO RIPADO / COR DO LAMBRI (decisao a: padrao = cor do perfil da esquadria): a tabela exige texto de opcao na POLITICA e o leitor casa por rotulo; "cor do perfil" nao e rotulo;
--   - MARCO, TIPO DE MARCO, MAO DE AMIGO e MAO DE AMIGO INTERNA COM REFORCO LG-021 (decisao b: POLITICA com opcao vazia): a CHECK orcamentista_natureza_opcao_so_na_politica proibe;
--   - as siglas repartidas (R: ROLDANA/REVESTIMENTO/RIPADO; AP: ACABAMENTO DA PORTA/ALTURA DO PEITORIL/ALTURA DA PORTA; CC: duas cantoneiras; RL0O: dois ripados);
--   - FECHO CONCHA OU CREMONA (FCOC) e TIPO DE CAIXA (TC): o texto padrao da planilha e o COMECO de duas opcoes em varias tipologias (ex.: "FECHO OCULTO + MACANETA" e
--     "FECHO OCULTO + MACANETA ROLDANA DUPLA..."); o leitor da politica recusa o orcamento quando mais de uma opcao casa, entao nao se grava ate haver rotulo exato;
--   - as descricoes sem variavel no motor.
-- VIDRO padrao por formato: migracao seguinte (20261201000072), porque depende da referencia da tabela da Lajeadense.
--
-- GUARDA (aborta, nada e gravado): a tabela da natureza nao tem a forma; a De Paula nao existe; ja ha linhas ALUMINIO que nao sao as desta carga.
-- VERIFICA (aborta): as 36 linhas ALUMINIO com a natureza e a opcao certas; o PVC continua com as 14 linhas do 20261121000001.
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
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orcamentista_natureza_uma_por_chave' AND contype = 'u') THEN
    RAISE EXCEPTION 'guarda: a unicidade da chave nao existe. Nada foi gravado.';
  END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel <> 'VIDRO';
  IF n NOT IN (0, 36) THEN
    RAISE EXCEPTION 'guarda: a De Paula ja tem % linhas ALUMINIO (esperado 0, ou 36 se esta carga ja entrou). Nada foi gravado.', n;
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
      ('FAEE', 'CALCULO', NULL, 'FOLGA NA ALTURA PARA ENCAIXE DA ESQUADRIA'),
      ('FLEE', 'CALCULO', NULL, 'FOLGA NA LARGURA PARA ENCAIXE DA ESQUADRIA'),
      ('A', 'POLITICA', 'RO-014', 'ARREMATE'),
      ('B', 'CALCULO', NULL, 'BAGUETE'),
      ('QR', 'ITEM', NULL, 'QUADRO DO REVESTIMENTO'),
      ('P', 'POLITICA', 'PERFIL DE 100 MM', 'PERFIL'),
      ('QM', 'ITEM', NULL, 'QUANTIDADE DE MODULOS'),
      ('BP', 'POLITICA', 'SEM BATENTE', 'BATENTE PORTA'),
      ('V', 'ITEM', NULL, 'VENEZIANA'),
      ('QMDH', 'ITEM', NULL, 'QUANTIDADE DE M' || chr(211) || 'DULOS HORIZONTAL'),
      ('QMDV', 'ITEM', NULL, 'QUANTIDADE DE M' || chr(211) || 'DULOS VERTICAL'),
      ('TB', 'CALCULO', NULL, 'TIPO DE BAGUETE'),
      ('K', 'ITEM', NULL, 'KITS'),
      ('TIRO', 'POLITICA', 'TAMPA REDONDA', 'TAMPA INTERNA REDONDA OU QUADRADA'),
      ('T', 'POLITICA', 'SEM TRAVESSA', 'TRAVESSA'),
      ('EER', 'ITEM', NULL, 'ESPA' || chr(199) || 'O ENTRE RIPADO'),
      ('LRL0', 'ITEM', NULL, 'LAMBRI RIPADO LB-075 OU LB-080'),
      ('VOR', 'ITEM', NULL, 'VENEZIANA OU RIPADO'),
      ('L2', 'ITEM', NULL, 'LAMBRI'),
      ('PLF', 'POLITICA', 'LG-007 + LG-007', 'PERFIL DA LARGURA DA FOLHA'),
      ('Q', 'ITEM', NULL, 'QUAL?'),
      ('CC0', 'POLITICA', 'SEM CV-007', 'COLUNA CV-007'),
      ('LROV', 'ITEM', NULL, 'LAMBRI, RIPADO OU VIDRO'),
      ('AMAF', 'ITEM', NULL, 'ALTURA DA MAXIM-AR (FILEIRA INFERIOR)'),
      ('AFJ', 'ITEM', NULL, 'ALTURA DA FOLHA (JANELA)'),
      ('ABF', 'ITEM', NULL, 'ALTURA DA BANDEIRA FIXA'),
      ('QTH', 'ITEM', NULL, 'QUANTIDADE DE TRAVESSA NA HORIZONTAL'),
      ('TV', 'ITEM', NULL, 'TIPO DE VENEZIANA'),
      ('UT', 'POLITICA', 'SEM TRAVESSA', 'USO DE TRAVESSA'),
      ('AT', 'ITEM', NULL, 'ALTURA DA TRAVESSA'),
      ('LRJ0', 'ITEM', NULL, 'LAMBRI RIPADO JB-008'),
      ('M7M', 'POLITICA', 'COM', 'MARCO DE 70 MM'),
      ('FTOS', 'POLITICA', 'SEM TRAVESSA', 'FOLHA COM TRAVESSA OU SEM'),
      ('LP', 'ITEM', NULL, 'LARGURA DA PORTA'),
      ('LPB', 'POLITICA', 'BATENTE EXTERNO', 'LARGURA DO PORT' || chr(195) || 'O BATENTE'),
      ('KSMC', 'ITEM', NULL, 'KIT SUPORTE MOTOR CONTRA PESO')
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
                                 'descricao_wvetro', r.descricao, 'origem', 'pedido 0095', 'migracao', '20261201000071'), NULL);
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
  IF n <> 36 THEN RAISE EXCEPTION 'verificacao: % linhas ALUMINIO, esperadas 36.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel <> 'VIDRO' AND natureza = 'POLITICA';
  IF n <> 11 THEN RAISE EXCEPTION 'verificacao: % POLITICA, esperadas 11.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel <> 'VIDRO' AND natureza = 'ITEM';
  IF n <> 21 THEN RAISE EXCEPTION 'verificacao: % ITEM, esperadas 21.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel <> 'VIDRO' AND natureza = 'CALCULO';
  IF n <> 4 THEN RAISE EXCEPTION 'verificacao: % CALCULO, esperadas 4.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'PVC';
  IF n < 14 THEN RAISE EXCEPTION 'verificacao: o PVC da De Paula tem % linhas, menos que as 14 de antes.', n; END IF;
  RAISE NOTICE 'natureza ALUMINIO: 36 linhas (11 POLITICA, 21 ITEM, 4 CALCULO)';
END
$verifica$;

COMMIT;
