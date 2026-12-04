-- 0134 (PO, 04/12/2026) — a instrução da etapa 1 das portas internas MJ e NV da De Paula leva os PADRÕES (giro, 800 x 2100, sem adicional, sem perguntar
-- tipo/fornecedor/marco/medida, cor da porta, "portas internas" vale para a mensagem toda, guarnição nunca perguntada).
--
-- ESTA MIGRAÇÃO GRAVA DADO DE CONTA (a De Paula, tenant 20e08592...): 2 linhas de orcamentista_familia_etapa (instrucao da etapa 1 de PORTA_INTERNA_MJ e de PORTA_INTERNA_NV).
-- É PROVISÓRIO: o pedido 0135 (catálogo de agentes) sobe estes textos para o catálogo do super admin e a empresa passa a lê-los de lá.
-- Sem DROP, sem DELETE. Antes e depois no superadmin_alteracao_log. A GUARDA aborta se a instrução gravada não for a do 0112 (a empresa a mudou: não se sobrescreve).
-- VERIFICA: as 2 linhas com o texto novo, até 4000 caracteres, e as etapas 2 intactas.

BEGIN;

DO $guarda$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_familia_etapa
   WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'
     AND ((id = '5d2d1e38-b385-4c82-a75a-78153d669d8e' AND numero = 1 AND familia = 'PORTA_INTERNA_MJ' AND instrucao LIKE 'Portas internas MJ (REVENDA%')
       OR (id = '9cd2ab3d-8aa1-460d-8649-db60d8142432' AND numero = 1 AND familia = 'PORTA_INTERNA_NV' AND instrucao LIKE 'Portas internas NV (REVENDA%'));
  IF n <> 2 THEN RAISE EXCEPTION '0134 guarda: esperava as 2 etapas 1 (MJ e NV) da De Paula com a instrucao do 0112; achei %. Nada foi gravado.', n; END IF;
END
$guarda$;

DO $carga$
DECLARE v_por uuid; r record; v_novo text;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE LIMIT 1;
  FOR r IN SELECT id, familia, instrucao FROM public.orcamentista_familia_etapa WHERE id IN ('5d2d1e38-b385-4c82-a75a-78153d669d8e', '9cd2ab3d-8aa1-460d-8649-db60d8142432') LOOP
    v_novo := CASE r.familia
      WHEN 'PORTA_INTERNA_MJ' THEN 'Portas internas MJ (REVENDA: a porta vem pronta do fornecedor, sem fabricação). O levantamento é um apanhado para já precificar: grave os PADRÕES e NÃO pergunte nada que eles respondem. PADRÕES: (1) tipo = porta de ABRIR (giro), sempre; só é de correr quando o vendedor disser "de correr". (2) medida padrão = até 800 mm de largura × 2100 mm de altura, com marco padrão (até 185 mm), sem adicional: quando o vendedor não disser a medida, grave largura 800 e altura 2100 e escreva na obs do item "medida padrão (confirmar na medição)". (3) Fornecedor: MJ, a menos que o vendedor diga NV. NÃO PERGUNTE tipo, fornecedor, marco nem medida: grave os padrões e já precifique. Só pergunte o que for ambíguo e ficar fora desses padrões. FORA DO PADRÃO só quando o vendedor informar: largura do marco acima de 185 mm ou altura acima de 2150 mm (adicional de R$ 80,00), correr, bicolor, negativo em 1 ou 2 lados, pintura laca, bandeira, cilindro. COR: BRANCO, PRETO ou FREIJÓ (Pet Branco = BRANCO; preta ou laca preta = PRETO; freijó = FREIJÓ). Nunca peça "cor do perfil": é a cor da porta, e PRETO LISO e PRETO TEXTURADO são cores do PVC, não da porta. "Portas internas" dito uma vez vale para todas as portas da mesma mensagem. A guarnição já está no preço (kit de guarnição nos dois lados): nunca pergunte guarnição. Nunca misture porta interna MJ com NV nem com esquadria de outra família: um orçamento por família.'
      ELSE 'Portas internas NV (REVENDA: a porta vem pronta do fornecedor, sem fabricação). O levantamento é um apanhado para já precificar: grave os PADRÕES e NÃO pergunte nada que eles respondem. PADRÕES: (1) tipo = porta de ABRIR (giro), sempre; só é de correr quando o vendedor disser "de correr". (2) medida padrão = até 800 mm de largura × 2100 mm de altura, com marco padrão, sem adicional: quando o vendedor não disser a medida, grave largura 800 e altura 2100 e escreva na obs do item "medida padrão (confirmar na medição)". (3) Esta família é a NV: vale quando o vendedor disser NV. NÃO PERGUNTE tipo, fornecedor, marco nem medida: grave os padrões e já precifique. Só pergunte o que for ambíguo e ficar fora desses padrões. FORA DO PADRÃO só quando o vendedor informar: correr, marco livre, alçapão, ou qualquer adicional da tabela NV. COR: BRANCO, PRETO ou AMADEIRADO (Pet Branco = BRANCO; preta ou laca preta = PRETO; amadeirada = AMADEIRADO). Nunca peça "cor do perfil": é a cor da porta, e PRETO LISO e PRETO TEXTURADO são cores do PVC, não da porta. "Portas internas" dito uma vez vale para todas as portas da mesma mensagem. A guarnição já está no preço (kit de guarnição nos dois lados): nunca pergunte guarnição. Nunca misture porta interna MJ com NV nem com esquadria de outra família: um orçamento por família.' END;
    UPDATE public.orcamentista_familia_etapa SET instrucao = v_novo, atualizado_por = v_por, atualizado_em = now() WHERE id = r.id;
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'orcamentista_familia_etapa', r.id::text, jsonb_build_object('instrucao', r.instrucao), jsonb_build_object('instrucao', v_novo), v_por);
  END LOOP;
END
$carga$;

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_familia_etapa
   WHERE id IN ('5d2d1e38-b385-4c82-a75a-78153d669d8e', '9cd2ab3d-8aa1-460d-8649-db60d8142432')
     AND instrucao LIKE '%PADRÕES%' AND instrucao LIKE '%800%2100%' AND char_length(instrucao) <= 4000;
  IF n <> 2 THEN RAISE EXCEPTION '0134 verifica: as 2 instrucoes novas nao ficaram como esperado (%).', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_familia_etapa WHERE id IN ('e007717d-a79d-474b-93f2-cfbf6f8d708b', '15e7b196-0354-4a5e-ab4b-10addf36f755') AND coalesce(instrucao, '') = '';
  IF n <> 2 THEN RAISE EXCEPTION '0134 verifica: as etapas 2 deviam estar intactas (instrucao vazia).'; END IF;
END
$verifica$;

COMMIT;
