-- Os casos da 20261204000500, depois de aplicada DUAS vezes. Cada caso imprime "ok: ..." ou aborta com "FALHOU".
\set ON_ERROR_STOP 1
DO $c$
DECLARE T uuid := '20e08592-f957-4e72-b7eb-251387e34eb9'; U uuid := '00000000-0000-0000-0000-00000000aaaa'; r jsonb; n int; v text;
BEGIN
  -- 1: o semeio — 4 linhas de família para a De Paula, com o texto aparado; nada para as outras duas; uma linha de log por cópia, e a
  --    reaplicação não duplicou
  SELECT count(*) INTO n FROM public.orcamentista_texto_da_proposta WHERE tenant_id = T AND tipologia IS NULL;
  IF n <> 4 THEN RAISE EXCEPTION 'FALHOU 1: % linhas de familia, esperava 4', n; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_texto_da_proposta WHERE tenant_id <> T) THEN RAISE EXCEPTION 'FALHOU 1: semeou empresa sem texto'; END IF;
  SELECT texto INTO v FROM public.orcamentista_texto_da_proposta WHERE tenant_id = T AND familia = 'PVC';
  IF v <> E'A medição final é feita pela nossa equipe.\nVidros conforme especificação.' THEN RAISE EXCEPTION 'FALHOU 1: texto copiado diferente: %', v; END IF;
  SELECT count(*) INTO n FROM public.superadmin_alteracao_log WHERE tabela = 'orcamentista_texto_da_proposta' AND depois ->> 'origem' LIKE 'semeio 20261204000500%';
  IF n <> 4 THEN RAISE EXCEPTION 'FALHOU 1: % logs do semeio, esperava 4', n; END IF;
  IF (SELECT orcamento_observacoes FROM public.tenant_settings WHERE tenant_id = T) NOT LIKE '  A medição%' THEN RAISE EXCEPTION 'FALHOU 1: tenant_settings mudou'; END IF;
  RAISE NOTICE 'ok: 1 - o semeio copia o padrao para as 4 familias, so da empresa com texto, com log, sem duplicar na reaplicacao';

  -- 2: a empresa troca o texto da família; o mesmo texto não grava nem loga
  r := public.superadmin_gravar_texto_da_proposta(T, U, '{"familia":"PVC","texto":"  Guarnicao de 70 mm no interno.  "}');
  IF r ->> 'resultado' <> 'trocada' OR (SELECT texto FROM public.orcamentista_texto_da_proposta WHERE tenant_id = T AND familia = 'PVC' AND tipologia IS NULL) <> 'Guarnicao de 70 mm no interno.' THEN
    RAISE EXCEPTION 'FALHOU 2: %', r; END IF;
  SELECT count(*) INTO n FROM public.superadmin_alteracao_log WHERE chave = (SELECT id::text FROM public.orcamentista_texto_da_proposta WHERE tenant_id = T AND familia = 'PVC' AND tipologia IS NULL);
  r := public.superadmin_gravar_texto_da_proposta(T, U, '{"familia":"PVC","texto":"Guarnicao de 70 mm no interno."}');
  IF r ->> 'resultado' <> 'igual' OR (SELECT count(*) FROM public.superadmin_alteracao_log WHERE chave = (SELECT id::text FROM public.orcamentista_texto_da_proposta WHERE tenant_id = T AND familia = 'PVC' AND tipologia IS NULL)) <> n THEN
    RAISE EXCEPTION 'FALHOU 2: o igual logou ou gravou'; END IF;
  RAISE NOTICE 'ok: 2 - trocar grava aparado e loga; o mesmo texto nao grava nem loga';

  -- 3: a tipologia ganha linha própria; limpar a tipologia sem linha não cria nada; limpar a família grava NULO (não apaga)
  r := public.superadmin_gravar_texto_da_proposta(T, U, '{"familia":"PVC","tipologia":"DP-02","texto":"Janela de correr: trilho embutido."}');
  IF r ->> 'resultado' <> 'criada' THEN RAISE EXCEPTION 'FALHOU 3: %', r; END IF;
  r := public.superadmin_gravar_texto_da_proposta(T, U, '{"familia":"PVC","tipologia":"DP-99","texto":"  "}');
  IF r ->> 'resultado' <> 'igual' OR EXISTS (SELECT 1 FROM public.orcamentista_texto_da_proposta WHERE tipologia = 'DP-99') THEN RAISE EXCEPTION 'FALHOU 3: limpar sem linha criou'; END IF;
  r := public.superadmin_gravar_texto_da_proposta(T, U, '{"familia":"ALUMINIO","texto":""}');
  IF r ->> 'resultado' <> 'trocada' OR (SELECT texto FROM public.orcamentista_texto_da_proposta WHERE tenant_id = T AND familia = 'ALUMINIO' AND tipologia IS NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'FALHOU 3: limpar a familia: %', r; END IF;
  RAISE NOTICE 'ok: 3 - a tipologia tem linha propria; limpar sem linha nao cria; limpar a familia grava nulo';

  -- 4: as recusas nomeadas
  BEGIN PERFORM public.superadmin_gravar_texto_da_proposta(T, U, '{"familia":"MADEIRA","texto":"x"}'); RAISE EXCEPTION 'FALHOU 4a';
  EXCEPTION WHEN SQLSTATE '22023' THEN IF SQLERRM NOT LIKE '%familia MADEIRA nao e de nenhuma materia-prima desta empresa%' THEN RAISE EXCEPTION 'FALHOU 4a: %', SQLERRM; END IF; END;
  BEGIN PERFORM public.superadmin_gravar_texto_da_proposta(T, U, '{"familia":"PVC","cor":"x"}'); RAISE EXCEPTION 'FALHOU 4b';
  EXCEPTION WHEN SQLSTATE '22023' THEN IF SQLERRM NOT LIKE '%chave desconhecida "cor"%' THEN RAISE EXCEPTION 'FALHOU 4b: %', SQLERRM; END IF; END;
  BEGIN PERFORM public.superadmin_gravar_texto_da_proposta(T, U, jsonb_build_object('familia', 'PVC', 'texto', repeat('a', 3001))); RAISE EXCEPTION 'FALHOU 4c';
  EXCEPTION WHEN SQLSTATE '22023' THEN IF SQLERRM NOT LIKE '%tem 3001 caracteres; o limite e 3000%' THEN RAISE EXCEPTION 'FALHOU 4c: %', SQLERRM; END IF; END;
  BEGIN PERFORM public.superadmin_gravar_texto_da_proposta('00000000-0000-0000-0000-0000000000b2', U, '{"familia":"ALUMINIO","texto":"x"}'); RAISE EXCEPTION 'FALHOU 4d';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
  BEGIN PERFORM public.superadmin_gravar_texto_da_proposta(T, U, '{"texto":"x"}'); RAISE EXCEPTION 'FALHOU 4e';
  EXCEPTION WHEN SQLSTATE '22023' THEN IF SQLERRM NOT LIKE '%diga a familia%' THEN RAISE EXCEPTION 'FALHOU 4e: %', SQLERRM; END IF; END;
  RAISE NOTICE 'ok: 4 - familia de fora, chave desconhecida, texto longo, outra empresa e falta da familia: recusa nomeada';

  -- 5: a segurança — anon e authenticated sem acesso a tabela nem a funcao, apesar do privilegio padrao
  IF has_table_privilege('authenticated', 'public.orcamentista_texto_da_proposta', 'SELECT') OR has_function_privilege('authenticated', 'public.superadmin_gravar_texto_da_proposta(uuid, uuid, jsonb)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.superadmin_gravar_texto_da_proposta(uuid, uuid, jsonb)', 'EXECUTE') THEN RAISE EXCEPTION 'FALHOU 5'; END IF;
  RAISE NOTICE 'ok: 5 - anon e authenticated sem acesso, mesmo com o privilegio padrao de producao';
END
$c$;
