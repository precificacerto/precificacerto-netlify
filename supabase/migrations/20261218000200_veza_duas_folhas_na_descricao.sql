-- 20261218000200 — motor VEZA Aluminio: "02 FOLHAS" na descricao das duas portas de giro de duas folhas que nao o diziam (dono do produto, 18/12/2026:
-- "quando for duas folhas sera informado, caso contrario sempre 1 folha").
-- MEDIDO em 18/12/2026 no motor f0c69f9a: a L30-PG203CL e a L42-PG201ST tem os perfis de FOLHA com a medida dividida por 2 ((L-FEL)/2) e 4 folhas
-- no corte — sao portas de duas folhas —, mas a descricao nao diz: "PORTA DE GIRO COM LAMBRI LB-020 - LINHA 30" e a mesma da L30-PG103CL (uma folha),
-- e "PORTA DE GIRO PARA VIDRO SEM TRAVESSA - LINHA 42" e quase a da L42-PG101ST (uma folha). O agente decide pela descricao: sem "02 FOLHAS", a porta
-- de duas folhas e oferecida a quem nao disse duas folhas. As outras portas de duas folhas do motor ja dizem "02 FOLHAS" (PG200CT, PG201ST, PG205CV...).
-- O QUE MUDA (UPDATE, sem DELETE nem INSERT): a descricao das duas no detalhe do motor f0c69f9a, e o rotulo delas no organograma da VEZA (o rotulo e
-- a descricao + " — " + o codigo). O motor antigo (822cd509, "VEZA Alumínio v1") nao e tocado: a conversa le o motor das etapas, o f0c69f9a.
-- GUARDA: o motor ativo e as quatro linhas exatamente como medidas; ja aplicada (as quatro com o texto novo) passa sem gravar.
-- VERIFICA: as quatro com o texto novo; o detalhe e o organograma com as mesmas contagens.

BEGIN;

DO $guarda$
DECLARE
  v_antes integer;
  v_novas integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_motor WHERE id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'
                 AND nome = 'VEZA Alumínio' AND arquivado_em IS NULL) THEN
    RAISE EXCEPTION 'duas folhas: o motor "VEZA Alumínio" (f0c69f9a) nao foi achado ativo no banco %. Nada foi gravado.', current_database();
  END IF;
  SELECT (SELECT count(*) FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f'
            AND ((tipologia = 'L30-PG203CL' AND descricao = 'PORTA DE GIRO COM LAMBRI LB-020 - LINHA 30')
              OR (tipologia = 'L42-PG201ST' AND descricao = 'PORTA DE GIRO PARA VIDRO SEM TRAVESSA - LINHA 42')))
       + (SELECT count(*) FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'
            AND ((tipologia = 'L30-PG203CL' AND rotulo = 'PORTA DE GIRO COM LAMBRI LB-020 - LINHA 30 — L30-PG203CL')
              OR (tipologia = 'L42-PG201ST' AND rotulo = 'PORTA DE GIRO PARA VIDRO SEM TRAVESSA - LINHA 42 — L42-PG201ST'))) INTO v_antes;
  SELECT (SELECT count(*) FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f'
            AND ((tipologia = 'L30-PG203CL' AND descricao = 'PORTA DE GIRO 02 FOLHAS COM LAMBRI LB-020 - LINHA 30')
              OR (tipologia = 'L42-PG201ST' AND descricao = 'PORTA DE GIRO 02 FOLHAS PARA VIDRO SEM TRAVESSA - LINHA 42')))
       + (SELECT count(*) FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'
            AND ((tipologia = 'L30-PG203CL' AND rotulo = 'PORTA DE GIRO 02 FOLHAS COM LAMBRI LB-020 - LINHA 30 — L30-PG203CL')
              OR (tipologia = 'L42-PG201ST' AND rotulo = 'PORTA DE GIRO 02 FOLHAS PARA VIDRO SEM TRAVESSA - LINHA 42 — L42-PG201ST'))) INTO v_novas;
  IF v_novas = 4 AND v_antes = 0 THEN RAISE NOTICE 'duas folhas: ja aplicada; nada a gravar.';
  ELSIF v_antes <> 4 OR v_novas <> 0 THEN
    RAISE EXCEPTION 'duas folhas guarda: das quatro linhas (detalhe e organograma das duas tipologias), % estao como medidas em 18/12/2026 e % ja com o texto novo. Nada foi gravado.', v_antes, v_novas;
  END IF;
END
$guarda$;

UPDATE public.orcamentista_motor_tipologia_detalhe SET descricao = 'PORTA DE GIRO 02 FOLHAS COM LAMBRI LB-020 - LINHA 30', atualizado_em = now()
 WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia = 'L30-PG203CL' AND descricao = 'PORTA DE GIRO COM LAMBRI LB-020 - LINHA 30';
UPDATE public.orcamentista_motor_tipologia_detalhe SET descricao = 'PORTA DE GIRO 02 FOLHAS PARA VIDRO SEM TRAVESSA - LINHA 42', atualizado_em = now()
 WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND tipologia = 'L42-PG201ST' AND descricao = 'PORTA DE GIRO PARA VIDRO SEM TRAVESSA - LINHA 42';
UPDATE public.orcamentista_fornecedor_tipologia SET rotulo = 'PORTA DE GIRO 02 FOLHAS COM LAMBRI LB-020 - LINHA 30 — L30-PG203CL'
 WHERE fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' AND tipologia = 'L30-PG203CL' AND rotulo = 'PORTA DE GIRO COM LAMBRI LB-020 - LINHA 30 — L30-PG203CL';
UPDATE public.orcamentista_fornecedor_tipologia SET rotulo = 'PORTA DE GIRO 02 FOLHAS PARA VIDRO SEM TRAVESSA - LINHA 42 — L42-PG201ST'
 WHERE fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' AND tipologia = 'L42-PG201ST' AND rotulo = 'PORTA DE GIRO PARA VIDRO SEM TRAVESSA - LINHA 42 — L42-PG201ST';

DO $verifica$
DECLARE
  v_n integer;
BEGIN
  SELECT (SELECT count(*) FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f'
            AND ((tipologia = 'L30-PG203CL' AND descricao = 'PORTA DE GIRO 02 FOLHAS COM LAMBRI LB-020 - LINHA 30')
              OR (tipologia = 'L42-PG201ST' AND descricao = 'PORTA DE GIRO 02 FOLHAS PARA VIDRO SEM TRAVESSA - LINHA 42')))
       + (SELECT count(*) FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'
            AND ((tipologia = 'L30-PG203CL' AND rotulo = 'PORTA DE GIRO 02 FOLHAS COM LAMBRI LB-020 - LINHA 30 — L30-PG203CL')
              OR (tipologia = 'L42-PG201ST' AND rotulo = 'PORTA DE GIRO 02 FOLHAS PARA VIDRO SEM TRAVESSA - LINHA 42 — L42-PG201ST'))) INTO v_n;
  IF v_n <> 4 THEN RAISE EXCEPTION 'duas folhas verifica: % das quatro linhas com o texto novo (esperado 4).', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f';
  IF v_n <> 286 THEN RAISE EXCEPTION 'duas folhas verifica: o detalhe tem % linhas (esperado 286).', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20';
  IF v_n <> 272 THEN RAISE EXCEPTION 'duas folhas verifica: o organograma da VEZA tem % linhas (esperado 272).', v_n; END IF;
  RAISE NOTICE 'duas folhas: as duas descricoes dizem 02 FOLHAS';
END
$verifica$;

COMMIT;
