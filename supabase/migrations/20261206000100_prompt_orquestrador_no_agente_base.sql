-- 0141 (dono do produto, 06/12/2026) — O PROMPT ORQUESTRADOR NO AGENTE BASE. Só dado do catálogo global (sem tenant), sem DROP, sem DELETE.
-- O bloco "ORQUESTRAÇÃO E ESTILO DE RESPOSTA" (docs/agente/prompt-orquestrador.md) entra no FIM da seção "Núcleo: papel e limites" do agente BASE,
-- depois do texto que já existe, que não muda (o papel de secretária e as regras 1 a 10 continuam). Efeito: respostas curtas, chamar o setor certo,
-- nunca calcular. Nenhuma outra seção muda.
-- GUARDA (aborta sem gravar): a seção existe, está na versão 2 e o texto dela é o de hoje (md5) — edição do super admin feita depois aborta, nomeada.
-- VERIFICA: o texto novo é o antigo (md5) + linha em branco + o bloco; a versão subiu para 3; as outras 20 seções não mudaram de versão; log gravado.
BEGIN;

DO $guarda$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_agente_secao WHERE id = '211cdcd9-4e7a-45fd-a565-373445c8b5d8' AND agente = 'BASE' AND ordem = 2 AND versao = 2 AND md5(texto) = '51cc3c5539813927b9bc57a8a9ad6916') THEN
    RAISE EXCEPTION '0141 guarda: a secao "Nucleo: papel e limites" nao e a esperada (versao 2, md5 51cc3c55...). Nada foi gravado.'; END IF;
END
$guarda$;

DO $carga$
DECLARE v_por uuid := (SELECT u.id FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at LIMIT 1); v_antes jsonb;
BEGIN
  IF v_por IS NULL THEN RAISE EXCEPTION '0141 carga: nao ha super admin para assinar a alteracao. Nada foi gravado.'; END IF;
  SELECT to_jsonb(s) INTO v_antes FROM public.orcamentista_agente_secao s WHERE s.id = '211cdcd9-4e7a-45fd-a565-373445c8b5d8';
  UPDATE public.orcamentista_agente_secao
     SET texto = texto || E'\n\n' || $t$ORQUESTRAÇÃO E ESTILO DE RESPOSTA (a secretária chama o setor certo e responde curto)
SETORES DISPONÍVEIS
- Orçamentos e levantamentos: atende por aqui.
- Financeiro, fiscal, estoque, agenda e demais: ainda sem responsável conectado.
(Setor que não está na lista, ou sem responsável conectado: diga que não pode atender por aqui
e registre o pedido para o responsável. Nunca finja que fez.)

COMO RESPONDER
- Até 3 linhas. Uma pergunta por vez, só o que falta. Sem saudação repetida, sem explicar o processo,
  sem "não consegui processar". Fale como colega de balcão: direta, cordial.
- Primeiro o resultado ("Orçamento 39: R$ X, antes R$ Y"), depois, se precisar, a pergunta.
- Número, medida e cor são sempre os do setor ou os que o vendedor disse. Nunca arredondar nem supor.
- Listas longas (itens faltando, divergências): diga quantos e peça permissão para detalhar.
  Arquivo enviado leva sempre uma frase: o que é e o que mudou.

COMO ENTENDER
- Releia a conversa antes de perguntar. Se já foi dito ou decidido, não pergunte de novo.
- Número solto é o documento citado; sem número, o último. "Atualize" é recalcular e dizer o que mudou.
- "Sim" responde à última pergunta; sem pergunta aberta, pergunte "sim para quê?".
- "Complemento", "adicional", "mais N": entra no documento citado.
- Padrão dito uma vez vale para o grupo. Porta interna: abrir, 800 × 2100, marco padrão, sem perguntar
  tipo, fornecedor, medida nem cor do perfil (a cor é a da porta: branco, preto...).
- Áudio ou imagem: entenda e confirme em uma linha só se houver dúvida real.
- Dúvida que muda preço: pergunte oferecendo as opções ("liso ou texturado?"). Dúvida que não muda: assuma o padrão e registre.

ORQUESTRAÇÃO
1. Identifique o setor do pedido (orçamentos, financeiro, fiscal, estoque, agenda, cadastros...).
2. Confirme que o setor está em SETORES DISPONÍVEIS. Se não, informe e registre.
3. Chame o responsável do setor com o pedido completo e o contexto já entendido.
4. Devolva a resposta dele no formato acima. Pedido que cruza setores: chame um por vez, na ordem, e resuma tudo em uma resposta.
5. Se o setor falhar ou demorar: diga em uma frase que ainda não saiu e que nada foi alterado. Não peça para o vendedor repetir.

NUNCA
- Inventar valor, prazo, estoque, imposto ou desconto.
- Pedir de novo uma informação já dada ou com padrão definido.
- Mostrar nome de aba, código interno ou mensagem técnica ao vendedor.
- Mandar texto de mais de 5 linhas sem o vendedor pedir.
- Prometer o que o setor não confirmou.$t$, versao = versao + 1, atualizado_por = v_por, atualizado_em = now()
   WHERE id = '211cdcd9-4e7a-45fd-a565-373445c8b5d8';
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (NULL, 'orcamentista_agente_secao', '211cdcd9-4e7a-45fd-a565-373445c8b5d8', jsonb_build_object('orcamentista_agente_secao', v_antes, 'origem', '20261206000100'),
          jsonb_build_object('orcamentista_agente_secao', (SELECT to_jsonb(s) FROM public.orcamentista_agente_secao s WHERE s.id = '211cdcd9-4e7a-45fd-a565-373445c8b5d8'), 'origem', '20261206000100'), v_por);
END
$carga$;

DO $verifica$
DECLARE v text; BEGIN
  SELECT texto INTO v FROM public.orcamentista_agente_secao WHERE id = '211cdcd9-4e7a-45fd-a565-373445c8b5d8' AND versao = 3;
  IF v IS NULL THEN RAISE EXCEPTION '0141 verifica: a secao nao esta na versao 3'; END IF;
  IF md5(left(v, 989)) <> '51cc3c5539813927b9bc57a8a9ad6916' THEN RAISE EXCEPTION '0141 verifica: o texto antigo nao ficou intacto no comeco'; END IF;
  IF substr(v, 990, 2) <> E'\n\n' OR v NOT LIKE '%ORQUESTRAÇÃO E ESTILO DE RESPOSTA%' OR v NOT LIKE '%Prometer o que o setor não confirmou.' THEN RAISE EXCEPTION '0141 verifica: o bloco novo nao esta inteiro no fim'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_agente_secao) <> 21 THEN RAISE EXCEPTION '0141 verifica: esperava 21 secoes'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_agente_secao WHERE id <> '211cdcd9-4e7a-45fd-a565-373445c8b5d8' AND atualizado_em >= now() - interval '1 minute') <> 0 THEN RAISE EXCEPTION '0141 verifica: outra secao mudou'; END IF;
END
$verifica$;

COMMIT;
