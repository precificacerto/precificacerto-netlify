-- A LEITURA DE CROQUI (planta baixa) vira um AGENTE DO CATALOGO (dono do produto, 08/12/2026). So dado do catalogo global (sem tenant), sem DROP,
-- sem DELETE, sem UPDATE de linha existente.
-- O pedido: "Voce vai receber uma planta baixa e tem que sair dali o levantamento." E: "dentro do comercial, nos vamos fazer a importacao, via do
-- admin, dos agentes. Ali a gente pode trazer o contexto da leitura de croquis, porque serve para todas as empresas."
-- O QUE GRAVA: o agente CROQUI ("Leitura de croqui") no fim do catalogo e UMA secao (slot UNICO, tipo REGRAS) com o texto de como se le uma planta
-- baixa. O super admin edita o texto na aba Agentes, como os outros. A conversa o le e o manda ao modelo SO junto da foto ou do PDF; sem esta
-- migracao (ou com o texto apagado), a foto segue como hoje, sem a leitura de croqui — o agente e opcional, nao e falta de configuracao.
-- GUARDA (aborta sem gravar): o agente CROQUI e as secoes dele nao existem; as 21 secoes de hoje e os 4 agentes estao la.
-- VERIFICA: 5 agentes, 22 secoes, o texto da secao nova com o md5 esperado, e o log.
BEGIN;

DO $guarda$
BEGIN
  IF EXISTS (SELECT 1 FROM public.orcamentista_agente_catalogo WHERE chave = 'CROQUI') THEN
    RAISE EXCEPTION 'croqui guarda: o agente CROQUI ja existe. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI') THEN
    RAISE EXCEPTION 'croqui guarda: ha secao do agente CROQUI. Nada foi gravado.'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_agente_catalogo) <> 4 THEN
    RAISE EXCEPTION 'croqui guarda: esperava 4 agentes; ha %. Nada foi gravado.', (SELECT count(*) FROM public.orcamentista_agente_catalogo); END IF;
  IF (SELECT count(*) FROM public.orcamentista_agente_secao) <> 21 THEN
    RAISE EXCEPTION 'croqui guarda: esperava 21 secoes; ha %. Nada foi gravado.', (SELECT count(*) FROM public.orcamentista_agente_secao); END IF;
END
$guarda$;

DO $carga$
DECLARE v_por uuid; v_ordem integer;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.id LIMIT 1;
  v_ordem := (SELECT max(ordem) + 1 FROM public.orcamentista_agente_catalogo);
  INSERT INTO public.orcamentista_agente_catalogo (chave, nome, descricao, ordem) VALUES
    ('CROQUI', 'Leitura de croqui', $t$Ensina o agente de levantamento a ler uma planta baixa (croqui) mandada em foto ou PDF: as aberturas, as medidas, o ambiente de cada uma, e o que perguntar. Vale para toda empresa e só vai ao modelo junto da foto ou do PDF.$t$, v_ordem);
  INSERT INTO public.orcamentista_agente_secao (agente, slot, ordem, tipo, titulo, em_branco_antes, texto, atualizado_por) VALUES
    ('CROQUI', 'UNICO', 22, 'REGRAS', $t$Como ler a planta baixa$t$, false, $t$SE A IMAGEM FOR UMA PLANTA BAIXA (croqui da casa ou da obra), faça dela o levantamento das esquadrias:
- Cada abertura desenhada na parede é uma esquadria: a JANELA é o trecho da parede com linhas finas paralelas; a PORTA tem o arco de abertura; a porta ou janela de CORRER tem as folhas desenhadas lado a lado (às vezes com seta).
- A anotação junto da abertura, como "1,50x1,20/1,00" ou "150x120/100", é LARGURA x ALTURA / PEITORIL: largura e altura são a medida da esquadria (em metros ou em centímetros: converta para mm); o peitoril NÃO é medida dela. Uma anotação só com "1,50x1,20" é largura x altura.
- Códigos como J1, J2, P1, PJ1 remetem ao QUADRO DE ESQUADRIAS do desenho, quando houver: a medida e a descrição vêm dele; sem quadro, da anotação junto da abertura.
- O nome do cômodo onde a abertura está (Quarto, Sala, Cozinha, Banheiro, Área de serviço…) é o AMBIENTE dela (ambientes), copiado como está escrito. Aberturas iguais (mesma tipologia e mesma medida) são UMA esquadria, com a quantidade somada e a quantidade de cada ambiente.
- Use abertura "janela" ou "porta" conforme o desenho mostra. A tipologia vem da lista do motor pelo que o desenho e a anotação dizem (correr, giro, maxim-ar, fixo, número de folhas) e, quando nada disso aparece, pelo padrão do ambiente da empresa (quando houver); sem como saber, NÃO escolha: pergunte.
- NUNCA meça na escala do desenho nem complete uma medida: a medida que não está escrita fica sem medida, e você pergunta. Porta interna entre cômodos (só o arco, sem anotação de esquadria): pergunte UMA vez se entra no levantamento.
- Dúvida sobre o que é uma abertura: pergunte nomeando o ambiente ("a abertura do banheiro é maxim-ar ou basculante?"). Junte todas as dúvidas numa pergunta só.$t$, v_por);
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (NULL, 'orcamentista_agente_catalogo', 'CROQUI', NULL,
          jsonb_build_object('agente', (SELECT to_jsonb(a) FROM public.orcamentista_agente_catalogo a WHERE a.chave = 'CROQUI'),
                             'secoes', (SELECT jsonb_agg(to_jsonb(s) ORDER BY s.ordem) FROM public.orcamentista_agente_secao s WHERE s.agente = 'CROQUI'),
                             'origem', '20261208000100'), v_por);
END
$carga$;

DO $verifica$
BEGIN
  IF (SELECT count(*) FROM public.orcamentista_agente_catalogo) <> 5 THEN RAISE EXCEPTION 'croqui verifica: esperava 5 agentes'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_agente_secao) <> 22 THEN RAISE EXCEPTION 'croqui verifica: esperava 22 secoes'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI' AND slot = 'UNICO') <> 1 THEN RAISE EXCEPTION 'croqui verifica: a secao do CROQUI'; END IF;
  IF (SELECT md5(texto) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI') IS DISTINCT FROM '1bab3d0ce6711b2f96c9cf4cbd893954' THEN
    RAISE EXCEPTION 'croqui verifica: o texto da secao do CROQUI nao e o esperado'; END IF;
  IF (SELECT count(*) FROM public.superadmin_alteracao_log WHERE chave = 'CROQUI' AND tabela = 'orcamentista_agente_catalogo' AND depois IS NOT NULL) <> 1 THEN
    RAISE EXCEPTION 'croqui verifica: o log'; END IF;
END
$verifica$;

COMMIT;
