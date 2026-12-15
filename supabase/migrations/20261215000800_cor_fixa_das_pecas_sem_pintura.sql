-- 20261215000800 — A PECA DE COR FIXA (dono do produto, 15/12/2026): "a haste e natural, porque nao tem pintura. Cantoneira tambem nao tem
-- pintura, e natural. Tudo que vem natural ... permanece natural" e, sobre a MR-2076, "sempre anodizado". O lambri, o quadro, a folha e o marco
-- seguem a cor da esquadria definida no levantamento.
-- 1. A coluna orcamentista_motor_perfil.cor_fixa (nula = a peca segue a cor da esquadria). O calculo a le junto com a aba Perfis.
-- 2. No motor "VEZA Aluminio v2" (f0c69f9a), so ele: NATURAL nas pecas sem pintura (haste VRA-009, cantoneira CL-006, cunha CL-011, eixo 78-472 e
--    vedacao SU-107) e ANODIZADO FOSCO na MR-2076 (capa do trilho inferior) — 1.653 linhas, como o WVetro as calcula (leitura de 15/12/2026, pedido
--    teste 1, itens em BRANCO e em PRETO FOSCO).
-- 3. A haste escrita com a cor no codigo ("VRA-009 NAT", "VRA-009/VEZA NAT") volta ao codigo da peca ("VRA-009", "VRA-009/VEZA"): com a cor no
--    codigo, a referencia nao achava o item, e a peca era falta. 19 linhas de perfil e 5 regras de-para.
-- CATALOGO GLOBAL: ADD COLUMN e UPDATE por motor_id. Sem DELETE, sem DROP. O motor v1 (822cd509) nao muda.
-- GUARDA: a coluna ausente; o motor ativo; as contagens medidas em 15/12/2026. VERIFICA: as contagens depois.

BEGIN;

DO $guarda$
DECLARE
  v_motor uuid;
  v_n integer;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v2' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL OR v_motor <> 'f0c69f9a-a650-49d7-a430-0401bb72779f' THEN RAISE EXCEPTION 'cor fixa: o motor "VEZA Alumínio v2" (f0c69f9a) nao foi achado ativo. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_motor_perfil' AND column_name = 'cor_fixa') THEN
    RAISE EXCEPTION 'cor fixa guarda: a coluna orcamentista_motor_perfil.cor_fixa ja existe. Nada foi gravado.';
  END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor
     AND perfil IN ('VRA-009', 'VRA-009/VEZA', 'VRA-009 NAT', 'VRA-009/VEZA NAT', 'CL-006', 'CL-006/VEZA', 'CL-011', 'CL-011/VEZA', '78-472', '78-472/VEZA', 'SU-107', 'SU-107/VEZA', 'MR-2076', 'MR-2076/VEZA');
  IF v_n <> 1653 THEN RAISE EXCEPTION 'cor fixa guarda: % linhas de perfil das pecas (medido 1653 em 15/12/2026). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor AND perfil IN ('VRA-009 NAT', 'VRA-009/VEZA NAT');
  IF v_n <> 19 THEN RAISE EXCEPTION 'cor fixa guarda: % linhas da haste com a cor no codigo (medido 19 em 15/12/2026). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_regra WHERE motor_id = v_motor AND (codigo = 'VRA-009 NAT' OR codigo_wvetro IN ('VRA-009 NAT', 'VRA-009/VEZA NAT'));
  IF v_n <> 5 THEN RAISE EXCEPTION 'cor fixa guarda: % regras de-para da haste com a cor no codigo (medido 5 em 15/12/2026). Nada foi gravado.', v_n; END IF;
END
$guarda$;

ALTER TABLE public.orcamentista_motor_perfil ADD COLUMN cor_fixa text NULL;
ALTER TABLE public.orcamentista_motor_perfil ADD CONSTRAINT orcamentista_motor_perfil_cor_fixa_forma
  CHECK (cor_fixa IS NULL OR (cor_fixa = btrim(cor_fixa) AND char_length(cor_fixa) BETWEEN 1 AND 60));
COMMENT ON COLUMN public.orcamentista_motor_perfil.cor_fixa IS
  'A cor que a peca leva em qualquer esquadria (dono do produto, 15/12/2026: a peca sem pintura e natural; a MR-2076, anodizado fosco). Nula = a cor da esquadria.';

DO $carga$
DECLARE
  v_motor uuid;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v2' AND m.arquivado_em IS NULL;
  UPDATE public.orcamentista_motor_perfil SET perfil = 'VRA-009' WHERE motor_id = v_motor AND perfil = 'VRA-009 NAT';
  UPDATE public.orcamentista_motor_perfil SET perfil = 'VRA-009/VEZA' WHERE motor_id = v_motor AND perfil = 'VRA-009/VEZA NAT';
  UPDATE public.orcamentista_motor_regra SET codigo = 'VRA-009' WHERE motor_id = v_motor AND codigo = 'VRA-009 NAT';
  UPDATE public.orcamentista_motor_regra SET codigo_wvetro = 'VRA-009' WHERE motor_id = v_motor AND codigo_wvetro = 'VRA-009 NAT';
  UPDATE public.orcamentista_motor_regra SET codigo_wvetro = 'VRA-009/VEZA' WHERE motor_id = v_motor AND codigo_wvetro = 'VRA-009/VEZA NAT';
  UPDATE public.orcamentista_motor_perfil SET cor_fixa = 'NATURAL' WHERE motor_id = v_motor
     AND perfil IN ('VRA-009', 'VRA-009/VEZA', 'CL-006', 'CL-006/VEZA', 'CL-011', 'CL-011/VEZA', '78-472', '78-472/VEZA', 'SU-107', 'SU-107/VEZA');
  UPDATE public.orcamentista_motor_perfil SET cor_fixa = 'ANODIZADO FOSCO' WHERE motor_id = v_motor AND perfil IN ('MR-2076', 'MR-2076/VEZA');
END
$carga$;

DO $verifica$
DECLARE
  v_motor uuid;
  v_n integer;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v2' AND m.arquivado_em IS NULL;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor AND cor_fixa = 'NATURAL';
  IF v_n <> 1494 THEN RAISE EXCEPTION 'cor fixa verifica: % linhas NATURAL (esperado 1494)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor AND cor_fixa = 'ANODIZADO FOSCO';
  IF v_n <> 159 THEN RAISE EXCEPTION 'cor fixa verifica: % linhas ANODIZADO FOSCO (esperado 159)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_perfil WHERE cor_fixa IS NOT NULL AND motor_id <> v_motor;
  IF v_n <> 0 THEN RAISE EXCEPTION 'cor fixa verifica: % linhas com cor fixa fora do motor v2', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor AND perfil LIKE 'VRA-009%NAT';
  IF v_n <> 0 THEN RAISE EXCEPTION 'cor fixa verifica: ainda ha % linhas da haste com a cor no codigo', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_regra WHERE motor_id = v_motor AND (codigo LIKE 'VRA-009%NAT' OR codigo_wvetro LIKE 'VRA-009%NAT');
  IF v_n <> 0 THEN RAISE EXCEPTION 'cor fixa verifica: ainda ha % regras da haste com a cor no codigo', v_n; END IF;
  RAISE NOTICE 'cor fixa: 1494 NATURAL, 159 ANODIZADO FOSCO';
END
$verifica$;

COMMIT;
