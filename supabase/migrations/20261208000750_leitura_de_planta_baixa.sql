-- A LEITURA DE PLANTA BAIXA, criterio a criterio (dono do produto, 08/12/2026): o texto do agente CROQUI ("Leitura de croqui", slot UNICO) passa a
-- ser a lista de criterios da leitura de referencia (o que e abertura, a anotacao LxA\P, porta ou janela, externa ou interna, ambiente, CONTAGEM
-- agrupada, carimbo, tipologia, como registrar, nunca medir na escala). So dado do catalogo global (sem tenant). Sem DROP, sem DELETE, sem INSERT de
-- secao: um UPDATE da secao CROQUI/UNICO (texto, versao + 1, atualizado_por, atualizado_em) e uma linha no superadmin_alteracao_log, como faz a
-- funcao superadmin_gravar_agente_secao.
-- PRESSUPOE a 20261208000300 (o agente CROQUI). Medido em producao em 08/12/2026 (so leitura): 1 secao CROQUI, versao 1, md5 do texto
-- 1bab3d0ce6711b2f96c9cf4cbd893954 (o da 20261208000300); 22 secoes no catalogo.
-- GUARDA (aborta sem gravar): a secao CROQUI/UNICO nao e uma so, ou o texto dela nao tem o md5 da 20261208000300 (o super admin pode te-lo editado:
-- nesse caso a migracao nao sobrescreve o que ele escreveu).
-- VERIFICA: 22 secoes, o md5 do texto novo (1be6d2c6b2592217576fcd1d2dd26fee), a versao subiu 1, e o log desta migracao.
BEGIN;

DO $guarda$
BEGIN
  IF (SELECT count(*) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI' AND slot = 'UNICO') <> 1 THEN
    RAISE EXCEPTION 'croqui v2 guarda: esperava 1 secao CROQUI/UNICO; ha %. Nada foi gravado.', (SELECT count(*) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI' AND slot = 'UNICO'); END IF;
  IF (SELECT md5(texto) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI' AND slot = 'UNICO') IS DISTINCT FROM '1bab3d0ce6711b2f96c9cf4cbd893954' THEN
    RAISE EXCEPTION 'croqui v2 guarda: o texto da secao CROQUI nao e o da 20261208000300 (md5 %): foi editado. Nada foi gravado.', (SELECT md5(texto) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI' AND slot = 'UNICO'); END IF;
END
$guarda$;

DO $carga$
DECLARE v_por uuid; v_id uuid; v_antes jsonb;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.id LIMIT 1;
  SELECT s.id, to_jsonb(s) INTO v_id, v_antes FROM public.orcamentista_agente_secao s WHERE s.agente = 'CROQUI' AND s.slot = 'UNICO' FOR UPDATE;
  UPDATE public.orcamentista_agente_secao SET versao = versao + 1, atualizado_por = v_por, atualizado_em = now(), texto = $t$SE A IMAGEM OU O PDF FOR UMA PLANTA BAIXA (croqui da casa ou da obra), faça dela o levantamento de TODAS as aberturas, seguindo estes critérios:
1. O QUE É ABERTURA. Cada vão desenhado na parede com uma anotação de medida junto é uma esquadria. NÃO são esquadria: PILAR (ex.: "PILAR 35X35"), marcas de corte (letras A, B com seta), cotas (números soltos como 4.85 ou 0.15), níveis (0,60; -0,15), áreas ("área: 10,20 m²"), piso, móveis, louças, muros, cercas, rampas e meio-fio.
2. A ANOTAÇÃO. "LxA\P", "LxA/P" ou "1,50x1,40/1,00" é LARGURA x ALTURA e PEITORIL. Números inteiros estão em centímetros (150X140\100 = 1500 x 1400 mm, peitoril 1000 mm); com vírgula, em metros. Converta para mm. O peitoril NÃO é medida da esquadria e não vai em campo nenhum. A anotação pode estar escrita na vertical, ao lado da parede: vale igual. Códigos como J1, J2, P1, PJ1 remetem ao QUADRO DE ESQUADRIAS do desenho, quando houver: a medida e a descrição vêm dele; sem quadro, da anotação junto da abertura.
3. PORTA OU JANELA. Com peitoril é JANELA; sem peitoril é PORTA. Altura 210 sem peitoril, largura de 60 a 90: porta de passagem. Altura 240 sem peitoril: porta externa ou porta-janela (de correr quando o desenho mostra folhas paralelas). Janela pequena e alta (até 80 x 80, peitoril de 150 ou mais) em banheiro: janela de ventilação (basculante ou maxim-ar).
4. EXTERNA OU INTERNA. Abertura em parede que dá para fora (pátio, recuo, varanda/área, rua) é EXTERNA. Abertura em parede entre dois cômodos é PORTA INTERNA. Porta interna com anotação de medida (ex.: 80X210) entra no levantamento como as outras; só com o arco, sem anotação: pergunte UMA vez se entra. Se o vendedor disse "só as externas" (ou "só as internas"), deixe as outras de fora.
5. AMBIENTE. É o cômodo cujo nome está escrito dentro do contorno onde a abertura está, copiado como está escrito ("Dormitório", "Banho", "Área de Serviço"). Porta entre circulação e cômodo: o ambiente é o cômodo (dormitório, banho, escritório), nunca a circulação. Abertura entre um cômodo fechado e a varanda/área: o cômodo fechado.
6. CONTAGEM. Conte cada abertura do desenho uma vez. Aberturas com a MESMA largura, altura e peitoril e o mesmo tipo (porta ou janela) são UMA esquadria, com a quantidade somada e a quantidade de cada ambiente (ambientes). NUNCA lance a mesma medida em duas linhas de 1. No fim, confira que a soma das quantidades é o total de aberturas contadas, e que a soma dos ambientes de cada esquadria é a quantidade dela.
7. CARIMBO. O quadro de título não tem esquadria. O PROPRIETÁRIO escrito nele é o cliente quando o vendedor não disse outro; responsável técnico, arquiteto, desenhista, CAU, telefone e e-mail não são cliente. O endereço da OBRA é o endereço do cliente. Não copie CPF, CNPJ nem RG.
8. TIPOLOGIA. A planta quase nunca diz a tipologia. Escolha da lista do motor só quando o desenho ou a anotação dizem (folhas de correr, arco de giro, "maxim-ar") ou pelo padrão do ambiente da empresa; sem isso, NÃO escolha: deixe a tipologia vazia, e o sistema pergunta. Cor e vidro que a planta não diz também ficam vazios.
9. COMO REGISTRAR. Você não escreve a lista para o vendedor: o sistema a monta a partir de itens e pergunta, numa mensagem só, o que falta em cada um. Por isso registre em itens, na ordem — primeiro as externas, depois as portas internas —, cada esquadria com largura, altura, quantidade e ambientes. Copie o texto da planta em texto_da_imagem. A porta interna só com o arco, sem anotação, fica fora de itens: diga na fala, sem número, que essas portas ficaram de fora e pergunte se entram.
10. NUNCA meça na escala do desenho, nunca complete nem arredonde número: medida que não está escrita ou não está legível fica de fora e vira pergunta.$t$
   WHERE id = v_id;
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (NULL, 'orcamentista_agente_secao', v_id::text,
          jsonb_build_object('orcamentista_agente_secao', v_antes),
          jsonb_build_object('orcamentista_agente_secao', (SELECT to_jsonb(s) FROM public.orcamentista_agente_secao s WHERE s.id = v_id), 'origem', '20261208000750'), v_por);
END
$carga$;

DO $verifica$
BEGIN
  IF (SELECT count(*) FROM public.orcamentista_agente_secao) <> 22 THEN RAISE EXCEPTION 'croqui v2 verifica: esperava 22 secoes'; END IF;
  IF (SELECT md5(texto) FROM public.orcamentista_agente_secao WHERE agente = 'CROQUI' AND slot = 'UNICO') IS DISTINCT FROM '1be6d2c6b2592217576fcd1d2dd26fee' THEN
    RAISE EXCEPTION 'croqui v2 verifica: o texto novo da secao CROQUI nao e o esperado'; END IF;
  IF (SELECT s.versao FROM public.orcamentista_agente_secao s WHERE s.agente = 'CROQUI' AND s.slot = 'UNICO')
     <> (SELECT (l.antes -> 'orcamentista_agente_secao' ->> 'versao')::int + 1 FROM public.superadmin_alteracao_log l
          WHERE l.tabela = 'orcamentista_agente_secao' AND l.depois ->> 'origem' = '20261208000750') THEN
    RAISE EXCEPTION 'croqui v2 verifica: a versao'; END IF;
  IF (SELECT count(*) FROM public.superadmin_alteracao_log WHERE tabela = 'orcamentista_agente_secao' AND depois ->> 'origem' = '20261208000750') <> 1 THEN
    RAISE EXCEPTION 'croqui v2 verifica: o log'; END IF;
  RAISE NOTICE 'croqui v2: texto da secao CROQUI gravado, md5 1be6d2c6b2592217576fcd1d2dd26fee';
END
$verifica$;

COMMIT;
