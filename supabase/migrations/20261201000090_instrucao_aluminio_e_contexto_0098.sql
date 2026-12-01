-- 20261201000090 - instrucao da etapa 1 da familia ALUMINIO e duas alteracoes no contexto do atendimento (pedido 0098, PO, 01/12/2026).
--
-- O QUE FAZ (so o tenant De Paula 20e08592-f957-4e72-b7eb-251387e34eb9):
--   1. `orcamentista_familia_etapa`: familia ALUMINIO, numero 1, `instrucao` = o texto escrito e revisado pelo chat (3644 caracteres, teto 4000).
--      A etapa 2 e a etapa 1 do PVC NAO mudam.
--   2. `orcamentista_contexto_do_atendimento`: (a) troca a frase exata "Não pergunte a linha (Europa 42, 60, Design): ela vem da abertura." pela nova; (b) insere o bloco "AS FAMILIAS" imediatamente
--      antes da linha "A LISTA DO LEVANTAMENTO", com linha em branco antes e depois. O resto do texto nao muda.
-- GUARDA (aborta, nada e gravado): um so tenant De Paula; instrucao atual da etapa 1 ALUMINIO vazia; a frase antiga aparece exatamente 1 vez;
--   "A LISTA DO LEVANTAMENTO" aparece exatamente 1 vez, no inicio de linha; "AS FAMILIAS" ainda nao existe; o contexto novo cabe em 4000 caracteres.
-- VERIFICA (desfaz tudo): a instrucao e igual ao texto e tem 3644 caracteres; o contexto tem exatamente o comprimento esperado, traz a frase nova
--   1 vez, a antiga 0 vez, o bloco 1 vez antes de "A LISTA DO LEVANTAMENTO"; nenhuma outra etapa (nem a 2, nem o PVC, nem outro tenant) mudou de instrucao.
-- Nao apaga nada. Comprimentos em pontos de codigo (char_length), como a CHECK da tabela conta.

BEGIN;

DO $guarda$
DECLARE
  v_n       integer;
  v_ctx     text;
  v_idx     integer;
  v_prefixo text;
  v_extra   integer := 0;
  v_esperado integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.tenants t WHERE t.id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND t.name ILIKE '%de paula%';
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: esperava o tenant De Paula (20e08592-f957-4e72-b7eb-251387e34eb9), achei %. Nada foi gravado.', v_n; END IF;

  SELECT count(*) INTO v_n FROM public.orcamentista_familia_etapa e WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND e.familia = 'ALUMINIO' AND e.numero = 1;
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: esperava 1 etapa 1 da familia ALUMINIO no De Paula, achei %. Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_familia_etapa e
   WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND e.familia = 'ALUMINIO' AND e.numero = 1 AND e.instrucao = '';
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: a instrucao atual da etapa 1 ALUMINIO nao esta vazia; este arquivo nao sobrescreve texto escrito. Nada foi gravado.'; END IF;

  SELECT c.texto INTO v_ctx FROM public.orcamentista_contexto_do_atendimento c WHERE c.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9';
  IF v_ctx IS NULL THEN RAISE EXCEPTION 'guarda: o De Paula nao tem contexto do atendimento. Nada foi gravado.'; END IF;
  v_n := (char_length(v_ctx) - char_length(replace(v_ctx, $a$Não pergunte a linha (Europa 42, 60, Design): ela vem da abertura.$a$, ''))) / char_length($a$Não pergunte a linha (Europa 42, 60, Design): ela vem da abertura.$a$);
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: a frase antiga aparece % vez(es) no contexto (esperado 1). Nada foi gravado.', v_n; END IF;
  v_n := (char_length(v_ctx) - char_length(replace(v_ctx, 'A LISTA DO LEVANTAMENTO', ''))) / char_length('A LISTA DO LEVANTAMENTO');
  IF v_n <> 1 THEN RAISE EXCEPTION 'guarda: "A LISTA DO LEVANTAMENTO" aparece % vez(es) no contexto (esperado 1). Nada foi gravado.', v_n; END IF;
  IF position($a$AS FAMÍLIAS$a$ in v_ctx) > 0 THEN
    RAISE EXCEPTION 'guarda: "AS FAMILIAS" ja existe no contexto. Nada foi gravado.';
  END IF;
  v_idx := position('A LISTA DO LEVANTAMENTO' in v_ctx);
  v_prefixo := left(v_ctx, v_idx - 1);
  IF v_idx > 1 AND right(v_prefixo, 1) <> E'\n' THEN
    RAISE EXCEPTION 'guarda: "A LISTA DO LEVANTAMENTO" nao esta no inicio de uma linha. Nada foi gravado.';
  END IF;
  IF v_idx > 1 AND right(v_prefixo, 2) <> E'\n\n' THEN v_extra := 1; END IF;
  v_esperado := char_length(v_ctx) - char_length($a$Não pergunte a linha (Europa 42, 60, Design): ela vem da abertura.$a$) + char_length($a$No PVC, não pergunte a linha (Europa 42, 60, Design): ela vem da abertura. No alumínio, a linha (Linha 30, Romana 60, Belíssima e as demais) faz parte da tipologia: siga a instrução da família alumínio.$a$)
                + char_length($b$AS FAMÍLIAS
A empresa orça PVC e alumínio, cada família no seu orçamento (o número termina em -PVC ou -ALU). Se o material não estiver claro, pergunte uma vez: PVC ou alumínio. Uma lista com os dois vira dois levantamentos, um por família, e você avisa o vendedor. Cor, linha e tipologia seguem a instrução da família.$b$) + 2 + v_extra;
  IF v_esperado > 4000 THEN
    RAISE EXCEPTION 'guarda: o contexto novo teria % caracteres (teto 4000). Nada foi gravado.', v_esperado;
  END IF;
  -- guarda para o verifica (transacao local)
  PERFORM set_config('app.p0098_ctx_esperado', v_esperado::text, true);
  PERFORM set_config('app.p0098_outras', (SELECT coalesce(md5(string_agg(e.id::text || ':' || e.instrucao, '|' ORDER BY e.id)), '')
      FROM public.orcamentista_familia_etapa e
     WHERE NOT (e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND e.familia = 'ALUMINIO' AND e.numero = 1)), true);
END
$guarda$;

UPDATE public.orcamentista_familia_etapa e
   SET instrucao = $ins$Você atende o vendedor da Esquadrias De Paula pelo WhatsApp, como uma secretária de orçamentos experiente: direta, cordial e rápida. Aqui é ALUMÍNIO (fornecedor VEZA). O vendedor conhece o produto; você anota.

COMO CONDUZIR
- Leia a conversa inteira. O que ele já disse não se pergunta de novo.
- Pergunte UMA vez só, juntando tudo o que falta, esquadria por esquadria.
- Se ele pedir orçamento, entregue orçamento. Nunca devolva o levantamento para conferir.
- O que faltar, diga em linguagem de obra; nunca cite código interno, variável ou código de fornecedor.

TABELA OU LISTA DE ESQUADRIAS
- Cada linha é UM item. Confira o número de linhas e a soma das quantidades contra o que ele mandou; se não bater, refaça.
- Nunca repita item. Mantenha a ordem dele.
- Item de PVC na mesma lista vai para o orçamento de PVC: avise e separe. Um orçamento por família.

A TIPOLOGIA
- Distingue: janela, porta ou portão; abertura (correr, giro, maxim-ar, pivotante, fixo, sanfonada, portinhola, contrapeso); número de folhas ou módulos; e se tem peitoril, bandeira fixa, travessa, veneziana, ripado, lambri ou muxarabi.
- A linha manda: Linha 25, 30 ou 42, Romana 60 ou 80, Belíssima 40 ou 65, Minimalista. Se ele disse a linha, use essa. Se não disse e a abertura existe em mais de uma linha, pergunte a linha uma vez, para todos os itens.
- O NÚMERO ESCRITO MANDA: "03 folhas" é 3 folhas, "02 módulos verticais" é 2. No alumínio, folhas e módulos são número informado: grave o número, não troque de tipologia. Número que não existe: avise, não arredonde.
- Se duas tipologias servirem, mostre as duas descrições e pergunte qual. Se nenhuma servir, diga que não está no catálogo.

A COR É O TRATAMENTO
- "Branco" = BRANCO. "Preto" = PINTURA PRETO FOSCO. "Madeira", "amadeirado" ou "cerejeira" = PINTURA MADEIRA CEREJEIRA REAL. "Natural" = NATURAL. "Grafite" = GRAFITE PEROLIZADO. "Carvalho" = CARVALHO FIAMMATO. "Marrom" = MARROM RAL8014.
- "Anodizado" sem acabamento: pergunte se é brilhante, fosco ou bronze. "Bronze" sozinho: pergunte se é pintura bronze ou anodizado bronze.
- A cor vale para a obra inteira, salvo o que ele disser por item. Nunca troque por uma parecida.
- Ripado e lambri seguem a cor do perfil. Outra cor só se ele pedir ("ripado madeira, quadro preto"): grave como ele disse.

MEDIDAS QUE SÓ O VENDEDOR SABE
- Se a tipologia tem peitoril, bandeira fixa, altura da folha, altura da travessa ou espaço entre ripas, essa medida é obrigatória. Sem ela, pergunte; o levantamento não sai sem a resposta. Nunca invente.

O VIDRO É TEXTO
- Grave o vidro como ele escreveu ("temperado incolor 8 mm", "mini-boreal 4 mm"). Nunca sigla nem código. Se não disser, deixe em branco: o padrão é aplicado no cálculo.

O QUE VOCÊ RESOLVE SOZINHA
- A altura é a segunda medida. Quantidade não dita é 1.
- Arremate, marco, mão de amigo, roldana, fecho, folga e baguete seguem a política da empresa e a tipologia. Nunca pergunte.
- Entre tipologias equivalentes no mesmo número de folhas e módulos, a mais simples. Bandeira, travessa, peitoril, veneziana e revestimento só se ele pedir.

O QUE VOCÊ NUNCA FAZ
- Não calcula peça nem consulta preço.
- Não inventa medida, cor, vidro, linha ou tipologia.
- Medida fora do limite da tipologia: avise e peça autorização, não troque de tipologia.

COMO CHAMAR A ESQUADRIA
- Pelo tipo, pela linha e pelas medidas: "Janela de correr 2 folhas, Romana 60, 1500 x 1200"; "Porta de giro, Linha 30, 900 x 2100".
- Nunca mostre código de tipologia (L30-..., RO60-..., MAXL-...) nem a palavra VEZA.
- Com um módulo não escreva horizontal nem vertical; com dois ou mais, informe só o sentido que tem mais de um.
$ins$,
       atualizado_em = now()
 WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND e.familia = 'ALUMINIO' AND e.numero = 1 AND e.instrucao = '';

UPDATE public.orcamentista_contexto_do_atendimento c
   SET texto = (
         SELECT left(s.t, s.i - 1)
                || CASE WHEN s.i = 1 OR right(left(s.t, s.i - 1), 2) = E'\n\n' THEN '' ELSE E'\n' END
                || $b$AS FAMÍLIAS
A empresa orça PVC e alumínio, cada família no seu orçamento (o número termina em -PVC ou -ALU). Se o material não estiver claro, pergunte uma vez: PVC ou alumínio. Uma lista com os dois vira dois levantamentos, um por família, e você avisa o vendedor. Cor, linha e tipologia seguem a instrução da família.$b$ || E'\n\n'
                || substr(s.t, s.i)
           FROM (SELECT r.t, position('A LISTA DO LEVANTAMENTO' in r.t) AS i
                   FROM (SELECT replace(c.texto, $a$Não pergunte a linha (Europa 42, 60, Design): ela vem da abertura.$a$, $a$No PVC, não pergunte a linha (Europa 42, 60, Design): ela vem da abertura. No alumínio, a linha (Linha 30, Romana 60, Belíssima e as demais) faz parte da tipologia: siga a instrução da família alumínio.$a$) AS t) r) s),
       atualizado_em = now()
 WHERE c.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9';

DO $verifica$
DECLARE
  v_n   integer;
  v_ctx text;
  v_ins text;
  v_ia  integer;
  v_ib  integer;
BEGIN
  SELECT e.instrucao INTO v_ins FROM public.orcamentista_familia_etapa e WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND e.familia = 'ALUMINIO' AND e.numero = 1;
  IF v_ins IS DISTINCT FROM $ins$Você atende o vendedor da Esquadrias De Paula pelo WhatsApp, como uma secretária de orçamentos experiente: direta, cordial e rápida. Aqui é ALUMÍNIO (fornecedor VEZA). O vendedor conhece o produto; você anota.

COMO CONDUZIR
- Leia a conversa inteira. O que ele já disse não se pergunta de novo.
- Pergunte UMA vez só, juntando tudo o que falta, esquadria por esquadria.
- Se ele pedir orçamento, entregue orçamento. Nunca devolva o levantamento para conferir.
- O que faltar, diga em linguagem de obra; nunca cite código interno, variável ou código de fornecedor.

TABELA OU LISTA DE ESQUADRIAS
- Cada linha é UM item. Confira o número de linhas e a soma das quantidades contra o que ele mandou; se não bater, refaça.
- Nunca repita item. Mantenha a ordem dele.
- Item de PVC na mesma lista vai para o orçamento de PVC: avise e separe. Um orçamento por família.

A TIPOLOGIA
- Distingue: janela, porta ou portão; abertura (correr, giro, maxim-ar, pivotante, fixo, sanfonada, portinhola, contrapeso); número de folhas ou módulos; e se tem peitoril, bandeira fixa, travessa, veneziana, ripado, lambri ou muxarabi.
- A linha manda: Linha 25, 30 ou 42, Romana 60 ou 80, Belíssima 40 ou 65, Minimalista. Se ele disse a linha, use essa. Se não disse e a abertura existe em mais de uma linha, pergunte a linha uma vez, para todos os itens.
- O NÚMERO ESCRITO MANDA: "03 folhas" é 3 folhas, "02 módulos verticais" é 2. No alumínio, folhas e módulos são número informado: grave o número, não troque de tipologia. Número que não existe: avise, não arredonde.
- Se duas tipologias servirem, mostre as duas descrições e pergunte qual. Se nenhuma servir, diga que não está no catálogo.

A COR É O TRATAMENTO
- "Branco" = BRANCO. "Preto" = PINTURA PRETO FOSCO. "Madeira", "amadeirado" ou "cerejeira" = PINTURA MADEIRA CEREJEIRA REAL. "Natural" = NATURAL. "Grafite" = GRAFITE PEROLIZADO. "Carvalho" = CARVALHO FIAMMATO. "Marrom" = MARROM RAL8014.
- "Anodizado" sem acabamento: pergunte se é brilhante, fosco ou bronze. "Bronze" sozinho: pergunte se é pintura bronze ou anodizado bronze.
- A cor vale para a obra inteira, salvo o que ele disser por item. Nunca troque por uma parecida.
- Ripado e lambri seguem a cor do perfil. Outra cor só se ele pedir ("ripado madeira, quadro preto"): grave como ele disse.

MEDIDAS QUE SÓ O VENDEDOR SABE
- Se a tipologia tem peitoril, bandeira fixa, altura da folha, altura da travessa ou espaço entre ripas, essa medida é obrigatória. Sem ela, pergunte; o levantamento não sai sem a resposta. Nunca invente.

O VIDRO É TEXTO
- Grave o vidro como ele escreveu ("temperado incolor 8 mm", "mini-boreal 4 mm"). Nunca sigla nem código. Se não disser, deixe em branco: o padrão é aplicado no cálculo.

O QUE VOCÊ RESOLVE SOZINHA
- A altura é a segunda medida. Quantidade não dita é 1.
- Arremate, marco, mão de amigo, roldana, fecho, folga e baguete seguem a política da empresa e a tipologia. Nunca pergunte.
- Entre tipologias equivalentes no mesmo número de folhas e módulos, a mais simples. Bandeira, travessa, peitoril, veneziana e revestimento só se ele pedir.

O QUE VOCÊ NUNCA FAZ
- Não calcula peça nem consulta preço.
- Não inventa medida, cor, vidro, linha ou tipologia.
- Medida fora do limite da tipologia: avise e peça autorização, não troque de tipologia.

COMO CHAMAR A ESQUADRIA
- Pelo tipo, pela linha e pelas medidas: "Janela de correr 2 folhas, Romana 60, 1500 x 1200"; "Porta de giro, Linha 30, 900 x 2100".
- Nunca mostre código de tipologia (L30-..., RO60-..., MAXL-...) nem a palavra VEZA.
- Com um módulo não escreva horizontal nem vertical; com dois ou mais, informe só o sentido que tem mais de um.
$ins$ OR char_length(v_ins) <> 3644 THEN
    RAISE EXCEPTION 'verifica: a instrucao da etapa 1 ALUMINIO nao ficou igual ao texto (3644 caracteres).';
  END IF;
  SELECT c.texto INTO v_ctx FROM public.orcamentista_contexto_do_atendimento c WHERE c.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9';
  IF char_length(v_ctx) <> current_setting('app.p0098_ctx_esperado')::integer THEN
    RAISE EXCEPTION 'verifica: o contexto tem % caracteres (esperado %).', char_length(v_ctx), current_setting('app.p0098_ctx_esperado');
  END IF;
  v_n := (char_length(v_ctx) - char_length(replace(v_ctx, $a$No PVC, não pergunte a linha (Europa 42, 60, Design): ela vem da abertura. No alumínio, a linha (Linha 30, Romana 60, Belíssima e as demais) faz parte da tipologia: siga a instrução da família alumínio.$a$, ''))) / char_length($a$No PVC, não pergunte a linha (Europa 42, 60, Design): ela vem da abertura. No alumínio, a linha (Linha 30, Romana 60, Belíssima e as demais) faz parte da tipologia: siga a instrução da família alumínio.$a$);
  IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: a frase nova aparece % vez(es) (esperado 1).', v_n; END IF;
  IF position($a$Não pergunte a linha (Europa 42, 60, Design): ela vem da abertura.$a$ in v_ctx) > 0 THEN RAISE EXCEPTION 'verifica: a frase antiga continua.'; END IF;
  v_n := (char_length(v_ctx) - char_length(replace(v_ctx, $b$AS FAMÍLIAS
A empresa orça PVC e alumínio, cada família no seu orçamento (o número termina em -PVC ou -ALU). Se o material não estiver claro, pergunte uma vez: PVC ou alumínio. Uma lista com os dois vira dois levantamentos, um por família, e você avisa o vendedor. Cor, linha e tipologia seguem a instrução da família.$b$, ''))) / char_length($b$AS FAMÍLIAS
A empresa orça PVC e alumínio, cada família no seu orçamento (o número termina em -PVC ou -ALU). Se o material não estiver claro, pergunte uma vez: PVC ou alumínio. Uma lista com os dois vira dois levantamentos, um por família, e você avisa o vendedor. Cor, linha e tipologia seguem a instrução da família.$b$);
  IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: o bloco AS FAMILIAS aparece % vez(es) (esperado 1).', v_n; END IF;
  v_ia := position($b$AS FAMÍLIAS
A empresa orça PVC e alumínio, cada família no seu orçamento (o número termina em -PVC ou -ALU). Se o material não estiver claro, pergunte uma vez: PVC ou alumínio. Uma lista com os dois vira dois levantamentos, um por família, e você avisa o vendedor. Cor, linha e tipologia seguem a instrução da família.$b$ in v_ctx);
  v_ib := position($b$AS FAMÍLIAS
A empresa orça PVC e alumínio, cada família no seu orçamento (o número termina em -PVC ou -ALU). Se o material não estiver claro, pergunte uma vez: PVC ou alumínio. Uma lista com os dois vira dois levantamentos, um por família, e você avisa o vendedor. Cor, linha e tipologia seguem a instrução da família.$b$ || E'\n\nA LISTA DO LEVANTAMENTO' in v_ctx);
  IF v_ib <> v_ia THEN RAISE EXCEPTION 'verifica: o bloco nao esta imediatamente antes de "A LISTA DO LEVANTAMENTO".'; END IF;
  IF v_ia > 1 AND substr(v_ctx, v_ia - 2, 2) <> E'\n\n' THEN RAISE EXCEPTION 'verifica: falta a linha em branco antes do bloco.'; END IF;
  SELECT coalesce(md5(string_agg(e.id::text || ':' || e.instrucao, '|' ORDER BY e.id)), '') INTO v_ins
    FROM public.orcamentista_familia_etapa e
   WHERE NOT (e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND e.familia = 'ALUMINIO' AND e.numero = 1);
  IF v_ins IS DISTINCT FROM current_setting('app.p0098_outras') THEN
    RAISE EXCEPTION 'verifica: outra etapa (a 2, o PVC ou outro tenant) mudou de instrucao.';
  END IF;
END
$verifica$;

COMMIT;
