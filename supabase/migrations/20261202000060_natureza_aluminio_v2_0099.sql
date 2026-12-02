-- 20261202000060_natureza_aluminio_v2_0099 - a NATUREZA do motor VEZA v2 (pedido 0099, parte 1, 02/12/2026): 313 linhas de orcamentista_natureza_da_variavel da De Paula, familia ALUMINIO.
-- Cada variavel da v2 foi casada com a natureza que a v1 deu a MESMA DESCRICAO (normalizada: sem acento, caixa, espacos, "=" final); so entra a linha que o leitor ainda nao resolve
-- igual (a sigla da v2 nao e a da v1: FLEE vira FEL, QM vira N, e AP, R, B, C, P... mudam de sentido por tipologia).
--   - 10 linhas da FAMILIA (sigla da v2 sem linha antes e com a mesma natureza em todas as tipologias que a usam);
--   - 303 linhas POR TIPOLOGIA (a linha da tipologia vence a da familia, 20261201000080).
-- POLITICA so entra onde a variavel tem opcoes na v2 (sem opcoes a politica nao tem o que escolher e o leitor recusaria): o resto fica sem linha e vai para a resposta do 0099.
-- Descricao da v2 que a v1 nao tem (CONTRAMARCO, QUANTIDADE DE MODULOS ... (ENTRADA), TAMANHO DA PAREDE...) NAO recebe linha: nao se inventa natureza.
-- SO INSERT (ON CONFLICT DO NOTHING); nada e apagado; as 75 linhas de antes (v1, PVC, vidro) nao sao tocadas. Reaplicar e seguro.
-- GUARDA (aborta): tabela/coluna ausente; De Paula ausente; linhas ALUMINIO (fora o vidro) nao sao 75 nem 388; o motor v2 nao esta carregado.
-- VERIFICA (aborta): 388 linhas ALUMINIO fora o vidro (210 POLITICA, 77 ITEM, 101 CALCULO) e 326 por tipologia.

BEGIN;

DO $guarda$
DECLARE
  n int;
BEGIN
  IF to_regclass('public.orcamentista_natureza_da_variavel') IS NULL OR to_regclass('public.superadmin_alteracao_log') IS NULL THEN
    RAISE EXCEPTION 'guarda: orcamentista_natureza_da_variavel ou superadmin_alteracao_log nao existe. Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_natureza_da_variavel' AND column_name = 'tipologia') THEN
    RAISE EXCEPTION 'guarda: a coluna tipologia nao existe (aplique a 20261201000080 antes). Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = '20e08592-f957-4e72-b7eb-251387e34eb9') THEN
    RAISE EXCEPTION 'guarda: a De Paula (20e08592-...) nao existe. Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_motor WHERE id = 'f0c69f9a-a650-49d7-a430-0401bb72779f') THEN
    RAISE EXCEPTION 'guarda: o motor VEZA v2 (f0c69f9a-...) nao esta carregado. Nada foi gravado.';
  END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel <> 'VIDRO';
  IF n NOT IN (75, 388) THEN
    RAISE EXCEPTION 'guarda: a De Paula tem % linhas ALUMINIO fora o vidro (esperado 75 de antes, ou 388 se esta carga ja entrou). Nada foi gravado.', n;
  END IF;
END
$guarda$;

DO $carga$
DECLARE
  v_tenant constant uuid := '20e08592-f957-4e72-b7eb-251387e34eb9';
  r record;
  v_id uuid;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('B', 'ACOPLE. JVD02', 'POLITICA', 'RO-014'),
      ('B', 'ACOPLE. JVD04', 'POLITICA', 'RO-014'),
      ('B', 'ACOPLE. PVD02', 'POLITICA', 'RO-014'),
      ('B', 'ACOPLE. PVNRIP04', 'POLITICA', 'RO-014'),
      ('B', 'ACOPLE. PVNRIP04  AM', 'POLITICA', 'RO-014'),
      ('B', 'BELMAX-001', 'POLITICA', 'RO-014'),
      ('B', 'BELMAX-100', 'POLITICA', 'RO-014'),
      ('B', 'BL40-JC200', 'POLITICA', 'RO-014'),
      ('B', 'BL40-JCI200', 'POLITICA', 'RO-014'),
      ('B', 'BL40-JCI201', 'POLITICA', 'RO-014'),
      ('B', 'BL40-JCT202', 'POLITICA', 'RO-014'),
      ('B', 'BL65-JC200', 'POLITICA', 'RO-014'),
      ('B', 'BL65-JC220', 'POLITICA', 'RO-014'),
      ('B', 'BL65-JC230', 'POLITICA', 'RO-014'),
      ('B', 'BL65-JCI200', 'POLITICA', 'RO-014'),
      ('B', 'BL65-JCI201', 'POLITICA', 'RO-014'),
      ('B', 'BL65-JCT202', 'POLITICA', 'RO-014'),
      ('B', 'BL65-PC201', 'POLITICA', 'RO-014'),
      ('B', 'BL65-PC301', 'POLITICA', 'RO-014'),
      ('B', 'BL65-PC409', 'POLITICA', 'RO-014'),
      ('B', 'BL65-PCI200', 'POLITICA', 'RO-014'),
      ('B', 'BL65-PCS201', 'POLITICA', 'RO-014'),
      ('B', 'BL65-PCTS304', 'POLITICA', 'RO-014'),
      ('B', 'FIXO L-25 (25-001)', 'POLITICA', 'RO-014'),
      ('B', 'FIXO L-30 (30-003) A', 'POLITICA', 'RO-014'),
      ('B', 'FIXO L-30 (30-052) A', 'POLITICA', 'RO-014'),
      ('B', 'FIXO L-30 (30-082) A', 'POLITICA', 'RO-014'),
      ('B', 'FIXO L-30(30-052/VZ)', 'POLITICA', 'RO-014'),
      ('B', 'FIXO MINIMALISTA', 'POLITICA', 'RO-014'),
      ('B', 'FIXO ROMANA (LG-083)', 'POLITICA', 'RO-014'),
      ('B', 'L-25-PG102CTVZ', 'POLITICA', 'RO-014'),
      ('B', 'L-25-PG104CLB-036', 'POLITICA', 'RO-014'),
      ('B', 'L-30-PCLB', 'ITEM', NULL),
      ('B', 'L25-PORTINHOLA 01 F', 'POLITICA', 'RO-014'),
      ('B', 'L25-PORTINHOLA 01 FF', 'POLITICA', 'RO-014'),
      ('B', 'L25-PORTINHOLA 02 F', 'POLITICA', 'RO-014'),
      ('B', 'L25-PORTINHOLA 02 FF', 'POLITICA', 'RO-014'),
      ('B', 'L30-208FV', 'POLITICA', 'RO-014'),
      ('B', 'L30-PG100ST', 'POLITICA', 'RO-014'),
      ('B', 'L30-PG101CT', 'POLITICA', 'RO-014'),
      ('B', 'L30-PG102CL', 'POLITICA', 'RO-014'),
      ('B', 'L30-PG102CT', 'POLITICA', 'RO-014'),
      ('B', 'L30-PG102RP', 'POLITICA', 'RO-014'),
      ('B', 'L30-PG103CL', 'POLITICA', 'RO-014'),
      ('B', 'L30-PG104CL', 'POLITICA', 'RO-014'),
      ('B', 'L30-PG106CV', 'POLITICA', 'RO-014'),
      ('B', 'L30-PG107VVZ', 'POLITICA', 'RO-014'),
      ('B', 'L30-PG200CT', 'POLITICA', 'RO-014'),
      ('B', 'L30-PG201ST', 'POLITICA', 'RO-014'),
      ('B', 'L30-PG202BCT', 'POLITICA', 'RO-014'),
      ('B', 'L30-PG203CL', 'POLITICA', 'RO-014'),
      ('B', 'L30-PG205CV', 'POLITICA', 'RO-014'),
      ('B', 'L30-PGVLB-10', 'POLITICA', 'RO-014'),
      ('B', 'L30-PGVLB-20', 'POLITICA', 'RO-014'),
      ('B', 'L30-PORTINHOLA  PV', 'POLITICA', 'RO-014'),
      ('B', 'L30-PORTINHOLA 01 FF', 'POLITICA', 'RO-014'),
      ('B', 'L30-PORTINHOLA 01LBF', 'POLITICA', 'RO-014'),
      ('B', 'L30-PORTINHOLA 02 F', 'POLITICA', 'RO-014'),
      ('B', 'L30-PORTINHOLA 02 FF', 'POLITICA', 'RO-014'),
      ('B', 'L30-PORTINHOLA 02 PV', 'POLITICA', 'RO-014'),
      ('B', 'L30-PPILB-008VIE', 'POLITICA', 'RO-014'),
      ('B', 'L30-PPILB-020', 'POLITICA', 'RO-014'),
      ('B', 'L30-PPILB-075', 'POLITICA', 'RO-014'),
      ('B', 'L30-PPILB-075EI', 'POLITICA', 'RO-014'),
      ('B', 'L30-PPIVVID', 'POLITICA', 'RO-014'),
      ('B', 'L30-PV201ST', 'POLITICA', 'RO-014'),
      ('B', 'L42-PG104CL', 'POLITICA', 'RO-014'),
      ('B', 'L42-PPVLB-010', 'POLITICA', 'RO-014'),
      ('B', 'L42-PPVLB-020', 'POLITICA', 'RO-014'),
      ('B', 'L42-PPVLB-030', 'POLITICA', 'RO-014'),
      ('B', 'MAXL-30-001', 'POLITICA', 'RO-014'),
      ('B', 'MAXL-30-100', 'POLITICA', 'RO-014'),
      ('B', 'MAXL-30-200', 'POLITICA', 'RO-014'),
      ('B', 'MAXL-30-204', 'POLITICA', 'RO-014'),
      ('B', 'MAXL-30-300', 'POLITICA', 'RO-014'),
      ('B', 'MINIMALISTAPIVO HV', 'POLITICA', 'RO-014'),
      ('B', 'MINIMALISTAPIVO HV08', 'POLITICA', 'RO-014'),
      ('B', 'RO60-JC200', 'POLITICA', 'RO-014'),
      ('B', 'RO60-JC230', 'POLITICA', 'RO-014'),
      ('B', 'RO60-JC300', 'POLITICA', 'RO-014'),
      ('B', 'RO60-JC400', 'POLITICA', 'RO-014'),
      ('B', 'RO60-JC401', 'POLITICA', 'RO-014'),
      ('B', 'RO60-JC404', 'POLITICA', 'RO-014'),
      ('B', 'RO60-JCI200', 'POLITICA', 'RO-014'),
      ('B', 'RO60-JCI201', 'POLITICA', 'RO-014'),
      ('B', 'RO60-JCS200', 'POLITICA', 'RO-014'),
      ('B', 'RO60-JCT202', 'POLITICA', 'RO-014'),
      ('B', 'RO60-PC201', 'POLITICA', 'RO-014'),
      ('B', 'RO60-PC301', 'POLITICA', 'RO-014'),
      ('B', 'RO60-PC403', 'POLITICA', 'RO-014'),
      ('B', 'RO60-PC409', 'POLITICA', 'RO-014'),
      ('B', 'RO60-PCB320', 'POLITICA', 'RO-014'),
      ('B', 'RO60-PCI200', 'POLITICA', 'RO-014'),
      ('B', 'RO60-PCI201', 'POLITICA', 'RO-014'),
      ('B', 'RO60-PCS201', 'POLITICA', 'RO-014'),
      ('B', 'RO60-PCT203', 'POLITICA', 'RO-014'),
      ('B', 'RO60-PCTS303', 'POLITICA', 'RO-014'),
      ('B', 'RO80-PC201', 'POLITICA', 'RO-014'),
      ('B', 'RO80-PC409', 'POLITICA', 'RO-014'),
      ('B', 'RO80-PCI201', 'POLITICA', 'RO-014'),
      ('C', 'ACOPLE. JVD02', 'CALCULO', NULL),
      ('C', 'ACOPLE. JVD04', 'CALCULO', NULL),
      ('C', 'ACOPLE. PVD02', 'CALCULO', NULL),
      ('C', 'ACOPLE. PVNRIP04', 'CALCULO', NULL),
      ('C', 'ACOPLE. PVNRIP04  AM', 'CALCULO', NULL),
      ('C', 'BELMAX-001', 'CALCULO', NULL),
      ('C', 'BL40-JC200', 'CALCULO', NULL),
      ('C', 'BL40-JCI200', 'CALCULO', NULL),
      ('C', 'BL40-JCI201', 'CALCULO', NULL),
      ('C', 'BL40-JCT202', 'CALCULO', NULL),
      ('C', 'BL65-JC200', 'CALCULO', NULL),
      ('C', 'BL65-JC220', 'CALCULO', NULL),
      ('C', 'BL65-JC230', 'CALCULO', NULL),
      ('C', 'BL65-JCI200', 'CALCULO', NULL),
      ('C', 'BL65-JCI201', 'CALCULO', NULL),
      ('C', 'BL65-JCT202', 'CALCULO', NULL),
      ('C', 'BL65-PC201', 'CALCULO', NULL),
      ('C', 'BL65-PC301', 'CALCULO', NULL),
      ('C', 'BL65-PC409', 'CALCULO', NULL),
      ('C', 'BL65-PCI200', 'CALCULO', NULL),
      ('C', 'BL65-PCS201', 'CALCULO', NULL),
      ('C', 'BL65-PCTS304', 'CALCULO', NULL),
      ('C', 'FIXO L-25 (25-001)', 'CALCULO', NULL),
      ('C', 'FIXO L-30 (30-003) A', 'CALCULO', NULL),
      ('C', 'FIXO L-30 (30-052) A', 'CALCULO', NULL),
      ('C', 'FIXO L-30 (30-082) A', 'CALCULO', NULL),
      ('C', 'FIXO L-30(30-052/VZ)', 'ITEM', NULL),
      ('C', 'FIXO MINIMALISTA', 'CALCULO', NULL),
      ('C', 'FIXO ROMANA (LG-083)', 'CALCULO', NULL),
      ('C', 'L30-208FV', 'CALCULO', NULL),
      ('C', 'L30-PG100ST', 'CALCULO', NULL),
      ('C', 'L30-PG101CT', 'CALCULO', NULL),
      ('C', 'L30-PG102CT', 'CALCULO', NULL),
      ('C', 'L30-PG107VVZ', 'CALCULO', NULL),
      ('C', 'L30-PG200CT', 'CALCULO', NULL),
      ('C', 'L30-PG201ST', 'CALCULO', NULL),
      ('C', 'L30-PG202BCT', 'CALCULO', NULL),
      ('C', 'L30-PGVLB-10', 'CALCULO', NULL),
      ('C', 'L30-PGVLB-20', 'CALCULO', NULL),
      ('C', 'L30-PPIVVID', 'CALCULO', NULL),
      ('C', 'L30-PV201ST', 'CALCULO', NULL),
      ('C', 'MAXL-30-001', 'CALCULO', NULL),
      ('C', 'MAXL-30-100', 'CALCULO', NULL),
      ('C', 'MAXL-30-200', 'CALCULO', NULL),
      ('C', 'MAXL-30-204', 'CALCULO', NULL),
      ('C', 'MAXL-30-300', 'CALCULO', NULL),
      ('C', 'MINIMALISTAPIVO HV08', 'POLITICA', 'COR DO PERFIL'),
      ('C', 'REVESTIMENTO', 'POLITICA', 'CT-209 (32 X 16,2 MM)'),
      ('C', 'REVESTIMENTO (V)', 'POLITICA', 'CT-209 (32 X 16,2 MM)'),
      ('C', 'RIPADO 2 /VEZA', 'POLITICA', 'N' || chr(195) || 'O'),
      ('C', 'RO60-JC200', 'CALCULO', NULL),
      ('C', 'RO60-JC230', 'CALCULO', NULL),
      ('C', 'RO60-JC300', 'CALCULO', NULL),
      ('C', 'RO60-JC400', 'CALCULO', NULL),
      ('C', 'RO60-JC401', 'CALCULO', NULL),
      ('C', 'RO60-JC404', 'CALCULO', NULL),
      ('C', 'RO60-JCI200', 'CALCULO', NULL),
      ('C', 'RO60-JCI201', 'CALCULO', NULL),
      ('C', 'RO60-JCS200', 'CALCULO', NULL),
      ('C', 'RO60-JCT202', 'CALCULO', NULL),
      ('C', 'RO60-PC201', 'CALCULO', NULL),
      ('C', 'RO60-PC301', 'CALCULO', NULL),
      ('C', 'RO60-PC403', 'CALCULO', NULL),
      ('C', 'RO60-PC409', 'CALCULO', NULL),
      ('C', 'RO60-PCB320', 'CALCULO', NULL),
      ('C', 'RO60-PCI200', 'CALCULO', NULL),
      ('C', 'RO60-PCI201', 'CALCULO', NULL),
      ('C', 'RO60-PCS201', 'CALCULO', NULL),
      ('C', 'RO60-PCT203', 'CALCULO', NULL),
      ('C', 'RO60-PCTS303', 'CALCULO', NULL),
      ('C', 'RO80-JC432', 'CALCULO', NULL),
      ('C', 'RO80-JCP310', 'CALCULO', NULL),
      ('C', 'RO80-JCT202', 'CALCULO', NULL),
      ('C', 'RO80-PC201', 'CALCULO', NULL),
      ('C', 'RO80-PC409', 'CALCULO', NULL),
      ('C', 'RO80-PCB320', 'CALCULO', NULL),
      ('C', 'RO80-PCI201', 'CALCULO', NULL),
      ('CV', 'RO60-JCS200', 'POLITICA', 'SEM CV-007'),
      ('D', 'BL65-PCI200', 'POLITICA', 'SEM TRAVESSA'),
      ('D', 'MAXL-30-204', 'POLITICA', NULL),
      ('D', 'MAXL-30-300', 'POLITICA', NULL),
      ('D', 'MINIMALISTAPIVO HV08', 'POLITICA', 'COR DO PERFIL'),
      ('D', 'RIPADO 2 /VEZA', 'ITEM', NULL),
      ('D', 'RO60-PCI200', 'POLITICA', 'SEM TRAVESSA'),
      ('D', 'RO60-PCI201', 'POLITICA', 'SEM TRAVESSA'),
      ('D', 'RO80-PCI201', 'POLITICA', 'SEM TRAVESSA'),
      ('E', NULL::text, 'POLITICA', 'COR DO PERFIL'),
      ('F', 'L30-208FV', 'ITEM', NULL),
      ('F', 'RO60-JC200', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-JC230', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-JC300', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-JC404', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-JCI200', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-JCI201', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-JCS200', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-JCT202', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-PC201', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-PC301', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-PC409', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-PCB320', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-PCI200', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-PCI201', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-PCS201', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-PCT203', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO60-PCTS303', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO80-JCP310', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO80-JCT202', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO80-PC201', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO80-PC409', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO80-PCB320', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('F', 'RO80-PCI201', 'POLITICA', 'FECHO OCULTO + MA' || chr(199) || 'ANETA'),
      ('FEH', NULL::text, 'CALCULO', NULL),
      ('FEL', NULL::text, 'CALCULO', NULL),
      ('G', 'MINIMALISTAPIVO HV', 'POLITICA', 'COR DO PERFIL'),
      ('G', 'MINIMALISTAPIVO HV08', 'POLITICA', 'COR DO PERFIL'),
      ('G', 'RO60-JC200', 'POLITICA', NULL),
      ('G', 'RO60-JC230', 'POLITICA', NULL),
      ('G', 'RO60-JC300', 'POLITICA', NULL),
      ('G', 'RO60-JC400', 'POLITICA', NULL),
      ('G', 'RO60-JC401', 'POLITICA', NULL),
      ('G', 'RO60-JC404', 'POLITICA', NULL),
      ('G', 'RO60-JCI200', 'POLITICA', NULL),
      ('G', 'RO60-JCI201', 'POLITICA', NULL),
      ('G', 'RO60-JCS200', 'POLITICA', NULL),
      ('G', 'RO60-JCT202', 'POLITICA', NULL),
      ('G', 'RO60-PC201', 'POLITICA', NULL),
      ('G', 'RO60-PC301', 'POLITICA', NULL),
      ('G', 'RO60-PC403', 'POLITICA', NULL),
      ('G', 'RO60-PC409', 'POLITICA', NULL),
      ('G', 'RO60-PCB320', 'POLITICA', NULL),
      ('G', 'RO60-PCT203', 'POLITICA', NULL),
      ('G', 'RO60-PCTS303', 'POLITICA', NULL),
      ('G', 'RO80-PC409', 'POLITICA', NULL),
      ('G', 'RO80-PCB320', 'POLITICA', NULL),
      ('I', 'L25-PORTINHOLA 01 F', 'ITEM', NULL),
      ('I', 'L25-PORTINHOLA 01 FF', 'ITEM', NULL),
      ('I', 'L25-PORTINHOLA 02 F', 'ITEM', NULL),
      ('I', 'L25-PORTINHOLA 02 FF', 'ITEM', NULL),
      ('I', 'L30-PG106CV', 'ITEM', NULL),
      ('I', 'L30-PG107VVZ', 'ITEM', NULL),
      ('I', 'L30-PG205CV', 'ITEM', NULL),
      ('I', 'L30-PORTINHOLA 01 FF', 'ITEM', NULL),
      ('I', 'L30-PORTINHOLA 01LBF', 'ITEM', NULL),
      ('I', 'L30-PORTINHOLA 02 F', 'ITEM', NULL),
      ('I', 'L30-PORTINHOLA 02 FF', 'ITEM', NULL),
      ('J', 'BL65-JC220', 'ITEM', NULL),
      ('J', 'L-25-PG102CTVZ', 'ITEM', NULL),
      ('J', 'RIPADO 2 /VEZA', 'ITEM', NULL),
      ('J', 'RO80-JC432', 'ITEM', NULL),
      ('LB', NULL::text, 'ITEM', NULL),
      ('LP', 'PC JUMBO/VEZA', 'POLITICA', 'BATENTE EXTERNO'),
      ('M', 'BL40-JCI200', 'ITEM', NULL),
      ('M', 'BL40-JCI201', 'ITEM', NULL),
      ('M', 'BL65-JCI200', 'ITEM', NULL),
      ('M', 'BL65-JCI201', 'ITEM', NULL),
      ('M', 'BL65-PCI200', 'ITEM', NULL),
      ('M', 'L42-PG104CL', 'POLITICA', 'COM'),
      ('M', 'MAXL-30-204', 'ITEM', NULL),
      ('M', 'RO60-JCI200', 'ITEM', NULL),
      ('M', 'RO60-JCI201', 'ITEM', NULL),
      ('M', 'RO60-PCI200', 'ITEM', NULL),
      ('M', 'RO60-PCI201', 'ITEM', NULL),
      ('M', 'RO80-PCI201', 'ITEM', NULL),
      ('N', NULL::text, 'ITEM', NULL),
      ('O', NULL::text, 'POLITICA', 'COR DO PERFIL'),
      ('P', 'BELMAX-100', 'ITEM', NULL),
      ('P', 'BL40-JCI200', 'POLITICA', 'CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM)'),
      ('P', 'BL40-JCI201', 'POLITICA', 'CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM)'),
      ('P', 'BL65-JC230', 'ITEM', NULL),
      ('P', 'BL65-JCI200', 'POLITICA', 'CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM)'),
      ('P', 'BL65-JCI201', 'POLITICA', 'CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM)'),
      ('P', 'MAXL-30-100', 'ITEM', NULL),
      ('P', 'MAXL-30-200', 'ITEM', NULL),
      ('P', 'RO60-JC230', 'ITEM', NULL),
      ('P', 'RO60-JCI200', 'POLITICA', 'CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM)'),
      ('P', 'RO60-JCI201', 'POLITICA', 'CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM)'),
      ('P', 'RO80-JCP310', 'ITEM', NULL),
      ('R', 'L30-PG103CL', 'POLITICA', 'SEM ACABAMENTO'),
      ('R', 'L30-PG104CL', 'POLITICA', 'SEM ACABAMENTO'),
      ('R', 'L30-PG202BCT', 'ITEM', NULL),
      ('R', 'L30-PG203CL', 'POLITICA', 'SEM ACABAMENTO'),
      ('R', 'L30-PPILB-020', 'POLITICA', 'SEM ACABAMENTO'),
      ('R', 'L42-PPVLB-020', 'POLITICA', 'SEM ACABAMENTO'),
      ('R', 'L42-PPVLB-030', 'POLITICA', 'SEM ACABAMENTO'),
      ('RP', NULL::text, 'ITEM', NULL),
      ('T', 'PCP JUMBO/VEZA EST.', 'ITEM', NULL),
      ('TI', NULL::text, 'POLITICA', 'TAMPA REDONDA'),
      ('U', NULL::text, 'POLITICA', 'SEM BATENTE'),
      ('X', 'L30-PG100ST', 'CALCULO', NULL),
      ('X', 'L30-PG101CT', 'CALCULO', NULL),
      ('X', 'L30-PG102CL', 'CALCULO', NULL),
      ('X', 'L30-PG102CT', 'CALCULO', NULL),
      ('X', 'L30-PG102RP', 'CALCULO', NULL),
      ('X', 'L30-PG103CL', 'CALCULO', NULL),
      ('X', 'L30-PG104CL', 'CALCULO', NULL),
      ('X', 'L30-PG106CV', 'CALCULO', NULL),
      ('X', 'L30-PG107VVZ', 'CALCULO', NULL),
      ('X', 'L30-PGVLB-10', 'CALCULO', NULL),
      ('X', 'L30-PGVLB-20', 'CALCULO', NULL),
      ('X', 'L30-PPILB-008VIE', 'CALCULO', NULL),
      ('X', 'L30-PPILB-020', 'CALCULO', NULL),
      ('X', 'L30-PPILB-075', 'CALCULO', NULL),
      ('X', 'L30-PPILB-075EI', 'CALCULO', NULL),
      ('X', 'L30-PPIVVID', 'CALCULO', NULL),
      ('X', 'L30-PV201ST', 'CALCULO', NULL),
      ('X', 'L42-PPVLB-010', 'CALCULO', NULL),
      ('X', 'L42-PPVLB-020', 'CALCULO', NULL),
      ('X', 'L42-PPVLB-030', 'CALCULO', NULL),
      ('X', 'MINIMALISTAPIVO HV', 'CALCULO', NULL),
      ('X', 'MINIMALISTAPIVO HV08', 'CALCULO', NULL),
      ('X', 'RO60-PCI200', 'POLITICA', 'LG-007 + LG-007'),
      ('X', 'RO60-PCI201', 'POLITICA', 'LG-007 + LG-007'),
      ('Y', NULL::text, 'CALCULO', NULL)
    ) AS t(variavel, tipologia, natureza, opcao)
  LOOP
    INSERT INTO public.orcamentista_natureza_da_variavel (tenant_id, familia, linha, formato, tipologia, variavel, natureza, opcao_padrao)
    VALUES (v_tenant, 'ALUMINIO', NULL, NULL, r.tipologia, r.variavel, r.natureza, r.opcao)
    ON CONFLICT ON CONSTRAINT orcamentista_natureza_uma_por_chave DO NOTHING
    RETURNING id INTO v_id;
    IF v_id IS NOT NULL THEN
      INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
      VALUES (v_tenant, 'orcamentista_natureza_da_variavel', v_id::text, NULL,
              jsonb_build_object('familia', 'ALUMINIO', 'variavel', r.variavel, 'tipologia', r.tipologia, 'natureza', r.natureza, 'opcao_padrao', r.opcao,
                                 'origem', 'pedido 0099 parte 1 (natureza do motor VEZA v2, por descricao)', 'migracao', '20261202000060'), NULL);
    END IF;
    v_id := NULL;
  END LOOP;
END
$carga$;

DO $verifica$
DECLARE
  n int;
  t constant uuid := '20e08592-f957-4e72-b7eb-251387e34eb9';
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'ALUMINIO' AND variavel <> 'VIDRO';
  IF n <> 388 THEN RAISE EXCEPTION 'verificacao: % linhas ALUMINIO, esperadas 388.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'ALUMINIO' AND variavel <> 'VIDRO' AND natureza = 'POLITICA';
  IF n <> 210 THEN RAISE EXCEPTION 'verificacao: % POLITICA, esperadas 210.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'ALUMINIO' AND variavel <> 'VIDRO' AND natureza = 'ITEM';
  IF n <> 77 THEN RAISE EXCEPTION 'verificacao: % ITEM, esperadas 77.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'ALUMINIO' AND variavel <> 'VIDRO' AND natureza = 'CALCULO';
  IF n <> 101 THEN RAISE EXCEPTION 'verificacao: % CALCULO, esperadas 101.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'ALUMINIO' AND tipologia IS NOT NULL;
  IF n <> 326 THEN RAISE EXCEPTION 'verificacao: % linhas por tipologia, esperadas 326.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = t AND familia = 'PVC';
  IF n < 14 THEN RAISE EXCEPTION 'verificacao: o PVC da De Paula tem % linhas, menos que as 14 de antes.', n; END IF;
END
$verifica$;

COMMIT;
