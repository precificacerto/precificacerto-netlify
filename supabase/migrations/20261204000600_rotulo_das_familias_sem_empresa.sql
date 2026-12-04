-- 0133 (PO 04/12/2026): rótulo das famílias sem o nome da empresa. SÓ o campo rotulo de 2 linhas de orcamentista_familia_catalogo; chave, sigla e ordem ficam.
--   PVC:      "De Paula - PVC Wolf"      -> "PVC Wolff"
--   ALUMINIO: "De Paula - Alumínio VEZA" -> "Alumínio VEZA"
-- PORTA_INTERNA_MJ e PORTA_INTERNA_NV não mudam. Sem DROP, sem DELETE. Nenhum código compara pelo rótulo (conferido por busca): tudo usa a chave.
BEGIN;

DO $guarda$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_familia_catalogo
   WHERE (chave = 'PVC' AND rotulo = 'De Paula - PVC Wolf') OR (chave = 'ALUMINIO' AND rotulo = 'De Paula - Alumínio VEZA');
  IF n <> 2 THEN RAISE EXCEPTION '0133: esperava as 2 familias (PVC, ALUMINIO) com o rotulo antigo; achei %', n; END IF;
END
$guarda$;

UPDATE public.orcamentista_familia_catalogo SET rotulo = 'PVC Wolff' WHERE chave = 'PVC' AND rotulo = 'De Paula - PVC Wolf';
UPDATE public.orcamentista_familia_catalogo SET rotulo = 'Alumínio VEZA' WHERE chave = 'ALUMINIO' AND rotulo = 'De Paula - Alumínio VEZA';

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_familia_catalogo;
  IF n <> 4 THEN RAISE EXCEPTION '0133: esperava 4 familias, achei %', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_familia_catalogo
   WHERE (chave = 'PVC' AND rotulo = 'PVC Wolff' AND sigla = 'PVC' AND ordem = 1) OR (chave = 'ALUMINIO' AND rotulo = 'Alumínio VEZA' AND sigla = 'ALU' AND ordem = 2);
  IF n <> 2 THEN RAISE EXCEPTION '0133: os 2 rotulos novos nao ficaram gravados (%)', n; END IF;
END
$verifica$;

COMMIT;
