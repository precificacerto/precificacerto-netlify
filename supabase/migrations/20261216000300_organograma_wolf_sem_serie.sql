-- AUTORIZADO-PO: 2026-12-15 <motivo> Porque, diferente do alumínio, o PVC agora ele não tem tantas ramificações e, portanto, ele deve ser tratado diferente, coisa que antes nós não tínhamos pensado.
-- 20261216000300 — A WOLF (PVC) SEM SERIE NO ORGANOGRAMA (dono do produto, 15/12/2026): "Tem que ser fornecedor, linha, serie e tipologia. Se nao tem
-- serie, entao vai direto para linha, tipologia. [...] Depende qual arvore que faz parte, que seria PVC ou aluminio." E: "Fornecedor Wolf, linha 42,
-- linha 60 e linha Design."
-- 1. orcamentista_fornecedor_tipologia.serie deixa de ser obrigatoria (ALTER COLUMN ... DROP NOT NULL, autorizado acima). A CHECK de forma fica: serie
--    vazia ou com espaco nas pontas continua recusada; NULA e "esta arvore nao tem serie" (ausente-vs-falso.md).
-- 2. As 170 tipologias da Wolf: EUROPA / 42 -> LINHA 42 (EUROPA); EUROPA / 60 -> LINHA 60 (EUROPA); DESIGN / ÚNICA -> LINHA DESIGN; serie NULA.
--    O VEZA (aluminio, 263) NAO muda: fornecedor, linha, serie e tipologia, como confirmado.
-- CATALOGO GLOBAL: ALTER COLUMN DROP NOT NULL e UPDATE de 170 linhas por fornecedor. Nenhuma linha apagada, nenhum dado de conta.
-- GUARDA: a tabela existe e serie e NOT NULL; a Wolf tem exatamente EUROPA/42=111, EUROPA/60=58, DESIGN/ÚNICA=1; o VEZA tem 263.
-- VERIFICA: a Wolf por linha, toda com serie nula; o VEZA igual ao de antes; a coluna aceita nula e a CHECK continua.

BEGIN;

DO $guarda$
DECLARE
  v_atual text;
BEGIN
  IF to_regclass('public.orcamentista_fornecedor_tipologia') IS NULL THEN
    RAISE EXCEPTION 'wolf sem serie guarda: orcamentista_fornecedor_tipologia nao existe no banco % (falta a 20261216000200). Nada foi alterado.', current_database();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_fornecedor_tipologia'
                    AND column_name = 'serie' AND is_nullable = 'NO') THEN
    RAISE EXCEPTION 'wolf sem serie guarda: a serie ja aceita nula (a migracao ja foi aplicada?). Nada foi alterado.';
  END IF;
  SELECT string_agg(linha || '/' || serie || '=' || n, ', ' ORDER BY linha, serie) INTO v_atual
    FROM (SELECT linha, serie, count(*) n FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654' GROUP BY 1, 2) s;
  IF v_atual IS DISTINCT FROM 'DESIGN/ÚNICA=1, EUROPA/42=111, EUROPA/60=58' THEN
    RAISE EXCEPTION 'wolf sem serie guarda: a Wolf no organograma = % (medido DESIGN/ÚNICA=1, EUROPA/42=111, EUROPA/60=58 em 15/12/2026). Nada foi alterado.', v_atual;
  END IF;
  IF (SELECT count(*) FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20') <> 263 THEN
    RAISE EXCEPTION 'wolf sem serie guarda: o VEZA nao tem as 263 tipologias medidas. Nada foi alterado.';
  END IF;
END
$guarda$;

CREATE TEMP TABLE h_veza_antes ON COMMIT DROP AS
  SELECT tipologia, linha, serie, rotulo FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20';

ALTER TABLE public.orcamentista_fornecedor_tipologia ALTER COLUMN serie DROP NOT NULL;
COMMENT ON TABLE public.orcamentista_fornecedor_tipologia IS
  'O organograma do fornecedor (dono do produto, 15/12/2026). Aluminio: fornecedor > linha > serie > tipologia (a serie e a altura da folha; sem altura, o nome do tipo ou ÚNICA; sem decisao, INDEPENDENTES / A DEFINIR). PVC: fornecedor > linha > tipologia, serie NULA. O rotulo e DESCRICAO — CODIGO, unico por fornecedor. Vive no fornecedor: sobrevive a troca do arquivo do motor.';
COMMENT ON COLUMN public.orcamentista_fornecedor_tipologia.serie IS
  'A serie da tipologia na linha. NULA = a arvore deste fornecedor nao tem serie (PVC: fornecedor > linha > tipologia).';

DO $carga$
BEGIN
  UPDATE public.orcamentista_fornecedor_tipologia
     SET linha = CASE WHEN linha = 'EUROPA' AND serie = '42' THEN 'LINHA 42 (EUROPA)'
                      WHEN linha = 'EUROPA' AND serie = '60' THEN 'LINHA 60 (EUROPA)'
                      WHEN linha = 'DESIGN' AND serie = 'ÚNICA' THEN 'LINHA DESIGN' END,
         serie = NULL
   WHERE fornecedor_id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654';
END
$carga$;

DO $verifica$
DECLARE
  v_atual text;
  v_n integer;
BEGIN
  SELECT string_agg(linha || '/' || coalesce(serie, '(sem serie)') || '=' || n, ', ' ORDER BY linha) INTO v_atual
    FROM (SELECT linha, serie, count(*) n FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654' GROUP BY 1, 2) s;
  IF v_atual IS DISTINCT FROM 'LINHA 42 (EUROPA)/(sem serie)=111, LINHA 60 (EUROPA)/(sem serie)=58, LINHA DESIGN/(sem serie)=1' THEN
    RAISE EXCEPTION 'wolf sem serie verifica: a Wolf = %', v_atual;
  END IF;
  SELECT count(*) INTO v_n FROM (
    (SELECT tipologia, linha, serie, rotulo FROM h_veza_antes
     EXCEPT ALL SELECT tipologia, linha, serie, rotulo FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20')
    UNION ALL
    (SELECT tipologia, linha, serie, rotulo FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'
     EXCEPT ALL SELECT tipologia, linha, serie, rotulo FROM h_veza_antes)) d;
  IF v_n <> 0 THEN RAISE EXCEPTION 'wolf sem serie verifica: % linhas do VEZA mudaram', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_fornecedor_tipologia WHERE serie IS NULL AND fornecedor_id <> '44c5c0fe-a0d3-4aab-802d-20a6eff3f654';
  IF v_n <> 0 THEN RAISE EXCEPTION 'wolf sem serie verifica: % linhas sem serie fora da Wolf', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orcamentista_fornecedor_tipologia_forma') THEN RAISE EXCEPTION 'wolf sem serie verifica: a CHECK de forma sumiu'; END IF;
  RAISE NOTICE 'wolf sem serie: LINHA 42 (EUROPA) 111, LINHA 60 (EUROPA) 58, LINHA DESIGN 1, sem serie; VEZA igual';
END
$verifica$;

COMMIT;
