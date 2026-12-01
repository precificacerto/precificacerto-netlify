-- 20261201000001 — SEMENTE do Motor Alumínio VEZA v1 (pedido 0094, dono do produto, 01/12/2026: "importar já").
--
-- O QUE FAZ: cria UM motor, "VEZA Alumínio v1", pela MESMA função do importador do motor PVC (`superadmin_criar_motor`): a linha do motor, a ligação à
-- família ALUMINIO (`orcamentista_motor_familia`), o registro da importação e o log. A função recebe só UMA tipologia (a primeira da Detalhe); o resto das 12
-- linhas da VEZA (ACOPLE, BELÍSSIMA 40, BELÍSSIMA 65, LINHA 25, LINHA 30, LINHA 42, MAXIM-AR BELÍSSIMA, MINIMALISTA, PORTÕES, REVESTIMENTO, ROMANA 60,
-- ROMANA 80) entra nas migrações de carga seguintes (20261201000002 em diante, 9 lotes), porque a API de gestão do Supabase recusa corpo grande
-- (413 medido com a carga inteira num arquivo só, 3,4 MB). SÓ INSERT em linha nova: o motor PVC 259035a9 e qualquer outro motor não são lidos nem alterados.
--
-- O QUE NÃO FAZ: não liga etapa nenhuma (isso é a 20261201000060, depois da conferência 20261201000050); não grava natureza de variável; não sobe tabela de preço.
--
-- DE ONDE VEM O PAYLOAD: dos 12 arquivos `Motor_VEZA_Aluminio_<LINHA>_rev2026-12-01.xlsx` (Drive, pasta CICLO-PRECIFICA-CERTO), lidos pelo leitor do importador
-- (`lerArquivoDoMotor`) e juntados por `src/utils/__tests__/motor-veza-gerador.test.ts`, que regrava TODAS estas migrações. Conversões descritas no gerador:
-- vírgula decimal → ponto nas fórmulas e condições; as cores do pedido nas opções das variáveis; a Otimização (7 parâmetros, iguais nos 12 arquivos) entra uma vez.
-- Os portões `motor-veza-migracao.test.ts` e `motor-veza-gabarito-661.test.ts` leem o payload DAS MIGRAÇÕES (a mesma fonte do banco).
--
-- GUARDA: a função existe; UM fornecedor chamado VEZA; a família ALUMINIO e a categoria PERFIL existem; há super admin para assinar o log; o motor
-- ainda não existe (reaplicar não duplica). Qualquer falta aborta a transação inteira, com a frase do que faltou.
-- VERIFICA: o motor existe, atua só na família ALUMINIO e tem a tipologia da semente. As contagens totais são conferidas na 20261201000050.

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
  v_semente jsonb;
  v_payload jsonb;
  v_res     jsonb;
BEGIN
  SELECT f.id INTO v_forn FROM public.orcamentista_fornecedor f WHERE f.nome ILIKE 'veza%';
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;
  -- @@LISTA detalhes 1
  v_semente := $veza$[{"ordem":2,"linha":"VEZA | ACOPLE","tipologia":"ACOPLE. JVD02","descricao":"JANELA ACOPLE SANFONADA ITALIANA 02 FOLHAS VIDRO,ABRE PRA FORA","tipo":"Sanfonada","larg_min_mm":600,"larg_max_mm":1560,"alt_min_mm":890,"alt_max_mm":1500,"fonte_limite":"faixa vista nos orçamentos","n_perfis":0,"n_vidros":0,"n_insumos":0}]$veza$::jsonb;
  v_payload := jsonb_build_object(
    'regras', '[]'::jsonb, 'tipologias', '[]'::jsonb, 'formulas', '[]'::jsonb, 'avisos', '[]'::jsonb,
    'contagens', jsonb_build_object('regras', 0, 'tipologias', 0, 'normalizados', 0),
    'detalhes', v_semente, 'tempos', '[]'::jsonb, 'formulas_da_tipologia', '[]'::jsonb, 'perfis', '[]'::jsonb, 'vidros', '[]'::jsonb, 'baguetes', '[]'::jsonb, 'insumos', '[]'::jsonb, 'variaveis_da_tipologia', '[]'::jsonb, 'validacoes', '[]'::jsonb, 'otimizacao', '[]'::jsonb
  );
  v_res := public.superadmin_criar_motor(
    v_por, v_forn, 'PERFIL', ARRAY['ALUMINIO']::text[], 'VEZA Alumínio v1',
    v_forn::text || '/motor/Motor_VEZA_Aluminio_rev2026-12-01.xlsx', 'Motor_VEZA_Aluminio_rev2026-12-01 (12 planilhas, uma por linha)', v_payload
  );
  IF (v_res->>'detalhes')::integer <> 1 THEN
    RAISE EXCEPTION 'carga: a funcao gravou % detalhes; a semente tem 1. Tudo desfeito.', v_res->>'detalhes';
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
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = v_motor;
  IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: detalhes % (esperado 1)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_familia WHERE motor_id = v_motor AND familia = 'ALUMINIO';
  IF v_n <> 1 OR (SELECT count(*) FROM public.orcamentista_motor_familia WHERE motor_id = v_motor) <> 1 THEN
    RAISE EXCEPTION 'verifica: o motor tem de atuar so na familia ALUMINIO';
  END IF;
END
$verifica$;

COMMIT;
