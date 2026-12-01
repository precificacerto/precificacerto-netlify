-- 20261201000001 — cria o motor "VEZA Alumínio v1"
-- Motor Alumínio VEZA v1 (pedido 0094, dono do produto, 01/12/2026). Cria o motor pela MESMA função do importador do motor PVC (superadmin_criar_motor),
-- ligado à família ALUMINIO, com UMA tipologia (a função exige ao menos uma). O resto do conteúdo entra nas 20261201000010-49 e a 20261201000050 confere
-- tudo; a ligação às etapas é a 20261201000090, que só roda depois da conferência. Até lá o motor existe e nenhuma etapa o usa.
-- Gerada por src/utils/__tests__/motor-veza-gerador.test.ts a partir dos 12 arquivos Motor_VEZA_Aluminio_<LINHA>_rev2026-12-01.xlsx (Drive, pasta
-- CICLO-PRECIFICA-CERTO). O portão motor-veza-migracao.test.ts lê o payload DESTES arquivos, a mesma fonte que o banco recebe.
-- Só INSERT em linha nova do motor VEZA; o motor PVC 259035a9 e os demais não são lidos nem alterados. Nenhum DELETE, DROP ou TRUNCATE.

BEGIN;

DO $guarda$
DECLARE
  v_n integer;
BEGIN
  IF to_regprocedure('public.superadmin_criar_motor(uuid, uuid, text, text[], text, text, text, jsonb)') IS NULL THEN
    RAISE EXCEPTION 'guarda: a funcao public.superadmin_criar_motor (8 argumentos) nao existe. Nada foi gravado.';
  END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_fornecedor f WHERE f.nome ILIKE 'veza%';
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'guarda: esperava UM fornecedor com nome VEZA, achei %. Cadastre o fornecedor na tela de fornecedores e reaplique. Nada foi gravado.', v_n;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_familia_catalogo c WHERE c.chave = 'ALUMINIO') THEN
    RAISE EXCEPTION 'guarda: a familia ALUMINIO nao esta no catalogo de familias. Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_categoria_catalogo c WHERE c.chave = 'PERFIL') THEN
    RAISE EXCEPTION 'guarda: a categoria PERFIL nao esta no catalogo de categorias. Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.is_super_admin IS TRUE) THEN
    RAISE EXCEPTION 'guarda: nao ha super admin para assinar o log da importacao. Nada foi gravado.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
              WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v1' AND m.arquivado_em IS NULL) THEN
    RAISE EXCEPTION 'guarda: o motor "VEZA Alumínio v1" ja existe e esta ativo. Nada foi gravado.';
  END IF;
END
$guarda$;

DO $carga$
DECLARE
  v_forn    uuid;
  v_por     uuid;
  v_payload jsonb := $veza${"regras":[],"tipologias":[],"formulas":[],"detalhes":[{"ordem":2,"linha":"VEZA | ACOPLE","tipologia":"ACOPLE. JVD02","descricao":"JANELA ACOPLE SANFONADA ITALIANA 02 FOLHAS VIDRO,ABRE PRA FORA","tipo":"Sanfonada","larg_min_mm":600,"larg_max_mm":1560,"alt_min_mm":890,"alt_max_mm":1500,"fonte_limite":"faixa vista nos orçamentos","n_perfis":0,"n_vidros":0,"n_insumos":0}],"formulas_da_tipologia":[],"perfis":[],"vidros":[],"baguetes":[],"insumos":[],"variaveis_da_tipologia":[],"validacoes":[],"otimizacao":[],"tempos":[{"tipologia":"ACOPLE. JVD02","tempo_fabricacao_min":20,"tempo_origem":"estimado por nº perfis e nº insumos (WVetro sem tempo)"}],"contagens":{"regras":0,"tipologias":0,"normalizados":0},"avisos":[]}$veza$::jsonb;
BEGIN
  SELECT f.id INTO v_forn FROM public.orcamentista_fornecedor f WHERE f.nome ILIKE 'veza%';
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;
  PERFORM public.superadmin_criar_motor(
    v_por, v_forn, 'PERFIL', ARRAY['ALUMINIO']::text[], 'VEZA Alumínio v1',
    v_forn::text || '/motor/Motor_VEZA_Aluminio_rev2026-12-01.xlsx', 'Motor_VEZA_Aluminio_rev2026-12-01 (12 planilhas, uma por linha)', v_payload
  );
END
$carga$;

DO $verifica$
DECLARE
  v_motor uuid;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v1' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL THEN RAISE EXCEPTION 'verifica: o motor nao foi criado.'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_familia WHERE motor_id = v_motor AND familia = 'ALUMINIO') <> 1
     OR (SELECT count(*) FROM public.orcamentista_motor_familia WHERE motor_id = v_motor) <> 1 THEN
    RAISE EXCEPTION 'verifica: o motor tem de atuar so na familia ALUMINIO';
  END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = v_motor) <> 1 THEN
    RAISE EXCEPTION 'verifica: o detalhe inicial nao tem 1 linha(s)';
  END IF;
END
$verifica$;

COMMIT;
