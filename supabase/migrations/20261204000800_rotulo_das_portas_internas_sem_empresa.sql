-- 0133-B (PO 04/12/2026): rótulo das portas internas sem o nome da empresa. SÓ o campo rotulo de 2 linhas de orcamentista_familia_catalogo; chave, sigla e ordem ficam.
--   PORTA_INTERNA_MJ: "De Paula - Porta Interna MJ" -> "Porta Interna MJ"
--   PORTA_INTERNA_NV: "De Paula - Porta Interna NV" -> "Porta Interna NV"
-- Complementa a 20261204000600 (PVC e ALUMINIO). Sem DROP, sem DELETE.
BEGIN;

DO $guarda$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_familia_catalogo
   WHERE (chave = 'PORTA_INTERNA_MJ' AND rotulo = 'De Paula - Porta Interna MJ') OR (chave = 'PORTA_INTERNA_NV' AND rotulo = 'De Paula - Porta Interna NV');
  IF n <> 2 THEN RAISE EXCEPTION '0133-B: esperava as 2 familias (PORTA_INTERNA_MJ, PORTA_INTERNA_NV) com o rotulo antigo; achei %', n; END IF;
END
$guarda$;

UPDATE public.orcamentista_familia_catalogo SET rotulo = 'Porta Interna MJ' WHERE chave = 'PORTA_INTERNA_MJ' AND rotulo = 'De Paula - Porta Interna MJ';
UPDATE public.orcamentista_familia_catalogo SET rotulo = 'Porta Interna NV' WHERE chave = 'PORTA_INTERNA_NV' AND rotulo = 'De Paula - Porta Interna NV';

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_familia_catalogo;
  IF n <> 4 THEN RAISE EXCEPTION '0133-B: esperava 4 familias, achei %', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_familia_catalogo WHERE rotulo ILIKE '%De Paula%';
  IF n <> 0 THEN RAISE EXCEPTION '0133-B: % rotulo(s) ainda contem "De Paula"', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_familia_catalogo
   WHERE (chave = 'PORTA_INTERNA_MJ' AND rotulo = 'Porta Interna MJ' AND sigla = 'PMJ' AND ordem = 3) OR (chave = 'PORTA_INTERNA_NV' AND rotulo = 'Porta Interna NV' AND sigla = 'PNV' AND ordem = 4);
  IF n <> 2 THEN RAISE EXCEPTION '0133-B: os 2 rotulos novos nao ficaram gravados (%)', n; END IF;
END
$verifica$;

COMMIT;
