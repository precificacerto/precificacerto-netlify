-- 0134 (PO 04/12/2026) — porta interna: padrões, e a correção do caso Cassiano (levantamento 40 -> 39).
--
-- ESTA MIGRAÇÃO GRAVA DADO DE CONTA (a De Paula, tenant 20e08592...):
--   1. a instrução da etapa 1 das famílias PORTA_INTERNA_MJ e PORTA_INTERNA_NV (2 linhas de orcamentista_familia_etapa): os padrões do PO;
--   2. o PADRÃO da variável LM (largura do marco) = 185 nas tipologias PI-GIRO e PI-CORRER dos 2 motores de porta interna (4 linhas de orcamentista_motor_variavel; hoje NULL):
--      "marco padrão, sem adicional" = até 185 mm (a regra do adicional é LM > 185). INFERÊNCIA DO ASSISTENTE (o número do padrão não veio no pedido): o PO confere;
--   3. o levantamento 40 (EM_MONTAGEM, 2 itens vazios) -> os 2 itens passam ao levantamento 39 (ordens 14 e 15) como PORTA_INTERNA_MJ, PI-GIRO, 800 x 2100, giro,
--      item 14 = 4 un. BRANCO, item 15 = 2 un. PRETO, obs "medida padrão (confirmar na medição)"; o levantamento 40 NÃO é apagado: fica sem itens e com o nome
--      marcado CANCELADO. O ESTADO "CANCELADO" não existe (a CHECK orcamentista_levantamento_estado_valido só aceita EM_MONTAGEM e COMPLETO) e criá-lo é ALTER ... DROP
--      de constraint, que exige a linha AUTORIZADO-PO escrita pelo dono do produto: por isso a marca vai no nome, e o estado fica como está. O 39-PVC não muda.
-- Sem DROP, sem DELETE, sem TRUNCATE. Cada linha tocada vai ao superadmin_alteracao_log com o antes e o depois.
-- GUARDA (aborta sem gravar): os 2 levantamentos existem com o estado e o conteúdo medidos; as 2 etapas e os 4 padrões estão como medidos; nenhum item usa os motores de porta interna.
-- VERIFICA: o 39 tem 15 itens (13 de PVC intactos + 2 de porta), o 40 tem 0 itens e o nome marcado, as instruções e os 4 padrões gravados.

BEGIN;

DO $guarda$
DECLARE n int; v_por uuid;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE LIMIT 1;
  IF v_por IS NULL THEN RAISE EXCEPTION '0134 guarda: nao ha super admin para assinar o log. Nada foi gravado.'; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento
   WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'
     AND ((id = '1116b781-8533-4133-8f28-20863504ca46' AND numero = 40 AND estado = 'EM_MONTAGEM')
       OR (id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95' AND numero = 39 AND estado = 'COMPLETO'));
  IF n <> 2 THEN RAISE EXCEPTION '0134 guarda: esperava os levantamentos 39 (COMPLETO) e 40 (EM_MONTAGEM) da De Paula; achei %. Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = '1116b781-8533-4133-8f28-20863504ca46';
  IF n <> 2 THEN RAISE EXCEPTION '0134 guarda: o levantamento 40 devia ter 2 itens; tem %. Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = '1116b781-8533-4133-8f28-20863504ca46'
     AND tipologia IS NULL AND largura_mm IS NULL AND altura_mm IS NULL AND familia IS NULL AND motor_id IS NULL
     AND ((ordem = 1 AND quantidade = 4 AND cor_perfil = 'BRANCO') OR (ordem = 2 AND quantidade = 2 AND cor_perfil IS NULL));
  IF n <> 2 THEN RAISE EXCEPTION '0134 guarda: os 2 itens do levantamento 40 nao sao os medidos (4 BRANCO e 2 sem cor, vazios); achei % iguais. Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95';
  IF n <> 13 THEN RAISE EXCEPTION '0134 guarda: o levantamento 39 devia ter 13 itens; tem %. Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_familia_etapa
   WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND numero = 1
     AND ((familia = 'PORTA_INTERNA_MJ' AND left(instrucao, 26) = 'Portas internas MJ (REVEND') OR (familia = 'PORTA_INTERNA_NV' AND left(instrucao, 26) = 'Portas internas NV (REVEND'));
  IF n <> 2 THEN RAISE EXCEPTION '0134 guarda: esperava as etapas 1 de MJ e NV com a instrucao do 0112; achei %. Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_motor_variavel
   WHERE motor_id IN ('345f7782-ede9-44dd-bdd5-073a2c089db7', '1696b7ae-8186-42d6-9c90-ad120b940889') AND variavel = 'LM' AND tipologia IN ('PI-GIRO', 'PI-CORRER') AND padrao IS NULL;
  IF n <> 4 THEN RAISE EXCEPTION '0134 guarda: esperava 4 variaveis LM (GIRO e CORRER, 2 motores) sem padrao; achei %. Nada foi gravado.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE motor_id IN ('345f7782-ede9-44dd-bdd5-073a2c089db7', '1696b7ae-8186-42d6-9c90-ad120b940889');
  IF n <> 0 THEN RAISE EXCEPTION '0134 guarda: % item(ns) ja usam os motores de porta interna; mudar o padrao agora mudaria o que eles leram. Nada foi gravado.', n; END IF;
END
$guarda$;

DO $carga$
DECLARE
  v_por uuid;
  v_t   constant uuid := '20e08592-f957-4e72-b7eb-251387e34eb9';
  v_mj  constant text := 'Portas internas MJ (REVENDA: a porta vem pronta do fornecedor, sem fabricação). PADRÕES, gravados sem perguntar: tipo = porta de ABRIR (giro), salvo se o vendedor disser "de correr"; fornecedor = MJ, salvo se disser NV; medida = 800 mm de largura por 2100 mm de altura, marco padrão (até 185 mm), sem adicional, com a obs "medida padrão (confirmar na medição)". Para porta interna NÃO pergunte tipo, fornecedor, marco nem medida: grave os padrões e precifique direto. Só o que o vendedor DISSER muda o padrão: porta de correr, NV, medida maior, marco acima de 185 mm ou altura acima de 2150 mm (+R$ 80,00 na MJ), bicolor, cilindro, negativo em 1 ou 2 lados, pintura laca, bandeira, cilindro, marco livre, alçapão, portinhola. COR: Pet Branco = BRANCO; preta ou laca preta = PRETO; freijó = FREIJÓ — "portas internas" dito uma vez vale para todas as portas da mensagem; nunca peça a cor do perfil. A guarnição já está no preço (kit de guarnição nos dois lados): nunca pergunte guarnição. "complemento N", "adicional ao N" ou "no levantamento N" com o mesmo cliente: os itens entram no levantamento N. Nunca misture porta interna MJ com NV nem com esquadria de outra família: um orçamento por família.';
  v_nv  constant text := 'Portas internas NV (REVENDA: a porta vem pronta do fornecedor, sem fabricação). Use esta família SÓ quando o vendedor disser NV; sem dizer, é a MJ. PADRÕES, gravados sem perguntar: tipo = porta de ABRIR (giro), salvo se o vendedor disser "de correr"; medida = 800 mm de largura por 2100 mm de altura, marco padrão (até 185 mm), com a obs "medida padrão (confirmar na medição)". Para porta interna NÃO pergunte tipo, marco nem medida: grave os padrões e precifique direto. Só o que o vendedor DISSER muda o padrão: porta de correr, medida maior, marco livre, alçapão. COR: Pet Branco = BRANCO; preta ou laca preta = PRETO; amadeirada = AMADEIRADO — "portas internas" dito uma vez vale para todas as portas da mensagem; nunca peça a cor do perfil. A guarnição já está no preço (kit de guarnição nos dois lados): nunca pergunte guarnição. "complemento N", "adicional ao N" ou "no levantamento N" com o mesmo cliente: os itens entram no levantamento N. Nunca misture porta interna MJ com NV nem com esquadria de outra família: um orçamento por família.';
  r     record;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;

  -- 1. as instrucoes da etapa 1 (com antes e depois no log)
  FOR r IN SELECT e.id, e.familia, e.instrucao FROM public.orcamentista_familia_etapa e
            WHERE e.tenant_id = v_t AND e.numero = 1 AND e.familia IN ('PORTA_INTERNA_MJ', 'PORTA_INTERNA_NV') ORDER BY e.familia LOOP
    UPDATE public.orcamentista_familia_etapa SET instrucao = CASE r.familia WHEN 'PORTA_INTERNA_MJ' THEN v_mj ELSE v_nv END, atualizado_por = v_por, atualizado_em = now() WHERE id = r.id;
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    VALUES (v_t, 'orcamentista_familia_etapa', r.id::text, jsonb_build_object('instrucao', r.instrucao), jsonb_build_object('instrucao', CASE r.familia WHEN 'PORTA_INTERNA_MJ' THEN v_mj ELSE v_nv END, 'origem', '0134'), v_por);
  END LOOP;

  -- 2. o padrao do marco (LM = 185) nas 4 variaveis
  FOR r IN SELECT m.id, m.motor_id, m.tipologia FROM public.orcamentista_motor_variavel m
            WHERE m.motor_id IN ('345f7782-ede9-44dd-bdd5-073a2c089db7', '1696b7ae-8186-42d6-9c90-ad120b940889') AND m.variavel = 'LM' AND m.tipologia IN ('PI-GIRO', 'PI-CORRER') ORDER BY m.motor_id, m.tipologia LOOP
    UPDATE public.orcamentista_motor_variavel SET padrao = '185' WHERE id = r.id;
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    VALUES (NULL, 'orcamentista_motor_variavel', r.id::text, jsonb_build_object('padrao', NULL, 'motor_id', r.motor_id, 'tipologia', r.tipologia, 'variavel', 'LM'), jsonb_build_object('padrao', '185', 'origem', '0134'), v_por);
  END LOOP;

  -- 3. os 2 itens passam do levantamento 40 ao 39 (ordens 14 e 15), completos
  FOR r IN SELECT i.id, i.ordem, i.quantidade, i.cor_perfil FROM public.orcamentista_levantamento_item i
            WHERE i.levantamento_id = '1116b781-8533-4133-8f28-20863504ca46' ORDER BY i.ordem LOOP
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    SELECT v_t, 'orcamentista_levantamento_item', i.id::text, to_jsonb(i), jsonb_build_object('origem', '0134', 'para_levantamento', 39), v_por
      FROM public.orcamentista_levantamento_item i WHERE i.id = r.id;
    UPDATE public.orcamentista_levantamento_item
       SET levantamento_id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95',
           ordem = 13 + r.ordem,
           tipologia = 'PI-GIRO', largura_mm = 800, altura_mm = 2100,
           cor_perfil = CASE r.ordem WHEN 1 THEN 'BRANCO' ELSE 'PRETO' END,
           familia = 'PORTA_INTERNA_MJ', motor_id = '345f7782-ede9-44dd-bdd5-073a2c089db7', motor_familia_exigida = 'PORTA_INTERNA_MJ',
           escolhas = '{"LM": 185, "BIC": 0, "CIL": 0, "NEG": 0, "PIN": 0, "BAN": 0}'::jsonb,
           obs = 'medida padrão (confirmar na medição)', atualizado_em = now()
     WHERE id = r.id;
  END LOOP;
  UPDATE public.orcamentista_levantamento SET atualizado_em = now() WHERE id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95';

  -- 4. o levantamento 40 fica, sem itens, com o nome marcado
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  SELECT v_t, 'orcamentista_levantamento', l.id::text, jsonb_build_object('nome', l.nome, 'nome_normalizado', l.nome_normalizado, 'estado', l.estado),
         jsonb_build_object('nome', 'CANCELADO - ' || l.nome, 'origem', '0134', 'itens_movidos_para', 39), v_por
    FROM public.orcamentista_levantamento l WHERE l.id = '1116b781-8533-4133-8f28-20863504ca46';
  UPDATE public.orcamentista_levantamento SET nome = 'CANCELADO - ' || nome, nome_normalizado = 'cancelado - ' || nome_normalizado, atualizado_em = now()
   WHERE id = '1116b781-8533-4133-8f28-20863504ca46';
END
$carga$;

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95';
  IF n <> 15 THEN RAISE EXCEPTION '0134 verifica: o 39 devia ter 15 itens; tem %.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95' AND familia = 'PVC';
  IF n <> 13 THEN RAISE EXCEPTION '0134 verifica: os 13 itens de PVC do 39 devem ficar; achei %.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95' AND familia = 'PORTA_INTERNA_MJ' AND tipologia = 'PI-GIRO' AND largura_mm = 800 AND altura_mm = 2100
     AND ((ordem = 14 AND quantidade = 4 AND cor_perfil = 'BRANCO') OR (ordem = 15 AND quantidade = 2 AND cor_perfil = 'PRETO'));
  IF n <> 2 THEN RAISE EXCEPTION '0134 verifica: os 2 itens de porta nao ficaram como pedido (%).', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento_item WHERE levantamento_id = '1116b781-8533-4133-8f28-20863504ca46';
  IF n <> 0 THEN RAISE EXCEPTION '0134 verifica: o levantamento 40 devia ficar sem itens; tem %.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_levantamento WHERE id = '1116b781-8533-4133-8f28-20863504ca46' AND nome LIKE 'CANCELADO - %' AND numero = 40;
  IF n <> 1 THEN RAISE EXCEPTION '0134 verifica: o levantamento 40 devia existir com o nome marcado.'; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_familia_etapa WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND numero = 1 AND familia IN ('PORTA_INTERNA_MJ', 'PORTA_INTERNA_NV') AND instrucao LIKE '%PADRÕES, gravados sem perguntar%';
  IF n <> 2 THEN RAISE EXCEPTION '0134 verifica: as 2 instrucoes nao ficaram gravadas (%).', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_motor_variavel WHERE motor_id IN ('345f7782-ede9-44dd-bdd5-073a2c089db7', '1696b7ae-8186-42d6-9c90-ad120b940889') AND variavel = 'LM' AND tipologia IN ('PI-GIRO', 'PI-CORRER') AND padrao = '185';
  IF n <> 4 THEN RAISE EXCEPTION '0134 verifica: os 4 padroes de LM nao ficaram gravados (%).', n; END IF;
END
$verifica$;

COMMIT;
