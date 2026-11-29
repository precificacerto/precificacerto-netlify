-- 0064: politica da De Paula (PVC) conforme a orientacao do WVetro. DADO; pressupoe 20261129000001 (formato em RD/RT).
-- 1) MODM: MACANETA QUADRI P.35 (era P.25). 2) RD e RT = 14545 so no formato "janela correr"; as portas seguem CALCULO (10158).
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel
   WHERE id = 'd4041acd-ffce-4d30-aa72-aa8c33b0418a' AND tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'
     AND familia = 'PVC' AND variavel = 'MODM' AND natureza = 'POLITICA' AND opcao_padrao = 'MAÇANETA QUADRI P.25';
  IF n <> 1 THEN RAISE EXCEPTION 'GUARDA: MODM da De Paula nao esta em P.25 (linhas=%)', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel
   WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND variavel IN ('RD','RT') AND formato IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'GUARDA: ja existe RD/RT por formato (linhas=%)', n; END IF;
  UPDATE public.orcamentista_natureza_da_variavel SET opcao_padrao = 'MAÇANETA QUADRI P.35' WHERE id = 'd4041acd-ffce-4d30-aa72-aa8c33b0418a';
  INSERT INTO public.orcamentista_natureza_da_variavel (tenant_id, familia, linha, formato, variavel, natureza, opcao_padrao)
  VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'PVC', NULL, 'janela correr', 'RD', 'POLITICA', '14545'),
         ('20e08592-f957-4e72-b7eb-251387e34eb9', 'PVC', NULL, 'janela correr', 'RT', 'POLITICA', '14545');
END $$;
