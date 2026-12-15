-- 20261216000200 — O ORGANOGRAMA DO FORNECEDOR: fornecedor, linha, serie e tipologia, sempre os quatro (dono do produto, 15/12/2026).
-- "Todos devem ter fornecedor, linha, serie e tipologia. Nessa ordem. Para que sempre exista um conceito de como pesquisar. Se ele quiser fazer a
--  engenharia reversa, ele tem a tipologia, ele consegue encontrar exatamente o caminho certo. E cada tipologia tem que ter a sua descricao, o seu
--  rotulo, o seu nome diferente." E: "Todas que voce nao souber a serie, voce coloca como independente, para constar dentro da arvore."
-- O organograma CONFIRMADO pelo dono do produto em 15/12/2026 (VEZA): LINHA 25 (Belissima) com as series 40, 58, 65, 80; LINHA 30 com 60 e 100;
-- LINHA 32 (Romana) com 60, 80 e 125; LINHA 42 com 100; LINHA 45 (Eurodoor); e INDEPENDENTES (Portao Jumbo, Acople, Revestimento e A DEFINIR).
-- A serie e a altura da folha (a linha e a espessura); onde a altura nao esta no catalogo nem no perfil, a serie leva o NOME DO TIPO (MAXIM-AR, FIXO,
-- ACOPLE...) ou ÚNICA (Eurodoor): nunca vazia. As 7 tipologias de linha ou serie ainda nao decididas ficam em INDEPENDENTES / A DEFINIR (Pivotante
-- Minimalista 2, Strong Line Minimalista 1, Fixo Minimalista 1 e as tres L30 que usam as folhas de 60 e de 100: L30-PG106CV, L-30-PCLB2F, L-30-PCVZ).
-- 1. TABELA NOVA orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo): o organograma mora no FORNECEDOR, nao no motor.
--    O motor se atualiza trocando o arquivo (motor novo, id novo); o organograma sobrevive a cada troca, e o cálculo nao muda: ele continua lendo o
--    texto da coluna `linha` do motor (formulasDaLinha) — esta migracao NAO toca nessa coluna. Unica por (fornecedor, tipologia) e por (fornecedor,
--    rotulo): o rotulo e "DESCRICAO — CODIGO" (35 descricoes se repetem no VEZA: o codigo desempata). O codigo e o cru (codigo-do-motor-nao-se-normaliza).
--    RLS e grants espelhados de orcamentista_fornecedor (medidos em producao em 15/12/2026): so o super admin e o service_role.
-- 2. SEMEIO: o VEZA (263 tipologias do motor "VEZA Aluminio", f0c69f9a) pela regra do organograma acima; a Wolf (170 do motor "Wolf PVC", 259035a9) pelo
--    texto da linha do arquivo (EUROPA 42 e 60, DESIGN ÚNICA) — a Wolf NAO foi decidida pelo dono do produto: e a leitura do arquivo, a ajustar.
-- 3. O ARRASTO DO CATALOGO (orcamentista_arrasto_passos) ganha UM passo no tipo fornecedor, antes do fornecedor: as linhas do organograma saem com ele
--    (logadas como as demais). Os outros cinco tipos nao mudam. O corpo de producao e conferido pelo md5 (6a7f7376...) e o novo e o mesmo com esse passo.
-- 4. Os comentarios das colunas pasta_linha e serie do motor (20261216000100) passam a dizer que sao a LEITURA DO TEXTO DO ARQUIVO, nao o organograma.
-- CATALOGO GLOBAL: CREATE TABLE, INSERT, CREATE OR REPLACE de uma funcao. Sem DELETE, sem DROP, sem dado de conta.
-- GUARDA: a tabela ausente; o md5 e as contagens de passos do arrasto; os dois fornecedores e motores medidos; 263 e 170 tipologias com descricao.
-- VERIFICA: a serie de cada linha (VEZA e Wolf), nenhuma tipologia do VEZA v1 fora do organograma, os 38 passos do fornecedor e os outros iguais,
-- RLS, 4 politicas e ACL iguais as do fornecedor.

BEGIN;

DO $guarda$
DECLARE
  v_md5 text;
  v_n integer;
BEGIN
  IF to_regclass('public.orcamentista_fornecedor_tipologia') IS NOT NULL THEN
    RAISE EXCEPTION 'organograma guarda: orcamentista_fornecedor_tipologia ja existe no banco % (a migracao ja foi aplicada?). Nada foi alterado.', current_database();
  END IF;
  IF to_regclass('public.orcamentista_motor_tipologia') IS NULL OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
        AND table_name = 'orcamentista_motor_tipologia' AND column_name IN ('pasta_linha', 'serie') HAVING count(*) = 2) THEN
    RAISE EXCEPTION 'organograma guarda: faltam as colunas pasta_linha e serie de orcamentista_motor_tipologia (20261216000100) no banco %. Nada foi alterado.', current_database();
  END IF;
  IF to_regprocedure('public.is_super_admin()') IS NULL THEN RAISE EXCEPTION 'organograma guarda: public.is_super_admin() nao existe no banco %. Nada foi alterado.', current_database(); END IF;
  IF to_regprocedure('public.orcamentista_arrasto_passos(text)') IS NULL THEN
    RAISE EXCEPTION 'organograma guarda: public.orcamentista_arrasto_passos(text) nao existe no banco % (o projeto errado?). Nada foi alterado.', current_database();
  END IF;
  SELECT md5(replace(prosrc, E'\r', '')) INTO v_md5 FROM pg_proc WHERE oid = 'public.orcamentista_arrasto_passos(text)'::regprocedure;
  IF v_md5 <> '6a7f73765b7d6f459905d569df9daefe' THEN
    RAISE EXCEPTION 'organograma guarda: o corpo de orcamentista_arrasto_passos tem md5 % (esperado 6a7f73765b7d6f459905d569df9daefe, o de producao). Nada foi alterado.', v_md5;
  END IF;
  SELECT string_agg(tp || '=' || jsonb_array_length(public.orcamentista_arrasto_passos(tp)), ', ' ORDER BY tp) INTO v_md5
    FROM unnest(ARRAY['categoria', 'etapa', 'familia', 'fornecedor', 'motor', 'tabela']) tp;
  IF v_md5 <> 'categoria=43, etapa=2, familia=39, fornecedor=37, motor=18, tabela=18' THEN
    RAISE EXCEPTION 'organograma guarda: passos do arrasto por tipo = % (medido categoria=43, etapa=2, familia=39, fornecedor=37, motor=18, tabela=18). Nada foi alterado.', v_md5;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_fornecedor WHERE id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20') OR NOT EXISTS (SELECT 1 FROM public.orcamentista_fornecedor WHERE id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654') THEN
    RAISE EXCEPTION 'organograma guarda: os fornecedores VEZA (f78703a6-cb62-4bfe-b85f-401b3255ef20) e Wolf (44c5c0fe-a0d3-4aab-802d-20a6eff3f654) nao foram achados. Nada foi alterado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_motor WHERE id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' AND arquivado_em IS NULL)
     OR NOT EXISTS (SELECT 1 FROM public.orcamentista_motor WHERE id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND fornecedor_id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654' AND arquivado_em IS NULL) THEN
    RAISE EXCEPTION 'organograma guarda: o motor do VEZA (f0c69f9a-a650-49d7-a430-0401bb72779f) ou o da Wolf (259035a9-2448-4b2a-81fa-5626e5fa985b) nao esta ativo no fornecedor medido. Nada foi alterado.';
  END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia t JOIN public.orcamentista_motor_tipologia_detalhe d ON d.motor_id = t.motor_id AND d.tipologia = t.tipologia
   WHERE t.motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND nullif(btrim(d.descricao), '') IS NOT NULL;
  IF v_n <> 263 THEN RAISE EXCEPTION 'organograma guarda: % tipologias do VEZA com descricao (medido 263 em 15/12/2026). Nada foi alterado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia t JOIN public.orcamentista_motor_tipologia_detalhe d ON d.motor_id = t.motor_id AND d.tipologia = t.tipologia
   WHERE t.motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b' AND nullif(btrim(d.descricao), '') IS NOT NULL;
  IF v_n <> 170 THEN RAISE EXCEPTION 'organograma guarda: % tipologias da Wolf com descricao (medido 170 em 15/12/2026). Nada foi alterado.', v_n; END IF;
END
$guarda$;

CREATE TABLE public.orcamentista_fornecedor_tipologia (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  fornecedor_id uuid NOT NULL REFERENCES public.orcamentista_fornecedor (id) ON DELETE RESTRICT,
  linha text NOT NULL,
  serie text NOT NULL,
  tipologia text NOT NULL,
  rotulo text NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orcamentista_fornecedor_tipologia_forma CHECK (
    linha = btrim(linha) AND char_length(linha) BETWEEN 1 AND 80
    AND serie = btrim(serie) AND char_length(serie) BETWEEN 1 AND 80
    AND tipologia = btrim(tipologia) AND char_length(tipologia) BETWEEN 1 AND 200
    AND rotulo = btrim(rotulo) AND char_length(rotulo) BETWEEN 1 AND 400),
  CONSTRAINT orcamentista_fornecedor_tipologia_codigo_unico UNIQUE (fornecedor_id, tipologia),
  CONSTRAINT orcamentista_fornecedor_tipologia_rotulo_unico UNIQUE (fornecedor_id, rotulo)
);
CREATE INDEX orcamentista_fornecedor_tipologia_caminho_idx ON public.orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie);
COMMENT ON TABLE public.orcamentista_fornecedor_tipologia IS
  'O organograma do fornecedor (dono do produto, 15/12/2026): fornecedor > linha > serie > tipologia, sempre os quatro. A serie e a altura da folha; sem altura, o nome do tipo ou ÚNICA; sem decisao, INDEPENDENTES / A DEFINIR. O rotulo e DESCRICAO — CODIGO, unico por fornecedor. Vive no fornecedor: sobrevive a troca do arquivo do motor.';
ALTER TABLE public.orcamentista_fornecedor_tipologia ENABLE ROW LEVEL SECURITY;
CREATE POLICY orcamentista_fornecedor_tipologia_select_super_admin ON public.orcamentista_fornecedor_tipologia FOR SELECT USING (public.is_super_admin());
CREATE POLICY orcamentista_fornecedor_tipologia_insert_super_admin ON public.orcamentista_fornecedor_tipologia FOR INSERT WITH CHECK (public.is_super_admin());
CREATE POLICY orcamentista_fornecedor_tipologia_update_super_admin ON public.orcamentista_fornecedor_tipologia FOR UPDATE USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY orcamentista_fornecedor_tipologia_delete_super_admin ON public.orcamentista_fornecedor_tipologia FOR DELETE USING (public.is_super_admin());
-- o privilegio padrao de producao da a anon e authenticated arwdDxtm a toda tabela nova; a do fornecedor so tem postgres e service_role: espelha
REVOKE ALL ON TABLE public.orcamentista_fornecedor_tipologia FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.orcamentista_fornecedor_tipologia TO service_role;

COMMENT ON COLUMN public.orcamentista_motor_tipologia.pasta_linha IS
  'A pasta da linha LIDA DO TEXTO do arquivo do motor (a coluna linha sem o fornecedor e sem o numero). NAO e o organograma: o organograma do catalogo e orcamentista_fornecedor_tipologia. GERADA de linha.';
COMMENT ON COLUMN public.orcamentista_motor_tipologia.serie IS
  'O numero no fim do texto da linha do arquivo do motor. NAO e a serie do organograma: essa e orcamentista_fornecedor_tipologia.serie. GERADA de linha.';

CREATE OR REPLACE FUNCTION public.orcamentista_arrasto_passos(p_tipo text) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_conteudo text[] := ARRAY['orcamentista_motor_baguete', 'orcamentista_motor_formula', 'orcamentista_motor_formula_familia', 'orcamentista_motor_insumo',
                             'orcamentista_motor_otimizacao', 'orcamentista_motor_perfil', 'orcamentista_motor_regra', 'orcamentista_motor_tipologia',
                             'orcamentista_motor_tipologia_detalhe', 'orcamentista_motor_tipologia_tempo', 'orcamentista_motor_validacao',
                             'orcamentista_motor_variavel', 'orcamentista_motor_vidro'];
  v_generico text := 'coalesce(to_jsonb(x) ->> ''codigo'', to_jsonb(x) ->> ''nome'', to_jsonb(x) ->> ''tipologia'', to_jsonb(x) ->> ''parametro'', to_jsonb(x) ->> ''descricao'', to_jsonb(x) ->> ''id'')';
  v_empresa  text := '(SELECT coalesce(t.name, ''(sem nome)'') FROM public.tenants t WHERE t.id = x.tenant_id)';
  v_item     text;
  v_linha    text := '(SELECT coalesce(t.name, ''(sem nome)'') FROM public.orcamentista_mp_categoria c JOIN public.tenants t ON t.id = c.tenant_id WHERE c.id = x.mp_categoria_id) || '' / '' || coalesce(to_jsonb(x) ->> ''descricao'', to_jsonb(x) ->> ''referencia'', to_jsonb(x) ->> ''produto'', to_jsonb(x) ->> ''id'')';
  v_etapa    text;
  v_p        jsonb := '[]'::jsonb;
  t          text;
BEGIN
  v_item  := v_empresa || ' || '' / levantamento '' || left(x.levantamento_id::text, 8) || '' / item '' || x.ordem';
  v_etapa := v_empresa || ' || '' / '' || (SELECT mp.nome FROM public.orcamentista_materia_prima mp WHERE mp.id = x.materia_prima_id) || '' / etapa '' || x.numero';

  IF p_tipo = 'etapa' THEN
    RETURN jsonb_build_array(
      jsonb_build_object('t', 'orcamentista_familia_etapa', 'acao', 'sai', 'filtro', 'x.etapa_catalogo_id = $1::uuid', 'nome', v_etapa, 'rotulo', 'etapa de conta'),
      jsonb_build_object('t', 'orcamentista_etapa_catalogo', 'acao', 'sai', 'filtro', 'x.id = $1::uuid', 'nome', 'x.nome', 'rotulo', 'etapa do catalogo'));
  END IF;

  IF p_tipo NOT IN ('motor', 'fornecedor', 'familia', 'tabela', 'categoria') THEN
    RAISE EXCEPTION 'tipo de remocao desconhecido: %', p_tipo USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- os DOCUMENTOS DE CLIENTE perdem o vinculo, nunca saem (trava C)
  IF p_tipo = 'familia' THEN
    v_p := v_p || jsonb_build_object('t', 'orcamentista_levantamento_item', 'acao', 'perde_o_vinculo', 'filtro', 'x.familia = $1',
      'anula', 'familia = NULL, motor_id = NULL, motor_familia_exigida = NULL', 'nome', v_item, 'rotulo', 'item de levantamento (documento de cliente)');
  ELSIF p_tipo <> 'tabela' THEN
    v_p := v_p || jsonb_build_object('t', 'orcamentista_levantamento_item', 'acao', 'perde_o_vinculo', 'filtro', 'x.motor_id = ANY ($2)',
      'anula', 'motor_id = NULL, motor_familia_exigida = NULL', 'nome', v_item, 'rotulo', 'item de levantamento (documento de cliente)');
  END IF;
  IF p_tipo IN ('fornecedor', 'familia', 'tabela', 'categoria') THEN
    v_p := v_p || jsonb_build_object('t', 'orcamentista_levantamento_item', 'acao', 'perde_o_vinculo', 'filtro', 'x.tabela_id = ANY ($3)',
      'anula', 'tabela_id = NULL', 'nome', v_item, 'rotulo', 'item de levantamento (documento de cliente)');
  END IF;

  -- as ETAPAS DA CONTA: na familia, saem as da familia; no motor e no fornecedor, as que apontam o motor que sai perdem o motor
  IF p_tipo = 'familia' THEN
    v_p := v_p || jsonb_build_object('t', 'orcamentista_familia_etapa', 'acao', 'sai', 'filtro', 'x.familia = $1', 'nome', v_etapa, 'rotulo', 'etapa de conta');
  ELSIF p_tipo <> 'tabela' THEN
    v_p := v_p || jsonb_build_object('t', 'orcamentista_familia_etapa', 'acao', 'perde_o_vinculo', 'filtro', 'x.motor_id = ANY ($2)',
      'anula', 'motor_id = NULL, motor_familia_exigida = NULL', 'nome', v_etapa, 'rotulo', 'etapa de conta (fica sem motor)');
  END IF;

  -- o CONTEUDO dos motores que saem, e o das tabelas que saem (cada linha e de um dono so: CHECK _um_dono)
  IF p_tipo <> 'tabela' THEN
    FOREACH t IN ARRAY v_conteudo LOOP
      v_p := v_p || jsonb_build_object('t', t, 'acao', 'sai', 'filtro', 'x.motor_id = ANY ($2)', 'nome', v_generico, 'rotulo', 'conteudo do motor');
    END LOOP;
  END IF;
  IF p_tipo IN ('fornecedor', 'familia', 'tabela', 'categoria') THEN
    FOREACH t IN ARRAY v_conteudo LOOP
      v_p := v_p || jsonb_build_object('t', t, 'acao', 'sai', 'filtro', 'x.tabela_id = ANY ($3)', 'nome', v_generico, 'rotulo', 'conteudo de motor da tabela');
    END LOOP;
    v_p := v_p || jsonb_build_object('t', 'orcamentista_importacao', 'acao', 'sai', 'filtro', 'x.motor_id = ANY ($2) OR x.tabela_id = ANY ($3)', 'nome', v_generico, 'rotulo', 'importacao')
               || jsonb_build_object('t', 'orcamentista_tabela_item', 'acao', 'sai', 'filtro', 'x.tabela_id = ANY ($3)', 'nome', v_generico, 'rotulo', 'item de preco')
               || jsonb_build_object('t', 'orcamentista_conta_tabela', 'acao', 'sai', 'filtro', 'x.tabela_id = ANY ($3)', 'nome', v_empresa, 'rotulo', 'tabela escolhida por conta');
  ELSE
    v_p := v_p || jsonb_build_object('t', 'orcamentista_importacao', 'acao', 'sai', 'filtro', 'x.motor_id = ANY ($2)', 'nome', v_generico, 'rotulo', 'importacao');
  END IF;

  -- a TABELA sozinha (01/11/2026) nao leva motor nem ligacao: o motor do catalogo e outra raiz
  IF p_tipo <> 'tabela' THEN
    -- as LIGACOES motor-familia: na familia, todas as da familia (as dos motores que saem vao junto); nos outros, as dos motores que saem
    IF p_tipo = 'familia' THEN
      v_p := v_p || jsonb_build_object('t', 'orcamentista_motor_familia', 'acao', 'sai', 'filtro', 'x.familia = $1 OR x.motor_id = ANY ($2)',
        'nome', '(SELECT m.nome FROM public.orcamentista_motor m WHERE m.id = x.motor_id) || '' / '' || x.familia', 'rotulo', 'ligacao motor-familia');
    ELSE
      v_p := v_p || jsonb_build_object('t', 'orcamentista_motor_familia', 'acao', 'sai', 'filtro', 'x.motor_id = ANY ($2)',
        'nome', '(SELECT m.nome FROM public.orcamentista_motor m WHERE m.id = x.motor_id) || '' / '' || x.familia', 'rotulo', 'ligacao motor-familia');
    END IF;
    v_p := v_p || jsonb_build_object('t', 'orcamentista_motor', 'acao', 'sai', 'filtro', 'x.id = ANY ($2)', 'nome', 'x.nome', 'rotulo', 'motor');
  END IF;
  IF p_tipo IN ('fornecedor', 'familia', 'tabela', 'categoria') THEN
    v_p := v_p || jsonb_build_object('t', 'orcamentista_tabela', 'acao', 'sai', 'filtro', 'x.id = ANY ($3)',
      'nome', '(SELECT f.nome FROM public.orcamentista_fornecedor f WHERE f.id = x.fornecedor_id) || '' / '' || x.arquivo_nome || '' ('' || left(x.id::text, 8) || '')''', 'rotulo', 'tabela de fornecedor');
  END IF;
  IF p_tipo = 'familia' THEN
    v_p := v_p
      || jsonb_build_object('t', 'orcamentista_tabela', 'acao', 'perde_o_vinculo', 'filtro', 'x.familia = $1 AND NOT (x.id = ANY ($3))', 'anula', 'familia = NULL',
           'nome', '(SELECT f.nome FROM public.orcamentista_fornecedor f WHERE f.id = x.fornecedor_id) || '' / '' || x.arquivo_nome || '' ('' || left(x.id::text, 8) || '')''', 'rotulo', 'tabela de outra categoria (perde a familia)')
      || jsonb_build_object('t', 'orcamentista_materia_prima', 'acao', 'perde_o_vinculo', 'filtro', 'x.familia = $1', 'anula', 'familia = NULL',
           'nome', v_empresa || ' || '' / '' || x.nome', 'rotulo', 'materia-prima de conta (fica, sem tipo)')
      || jsonb_build_object('t', 'orcamentista_familia_ramificacao', 'acao', 'sai', 'filtro', 'x.familia = $1', 'nome', 'x.categoria_chave', 'rotulo', 'ramificacao da familia')
      || jsonb_build_object('t', 'orcamentista_familia_catalogo', 'acao', 'sai', 'filtro', 'x.chave = $1', 'nome', 'x.rotulo', 'rotulo', 'familia');
  END IF;
  IF p_tipo = 'fornecedor' THEN
    v_p := v_p
      || jsonb_build_object('t', 'orcamentista_mp_categoria_fornecedor', 'acao', 'sai', 'filtro', 'x.fornecedor_id = $1::uuid',
           'nome', v_empresa || ' || '' / '' || (SELECT c.categoria_chave FROM public.orcamentista_mp_categoria c WHERE c.id = x.mp_categoria_id)', 'rotulo', 'fornecedor escolhido por conta')
      || jsonb_build_object('t', 'orcamentista_fornecedor_tipologia', 'acao', 'sai', 'filtro', 'x.fornecedor_id = $1::uuid', 'nome', 'x.rotulo', 'rotulo', 'tipologia do organograma do fornecedor')
      || jsonb_build_object('t', 'orcamentista_fornecedor', 'acao', 'sai', 'filtro', 'x.id = $1::uuid', 'nome', 'x.nome', 'rotulo', 'fornecedor');
  END IF;
  -- a CATEGORIA (02/11/2026, a sexta raiz): leva os motores e as tabelas dela (acima), e a BASE DE CONHECIMENTO das contas que a usam -
  -- configuracao de conta, nao documento de cliente (decisao 2 do dono do produto): sai, nomeando a empresa em cada linha
  IF p_tipo = 'categoria' THEN
    v_p := v_p
      || jsonb_build_object('t', 'orcamentista_mp_categoria_fornecedor', 'acao', 'sai',
           'filtro', 'x.mp_categoria_id IN (SELECT c.id FROM public.orcamentista_mp_categoria c WHERE c.categoria_chave = $1)',
           'nome', v_empresa || ' || '' / '' || (SELECT f.nome FROM public.orcamentista_fornecedor f WHERE f.id = x.fornecedor_id)', 'rotulo', 'fornecedor escolhido por conta')
      || jsonb_build_object('t', 'orcamentista_mp_vidro', 'acao', 'sai', 'filtro', 'x.mp_categoria_id IN (SELECT c.id FROM public.orcamentista_mp_categoria c WHERE c.categoria_chave = $1)', 'nome', v_linha, 'rotulo', 'vidro da conta')
      || jsonb_build_object('t', 'orcamentista_mp_ferragem', 'acao', 'sai', 'filtro', 'x.mp_categoria_id IN (SELECT c.id FROM public.orcamentista_mp_categoria c WHERE c.categoria_chave = $1)', 'nome', v_linha, 'rotulo', 'ferragem da conta')
      || jsonb_build_object('t', 'orcamentista_mp_instalacao', 'acao', 'sai', 'filtro', 'x.mp_categoria_id IN (SELECT c.id FROM public.orcamentista_mp_categoria c WHERE c.categoria_chave = $1)', 'nome', v_linha, 'rotulo', 'instalacao da conta')
      || jsonb_build_object('t', 'orcamentista_mp_categoria', 'acao', 'sai', 'filtro', 'x.categoria_chave = $1',
           'nome', v_empresa || ' || '' / '' || (SELECT mp.nome FROM public.orcamentista_materia_prima mp WHERE mp.id = x.materia_prima_id)', 'rotulo', 'categoria da familia de conta, com os dados')
      || jsonb_build_object('t', 'orcamentista_categoria_campo', 'acao', 'sai', 'filtro', 'x.categoria_chave = $1', 'nome', 'x.chave', 'rotulo', 'campo da categoria')
      || jsonb_build_object('t', 'orcamentista_familia_ramificacao', 'acao', 'sai', 'filtro', 'x.categoria_chave = $1', 'nome', 'x.familia', 'rotulo', 'ramificacao da familia')
      || jsonb_build_object('t', 'orcamentista_categoria_catalogo', 'acao', 'sai', 'filtro', 'x.chave = $1', 'nome', 'x.rotulo', 'rotulo', 'categoria');
  END IF;
  RETURN v_p;
END
$fn$;

DO $carga$
BEGIN
  INSERT INTO public.orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo)
  WITH t AS (
      SELECT t.tipologia, t.pasta_linha AS p, t.serie AS s, d.descricao
        FROM public.orcamentista_motor_tipologia t
        JOIN public.orcamentista_motor_tipologia_detalhe d ON d.motor_id = t.motor_id AND d.tipologia = t.tipologia
       WHERE t.motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f')
    SELECT 'f78703a6-cb62-4bfe-b85f-401b3255ef20'::uuid, c.linha, c.serie, t.tipologia, t.descricao || ' — ' || t.tipologia
      FROM t CROSS JOIN LATERAL (SELECT
        CASE
          WHEN t.p = 'BELÍSSIMA' OR (t.p = 'LINHA' AND t.s = '25') THEN 'LINHA 25 (BELÍSSIMA)'
          WHEN t.p = 'LINHA' AND t.s = '30' THEN CASE WHEN t.tipologia IN ('L30-PG106CV', 'L-30-PCLB2F', 'L-30-PCVZ') THEN 'INDEPENDENTES' ELSE 'LINHA 30' END
          WHEN t.p = 'LINHA' AND t.s = '42' THEN 'LINHA 42'
          WHEN t.p = 'ROMANA' THEN 'LINHA 32 (ROMANA)'
          WHEN t.p = 'LINHA 45 EURO DOOR' THEN 'LINHA 45 (EURODOOR)'
          WHEN t.p = 'MAXIM-AR' THEN CASE WHEN t.tipologia LIKE 'BELMAX-%' THEN 'LINHA 25 (BELÍSSIMA)' WHEN t.tipologia LIKE 'MAXL-30-%' THEN 'LINHA 30'
                                          WHEN t.tipologia LIKE 'ROMAX-%' THEN 'LINHA 32 (ROMANA)' END
          WHEN t.p = 'FIXO' THEN CASE t.tipologia
                 WHEN 'FIXO L-25 (25-001)' THEN 'LINHA 25 (BELÍSSIMA)'
                 WHEN 'FIXO L-30 (30-003) A' THEN 'LINHA 30' WHEN 'FIXO L-30 (30-052) A' THEN 'LINHA 30' WHEN 'FIXO L-30 (30-082) A' THEN 'LINHA 30'
                 WHEN 'FIXO L-30(30-026/VZ)' THEN 'LINHA 30' WHEN 'FIXO L-30(30-052/VZ)' THEN 'LINHA 30'
                 WHEN 'FIXO L-42 (42-032) A' THEN 'LINHA 42'
                 WHEN 'FIXO ROMANA (LG-083)' THEN 'LINHA 32 (ROMANA)'
                 WHEN 'FIXO MINIMALISTA' THEN 'INDEPENDENTES' END
          ELSE 'INDEPENDENTES' END AS linha,
        CASE
          WHEN t.p = 'BELÍSSIMA' THEN t.s
          WHEN t.p = 'LINHA' AND t.s = '25' THEN '58'
          WHEN t.p = 'LINHA' AND t.s = '30' THEN CASE
                 WHEN t.tipologia IN ('L30-PG106CV', 'L-30-PCLB2F', 'L-30-PCVZ') THEN 'A DEFINIR'
                 WHEN t.tipologia IN ('L30-PORTINHOLA 01 F', 'L30-PORTINHOLA 01 FF', 'L30-PORTINHOLA 02 F', 'L30-PORTINHOLA 02 FF', 'L30-PORTINHOLA 02 PV',
                                      'L30-PORTINHOLA 02LBF', 'L30-PORTINHOLA  PV', 'L30-PORTINHOLA 01LBF') THEN '60'
                 ELSE '100' END
          WHEN t.p = 'LINHA' AND t.s = '42' THEN '100'
          WHEN t.p = 'ROMANA' THEN t.s
          WHEN t.p = 'LINHA 45 EURO DOOR' THEN 'ÚNICA'
          WHEN t.p = 'MAXIM-AR' THEN 'MAXIM-AR'
          WHEN t.p = 'FIXO' THEN CASE t.tipologia WHEN 'FIXO L-30 (30-082) A' THEN '100' WHEN 'FIXO L-30(30-026/VZ)' THEN '60'
                                                  WHEN 'FIXO L-42 (42-032) A' THEN '100' WHEN 'FIXO MINIMALISTA' THEN 'A DEFINIR' ELSE 'FIXO' END
          WHEN t.p LIKE 'PORTÃO%' THEN 'PORTÃO JUMBO'
          WHEN t.p = 'ACOPLE' THEN 'ACOPLE'
          WHEN t.p = 'REVESTIMENTO' THEN 'REVESTIMENTO'
          ELSE 'A DEFINIR' END AS serie) c;
  INSERT INTO public.orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo)
  SELECT '44c5c0fe-a0d3-4aab-802d-20a6eff3f654'::uuid, t.pasta_linha, coalesce(t.serie, 'ÚNICA'), t.tipologia, d.descricao || ' — ' || t.tipologia
      FROM public.orcamentista_motor_tipologia t
      JOIN public.orcamentista_motor_tipologia_detalhe d ON d.motor_id = t.motor_id AND d.tipologia = t.tipologia
     WHERE t.motor_id = '259035a9-2448-4b2a-81fa-5626e5fa985b';
END
$carga$;

DO $verifica$
DECLARE
  v_atual text;
  v_n integer;
BEGIN
  SELECT string_agg(linha || '/' || serie || '=' || n, ', ' ORDER BY linha, serie) INTO v_atual
    FROM (SELECT linha, serie, count(*) n FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' GROUP BY 1, 2) s;
  IF v_atual IS DISTINCT FROM 'INDEPENDENTES/A DEFINIR=7, INDEPENDENTES/ACOPLE=6, INDEPENDENTES/PORTÃO JUMBO=5, INDEPENDENTES/REVESTIMENTO=4, LINHA 25 (BELÍSSIMA)/40=17, LINHA 25 (BELÍSSIMA)/58=10, LINHA 25 (BELÍSSIMA)/65=30, LINHA 25 (BELÍSSIMA)/80=2, LINHA 25 (BELÍSSIMA)/FIXO=1, LINHA 25 (BELÍSSIMA)/MAXIM-AR=4, LINHA 30/100=23, LINHA 30/60=9, LINHA 30/FIXO=3, LINHA 30/MAXIM-AR=5, LINHA 32 (ROMANA)/125=1, LINHA 32 (ROMANA)/60=20, LINHA 32 (ROMANA)/80=6, LINHA 32 (ROMANA)/FIXO=1, LINHA 32 (ROMANA)/MAXIM-AR=1, LINHA 42/100=9, LINHA 45 (EURODOOR)/ÚNICA=99' THEN RAISE EXCEPTION 'organograma verifica: VEZA = % (esperado o organograma confirmado)', v_atual; END IF;
  SELECT string_agg(linha || '/' || serie || '=' || n, ', ' ORDER BY linha, serie) INTO v_atual
    FROM (SELECT linha, serie, count(*) n FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654' GROUP BY 1, 2) s;
  IF v_atual IS DISTINCT FROM 'DESIGN/ÚNICA=1, EUROPA/42=111, EUROPA/60=58' THEN RAISE EXCEPTION 'organograma verifica: Wolf = %', v_atual; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia t WHERE t.motor_id = '822cd509-532a-4a6d-b250-1f34b05102c2'
     AND NOT EXISTS (SELECT 1 FROM public.orcamentista_fornecedor_tipologia o WHERE o.fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' AND o.tipologia = t.tipologia);
  IF v_n <> 0 THEN RAISE EXCEPTION 'organograma verifica: % tipologias do VEZA v1 fora do organograma', v_n; END IF;
  SELECT string_agg(tp || '=' || jsonb_array_length(public.orcamentista_arrasto_passos(tp)), ', ' ORDER BY tp) INTO v_atual
    FROM unnest(ARRAY['categoria', 'etapa', 'familia', 'fornecedor', 'motor', 'tabela']) tp;
  IF v_atual <> 'categoria=43, etapa=2, familia=39, fornecedor=38, motor=18, tabela=18' THEN RAISE EXCEPTION 'organograma verifica: passos do arrasto = %', v_atual; END IF;
  SELECT count(*) INTO v_n FROM jsonb_array_elements(public.orcamentista_arrasto_passos('fornecedor')) x WHERE x ->> 't' = 'orcamentista_fornecedor_tipologia';
  IF v_n <> 1 THEN RAISE EXCEPTION 'organograma verifica: % passos da tabela nova no tipo fornecedor (esperado 1)', v_n; END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.orcamentista_fornecedor_tipologia'::regclass) THEN RAISE EXCEPTION 'organograma verifica: RLS desligada'; END IF;
  SELECT count(*) INTO v_n FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orcamentista_fornecedor_tipologia';
  IF v_n <> 4 THEN RAISE EXCEPTION 'organograma verifica: % politicas (esperado 4)', v_n; END IF;
  IF (SELECT relacl::text FROM pg_class WHERE oid = 'public.orcamentista_fornecedor_tipologia'::regclass)
     IS DISTINCT FROM (SELECT relacl::text FROM pg_class WHERE oid = 'public.orcamentista_fornecedor'::regclass) THEN
    RAISE EXCEPTION 'organograma verifica: a ACL da tabela nova nao e a de orcamentista_fornecedor';
  END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_fornecedor_tipologia;
  IF v_n <> 433 THEN RAISE EXCEPTION 'organograma verifica: % linhas no organograma (esperado 263 + 170)', v_n; END IF;
  RAISE NOTICE 'organograma: VEZA 263 em 21 series, Wolf 170 em 3; arrasto do fornecedor com 38 passos';
END
$verifica$;

COMMIT;
