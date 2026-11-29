-- 0064 (dono do produto, 29/11/2026): a roldana depende do formato (janela de correr = 14545, porta = 10158), como a orientacao do WVetro.
-- RAZAO DA RESTRICAO ALARGADA: o CHECK orcamentista_natureza_linha_formato_so_no_vidro (20261121000001) limitava formato ao VIDRO por a folha nao
-- saber o formato do item; agora o calculo sabe (lido do Detalhe da tipologia). Alarga SO para RD e RT; linha continua so no VIDRO.
-- GUARDA: aborta se o CHECK nao existe na forma esperada.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orcamentista_natureza_linha_formato_so_no_vidro'
                   AND conrelid = 'public.orcamentista_natureza_da_variavel'::regclass) THEN
    RAISE EXCEPTION 'GUARDA: CHECK orcamentista_natureza_linha_formato_so_no_vidro nao encontrado';
  END IF;
END $$;
ALTER TABLE public.orcamentista_natureza_da_variavel DROP CONSTRAINT orcamentista_natureza_linha_formato_so_no_vidro;
ALTER TABLE public.orcamentista_natureza_da_variavel ADD CONSTRAINT orcamentista_natureza_linha_formato_so_no_vidro
  CHECK (variavel = 'VIDRO' OR (linha IS NULL AND (formato IS NULL OR variavel IN ('RD', 'RT'))));
