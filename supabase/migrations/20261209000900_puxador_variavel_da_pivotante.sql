-- O PUXADOR E VARIAVEL DO ITEM DA PORTA PIVOTANTE (dono do produto, 09/12/2026): "Eu defino como regra que o puxador deve estar descrito como uma
-- variavel dentro do item da porta pivotante." Componente (perfil, rolete, peca que forma a esquadria) nao e variavel; variavel e o que pode ser um
-- OU outro (vidro, puxador). A pivotante traz rolete + puxador; define-se o TAMANHO (400, 600, 800, 1000, 1200 mm) e o ACABAMENTO; fechadura com
-- macaneta so quando o vendedor diz. Cai a regra antiga "PUXADOR ESPECIAL ... entra como ADICIONAL no fim da proposta".
-- CATALOGO GLOBAL, sem dado de conta: UPDATE so de duas secoes, versao + 1, e uma linha de log por secao.
--  - LEVANTAMENTO/ANTES, ordem 16 ("Passo 6: o que perguntar (padroes)");
--  - CROQUI/UNICO, ordem 22 (o criterio 8, a pivotante).
-- Sem DROP, sem DELETE.
-- GUARDA (aborta sem gravar): cada secao e uma so e tem o md5 medido em producao em 09/12/2026 (06786d81cb6fa1a2e5825b04d51d3853 e
-- 66fcac58a5eeee067dfaa8048c4f0aa2; o super admin pode te-las editado).
-- VERIFICA: os md5 novos (5624bb31b7de3e4d8b69a77f5710851b e 39eab9a649d2734e0606f32599fb3f99), as versoes +1 e os 2 logs.
BEGIN;

DO $guarda$
BEGIN
  IF (SELECT count(*) FROM public.orcamentista_agente_secao WHERE agente = 'LEVANTAMENTO' AND slot = 'ANTES' AND ordem = 16) <> 1 THEN
    RAISE EXCEPTION 'puxador guarda: esperava 1 secao LEVANTAMENTO/ANTES/16. Nada foi gravado.'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI' AND slot = 'UNICO') <> 1 THEN
    RAISE EXCEPTION 'puxador guarda: esperava 1 secao CROQUI/UNICO. Nada foi gravado.'; END IF;
  IF (SELECT md5(texto) FROM public.orcamentista_agente_secao WHERE agente = 'LEVANTAMENTO' AND slot = 'ANTES' AND ordem = 16) IS DISTINCT FROM '06786d81cb6fa1a2e5825b04d51d3853' THEN
    RAISE EXCEPTION 'puxador guarda: o texto da secao LEVANTAMENTO 16 foi editado (md5 %). Nada foi gravado.', (SELECT md5(texto) FROM public.orcamentista_agente_secao WHERE agente = 'LEVANTAMENTO' AND slot = 'ANTES' AND ordem = 16); END IF;
  IF (SELECT md5(texto) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI' AND slot = 'UNICO') IS DISTINCT FROM '66fcac58a5eeee067dfaa8048c4f0aa2' THEN
    RAISE EXCEPTION 'puxador guarda: o texto da secao CROQUI foi editado (md5 %). Nada foi gravado.', (SELECT md5(texto) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI' AND slot = 'UNICO'); END IF;
END
$guarda$;

DO $carga$
DECLARE v_por uuid; v_id uuid; v_antes jsonb;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.id LIMIT 1;
  -- LEVANTAMENTO 16
  SELECT s.id, to_jsonb(s) INTO v_id, v_antes FROM public.orcamentista_agente_secao s WHERE s.agente = 'LEVANTAMENTO' AND s.slot = 'ANTES' AND s.ordem = 16 FOR UPDATE;
  UPDATE public.orcamentista_agente_secao SET versao = versao + 1, atualizado_por = v_por, atualizado_em = now(), texto = $t$PASSO 6 · O QUE PERGUNTAR
NÃO PERGUNTE PADRÃO: instalação (desnível — a variável ID), "ciente" (HI) e as demais confirmações, arremate, guarnição, fecho, cremona, roldana, interlock e maçaneta padrão valem pela política da empresa, em silêncio — nem para confirmar. O que NÃO é padrão e SÓ ele se pergunta, numa mensagem só: (1) PERSIANA: manual ou motorizada? (motorizada: o lado do motor, olhando de dentro para fora; manual: o lado da fita/recolhedor, de dentro); (2) PORTA PIVOTANTE: o PUXADOR é variável do item — a pivotante já vem com rolete + puxador (não pergunte isso); pergunte SEMPRE o TAMANHO do puxador (400, 600, 800, 1000 ou 1200 mm) e o ACABAMENTO (polido, cromado, cromo acetinado, preto, branco…), salvo o que o vendedor, a planta ou o relatório já disseram. Fechadura com maçaneta no lugar do puxador só quando o vendedor disser; (3) o LADO DE ABERTURA onde a tipologia exige (giro, pivotante, oscilo-batente), e o lado da tela. Todo lado é visto de DENTRO para FORA. PERSIANA LARGA: o divisor e o acionamento dos dois lados saem pela largura (acima de 1800 mm) — NÃO pergunte; só o que o vendedor disser prevalece.
Se o vendedor disser "depois", NÃO insista: registre na observação do item "a definir: <o que falta>" (ex.: "a definir: puxador (tamanho e acabamento)") — ela aparece na linha OBS do item. PUXADOR É VARIÁVEL DO ITEM, NUNCA ADICIONAL: quando a tipologia tem as escolhas do puxador (fechamento, tamanho, acabamento), registre-as em escolhas, na própria esquadria; quando não tem, o que ele disser (puxador 1000 mm cromado, fechadura com maçaneta) vai na observação do item, em poucas palavras. O puxador aparece no item da porta, no levantamento e na proposta — nunca como adicional no fim da proposta.
- confirma: só quando a pergunta em aberto pede confirmação ou AUTORIZAÇÃO (a medida fora do limite) — true se ele confirmou ou autorizou ("sim", "pode", "confirmo", "autorizo", "pode fabricar"), false se negou. Senão, omita.$t$
   WHERE id = v_id;
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (NULL, 'orcamentista_agente_secao', v_id::text, jsonb_build_object('orcamentista_agente_secao', v_antes),
          jsonb_build_object('orcamentista_agente_secao', (SELECT to_jsonb(s) FROM public.orcamentista_agente_secao s WHERE s.id = v_id), 'origem', '20261209000900'), v_por);
  -- CROQUI
  SELECT s.id, to_jsonb(s) INTO v_id, v_antes FROM public.orcamentista_agente_secao s WHERE s.agente = 'CROQUI' AND s.slot = 'UNICO' FOR UPDATE;
  UPDATE public.orcamentista_agente_secao SET versao = versao + 1, atualizado_por = v_por, atualizado_em = now(), texto = $t$SE A IMAGEM OU O PDF FOR UMA PLANTA BAIXA (croqui da casa ou da obra), faça dela o levantamento de TODAS as aberturas, seguindo estes critérios:
1. O QUE É ABERTURA. Cada vão desenhado na parede com uma anotação de medida junto é uma esquadria. NÃO são esquadria: PILAR (ex.: "PILAR 35X35"), marcas de corte (letras A, B com seta), cotas (números soltos como 4.85 ou 0.15), níveis (0,60; -0,15), áreas ("área: 10,20 m²"), piso, móveis, louças, muros, cercas, rampas e meio-fio.
2. A ANOTAÇÃO. "LxA\P", "LxA/P" ou "1,50x1,40/1,00" é LARGURA x ALTURA e PEITORIL. Números inteiros estão em centímetros (150X140\100 = 1500 x 1400 mm, peitoril 1000 mm); com vírgula, em metros. Converta para mm. O peitoril NÃO é medida da esquadria e não vai em campo nenhum. A anotação pode estar escrita na vertical, ao lado da parede: vale igual. Códigos como J1, J2, P1, PJ1 remetem ao QUADRO DE ESQUADRIAS do desenho, quando houver: a medida e a descrição vêm dele; sem quadro, da anotação junto da abertura.
3. PORTA OU JANELA. Com peitoril é JANELA; sem peitoril é PORTA. Altura 210 sem peitoril, largura de 60 a 90: porta de passagem. Altura 240 sem peitoril: porta externa ou porta-janela (de correr quando o desenho mostra folhas paralelas). Janela pequena e alta (até 80 x 80, peitoril de 150 ou mais) em banheiro: janela de ventilação (basculante ou maxim-ar). Letras desenhadas na abertura dizem a divisão: "M" é a parte maxim-ar (em cima) e "F" é a parte fixa (embaixo) — uma esquadria só, maxim-ar com fixo.
4. EXTERNA OU INTERNA. Abertura em parede que dá para fora (pátio, recuo, varanda/área, rua) é EXTERNA. Abertura em parede entre dois cômodos é PORTA INTERNA. Porta interna com anotação de medida (ex.: 80X210) entra no levantamento como as outras; só com o arco, sem anotação: pergunte UMA vez se entra. Se o vendedor disse "só as externas" (ou "só as internas"), deixe as outras de fora.
5. AMBIENTE. É o cômodo cujo nome está escrito dentro do contorno onde a abertura está, copiado como está escrito ("Dormitório", "Banho", "Área de Serviço"). Porta entre circulação e cômodo: o ambiente é o cômodo (dormitório, banho, escritório), nunca a circulação. Abertura entre um cômodo fechado e a varanda/área: o cômodo fechado.
6. CONTAGEM. Conte cada abertura do desenho uma vez. Aberturas com a MESMA largura, altura e peitoril e o mesmo tipo (porta ou janela) são UMA esquadria, com a quantidade somada e a quantidade de cada ambiente (ambientes). NUNCA lance a mesma medida em duas linhas de 1. No fim, confira que a soma das quantidades é o total de aberturas contadas, e que a soma dos ambientes de cada esquadria é a quantidade dela.
7. CARIMBO. O quadro de título não tem esquadria. O PROPRIETÁRIO escrito nele é o cliente quando o vendedor não disse outro; responsável técnico, arquiteto, desenhista, CAU, telefone e e-mail não são cliente. O endereço da OBRA é o endereço do cliente. Não copie CPF, CNPJ nem RG.
8. TIPOLOGIA. A planta quase nunca diz a tipologia. Escolha da lista do motor só quando o desenho ou a anotação dizem (folhas de correr, arco de giro, "maxim-ar") ou pelo padrão do ambiente da empresa; sem isso, NÃO escolha: deixe a tipologia vazia, e o sistema pergunta. Porta PIVOTANTE: o puxador é variável da porta (vem com rolete); pergunte SEMPRE o tamanho (400, 600, 800, 1000 ou 1200 mm) e o acabamento do puxador, salvo se o desenho, o relatório ou o vendedor já os disseram. Cor e vidro que a planta não diz também ficam vazios.
9. COMO REGISTRAR. Você não escreve a lista para o vendedor: o sistema a monta a partir de itens e pergunta, numa mensagem só, o que falta em cada um. Por isso registre em itens, na ordem — primeiro as externas, depois as portas internas —, cada esquadria com largura, altura, quantidade e ambientes. Copie o texto da planta em texto_da_imagem. A porta interna só com o arco, sem anotação, fica fora de itens: diga na fala, sem número, que essas portas ficaram de fora e pergunte se entram.
10. NUNCA meça na escala do desenho, nunca complete nem arredonde número: medida que não está escrita ou não está legível fica de fora e vira pergunta.
11. A LINHA E O MOTOR. A linha dita (ex.: "linha 25", "Belíssima 65") só vale se o motor tem a tipologia nela: confira com conferir_tipologia. A linha que não tem a tipologia pedida (ex.: janela de correr) vira pergunta — nunca troque de linha sozinho.
SE A IMAGEM FOR O RELATÓRIO DE MEDIÇÃO (a planilha da empresa, preenchida à mão), leia assim:
- Cada linha é uma esquadria: Qtd, Largura e Altura (em centímetros: converta para mm) e o Ambiente.
- As seções são PVC, Alumínio e Adicionais: o "X" na coluna diz a família e o tipo (vidros de correr, maxim-ar, fixo, portinhola, porta de giro, pivotante...). O que está escrito na linha (ex.: "LINHA 25", "Belíssima 65") é a linha dela; o que está escrito embaixo da tabela (ex.: "ALUMÍNIO BRANCO LINHA 25") vale para todas as linhas que não dizem outro.
- Na coluna Vidros dos Adicionais, "6T" é vidro temperado 6 mm (o número é a espessura; "T", temperado).
- Desenho ou anotação na linha (seta, "M", "F", "+ puxador 1000 mm") é parte do pedido daquela esquadria: copie em obs.
SE VIEREM A PLANTA E O RELATÓRIO (ou a planta e o texto do vendedor) NA MESMA MENSAGEM: o relatório (ou o que o vendedor disse) manda no tipo, na linha, na cor e no vidro; a planta confere as medidas e os ambientes. Cruze os dois ANTES de registrar: o vão que está na planta e não no relatório, e o que está no relatório com medida diferente da planta, viram pergunta — todas juntas, numa mensagem só, antes de fechar o levantamento.$t$
   WHERE id = v_id;
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (NULL, 'orcamentista_agente_secao', v_id::text, jsonb_build_object('orcamentista_agente_secao', v_antes),
          jsonb_build_object('orcamentista_agente_secao', (SELECT to_jsonb(s) FROM public.orcamentista_agente_secao s WHERE s.id = v_id), 'origem', '20261209000900'), v_por);
END
$carga$;

DO $verifica$
BEGIN
  IF (SELECT md5(texto) FROM public.orcamentista_agente_secao WHERE agente = 'LEVANTAMENTO' AND slot = 'ANTES' AND ordem = 16) IS DISTINCT FROM '5624bb31b7de3e4d8b69a77f5710851b' THEN
    RAISE EXCEPTION 'puxador verifica: o texto novo da secao LEVANTAMENTO 16'; END IF;
  IF (SELECT md5(texto) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI' AND slot = 'UNICO') IS DISTINCT FROM '39eab9a649d2734e0606f32599fb3f99' THEN
    RAISE EXCEPTION 'puxador verifica: o texto novo da secao CROQUI'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_agente_secao s JOIN public.superadmin_alteracao_log l ON l.chave = s.id::text AND l.depois ->> 'origem' = '20261209000900'
              WHERE s.versao <> (l.antes -> 'orcamentista_agente_secao' ->> 'versao')::int + 1) THEN
    RAISE EXCEPTION 'puxador verifica: as versoes'; END IF;
  IF (SELECT count(*) FROM public.superadmin_alteracao_log WHERE depois ->> 'origem' = '20261209000900') <> 2 THEN
    RAISE EXCEPTION 'puxador verifica: os 2 logs'; END IF;
  RAISE NOTICE 'puxador: LEVANTAMENTO 16 md5 5624bb31b7de3e4d8b69a77f5710851b; CROQUI md5 39eab9a649d2734e0606f32599fb3f99';
END
$verifica$;

COMMIT;
