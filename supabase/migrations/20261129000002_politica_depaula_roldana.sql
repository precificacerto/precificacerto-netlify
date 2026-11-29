-- 0064: politica da De Paula (PVC): roldana RD e RT = 14545 so no formato "janela correr" (orientacao do WVetro); as portas seguem CALCULO (10158).
-- DADO; pressupoe 20261129000001 (formato em RD/RT). A MODM P.35 o PO ja aplicou (conferido por consulta em 29/11/2026).
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel
   WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'PVC' AND linha IS NULL AND formato IS NULL
     AND variavel IN ('RD','RT') AND natureza = 'CALCULO';
  IF n <> 2 THEN RAISE EXCEPTION 'GUARDA: RD/RT da De Paula nao estao como CALCULO na familia (linhas=%)', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel
   WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND variavel IN ('RD','RT') AND formato IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'GUARDA: ja existe RD/RT por formato (linhas=%)', n; END IF;
  INSERT INTO public.orcamentista_natureza_da_variavel (tenant_id, familia, linha, formato, variavel, natureza, opcao_padrao)
  VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'PVC', NULL, 'janela correr', 'RD', 'POLITICA', '14545'),
         ('20e08592-f957-4e72-b7eb-251387e34eb9', 'PVC', NULL, 'janela correr', 'RT', 'POLITICA', '14545');
END $$;
