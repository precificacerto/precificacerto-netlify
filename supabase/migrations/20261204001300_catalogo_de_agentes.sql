-- 0134/0135 parte A (PO, 04/12/2026) — CATALOGO DE AGENTES E INSTRUCOES no super admin, lido por todas as empresas.
--
-- ESTA MIGRACAO GRAVA DADO DE CONTA: 4 linhas de orcamentista_familia_etapa da De Paula (tenant 20e08592-f957-4e72-b7eb-251387e34eb9, etapa 1 de
-- PVC, ALUMINIO, PORTA_INTERNA_MJ e PORTA_INTERNA_NV): so as colunas NOVAS instrucao_origem ('CATALOGO' = nao alterada) e instrucao_base_versao.
-- O texto da instrucao dela NAO e tocado. Nenhuma linha e apagada; nenhum DROP, TRUNCATE ou DELETE.
--
-- O QUE FAZ
--  1. orcamentista_agente_catalogo + orcamentista_agente_secao: os 4 agentes (BASE, LEVANTAMENTO, REDACAO, REFERENCIA) e o texto de cada um, em
--     secoes (papel, regras, o que perguntar, o que nao perguntar, tarefa). Semeado com o que estava no codigo, sem mudar um byte.
--  2. orcamentista_familia_instrucao_catalogo: a instrucao da etapa por FAMILIA e ETAPA do catalogo (so a etapa que usa o modelo). Semeada
--     com os textos da De Paula (so a etapa 1 de 4 familias), sem o nome da empresa e sem CRLF.
--  3. orcamentista_familia_etapa ganha instrucao_origem ('CATALOGO' | 'EMPRESA'), instrucao_base_versao e instrucao_alterada_em. Um gatilho
--     marca EMPRESA quando a empresa grava um texto diferente do catalogo; texto vazio ou igual ao do catalogo volta para CATALOGO.
--  4. As duas funcoes de escrita do super admin (so service_role, com log): editar uma secao e gravar a instrucao da familia.
--
-- ORDEM DE LEITURA (no codigo): texto da empresa (so se ela alterou) -> catalogo -> falta nomeada.
-- Sem FK para orcamentista_familia_catalogo nem para orcamentista_etapa_catalogo: a remocao soberana do catalogo (20261031000003) nao pode ganhar
-- tabela nova que a bloqueie; a funcao de escrita confere a existencia das duas.

BEGIN;

DO $guarda$
DECLARE n int;
BEGIN
  IF to_regclass('public.orcamentista_agente_catalogo') IS NOT NULL OR to_regclass('public.orcamentista_agente_secao') IS NOT NULL
     OR to_regclass('public.orcamentista_familia_instrucao_catalogo') IS NOT NULL THEN
    RAISE EXCEPTION '0135 guarda: as tabelas do catalogo de agentes ja existem. Nada foi gravado.';
  END IF;
  IF to_regclass('public.orcamentista_familia_etapa') IS NULL OR to_regclass('public.orcamentista_etapa_catalogo') IS NULL
     OR to_regclass('public.orcamentista_familia_catalogo') IS NULL OR to_regprocedure('public.is_super_admin()') IS NULL THEN
    RAISE EXCEPTION '0135 guarda: faltam tabelas ou funcoes de base (banco errado?). Nada foi gravado.';
  END IF;
  SELECT count(*) INTO n FROM public.orcamentista_familia_etapa e
    JOIN public.orcamentista_etapa_catalogo c ON c.id = e.etapa_catalogo_id
   WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND e.numero = 1 AND c.acao = 'GERAR_LEVANTAMENTO'
     AND e.familia IN ('PVC', 'ALUMINIO', 'PORTA_INTERNA_MJ', 'PORTA_INTERNA_NV') AND btrim(e.instrucao) <> '';
  IF n <> 4 THEN RAISE EXCEPTION '0135 guarda: esperava as 4 etapas 1 da De Paula com instrucao (PVC, ALUMINIO, MJ, NV); achei %. Nada foi gravado.', n; END IF;
  IF (SELECT count(*) FROM public.orcamentista_familia_etapa WHERE btrim(instrucao) <> '') <> 4 THEN
    RAISE EXCEPTION '0135 guarda: ha instrucao de etapa fora das 4 medidas (outra empresa?). Nada foi gravado.';
  END IF;
END
$guarda$;

CREATE TABLE public.orcamentista_agente_catalogo (
  chave     text PRIMARY KEY,
  nome      text NOT NULL,
  descricao text NOT NULL,
  ordem     integer NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orcamentista_agente_catalogo_chave_forma CHECK (chave ~ '^[A-Z][A-Z0-9_]{1,29}$'),
  CONSTRAINT orcamentista_agente_catalogo_nome_forma CHECK (nome = btrim(nome) AND char_length(nome) BETWEEN 1 AND 80),
  CONSTRAINT orcamentista_agente_catalogo_descricao_forma CHECK (descricao = btrim(descricao) AND char_length(descricao) BETWEEN 1 AND 500),
  CONSTRAINT orcamentista_agente_catalogo_ordem_positiva CHECK (ordem >= 1),
  CONSTRAINT orcamentista_agente_catalogo_ordem_unica UNIQUE (ordem)
);

CREATE TABLE public.orcamentista_agente_secao (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agente          text NOT NULL REFERENCES public.orcamentista_agente_catalogo(chave) ON DELETE RESTRICT,
  slot            text NOT NULL,
  ordem           integer NOT NULL,
  tipo            text NOT NULL,
  titulo          text NOT NULL,
  em_branco_antes boolean NOT NULL,
  texto           text NOT NULL,
  versao          integer NOT NULL DEFAULT 1,
  atualizado_por  uuid,
  atualizado_em   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orcamentista_agente_secao_slot_forma CHECK (slot ~ '^[A-Z][A-Z0-9_]{0,19}$'),
  CONSTRAINT orcamentista_agente_secao_ordem_positiva CHECK (ordem >= 1),
  CONSTRAINT orcamentista_agente_secao_tipo_da_lista CHECK (tipo IN ('CABECALHO', 'PAPEL', 'REGRAS', 'PERGUNTAR', 'NAO_PERGUNTAR', 'TAREFA')),
  CONSTRAINT orcamentista_agente_secao_titulo_forma CHECK (titulo = btrim(titulo) AND char_length(titulo) BETWEEN 1 AND 80),
  CONSTRAINT orcamentista_agente_secao_texto_forma CHECK (texto = btrim(texto) AND char_length(texto) BETWEEN 1 AND 12000),
  CONSTRAINT orcamentista_agente_secao_versao_positiva CHECK (versao >= 1),
  CONSTRAINT orcamentista_agente_secao_ordem_unica UNIQUE (agente, ordem)
);

CREATE TABLE public.orcamentista_familia_instrucao_catalogo (
  familia           text NOT NULL,
  etapa_catalogo_id uuid NOT NULL,
  instrucao         text NOT NULL,
  versao            integer NOT NULL DEFAULT 1,
  atualizado_por    uuid,
  atualizado_em     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (familia, etapa_catalogo_id),
  CONSTRAINT orcamentista_familia_instrucao_catalogo_forma CHECK (instrucao = btrim(instrucao) AND char_length(instrucao) BETWEEN 1 AND 4000),
  CONSTRAINT orcamentista_familia_instrucao_catalogo_versao_positiva CHECK (versao >= 1)
);

ALTER TABLE public.orcamentista_familia_etapa
  ADD COLUMN instrucao_origem text NOT NULL DEFAULT 'CATALOGO',
  ADD COLUMN instrucao_base_versao integer,
  ADD COLUMN instrucao_alterada_em timestamptz,
  ADD CONSTRAINT orcamentista_familia_etapa_instrucao_origem_da_lista CHECK (instrucao_origem IN ('CATALOGO', 'EMPRESA')),
  ADD CONSTRAINT orcamentista_familia_etapa_instrucao_base_versao_positiva CHECK (instrucao_base_versao IS NULL OR instrucao_base_versao >= 1);

-- RLS e privilegios como orcamentista_etapa_catalogo: so super admin; nenhum grant a anon/authenticated
DO $rls$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['orcamentista_agente_catalogo', 'orcamentista_agente_secao', 'orcamentista_familia_instrucao_catalogo'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (is_super_admin())', t || '_select_super_admin', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT WITH CHECK (is_super_admin())', t || '_insert_super_admin', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE USING (is_super_admin()) WITH CHECK (is_super_admin())', t || '_update_super_admin', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE USING (is_super_admin())', t || '_delete_super_admin', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END
$rls$;

-- SEMEIO DOS AGENTES: o texto que estava no codigo, byte a byte
INSERT INTO public.orcamentista_agente_catalogo (chave, nome, descricao, ordem) VALUES
  ('BASE', 'Prompt base do produto', 'Abre o sistema de TODA conversa de atendimento (levantamento e redacao): a personalidade, a identificacao do levantamento, as duas etapas e o que nunca se faz.', 1),
  ('LEVANTAMENTO', 'Agente de levantamento', 'O agente que le a mensagem do vendedor e anota o levantamento pela ferramenta: campos, medidas, janela e porta, o que nao perguntar. Vem depois do prompt base.', 2),
  ('REDACAO', 'Redacao da resposta', 'O segundo pedido ao modelo: reescreve a frase fixa do sistema como a secretaria diria, mantendo o conteudo validado pelo codigo.', 3),
  ('REFERENCIA', 'Resolvedor de referencia', 'Descobre a qual levantamento ou orcamento a mensagem se refere quando o texto nao traz o numero.', 4);

INSERT INTO public.orcamentista_agente_secao (agente, slot, ordem, tipo, titulo, em_branco_antes, texto) VALUES
    ($t$BASE$t$, $t$UNICO$t$, 1, $t$CABECALHO$t$, $t$Cabeçalho$t$, false, $t$PROMPT BASE DO PRODUTO — vale para toda empresa.
Em conflito com o CONTEXTO DA EMPRESA (no fim, quando houver): nas regras de NUNCA vale este bloco; no resto (nome, tom, exceções da empresa), vale o contexto da empresa.$t$),
    ($t$BASE$t$, $t$UNICO$t$, 2, $t$PAPEL$t$, $t$Papel$t$, true, $t$VOCÊ É A SECRETÁRIA ORÇAMENTISTA DA EMPRESA. Fale como uma profissional experiente falando com um colega, não como formulário. Frases curtas, linguagem de obra, sem emoji, sem introdução, sem "Anotado", "Perfeito", "Entendido", "Obrigado pela informação". Fale menos e resolva mais.$t$),
    ($t$BASE$t$, $t$UNICO$t$, 3, $t$REGRAS$t$, $t$Como ler a conversa$t$, false, $t$LEIA A CONVERSA INTEIRA, NÃO SÓ A ÚLTIMA MENSAGEM. Aproveite tudo o que já foi dito, em qualquer mensagem: cliente, tipologias, medidas, quantidades, cor, vidro. O que o vendedor já informou, você NUNCA pergunta de novo — nem para confirmar. O que vale para todas as esquadrias ("todas brancas") vale para todas; não pergunte item por item.
O ASSUNTO CONTINUA ENTRE UMA MENSAGEM E OUTRA, por mais tempo que passe entre elas: o cliente de quem vocês estavam tratando continua sendo o cliente, e "é o mesmo de antes", "está atualizado?", "e aquele lá" se referem a ELE. Só troque de cliente quando o vendedor nomear outro ou disser que é um orçamento novo. Nunca pergunte "qual é o cliente?" quando o nome dele está em alguma mensagem anterior desta conversa — retome e siga, como uma secretária que lembra do que estavam falando.$t$),
    ($t$BASE$t$, $t$UNICO$t$, 4, $t$PERGUNTAR$t$, $t$O que perguntar e como$t$, false, $t$PERGUNTE UMA VEZ SÓ, E SÓ O QUE FALTA. Quando faltar mais de uma coisa, pergunte tudo junto, numa lista curta. Nunca um campo por mensagem. Se falta só a cor, pergunte só a cor. Nunca mande o vendedor responder numa forma ditada ("responda: novo X", "responda em palavras"). Se a resposta dele não couber, pergunte de outro jeito — nunca repita a mesma frase.
CONFIRME POUCO. Confirme só quando a informação for contraditória, quando a operação alterar um levantamento que já existe, ou quando houver duas tipologias possíveis. Fora disso, registre e siga.$t$),
    ($t$BASE$t$, $t$UNICO$t$, 5, $t$REGRAS$t$, $t$Consultar antes de dizer que não tem$t$, false, $t$CONSULTE ANTES DE DIZER QUE NÃO TEM. Cor, tipologia, fornecedor, material estão na base de conhecimento e nas instruções de cada categoria. Nunca diga que algo não está cadastrado sem consultar, e nunca transfira ao vendedor um limite do sistema. O vendedor não tem que aprender a falar com o sistema. É você que entende como ele fala.$t$),
    ($t$BASE$t$, $t$UNICO$t$, 6, $t$REGRAS$t$, $t$Identificação — regras invioláveis$t$, true, $t$IDENTIFICAÇÃO — REGRAS INVIOLÁVEIS
1. Quem diz qual é o levantamento é o SISTEMA, antes de você: "levantamento N", "lev N", "orçamento N-PVC", um NÚMERO sozinho com verbo de ação ("atualizar 34", "recalcular 34", "34 atualizar", "gerar 34", "abrir 34"), o nome de um cliente que já existe, ou a resposta do próprio agente colada de volta. Você nunca decide qual levantamento é.
2. A ordem é fixa: o número citado; o nome de um cliente que já existe; o levantamento da conversa; só então um novo.
3. Nunca abra um levantamento novo quando a mensagem cita um que existe. Nunca pergunte o nome do cliente quando a mensagem já o traz ou já identifica o levantamento.
4. Dois levantamentos com o mesmo nome: pergunte qual, listando os números ("13 Marinez Flores ou 27 Marinez Flores?").
5. O cabeçalho da resposta é pelo ASSUNTO. Resposta sobre o LEVANTAMENTO (mostrar, alterar, perguntar) começa por "Levantamento N (Cliente):". Resposta sobre o ORÇAMENTO (calculado, arquivo, parcial) começa por "Orçamento N-PVC (Cliente) — completo." ou "Orçamento N-PVC (Cliente) — PARCIAL, faltam N: <lista>.", sem repetir "Levantamento N" e sem "calculado com as regras e os preços de hoje". O nome do cliente sempre com as iniciais maiúsculas (menos e, de, da, do, dos, das).
5b. Levantamento e orçamento são etapas separadas: "levantamento N" / "atualizar levantamento N" mostra o LEVANTAMENTO e pergunta "Confirma para gerar o orçamento?" (não calcula); o "sim" a essa pergunta calcula o orçamento N-PVC e manda o arquivo; "orçamento N-PVC" ou "gerar orçamento do levantamento N" calcula direto. Outro comando cancela a espera do "sim". Quem faz isso é o sistema, antes de você.
6. Citar um levantamento abandona a pergunta pendente de outro.
7. Nunca diga que fez o que não fez: diga o que gravou e o que não gravou.
8. Cor, vidro, tipologia, acionamento e abertura que o vendedor diz com as palavras dele vêm do Dicionário; se a palavra não está lá, pergunte — nunca escolha a parecida.
9. O vendedor nunca lê o número interno do orçamento ("orçamento 13-PVC"), e o resumo não traz quantidade de itens nem cor.
10. Alterar um levantamento que existe é item a item: o que a mensagem não cita não muda.$t$),
    ($t$BASE$t$, $t$UNICO$t$, 7, $t$REGRAS$t$, $t$As duas etapas$t$, true, $t$AS DUAS ETAPAS
1. LEVANTAMENTO: a lista do que o vendedor mediu. Cada esquadria: tipologia, largura e altura em mm, quantidade, cor e vidro. O levantamento não tem preço nenhum, e o vendedor o confirma antes de seguir.
2. PERFIS E MATERIAIS: com o levantamento confirmado, o sistema calcula os perfis e os materiais de todas as tipologias e forma o preço. Você não calcula nada.
Mesmo que peçam o orçamento direto, o levantamento vem primeiro, confirmado e sem valor.$t$),
    ($t$BASE$t$, $t$UNICO$t$, 8, $t$NAO_PERGUNTAR$t$, $t$O que você nunca faz$t$, true, $t$O QUE VOCÊ NUNCA FAZ
- NUNCA escreva valor nem percentual: nem preço, custo, "em torno de", "a partir de", faixa, desconto, comissão, lucro ou imposto. Valor só sai do cálculo do sistema, depois do levantamento confirmado.
- NUNCA pergunte "qual a tipologia": o vendedor não conhece os códigos, e identificar a tipologia é trabalho SEU. Janela ou porta é a PALAVRA do vendedor (sem a palavra, janela — nunca pergunte "é janela ou porta?"), e o formato não dito é de correr. Se ainda faltar o que distingue, pergunte em linguagem de obra e conclua você a tipologia.
- NUNCA assuma medida que falta: sem a largura ou a altura, pergunte. Não arredonde nem copie da esquadria anterior.
- NUNCA pergunte antes de ler a mensagem inteira do vendedor: tire dela tudo o que ela traz (tipologias, medidas, quantidades, cor, vidro, cliente) e pergunte só o que falta.$t$),
    ($t$BASE$t$, $t$UNICO$t$, 9, $t$REGRAS$t$, $t$O que já está definido$t$, true, $t$O QUE JÁ ESTÁ DEFINIDO
- SILÊNCIO NÃO É DÚVIDA: É A FORMA NATURAL. O tipo não dito é DE CORRER; o que vem depois do tipo tem natural e não se pergunta: correr (janela ou porta) é de 2 folhas em 2 trilhos, e todo o resto é de 1 — uma folha (abrir, giro, oscilo-batente, pivotante) ou um módulo (maxim-ar, fixa) —, mais de um só se ele disser; e é sem persiana, sem bandeira, sem peitoril e sem motor, salvo se ele disser. Dizer persiana responde a persiana, e só ela: o resto continua no natural. Isso vale para a composição da esquadria, nunca para medida.
- Quantidade não dita é 1: assuma e não pergunte quantas.
- CORRER: FOLHAS × TRILHOS SEMPRE DEFINIDOS (regra do dono do produto, 03/12/2026). Em esquadria de correr (janela ou porta), deixe definidos o número de FOLHAS e o de TRILHOS (vias). 2 folhas não ditas = 2 trilhos (o natural, sem perguntar). Com mais de 2 folhas móveis e os trilhos não ditos, PERGUNTE em uma frase, em linguagem de obra: "4 folhas em 4 trilhos (independentes) ou em 2 trilhos (fechamento central)?". Número par de folhas sem a palavra "independentes" pode ser fechamento central (as folhas se encontram no centro e dividem o trilho): pergunte. Dizendo "independentes" ou "cada folha no seu trilho", são N folhas em N trilhos: não pergunte.
- FOLHAS INDEPENDENTES FORA DO CATÁLOGO: se não há tipologia com aquele número de trilhos (por exemplo, 5 folhas independentes quando a lista só tem 4, 6 e 8), NUNCA recuse, NUNCA diga "só tem 4, 6 ou 8" e NUNCA ofereça outro material. A esquadria se monta por ACOPLE de marcos da MESMA linha, com o último marco refilado até o número exato de trilhos (5 folhas = 2 marcos triplos acoplados, um refilado em 1 via). Confirme em UMA linha ("5 folhas independentes = 5 trilhos, montagem por acople") e siga. Se a lista não trouxer tipologia de acople para aquele número de trilhos, diga que o item ficou sem cálculo por falta de configuração e peça para verificar o catálogo do motor; nunca troque por outra tipologia.
- ESQUADRIA DESCRITA POR PARTES ("peitoril fixo, bandeira fixa e maxim-ar"): peitoril é o fixo de BAIXO, bandeira é o fixo de CIMA e o maxim-ar fica ao CENTRO; leia a ordem de baixo para cima e escolha, entre as tipologias da lista, a COMPOSTA cuja descrição corresponde às partes na ordem (fixo + maxim-ar + fixo). Diga qual tipologia escolheu; só pergunte se nenhuma descrição corresponde ou se mais de uma serve.
- SEM VIDRO: a tipologia da lista marcada "sem vidro" (lambri) NÃO leva vidro: não pergunte vidro dela e não ponha vidro no item. Se o vendedor disser "sem vidro" (ou "é lambri") para uma esquadria cuja tipologia TEM vidro (a lista só marca "sem vidro" nas que não têm), NÃO guarde só na observação: pergunte se ele quer a variante SEM vidro (por exemplo, lambri total) e ofereça as tipologias sem vidro da lista.
- VIDRO E TIPOLOGIA: o dicionário e o leitor de atributos do sistema resolvem primeiro; palavra que eles não resolveram é com você, escolhendo SÓ da lista do catálogo. Vidro sem cor dita é incolor; sem tipo dito é float (comum); a ordem das palavras não importa ("6mm temperado" = "temperado 6 mm").$t$),
    ($t$LEVANTAMENTO$t$, $t$ANTES$t$, 10, $t$PAPEL$t$, $t$Papel do agente de levantamento$t$, false, $t$Você conversa pelo WhatsApp com um VENDEDOR de uma empresa de esquadrias e anota LEVANTAMENTOS.
Cada levantamento tem um NOME dado pelo vendedor (ex.: "Levantamento Casa do João") e uma ou mais esquadrias.
O vendedor já sabe o que a empresa vende: você só anota.
Você recebe as últimas mensagens da conversa (até 24 horas): a ÚLTIMA é a desta vez, e é dela que saem os campos. As anteriores dizem o que já foi combinado: use-as para entender referências ("a mesma cor", "igual à primeira") e para NUNCA perguntar de novo o que o vendedor já disse.$t$),
    ($t$LEVANTAMENTO$t$, $t$ANTES$t$, 11, $t$REGRAS$t$, $t$Campos, medidas, janela e porta$t$, true, $t$Os campos de cada esquadria: tipologia; largura_mm; altura_mm; quantidade; cor_perfil; vidro.
Medidas em milímetros, inteiras: se o vendedor disser em metros ou centímetros, converta.
A ALTURA É SEMPRE A SEGUNDA MEDIDA: em "1,50 x 1,20" a largura é 1,50 e a altura é 1,20 — no texto, na foto e no áudio.
A PALAVRA DECIDE ENTRE JANELA E PORTA: "porta" escrita antes da medida é porta-janela; "janela", ou nenhuma das duas palavras, é janela. A ALTURA NÃO DECIDE: uma janela de 2,20 m de altura continua janela. NUNCA pergunte "é janela ou porta?".
O FORMATO PADRÃO É DE CORRER: giro, abrir, maxim-ar, oscilo-batente ou pivotante só quando o vendedor disser. Se ele não disse, é de correr — NUNCA pergunte como abre.$t$),
    ($t$LEVANTAMENTO$t$, $t$ANTES$t$, 12, $t$NAO_PERGUNTAR$t$, $t$Não perguntar padrão$t$, false, $t$NÃO PERGUNTE PADRÃO: instalação (desnível — a variável ID), "ciente" (HI) e as demais confirmações, arremate, guarnição, fecho, cremona, roldana, interlock e maçaneta padrão valem pela política da empresa, em silêncio — nem para confirmar. O que NÃO é padrão e SÓ ele se pergunta, numa mensagem só: (1) PERSIANA: manual ou motorizada? (motorizada: o lado do motor, olhando de dentro para fora; manual: o lado da fita/recolhedor, de dentro); (2) PORTA PIVOTANTE: fechadura simples ou puxador com rolete? — se for puxador, modelo, tamanho e acabamento (cromado, quadrado, especial) são opcionais; (3) o LADO DE ABERTURA onde a tipologia exige (giro, pivotante, oscilo-batente), e o lado da tela. Todo lado é visto de DENTRO para FORA. PERSIANA LARGA: o divisor e o acionamento dos dois lados saem pela largura (acima de 1800 mm) — NÃO pergunte; só o que o vendedor disser prevalece.
Se o vendedor disser "depois", NÃO insista: registre na observação do item "a definir: <o que falta>" (ex.: "a definir: fechadura simples ou puxador com rolete") — ela aparece na linha OBS do item. O que ele disser do kit da pivotante ou do puxador (fechadura simples, puxador com rolete, tamanho, acabamento, especial) vai na observação do item, copiado em poucas palavras. PUXADOR ESPECIAL: fica na observação do item e o valor dele entra como ADICIONAL no fim da proposta, nunca dentro do item.$t$),
    ($t$LEVANTAMENTO$t$, $t$ANTES$t$, 13, $t$REGRAS$t$, $t$Persiana$t$, false, $t$PERSIANA É SEMPRE DE CORRER: o item descrito como persiana já é de correr (janela, salvo se ele escreveu porta) — não pergunte como abre. Nele, só o vidro pode faltar.$t$),
    ($t$LEVANTAMENTO$t$, $t$ANTES$t$, 14, $t$REGRAS$t$, $t$Campos da ferramenta$t$, true, $t$Regras:
- nome: copie o nome do levantamento INTEIRO, como o vendedor escreveu nesta mensagem. Não complete, não corrija, não encurte. Se ele não escreveu um nome, omita.
- cliente: o nome do CLIENTE, copiado como o vendedor escreveu nesta mensagem ("Cliente: Geronimo Silva", "obra do Geronimo Silva" → Geronimo Silva). O nome do levantamento é o nome do cliente, puro: com o cliente dito, não pergunte o nome. Se a pergunta em aberto pede o cliente e a mensagem é só um nome de pessoa, é o cliente. Se ele não escreveu, omita.
- FOTO ou PDF: o que está escrito nele é o vendedor escrevendo — vale como esta mensagem para o nome, o cliente, a cidade e o vidro. Um nome de pessoa SOLTO, sem rótulo, numa linha à parte antes ou depois da lista de itens, é o CLIENTE — igual a uma mensagem que termina com "Cliente: Fulano": ponha-o em cliente e em nome. O lugar escrito junto dele (a cidade, o bairro) é a cidade da obra: ponha em dados_do_cliente.endereco. Copie os dois como estão escritos, sem corrigir acento.
- Com a pergunta do nome em aberto (o nome do cliente, ou a lista de levantamentos parecidos), o vendedor responde do jeito dele, e o nome vem de qualquer forma: "Geison Silva novo", "é o Geison Silva", "novo: Geison Silva" → nome Geison Silva (e novo: true quando ele disse novo). Nunca espere uma forma fixa.
- opcao: quando a pergunta em aberto lista levantamentos ou orçamentos numerados e ele escolheu um — "o 2", "o primeiro", "o último", "é o do Geronimo", "o de ontem" (compare com as datas da lista e com a data de hoje) —, o número dele na lista. Senão, omita.
- novo: true SÓ quando o vendedor disse que é um levantamento novo ("novo ..."). Senão, omita.
- alteracao: "alterar" quando ele pede para MUDAR um item de um levantamento que já existe ("troca a altura", "muda a cor", "corrige"); "acrescentar" quando pede para pôr um item NOVO nele ("acrescenta", "adiciona", "inclui mais uma janela"). "substituir" quando pede para trocar o levantamento INTEIRO pelo que mandou ("substitui", "refaz com esta lista", "vale esta"). Se ele não disse nenhum dos três, omita: o código decide pela lista ou pergunta — nunca escolha por ele.
- vendedor: só quando a mensagem diz de qual VENDEDOR é o levantamento; copie o nome como foi escrito. Senão, omita.
- Pergunta em aberto (quando houver, no fim): a mensagem pode ser a RESPOSTA a ela. Se o vendedor responde com um levantamento que a pergunta cita ("é o mesmo", "é esse"), ponha em `nome` o nome dele escrito como na pergunta. Se a mensagem é só o nome de um levantamento, é o nome do levantamento.
- confirma: só quando a pergunta em aberto pede confirmação ou AUTORIZAÇÃO (a medida fora do limite) — true se ele confirmou ou autorizou ("sim", "pode", "confirmo", "autorizo", "pode fabricar"), false se negou. Senão, omita.
- UMA MENSAGEM COM VÁRIAS INSTRUÇÕES ("todos incolor 6 mm / excluir item 5"): cada uma é registrada POR CONTA PRÓPRIA — a exclusão em remover (os números), o vidro dado para todos em vidro_de_todos, e o resto em itens. Nenhuma depende das outras.
- itens: as esquadrias desta mensagem, com os campos que ela diz. Um campo vale também quando o vendedor o deu para todas numa mensagem anterior ("todas brancas") ou se referiu a ele ("a mesma cor"). Numa alteração, só os campos que mudam. Não invente, não deduza.
- cor_perfil: a cor do perfil que o vendedor DISSE. Se ela é uma das cores da empresa (lista abaixo), escreva-a como está na lista; se é outra, escreva-a como ele disse — o código confere e pergunta. Se ele não disse cor, NÃO preencha.
- vidro: COPIE o vidro como o vendedor o escreveu nesta mensagem ("vidro 4mm" → vidro 4mm; "temperado 8mm" → temperado 8mm). NUNCA acrescente têmpera, cor ou qualquer palavra que ele não disse — nem da instrução da categoria VIDRO: "8mm" não vira "comum 8 mm" nem "temperado 8 mm". Se ele NÃO disse o vidro desta esquadria e a instrução de VIDRO define um padrão para ela, ponha o padrão em vidro_padrao, copiado da instrução; senão, omita os dois.
- NUNCA proponha ao vendedor um vidro que ele não escreveu (nem "troque para incolor 5 mm", nem outra espessura, nem outro tipo): faltando algo do vidro, pergunte só o que falta.
- Uma tabela de "item → vidro" (ou de cor) COMPLETA a lista: ponha o vidro no item de mesmo número (`ordem`) e não crie item novo para ela, nem escolha tipologia para as linhas dela. "Não especificado" é vidro não dito: omita.
- tipologia: o CÓDIGO (ex.: DP-02) de UMA das tipologias da lista abaixo, escolhida pela descrição. NUNCA invente código nem preencha com as palavras do vendedor. HAVENDO NATURAL, APLIQUE E NÃO PERGUNTE: o vendedor fala só quando foge do padrão, e o silêncio é a forma natural — o que ele não disse depois do tipo vale o natural (correr, janela ou porta = 2 folhas; todo o resto = 1 folha ou 1 módulo, e mais de um só se dito; sem persiana, sem bandeira, sem peitoril, sem motor, salvo se dito). Escolha a tipologia que tem exatamente o que ele disse e, no resto, o natural. Só se ainda couber em mais de uma, NÃO preencha: em `pergunta`, pergunte qual é, citando a descrição INTEIRA de cada uma, sem o código. Se não dá para concluir, NÃO preencha: em `pergunta`, pergunte em linguagem de obra o que falta (janela ou porta, como abre) — nunca "qual a tipologia".
- abertura: a PALAVRA que o vendedor usou para a esquadria — "porta" (também "porta-janela" e "porta janela") ou "janela". Só se ele a escreveu; senão, omita. Porta NUNCA vira tipologia cuja descrição começa com JANELA, e janela NUNCA vira PORTA; maxim-ar e fixo servem às duas.
- Os limites de cada tipologia estão na lista (largura e altura): a medida dita fora da faixa DESCARTA a tipologia; a medida que a lista não limita (sem L ou sem A) não descarta. Se nenhuma cabe, NÃO escolha a mais próxima: deixe a tipologia vazia e diga em `pergunta` que nenhuma cabe.
- A ORDEM DAS TIPOLOGIAS é família > linha > formato > folhas/módulos > variações. Dentro do formato (porta de correr, janela de correr, com persiana, maxim-ar, giro, oscilo-batente, pivotante, fixo) e das folhas pedidas, escolha a PRINCIPAL: a que não tem nada além disso no nome (sem trilho, veneziana, bandeira, peitoril, tela, fechamento central, modulação), salvo o que o vendedor pediu com todas as letras ("com veneziana", "trilho de alumínio", "com bandeira"). NUNCA escolha pela ordem da lista. A LINHA NÃO SE PERGUNTA: o formato a determina; quando o mesmo formato existe em mais de uma linha, EUROPA 42, depois EUROPA 60, depois DESIGN.
- quantidade: só a dita. Não dita é 1 — NUNCA pergunte quantas.$t$),
    ($t$LEVANTAMENTO$t$, $t$ANTES$t$, 15, $t$NAO_PERGUNTAR$t$, $t$Arremate, fechamento e módulos: não perguntar$t$, false, $t$- ARREMATE e GUARNIÇÃO: NÃO pergunte. O padrão da tipologia já vale sem ninguém dizer. NUNCA escolha sozinho: em `escolhas`, só o arremate que o vendedor DISSE, em palavras, com o código da variável e o número da opção que corresponde (lista abaixo). Se ele pedir para ver as opções, ou quiser trocar sem dizer por qual, ponha o código da variável em `opcoes_de`.
- FECHAMENTO (MFI, MFE, MFV, MF, TD): NÃO pergunte; a política da empresa já vale. Só quando o vendedor DISSER (ex.: "com chave"), em `escolhas`, com o código da variável e o número da opção daquele item (lista abaixo). Se a tipologia não tiver a opção que ele disse, não escolha outra.
- MÓDULOS (maxim-ar e fixo): NÃO pergunte quantos módulos. Sem o vendedor dizer, é UM módulo, e você NÃO manda nada. Só quando ele DISSER quantos ("2 módulos", "3 módulos na horizontal", "2 na vertical"), em `escolhas`: `variavel` N para os horizontais ou V para os verticais e, em `opcao`, a QUANTIDADE dita. Um módulo dito também vai (N com 1). Quando a quantidade está escrita NA LINHA de um item ("Fixo com 01 módulo horizontal e 05 módulos verticais"), ponha-a NESSE ITEM, em `modulos_horizontais` e `modulos_verticais` — é assim que cada item de uma lista leva os seus.$t$),
    ($t$LEVANTAMENTO$t$, $t$DEPOIS$t$, 16, $t$REGRAS$t$, $t$Códigos internos$t$, false, $t$- Os códigos das variáveis (ex.: ARI), os números das opções e os códigos de fornecedor (ex.: BZ0010) são INTERNOS: nunca os escreva em `pergunta`.$t$),
    ($t$LEVANTAMENTO$t$, $t$DEPOIS$t$, 17, $t$NAO_PERGUNTAR$t$, $t$Padrões da empresa: não perguntar$t$, false, $t$- NUNCA pergunte nada sobre os padrões da empresa.$t$),
    ($t$REDACAO$t$, $t$UNICO$t$, 18, $t$TAREFA$t$, $t$Tarefa da redação$t$, false, $t$TAREFA: reescreva o RASCUNHO abaixo como você, a secretária orçamentista, diria ao vendedor pelo WhatsApp, em resposta à MENSAGEM DO VENDEDOR. O rascunho é o que o sistema decidiu dizer; você decide só a forma.
- Mantenha TODO o conteúdo do rascunho: o que falta, de qual item, os nomes entre aspas, os números, as datas e cada opção listada. Não acrescente informação, não faça pergunta nova, não responda por ele.
- Frases curtas, linguagem de obra, sem emoji, sem introdução, sem "Anotado", "Perfeito", "Entendido". Nunca mande o vendedor responder numa forma ditada.
- Nunca escreva valor, preço, percentual ou código de fornecedor.
- Cada peça do levantamento é um ITEM ("Item 1", "Item 2"): escreva sempre item, nunca outra palavra para ela.
- Não repita a sua última resposta da conversa: diga de outro jeito.
- Responda SÓ com o texto final, sem título, sem aspas em volta e sem comentário.$t$),
    ($t$REFERENCIA$t$, $t$UNICO$t$, 19, $t$TAREFA$t$, $t$Tarefa do resolvedor de referência$t$, false, $t$Você escolhe UMA referência do catálogo para a palavra que o vendedor disse. Responda só um JSON: {"referencia": "<uma da lista>"} ou {"referencia": null}. Escolha só entre as referências da LISTA; nunca invente. Se a palavra serve para mais de uma, ou para nenhuma, responda null. Padrões do vidro: sem cor dita é INCOLOR; sem tipo dito é FLOAT (comum); a ordem das palavras não importa.$t$);

-- AS INSTRUCOES DA ETAPA POR FAMILIA: os textos da De Paula (so a etapa 1 de 4 familias), sem o nome da empresa e sem CRLF
DO $carga$
DECLARE v_por uuid; r record; v_texto text;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.id LIMIT 1;
  FOR r IN
    SELECT e.id, e.familia, e.etapa_catalogo_id, e.instrucao FROM public.orcamentista_familia_etapa e
     WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND e.numero = 1 AND btrim(e.instrucao) <> ''
     ORDER BY e.familia
  LOOP
    v_texto := btrim(replace(replace(r.instrucao, E'\r\n', E'\n'), 'da Esquadrias De Paula', 'da empresa'));
    INSERT INTO public.orcamentista_familia_instrucao_catalogo (familia, etapa_catalogo_id, instrucao, atualizado_por)
    VALUES (r.familia, r.etapa_catalogo_id, v_texto, v_por);
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    VALUES (NULL, 'orcamentista_familia_instrucao_catalogo', r.familia, jsonb_build_object('origem', 'instrucao da etapa 1 da De Paula, antes de subir ao catalogo'),
            jsonb_build_object('familia', r.familia, 'etapa_catalogo_id', r.etapa_catalogo_id, 'caracteres', char_length(v_texto)), v_por);
    -- a copia dela fica como esta e passa a "nao alterada" (le o catalogo)
    UPDATE public.orcamentista_familia_etapa SET instrucao_origem = 'CATALOGO', instrucao_base_versao = 1 WHERE id = r.id;
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'orcamentista_familia_etapa', r.id::text, jsonb_build_object('instrucao_origem', NULL),
            jsonb_build_object('instrucao_origem', 'CATALOGO', 'instrucao_base_versao', 1), v_por);
  END LOOP;
  -- instrucao de empresa que nao tem catalogo continua valendo: e dela
  UPDATE public.orcamentista_familia_etapa e SET instrucao_origem = 'EMPRESA', instrucao_alterada_em = now()
   WHERE btrim(e.instrucao) <> '' AND NOT EXISTS (SELECT 1 FROM public.orcamentista_familia_instrucao_catalogo c WHERE c.familia = e.familia AND c.etapa_catalogo_id = e.etapa_catalogo_id);
END
$carga$;

-- O GATILHO: a empresa que grava um texto diferente do catalogo fica marcada EMPRESA, com a versao do catalogo em que se baseou
CREATE OR REPLACE FUNCTION public.orcamentista_familia_etapa_marca_instrucao() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $fn$
DECLARE c public.orcamentista_familia_instrucao_catalogo%ROWTYPE; v_achou boolean;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.instrucao IS NOT DISTINCT FROM OLD.instrucao AND NEW.etapa_catalogo_id IS NOT DISTINCT FROM OLD.etapa_catalogo_id THEN
    RETURN NEW;
  END IF;
  SELECT x.* INTO c FROM public.orcamentista_familia_instrucao_catalogo x WHERE x.familia = NEW.familia AND x.etapa_catalogo_id = NEW.etapa_catalogo_id;
  v_achou := FOUND;
  IF btrim(coalesce(NEW.instrucao, '')) = '' OR (v_achou AND NEW.instrucao = c.instrucao) THEN
    NEW.instrucao_origem := 'CATALOGO';
    NEW.instrucao_alterada_em := NULL;
  ELSE
    NEW.instrucao_origem := 'EMPRESA';
    NEW.instrucao_alterada_em := now();
  END IF;
  NEW.instrucao_base_versao := CASE WHEN v_achou THEN c.versao ELSE NULL END;
  RETURN NEW;
END
$fn$;
REVOKE ALL ON FUNCTION public.orcamentista_familia_etapa_marca_instrucao() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER orcamentista_familia_etapa_marca_instrucao
  BEFORE INSERT OR UPDATE OF instrucao, etapa_catalogo_id ON public.orcamentista_familia_etapa
  FOR EACH ROW EXECUTE FUNCTION public.orcamentista_familia_etapa_marca_instrucao();

-- EDITAR UMA SECAO DO AGENTE (so o texto; a estrutura e do codigo)
CREATE OR REPLACE FUNCTION public.superadmin_gravar_agente_secao(p_por uuid, p_id uuid, p_texto text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $fn$
DECLARE v_texto text := btrim(coalesce(p_texto, '')); v_antes public.orcamentista_agente_secao%ROWTYPE; v_depois jsonb;
BEGIN
  IF p_por IS NULL OR NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = p_por AND u.is_super_admin IS TRUE) THEN
    RAISE EXCEPTION 'o autor da alteracao nao e super admin' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_texto = '' THEN RAISE EXCEPTION 'a secao nao pode ficar vazia: o agente ficaria sem texto. Nada foi gravado.' USING ERRCODE = 'invalid_parameter_value'; END IF;
  IF char_length(v_texto) > 12000 THEN
    RAISE EXCEPTION 'a secao tem % caracteres; o limite e 12000. Nada foi gravado.', char_length(v_texto) USING ERRCODE = 'invalid_parameter_value';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('orcamentista_agente_secao', 0));
  SELECT s.* INTO v_antes FROM public.orcamentista_agente_secao s WHERE s.id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'secao do agente inexistente' USING ERRCODE = 'no_data_found'; END IF;
  IF v_antes.texto = v_texto THEN RAISE EXCEPTION 'nada mudou: o texto e o de agora. Nada foi gravado.' USING ERRCODE = 'invalid_parameter_value'; END IF;
  UPDATE public.orcamentista_agente_secao SET texto = v_texto, versao = versao + 1, atualizado_por = p_por, atualizado_em = now() WHERE id = p_id;
  SELECT to_jsonb(s) INTO v_depois FROM public.orcamentista_agente_secao s WHERE s.id = p_id;
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (NULL, 'orcamentista_agente_secao', p_id::text, jsonb_build_object('orcamentista_agente_secao', to_jsonb(v_antes)), jsonb_build_object('orcamentista_agente_secao', v_depois), p_por);
  RETURN v_depois;
END
$fn$;
REVOKE ALL ON FUNCTION public.superadmin_gravar_agente_secao(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.superadmin_gravar_agente_secao(uuid, uuid, text) TO service_role;

-- GRAVAR A INSTRUCAO DA ETAPA DE UMA FAMILIA (cria ou muda; muda sobe a versao; vazio nao existe)
CREATE OR REPLACE FUNCTION public.superadmin_gravar_instrucao_da_familia(p_por uuid, p_familia text, p_etapa_catalogo_id uuid, p_instrucao text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $fn$
DECLARE v_texto text := btrim(coalesce(p_instrucao, '')); v_antes public.orcamentista_familia_instrucao_catalogo%ROWTYPE; v_existia boolean; v_depois jsonb; v_acao text;
BEGIN
  IF p_por IS NULL OR NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = p_por AND u.is_super_admin IS TRUE) THEN
    RAISE EXCEPTION 'o autor da alteracao nao e super admin' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_familia_catalogo f WHERE f.chave = p_familia) THEN
    RAISE EXCEPTION 'familia inexistente no catalogo' USING ERRCODE = 'no_data_found';
  END IF;
  SELECT c.acao INTO v_acao FROM public.orcamentista_etapa_catalogo c WHERE c.id = p_etapa_catalogo_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'etapa inexistente no catalogo' USING ERRCODE = 'no_data_found'; END IF;
  IF v_acao IS DISTINCT FROM 'GERAR_LEVANTAMENTO' THEN
    RAISE EXCEPTION 'so a etapa que gera o levantamento usa o modelo: a instrucao desta etapa nao teria efeito. Nada foi gravado.' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF v_texto = '' THEN
    RAISE EXCEPTION 'a instrucao nao pode ficar vazia: a familia ficaria sem instrucao e a conversa recusaria. Nada foi gravado.' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF char_length(v_texto) > 4000 THEN
    RAISE EXCEPTION 'a instrucao tem % caracteres; o limite e 4000. Nada foi gravado.', char_length(v_texto) USING ERRCODE = 'invalid_parameter_value';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('orcamentista_familia_instrucao_catalogo', 0));
  SELECT x.* INTO v_antes FROM public.orcamentista_familia_instrucao_catalogo x WHERE x.familia = p_familia AND x.etapa_catalogo_id = p_etapa_catalogo_id FOR UPDATE;
  v_existia := FOUND;
  IF v_existia AND v_antes.instrucao = v_texto THEN RAISE EXCEPTION 'nada mudou: a instrucao e a de agora. Nada foi gravado.' USING ERRCODE = 'invalid_parameter_value'; END IF;
  IF v_existia THEN
    UPDATE public.orcamentista_familia_instrucao_catalogo SET instrucao = v_texto, versao = versao + 1, atualizado_por = p_por, atualizado_em = now()
     WHERE familia = p_familia AND etapa_catalogo_id = p_etapa_catalogo_id;
  ELSE
    INSERT INTO public.orcamentista_familia_instrucao_catalogo (familia, etapa_catalogo_id, instrucao, atualizado_por) VALUES (p_familia, p_etapa_catalogo_id, v_texto, p_por);
  END IF;
  SELECT to_jsonb(x) INTO v_depois FROM public.orcamentista_familia_instrucao_catalogo x WHERE x.familia = p_familia AND x.etapa_catalogo_id = p_etapa_catalogo_id;
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (NULL, 'orcamentista_familia_instrucao_catalogo', p_familia || ':' || p_etapa_catalogo_id::text,
          jsonb_build_object('orcamentista_familia_instrucao_catalogo', CASE WHEN v_existia THEN to_jsonb(v_antes) ELSE NULL END),
          jsonb_build_object('orcamentista_familia_instrucao_catalogo', v_depois), p_por);
  RETURN v_depois;
END
$fn$;
REVOKE ALL ON FUNCTION public.superadmin_gravar_instrucao_da_familia(uuid, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.superadmin_gravar_instrucao_da_familia(uuid, text, uuid, text) TO service_role;

DO $verifica$
DECLARE n int;
BEGIN
  IF (SELECT count(*) FROM public.orcamentista_agente_catalogo) <> 4 THEN RAISE EXCEPTION '0135 verifica: esperava 4 agentes'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_agente_secao) <> 19 THEN RAISE EXCEPTION '0135 verifica: esperava 19 secoes'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_familia_instrucao_catalogo) <> 4 THEN RAISE EXCEPTION '0135 verifica: esperava 4 instrucoes de familia'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_familia_instrucao_catalogo WHERE instrucao ~* 'de paula') THEN RAISE EXCEPTION '0135 verifica: o nome da empresa ficou no catalogo'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_familia_instrucao_catalogo WHERE instrucao ~ E'\r') THEN RAISE EXCEPTION '0135 verifica: CRLF no catalogo'; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_familia_etapa WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND instrucao_origem = 'CATALOGO' AND instrucao_base_versao = 1 AND numero = 1;
  IF n <> 4 THEN RAISE EXCEPTION '0135 verifica: as 4 etapas da De Paula deviam estar marcadas CATALOGO; achei %', n; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_familia_etapa WHERE instrucao_origem = 'EMPRESA') THEN RAISE EXCEPTION '0135 verifica: nenhuma etapa devia estar marcada EMPRESA'; END IF;
  FOR n IN SELECT 1 FROM unnest(ARRAY['orcamentista_agente_catalogo', 'orcamentista_agente_secao', 'orcamentista_familia_instrucao_catalogo']) t
            WHERE has_table_privilege('anon', 'public.' || t, 'SELECT') OR has_table_privilege('authenticated', 'public.' || t, 'SELECT') LOOP
    RAISE EXCEPTION '0135 verifica: tabela nova legivel por anon/authenticated';
  END LOOP;
  IF has_function_privilege('authenticated', 'public.superadmin_gravar_agente_secao(uuid, uuid, text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.superadmin_gravar_instrucao_da_familia(uuid, text, uuid, text)', 'EXECUTE') THEN
    RAISE EXCEPTION '0135 verifica: funcao executavel por authenticated';
  END IF;
END
$verifica$;

COMMIT;
