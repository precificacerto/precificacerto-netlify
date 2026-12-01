-- 20261201000002_liga_motor_veza_a_familia_aluminio.sql
--
-- 0094 (dono do produto, 01/12/2026), item 2: liga o motor VEZA Aluminio as etapas 1 e 2 da familia ALUMINIO do tenant De Paula (20e08592-f957-4e72-b7eb-251387e34eb9):
-- motor_id = o motor da 20261201000001 e motor_familia_exigida = 'ALUMINIO'. So UPDATE nessas duas linhas (as etapas ja existem, medidas em 01/12/2026 com motor_id nulo);
-- nada e apagado. Pressupoe a 20261201000001.
BEGIN;

DO $guarda$
DECLARE
  n integer;
  m integer;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_familia_etapa
   WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND numero IN (1, 2) AND motor_id IS NULL;
  IF n <> 2 THEN RAISE EXCEPTION 'guarda: esperava as etapas 1 e 2 da familia ALUMINIO sem motor, achei % (dado ja mudou?)', n; END IF;
  SELECT count(*) INTO m FROM public.orcamentista_motor WHERE fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' AND nome = U&'VEZA Alum\00EDnio rev 2026-12-01' AND arquivado_em IS NULL;
  IF m <> 1 THEN RAISE EXCEPTION 'guarda: o motor VEZA nao esta no banco (aplique a 20261201000001 antes)'; END IF;
END
$guarda$;

UPDATE public.orcamentista_familia_etapa e
   SET motor_id = m.id, motor_familia_exigida = 'ALUMINIO'
  FROM public.orcamentista_motor m
 WHERE m.fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' AND m.nome = U&'VEZA Alum\00EDnio rev 2026-12-01' AND m.arquivado_em IS NULL
   AND e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND e.familia = 'ALUMINIO' AND e.numero IN (1, 2) AND e.motor_id IS NULL;

DO $verifica$
DECLARE
  n integer;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_familia_etapa e JOIN public.orcamentista_motor m ON m.id = e.motor_id
   WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND e.familia = 'ALUMINIO' AND e.numero IN (1, 2)
     AND e.motor_familia_exigida = 'ALUMINIO' AND m.fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20';
  IF n <> 2 THEN RAISE EXCEPTION 'verificacao: as duas etapas deviam apontar o motor VEZA, apontam %', n; END IF;
END
$verifica$;

COMMIT;
