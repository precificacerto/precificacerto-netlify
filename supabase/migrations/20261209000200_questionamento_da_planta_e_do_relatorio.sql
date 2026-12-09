-- O QUESTIONAMENTO ANTES DO LEVANTAMENTO (dono do produto, 09/12/2026, caso Anderson / Presidente Lucena): "Esse modelo de questionamento deve existir
-- pelo agente antes do levantamento." Duas partes, numa transacao:
--  (A) CATALOGO GLOBAL: o texto do agente CROQUI (secao UNICO) ganha o "M"/"F" desenhado na abertura (maxim-ar em cima, fixo embaixo), o puxador
--      perguntado sempre na pivotante, o criterio 11 (a linha so vale se o motor tem a tipologia nela; senao, pergunta) e a leitura do RELATORIO DE
--      MEDICAO preenchido a mao (as secoes PVC / Aluminio / Adicionais, o "X", a linha escrita, "6T" = temperado 6 mm) e o cruzamento planta x
--      relatorio antes de registrar. UPDATE so da secao CROQUI/UNICO, versao + 1, e o log.
--  (B) DADO DE CONTA — GRAVA 6 LINHAS DA DE PAULA (tenant 20e08592-f957-4e72-b7eb-251387e34eb9) em orcamentista_padrao_ambiente: os ambientes
--      Banho, Banho Suite, Banho Social, Banheiro, Lavabo e WC com vidro padrao "mini boreal 4 mm" e tipologia usual "maxim-ar". Dono do produto:
--      "Suite, lavabo e banheiro, normalmente e miniboreal" (e o maxim-ar da janela de banheiro). E PONTO DE PARTIDA, nao regra: o que o vendedor
--      ou o relatorio disserem vence (leitura-de-croqui.ts). Uma linha de log por ambiente.
-- Sem DROP, sem DELETE.
-- GUARDA (aborta sem gravar): a secao CROQUI/UNICO nao e uma so, ou o texto dela nao tem o md5 da 20261208000750 (1be6d2c6...; o super admin pode
-- te-lo editado); a empresa nao existe; algum dos 6 ambientes ja tem padrao gravado nela.
-- VERIFICA: o md5 do texto novo (66fcac58a5eeee067dfaa8048c4f0aa2), a versao subiu 1, as 6 linhas da empresa com os valores, e os 7 logs.
BEGIN;

DO $guarda$
BEGIN
  IF (SELECT count(*) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI' AND slot = 'UNICO') <> 1 THEN
    RAISE EXCEPTION 'questionamento guarda: esperava 1 secao CROQUI/UNICO. Nada foi gravado.'; END IF;
  IF (SELECT md5(texto) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI' AND slot = 'UNICO') IS DISTINCT FROM '1be6d2c6b2592217576fcd1d2dd26fee' THEN
    RAISE EXCEPTION 'questionamento guarda: o texto da secao CROQUI nao e o da 20261208000750 (md5 %): foi editado. Nada foi gravado.', (SELECT md5(texto) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI' AND slot = 'UNICO'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = '20e08592-f957-4e72-b7eb-251387e34eb9') THEN
    RAISE EXCEPTION 'questionamento guarda: a empresa 20e08592-f957-4e72-b7eb-251387e34eb9 nao existe. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_padrao_ambiente WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND ambiente IN ($a$Banho$a$, $a$Banho Suíte$a$, $a$Banho Social$a$, $a$Banheiro$a$, $a$Lavabo$a$, $a$WC$a$)) THEN
    RAISE EXCEPTION 'questionamento guarda: a empresa ja tem padrao para algum destes ambientes. Nada foi gravado.'; END IF;
END
$guarda$;

DO $carga$
DECLARE v_por uuid; v_id uuid; v_antes jsonb; r record;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.id LIMIT 1;
  -- (A) o texto do CROQUI
  SELECT s.id, to_jsonb(s) INTO v_id, v_antes FROM public.orcamentista_agente_secao s WHERE s.agente = 'CROQUI' AND s.slot = 'UNICO' FOR UPDATE;
  UPDATE public.orcamentista_agente_secao SET versao = versao + 1, atualizado_por = v_por, atualizado_em = now(), texto = $t$SE A IMAGEM OU O PDF FOR UMA PLANTA BAIXA (croqui da casa ou da obra), faça dela o levantamento de TODAS as aberturas, seguindo estes critérios:
1. O QUE É ABERTURA. Cada vão desenhado na parede com uma anotação de medida junto é uma esquadria. NÃO são esquadria: PILAR (ex.: "PILAR 35X35"), marcas de corte (letras A, B com seta), cotas (números soltos como 4.85 ou 0.15), níveis (0,60; -0,15), áreas ("área: 10,20 m²"), piso, móveis, louças, muros, cercas, rampas e meio-fio.
2. A ANOTAÇÃO. "LxA\P", "LxA/P" ou "1,50x1,40/1,00" é LARGURA x ALTURA e PEITORIL. Números inteiros estão em centímetros (150X140\100 = 1500 x 1400 mm, peitoril 1000 mm); com vírgula, em metros. Converta para mm. O peitoril NÃO é medida da esquadria e não vai em campo nenhum. A anotação pode estar escrita na vertical, ao lado da parede: vale igual. Códigos como J1, J2, P1, PJ1 remetem ao QUADRO DE ESQUADRIAS do desenho, quando houver: a medida e a descrição vêm dele; sem quadro, da anotação junto da abertura.
3. PORTA OU JANELA. Com peitoril é JANELA; sem peitoril é PORTA. Altura 210 sem peitoril, largura de 60 a 90: porta de passagem. Altura 240 sem peitoril: porta externa ou porta-janela (de correr quando o desenho mostra folhas paralelas). Janela pequena e alta (até 80 x 80, peitoril de 150 ou mais) em banheiro: janela de ventilação (basculante ou maxim-ar). Letras desenhadas na abertura dizem a divisão: "M" é a parte maxim-ar (em cima) e "F" é a parte fixa (embaixo) — uma esquadria só, maxim-ar com fixo.
4. EXTERNA OU INTERNA. Abertura em parede que dá para fora (pátio, recuo, varanda/área, rua) é EXTERNA. Abertura em parede entre dois cômodos é PORTA INTERNA. Porta interna com anotação de medida (ex.: 80X210) entra no levantamento como as outras; só com o arco, sem anotação: pergunte UMA vez se entra. Se o vendedor disse "só as externas" (ou "só as internas"), deixe as outras de fora.
5. AMBIENTE. É o cômodo cujo nome está escrito dentro do contorno onde a abertura está, copiado como está escrito ("Dormitório", "Banho", "Área de Serviço"). Porta entre circulação e cômodo: o ambiente é o cômodo (dormitório, banho, escritório), nunca a circulação. Abertura entre um cômodo fechado e a varanda/área: o cômodo fechado.
6. CONTAGEM. Conte cada abertura do desenho uma vez. Aberturas com a MESMA largura, altura e peitoril e o mesmo tipo (porta ou janela) são UMA esquadria, com a quantidade somada e a quantidade de cada ambiente (ambientes). NUNCA lance a mesma medida em duas linhas de 1. No fim, confira que a soma das quantidades é o total de aberturas contadas, e que a soma dos ambientes de cada esquadria é a quantidade dela.
7. CARIMBO. O quadro de título não tem esquadria. O PROPRIETÁRIO escrito nele é o cliente quando o vendedor não disse outro; responsável técnico, arquiteto, desenhista, CAU, telefone e e-mail não são cliente. O endereço da OBRA é o endereço do cliente. Não copie CPF, CNPJ nem RG.
8. TIPOLOGIA. A planta quase nunca diz a tipologia. Escolha da lista do motor só quando o desenho ou a anotação dizem (folhas de correr, arco de giro, "maxim-ar") ou pelo padrão do ambiente da empresa; sem isso, NÃO escolha: deixe a tipologia vazia, e o sistema pergunta. Porta PIVOTANTE: pergunte SEMPRE o puxador (modelo e tamanho), salvo se o desenho ou o vendedor já o disseram. Cor e vidro que a planta não diz também ficam vazios.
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
          jsonb_build_object('orcamentista_agente_secao', (SELECT to_jsonb(s) FROM public.orcamentista_agente_secao s WHERE s.id = v_id), 'origem', '20261209000200'), v_por);
  -- (B) o padrao por ambiente da De Paula
  INSERT INTO public.orcamentista_padrao_ambiente (tenant_id, ambiente, vidro_padrao, tipologia_usual) VALUES
    ('20e08592-f957-4e72-b7eb-251387e34eb9', $a$Banho$a$, 'mini boreal 4 mm', 'maxim-ar'),
    ('20e08592-f957-4e72-b7eb-251387e34eb9', $a$Banho Suíte$a$, 'mini boreal 4 mm', 'maxim-ar'),
    ('20e08592-f957-4e72-b7eb-251387e34eb9', $a$Banho Social$a$, 'mini boreal 4 mm', 'maxim-ar'),
    ('20e08592-f957-4e72-b7eb-251387e34eb9', $a$Banheiro$a$, 'mini boreal 4 mm', 'maxim-ar'),
    ('20e08592-f957-4e72-b7eb-251387e34eb9', $a$Lavabo$a$, 'mini boreal 4 mm', 'maxim-ar'),
    ('20e08592-f957-4e72-b7eb-251387e34eb9', $a$WC$a$, 'mini boreal 4 mm', 'maxim-ar');
  UPDATE public.orcamentista_padrao_ambiente SET atualizado_por = v_por WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND ambiente IN ($a$Banho$a$, $a$Banho Suíte$a$, $a$Banho Social$a$, $a$Banheiro$a$, $a$Lavabo$a$, $a$WC$a$);
  FOR r IN SELECT p.* FROM public.orcamentista_padrao_ambiente p WHERE p.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND p.ambiente IN ($a$Banho$a$, $a$Banho Suíte$a$, $a$Banho Social$a$, $a$Banheiro$a$, $a$Lavabo$a$, $a$WC$a$) LOOP
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'orcamentista_padrao_ambiente', r.ambiente, NULL, jsonb_build_object('orcamentista_padrao_ambiente', to_jsonb(r), 'origem', '20261209000200'), v_por);
  END LOOP;
END
$carga$;

DO $verifica$
BEGIN
  IF (SELECT md5(texto) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI' AND slot = 'UNICO') IS DISTINCT FROM '66fcac58a5eeee067dfaa8048c4f0aa2' THEN
    RAISE EXCEPTION 'questionamento verifica: o texto novo da secao CROQUI nao e o esperado'; END IF;
  IF (SELECT s.versao FROM public.orcamentista_agente_secao s WHERE s.agente = 'CROQUI' AND s.slot = 'UNICO')
     <> (SELECT (l.antes -> 'orcamentista_agente_secao' ->> 'versao')::int + 1 FROM public.superadmin_alteracao_log l
          WHERE l.tabela = 'orcamentista_agente_secao' AND l.depois ->> 'origem' = '20261209000200') THEN
    RAISE EXCEPTION 'questionamento verifica: a versao'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_padrao_ambiente WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND ambiente IN ($a$Banho$a$, $a$Banho Suíte$a$, $a$Banho Social$a$, $a$Banheiro$a$, $a$Lavabo$a$, $a$WC$a$)
        AND vidro_padrao = 'mini boreal 4 mm' AND tipologia_usual = 'maxim-ar') <> 6 THEN
    RAISE EXCEPTION 'questionamento verifica: os 6 padroes da empresa'; END IF;
  IF (SELECT count(*) FROM public.superadmin_alteracao_log WHERE depois ->> 'origem' = '20261209000200') <> 7 THEN
    RAISE EXCEPTION 'questionamento verifica: os 7 logs'; END IF;
  RAISE NOTICE 'questionamento: CROQUI md5 66fcac58a5eeee067dfaa8048c4f0aa2; 6 padroes de ambiente da De Paula';
END
$verifica$;

COMMIT;
