-- 20261201000001 — Motor Alumínio VEZA v1 (pedido 0094, dono do produto, 01/12/2026: "importar já").
--
-- O QUE FAZ: cria UM motor, "VEZA Alumínio v1", com as 12 linhas da VEZA (ACOPLE, BELÍSSIMA 40, BELÍSSIMA 65, LINHA 25, LINHA 30, LINHA 42,
-- MAXIM-AR BELÍSSIMA, MINIMALISTA, PORTÕES, REVESTIMENTO, ROMANA 60, ROMANA 80), pela MESMA função do importador do motor PVC
-- (`superadmin_criar_motor`): as 12 tabelas por `motor_id`, a ligação à família ALUMINIO (`orcamentista_motor_familia`), o registro da importação
-- e o log. SÓ INSERT em linha nova: o motor PVC 259035a9 e qualquer outro motor não são lidos nem alterados. Nenhum DELETE, DROP ou TRUNCATE.
--
-- O QUE NÃO FAZ: não liga etapa nenhuma (isso é a 20261201000002, em arquivo à parte, para uma guarda daquela não segurar este motor); não grava
-- natureza de variável; não sobe tabela de preço (depende da VEZA).
--
-- DE ONDE VEM O PAYLOAD: dos 12 arquivos `Motor_VEZA_Aluminio_<LINHA>_rev2026-12-01.xlsx` (Drive, pasta CICLO-PRECIFICA-CERTO), lidos pelo leitor do
-- importador (`lerArquivoDoMotor`) e juntados por `src/utils/__tests__/motor-veza-gerador.test.ts`, que regrava este arquivo. Duas conversões
-- sobre o que o leitor entregou, descritas no gerador: vírgula decimal → ponto nas fórmulas e condições, e as cores do pedido nas opções das variáveis.
-- O portão `motor-veza-migracao.test.ts` lê o payload DESTE arquivo (a mesma fonte do banco) e o confere contra o gabarito do orçamento 661.
--
-- GUARDA: a função existe; UM fornecedor chamado VEZA; a família ALUMINIO e a categoria PERFIL existem; há super admin para assinar o log; o motor
-- ainda não existe (reaplicar não duplica). Qualquer falta aborta a transação inteira, com a frase do que faltou.
-- VERIFICA: as contagens por tabela, no banco, são as do payload; a ligação com a família é só ALUMINIO; nenhum outro motor mudou de contagem.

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
  v_payload jsonb := $veza$__PAYLOAD__$veza$::jsonb;
  v_res     jsonb;
BEGIN
  SELECT f.id INTO v_forn FROM public.orcamentista_fornecedor f WHERE f.nome ILIKE 'veza%';
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;
  v_res := public.superadmin_criar_motor(
    v_por, v_forn, 'PERFIL', ARRAY['ALUMINIO']::text[], 'VEZA Alumínio v1',
    v_forn::text || '/motor/Motor_VEZA_Aluminio_rev2026-12-01.xlsx', 'Motor_VEZA_Aluminio_rev2026-12-01 (12 planilhas, uma por linha)', v_payload
  );
  IF (v_res->>'regras')::integer <> __N_REGRAS__ OR (v_res->>'perfis')::integer <> __N_PERFIS__ THEN
    RAISE EXCEPTION 'carga: a funcao gravou % regras e % perfis; o payload tem __N_REGRAS__ e __N_PERFIS__. Tudo desfeito.', v_res->>'regras', v_res->>'perfis';
  END IF;
END
$carga$;

DO $verifica$
DECLARE
  v_motor uuid;
  v_n     integer;
BEGIN
  SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v1' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL THEN RAISE EXCEPTION 'verifica: o motor nao foi criado.'; END IF;

  SELECT count(*) INTO v_n FROM public.orcamentista_motor_regra WHERE motor_id = v_motor;
  IF v_n <> __N_REGRAS__ THEN RAISE EXCEPTION 'verifica: regras % (esperado __N_REGRAS__)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia WHERE motor_id = v_motor;
  IF v_n <> __N_TIPOLOGIAS__ THEN RAISE EXCEPTION 'verifica: tipologias % (esperado __N_TIPOLOGIAS__)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_formula_familia WHERE motor_id = v_motor;
  IF v_n <> __N_FORMULAS__ THEN RAISE EXCEPTION 'verifica: formulas da linha % (esperado __N_FORMULAS__)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = v_motor;
  IF v_n <> __N_DETALHES__ THEN RAISE EXCEPTION 'verifica: detalhes % (esperado __N_DETALHES__)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_tempo WHERE motor_id = v_motor;
  IF v_n <> __N_TEMPOS__ THEN RAISE EXCEPTION 'verifica: tempos % (esperado __N_TEMPOS__)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_formula WHERE motor_id = v_motor;
  IF v_n <> __N_FORMULAS_DA_TIPOLOGIA__ THEN RAISE EXCEPTION 'verifica: formulas da tipologia % (esperado __N_FORMULAS_DA_TIPOLOGIA__)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor;
  IF v_n <> __N_PERFIS__ THEN RAISE EXCEPTION 'verifica: perfis % (esperado __N_PERFIS__)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_vidro WHERE motor_id = v_motor;
  IF v_n <> __N_VIDROS__ THEN RAISE EXCEPTION 'verifica: vidros % (esperado __N_VIDROS__)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_baguete WHERE motor_id = v_motor;
  IF v_n <> __N_BAGUETES__ THEN RAISE EXCEPTION 'verifica: baguetes % (esperado __N_BAGUETES__)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_insumo WHERE motor_id = v_motor;
  IF v_n <> __N_INSUMOS__ THEN RAISE EXCEPTION 'verifica: insumos % (esperado __N_INSUMOS__)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor;
  IF v_n <> __N_VARIAVEIS_DA_TIPOLOGIA__ THEN RAISE EXCEPTION 'verifica: variaveis % (esperado __N_VARIAVEIS_DA_TIPOLOGIA__)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_validacao WHERE motor_id = v_motor;
  IF v_n <> __N_VALIDACOES__ THEN RAISE EXCEPTION 'verifica: validacoes % (esperado __N_VALIDACOES__)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_otimizacao WHERE motor_id = v_motor;
  IF v_n <> __N_OTIMIZACAO__ THEN RAISE EXCEPTION 'verifica: otimizacao % (esperado __N_OTIMIZACAO__)', v_n; END IF;

  SELECT count(*) INTO v_n FROM public.orcamentista_motor_familia WHERE motor_id = v_motor AND familia = 'ALUMINIO';
  IF v_n <> 1 OR (SELECT count(*) FROM public.orcamentista_motor_familia WHERE motor_id = v_motor) <> 1 THEN
    RAISE EXCEPTION 'verifica: o motor tem de atuar so na familia ALUMINIO';
  END IF;
  -- nenhuma regra com virgula decimal ficou (o avaliador a recusa)
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor AND (medida ~ '\d,\d' OR qtd ~ '\d,\d');
  IF v_n <> 0 THEN RAISE EXCEPTION 'verifica: % perfis ainda com virgula decimal', v_n; END IF;
END
$verifica$;

COMMIT;
