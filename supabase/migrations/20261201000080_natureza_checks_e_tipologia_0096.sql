-- AUTORIZADO-PO: 2026-12-01 politica com opcao nula = padrao da tipologia; natureza por linha/formato/tipologia no ALUMINIO (pedido 0096)
--
-- 20261201000080_natureza_checks_e_tipologia_0096 - a TROCA DE REGRA da tabela orcamentista_natureza_da_variavel que o PO autorizou na sessao em 01/12/2026
-- ("Pode escrever na migracao: -- AUTORIZADO-PO: ..."). So troca regras e acrescenta uma coluna vazia; NENHUM DADO e apagado ou alterado (a contagem de linhas
-- antes e depois e conferida na verificacao).
--
-- O QUE MUDA
--   1. orcamentista_natureza_opcao_so_na_politica: antes (natureza = 'POLITICA') = (opcao_padrao IS NOT NULL); agora a POLITICA PODE ter opcao nula
--      (natureza = 'POLITICA' OR opcao_padrao IS NULL): "vale o padrao da tipologia no motor, o agente nao pergunta". ITEM e CALCULO continuam sem opcao.
--   2. orcamentista_natureza_linha_formato_so_no_vidro: antes linha/formato so no VIDRO; agora tambem na familia ALUMINIO (VIDRO OR familia = 'ALUMINIO' OR as tres
--      colunas nulas). O PVC continua como era.
--   3. Coluna nova `tipologia` (texto, nula): a natureza por TIPOLOGIA, para as siglas que o motor VEZA reparte entre tipologias (AP, R, CC, RL0O). A chave unica
--      orcamentista_natureza_uma_por_chave passa a incluir a tipologia (as linhas de hoje tem tipologia nula: nenhuma colide).
--   4. superadmin_gravar_natureza (a funcao da tela): a busca da linha da chave passa a exigir tipologia nula, para nao pegar a linha de uma tipologia.
--
-- GUARDA (aborta, nada e alterado): a tabela ou a funcao nao existem; as quatro regras nao tem a forma medida em 01/12/2026; a coluna tipologia ja existe com outro tipo.
-- VERIFICA (aborta): as regras novas, a coluna, a chave unica com a tipologia, a funcao com o filtro, e a MESMA quantidade de linhas de antes.
-- Reaplicar nao acontece (a versao e unica); as quatro regras so existem uma vez.

BEGIN;

DO $guarda$
DECLARE
  v_def text;
BEGIN
  IF to_regclass('public.orcamentista_natureza_da_variavel') IS NULL THEN
    RAISE EXCEPTION 'guarda: orcamentista_natureza_da_variavel nao existe. Nada foi alterado.';
  END IF;
  IF to_regprocedure('public.superadmin_gravar_natureza(uuid, uuid, jsonb)') IS NULL THEN
    RAISE EXCEPTION 'guarda: superadmin_gravar_natureza(uuid, uuid, jsonb) nao existe. Nada foi alterado.';
  END IF;
  SELECT pg_get_constraintdef(c.oid) INTO v_def FROM pg_constraint c
   WHERE c.conrelid = 'public.orcamentista_natureza_da_variavel'::regclass AND c.conname = 'orcamentista_natureza_opcao_so_na_politica';
  IF v_def IS DISTINCT FROM 'CHECK (((natureza = ''POLITICA''::text) = (opcao_padrao IS NOT NULL)))' THEN
    RAISE EXCEPTION 'guarda: a CHECK opcao_so_na_politica nao tem a forma medida (%). Nada foi alterado.', v_def;
  END IF;
  SELECT pg_get_constraintdef(c.oid) INTO v_def FROM pg_constraint c
   WHERE c.conrelid = 'public.orcamentista_natureza_da_variavel'::regclass AND c.conname = 'orcamentista_natureza_linha_formato_so_no_vidro';
  IF v_def IS DISTINCT FROM 'CHECK (((variavel = ''VIDRO''::text) OR ((linha IS NULL) AND (formato IS NULL))))' THEN
    RAISE EXCEPTION 'guarda: a CHECK linha_formato_so_no_vidro nao tem a forma medida (%). Nada foi alterado.', v_def;
  END IF;
  SELECT pg_get_constraintdef(c.oid) INTO v_def FROM pg_constraint c
   WHERE c.conrelid = 'public.orcamentista_natureza_da_variavel'::regclass AND c.conname = 'orcamentista_natureza_uma_por_chave';
  IF v_def IS DISTINCT FROM 'UNIQUE NULLS NOT DISTINCT (tenant_id, familia, linha, formato, variavel)' THEN
    RAISE EXCEPTION 'guarda: a chave unica nao tem a forma medida (%). Nada foi alterado.', v_def;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_natureza_da_variavel' AND column_name = 'tipologia') THEN
    RAISE EXCEPTION 'guarda: a coluna tipologia ja existe. Nada foi alterado.';
  END IF;
  -- a contagem de antes, para a verificacao provar que nenhum dado saiu
  CREATE TEMP TABLE _natureza_antes ON COMMIT DROP AS SELECT count(*)::integer AS n FROM public.orcamentista_natureza_da_variavel;
END
$guarda$;

ALTER TABLE public.orcamentista_natureza_da_variavel ADD COLUMN tipologia text;

ALTER TABLE public.orcamentista_natureza_da_variavel
  ADD CONSTRAINT orcamentista_natureza_tipologia_forma
  CHECK (tipologia IS NULL OR (tipologia = btrim(tipologia) AND length(tipologia) >= 1 AND length(tipologia) <= 80));

ALTER TABLE public.orcamentista_natureza_da_variavel DROP CONSTRAINT orcamentista_natureza_opcao_so_na_politica;
ALTER TABLE public.orcamentista_natureza_da_variavel
  ADD CONSTRAINT orcamentista_natureza_opcao_so_na_politica
  CHECK (natureza = 'POLITICA' OR opcao_padrao IS NULL);

ALTER TABLE public.orcamentista_natureza_da_variavel DROP CONSTRAINT orcamentista_natureza_linha_formato_so_no_vidro;
ALTER TABLE public.orcamentista_natureza_da_variavel
  ADD CONSTRAINT orcamentista_natureza_linha_formato_so_no_vidro
  CHECK (variavel = 'VIDRO' OR familia = 'ALUMINIO' OR (linha IS NULL AND formato IS NULL AND tipologia IS NULL));

ALTER TABLE public.orcamentista_natureza_da_variavel DROP CONSTRAINT orcamentista_natureza_uma_por_chave;
ALTER TABLE public.orcamentista_natureza_da_variavel
  ADD CONSTRAINT orcamentista_natureza_uma_por_chave
  UNIQUE NULLS NOT DISTINCT (tenant_id, familia, linha, formato, tipologia, variavel);

-- a funcao da tela: so a busca da linha da chave muda (tipologia nula); o resto e o texto vigente em producao.
CREATE OR REPLACE FUNCTION public.superadmin_gravar_natureza(p_tenant uuid, p_por uuid, p_linha jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_familia text;
  v_formato text;
  v_variavel text;
  v_natureza text;
  v_opcao text;
  v_chave text;
  v_antes public.orcamentista_natureza_da_variavel%ROWTYPE;
  v_depois public.orcamentista_natureza_da_variavel%ROWTYPE;
BEGIN
  IF p_tenant IS NULL OR p_linha IS NULL OR jsonb_typeof(p_linha) <> 'object' THEN
    RAISE EXCEPTION 'natureza: a empresa e a linha sao obrigatorias.' USING ERRCODE = '22023';
  END IF;
  -- chave desconhecida no objeto e recusa nomeada, nunca ignorada
  SELECT k INTO v_chave FROM jsonb_object_keys(p_linha) k
   WHERE k NOT IN ('familia', 'formato', 'variavel', 'natureza', 'opcao_padrao') LIMIT 1;
  IF v_chave IS NOT NULL THEN
    RAISE EXCEPTION 'natureza: chave desconhecida "%".', v_chave USING ERRCODE = '22023';
  END IF;
  v_familia := p_linha->>'familia';
  v_formato := NULLIF(p_linha->>'formato', '');
  v_variavel := p_linha->>'variavel';
  v_natureza := p_linha->>'natureza';
  v_opcao := CASE WHEN p_linha->>'opcao_padrao' IS NULL THEN NULL ELSE NULLIF(btrim(p_linha->>'opcao_padrao'), '') END;
  IF v_familia IS NULL OR v_variavel IS NULL OR v_natureza IS NULL THEN
    RAISE EXCEPTION 'natureza: familia, variavel e natureza sao obrigatorias.' USING ERRCODE = '22023';
  END IF;
  -- a familia tem de ser de uma materia-prima DA EMPRESA; a de outra empresa e a inexistente recebem a mesma frase
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_materia_prima WHERE tenant_id = p_tenant AND familia = v_familia) THEN
    RAISE EXCEPTION 'natureza: a familia % nao e de nenhuma materia-prima desta empresa.', v_familia USING ERRCODE = '22023';
  END IF;

  -- duas gravacoes da mesma chave se enfileiram
  PERFORM pg_advisory_xact_lock(hashtext('orcamentista_natureza:' || p_tenant::text || ':' || v_familia || ':' || coalesce(v_formato, '') || ':' || v_variavel));

  SELECT * INTO v_antes FROM public.orcamentista_natureza_da_variavel
   WHERE tenant_id = p_tenant AND familia = v_familia AND linha IS NULL AND tipologia IS NULL AND formato IS NOT DISTINCT FROM v_formato AND variavel = v_variavel
   FOR UPDATE;

  IF FOUND THEN
    IF v_antes.natureza = v_natureza AND v_antes.opcao_padrao IS NOT DISTINCT FROM v_opcao THEN
      RETURN jsonb_build_object('resultado', 'igual', 'linha', to_jsonb(v_antes) - 'tenant_id');
    END IF;
    UPDATE public.orcamentista_natureza_da_variavel
       SET natureza = v_natureza, opcao_padrao = v_opcao, atualizado_por = p_por, atualizado_em = now()
     WHERE id = v_antes.id
     RETURNING * INTO v_depois;
  ELSE
    INSERT INTO public.orcamentista_natureza_da_variavel (tenant_id, familia, linha, formato, variavel, natureza, opcao_padrao, atualizado_por)
    VALUES (p_tenant, v_familia, NULL, v_formato, v_variavel, v_natureza, v_opcao, p_por)
    RETURNING * INTO v_depois;
  END IF;

  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (p_tenant, 'orcamentista_natureza_da_variavel', v_depois.id::text,
          CASE WHEN v_antes.id IS NULL THEN NULL ELSE to_jsonb(v_antes) - 'tenant_id' END,
          (to_jsonb(v_depois) - 'tenant_id') || jsonb_build_object('funcao', 'superadmin_gravar_natureza'), p_por);
  RETURN jsonb_build_object('resultado', CASE WHEN v_antes.id IS NULL THEN 'criada' ELSE 'trocada' END, 'linha', to_jsonb(v_depois) - 'tenant_id');
END
$function$;

DO $verifica$
DECLARE
  v_def text;
  v_n integer;
  v_antes integer;
BEGIN
  SELECT pg_get_constraintdef(c.oid) INTO v_def FROM pg_constraint c
   WHERE c.conrelid = 'public.orcamentista_natureza_da_variavel'::regclass AND c.conname = 'orcamentista_natureza_opcao_so_na_politica';
  IF v_def IS DISTINCT FROM 'CHECK (((natureza = ''POLITICA''::text) OR (opcao_padrao IS NULL)))' THEN
    RAISE EXCEPTION 'verificacao: a CHECK opcao_so_na_politica ficou % ', v_def;
  END IF;
  SELECT pg_get_constraintdef(c.oid) INTO v_def FROM pg_constraint c
   WHERE c.conrelid = 'public.orcamentista_natureza_da_variavel'::regclass AND c.conname = 'orcamentista_natureza_linha_formato_so_no_vidro';
  IF v_def IS NULL OR position('ALUMINIO' IN v_def) = 0 OR position('tipologia IS NULL' IN v_def) = 0 THEN
    RAISE EXCEPTION 'verificacao: a CHECK linha_formato_so_no_vidro ficou % ', v_def;
  END IF;
  SELECT pg_get_constraintdef(c.oid) INTO v_def FROM pg_constraint c
   WHERE c.conrelid = 'public.orcamentista_natureza_da_variavel'::regclass AND c.conname = 'orcamentista_natureza_uma_por_chave';
  IF v_def IS DISTINCT FROM 'UNIQUE NULLS NOT DISTINCT (tenant_id, familia, linha, formato, tipologia, variavel)' THEN
    RAISE EXCEPTION 'verificacao: a chave unica ficou % ', v_def;
  END IF;
  SELECT count(*) INTO v_n FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'orcamentista_natureza_da_variavel' AND column_name = 'tipologia' AND data_type = 'text';
  IF v_n <> 1 THEN RAISE EXCEPTION 'verificacao: a coluna tipologia (text) nao existe'; END IF;
  IF position('tipologia IS NULL' IN pg_get_functiondef('public.superadmin_gravar_natureza(uuid, uuid, jsonb)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'verificacao: a funcao superadmin_gravar_natureza nao ganhou o filtro da tipologia';
  END IF;
  SELECT n INTO v_antes FROM _natureza_antes;
  SELECT count(*) INTO v_n FROM public.orcamentista_natureza_da_variavel;
  IF v_n <> v_antes THEN RAISE EXCEPTION 'verificacao: a tabela tinha % linhas e tem %: nenhum dado podia mudar', v_antes, v_n; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_natureza_da_variavel WHERE tipologia IS NOT NULL) THEN
    RAISE EXCEPTION 'verificacao: a coluna nova devia nascer toda nula';
  END IF;
END
$verifica$;

COMMIT;
