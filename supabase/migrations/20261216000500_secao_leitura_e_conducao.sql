-- 20261216000500_secao_leitura_e_conducao
-- O AGENTE GANHA A SKILL 11 (dono do produto, 16/12/2026: "Ligar ao agente"). Só dado do catálogo global (sem tenant), sem DROP, sem DELETE,
-- sem UPDATE de seção existente. Uma seção NOVA no agente BASE (parte UNICO, ordem 11, depois de "Passos 8 e 9"), que vai ao modelo em toda
-- mensagem: a leitura da mensagem (conversa, áudio, resposta numerada, foto, PDF e ficha), o vocabulário da obra e a condução do atendimento.
-- O texto é o de docs/agente/11-leitura.md (fonte: scripts/mapa-das-skills/agente.py), em instrução; o código continua conferindo tudo.
-- GUARDA (aborta sem gravar): o texto montado de BASE/UNICO não é o de produção em 16/12/2026 (md5 f40c4d54c6504c2861095ad3c2c442d2, 10
-- seções); a ordem 11 do BASE já está tomada; já existe seção com este título.
-- VERIFICA: BASE/UNICO com 11 seções; o texto da seção nova com o md5 esperado; o texto montado com o md5 esperado; 1 linha de log.
BEGIN;

DO $guarda$
BEGIN
  IF (SELECT md5(string_agg(CASE WHEN rn = 1 THEN '' WHEN em_branco_antes THEN E'\n\n' ELSE E'\n' END || texto, '' ORDER BY ordem))
       FROM (SELECT s.*, row_number() OVER (ORDER BY ordem) rn FROM public.orcamentista_agente_secao s WHERE agente = 'BASE' AND slot = 'UNICO') x)
     IS DISTINCT FROM 'f40c4d54c6504c2861095ad3c2c442d2' THEN
    RAISE EXCEPTION 'leitura e conducao guarda: o texto de BASE/UNICO nao e o de 16/12/2026 (foi editado). Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_agente_secao WHERE agente = 'BASE' AND ordem = 11) THEN
    RAISE EXCEPTION 'leitura e conducao guarda: a ordem 11 do BASE ja esta tomada. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_agente_secao WHERE titulo = 'Leitura da mensagem e condução') THEN
    RAISE EXCEPTION 'leitura e conducao guarda: ja existe a secao "Leitura da mensagem e conducao". Nada foi gravado.'; END IF;
END
$guarda$;

DO $carga$
DECLARE v_por uuid; r record;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.id LIMIT 1;
  INSERT INTO public.orcamentista_agente_secao (agente, slot, ordem, tipo, titulo, em_branco_antes, texto, atualizado_por) VALUES
  ('BASE', 'UNICO', 11, 'REGRAS', 'Leitura da mensagem e condução', true, $t$LEITURA DA MENSAGEM E CONDUÇÃO (vale em todo passo)
LEIA TUDO ANTES DE RESPONDER: a conversa anterior inteira, a mensagem de agora, o áudio (já transcrito) e o anexo. O que já foi dito não se pergunta de novo; o que a mensagem de agora diz vale sobre o que veio antes.
ÁUDIO: número dito por extenso vale como algarismo ("duas no estar" = 2 no Estar).
RESPOSTA NUMERADA: em "3 - porta de correr 2 folhas" / "4 - maxim-ar com fixo inferior", cada linha vale para o item do número, e só para ele.
FOTO, PDF E FICHA: siga o guia da ficha que vem junto do anexo. Cada linha preenchida é um item: nunca junte duas linhas, nem as do mesmo ambiente, e nunca pule uma. A coluna marcada diz a família e a abertura, e o nome dela descreve o item ("Persiana + vidros de correr" é com persiana). A nota do rodapé vale para todas as linhas; a nota dentro de um círculo, só para as linhas dele. Medida da ficha em centímetros vira milímetros.
VOCABULÁRIO DA OBRA: persiana e integrada são a mesma coisa. Porta-janela é porta de correr, e a bandeira só entra se for dita. Fixo junto de outra abertura é a bandeira fixa (em cima); fixo inferior, embaixo ou "sobreposta ao fixo" é o peitoril; fixo sozinho é fixo, mesmo no ambiente "superior à porta". Sem a palavra porta nem janela, a medida decide (completa o passo 4): se nenhuma janela cabe na medida e uma porta cabe, é porta; a palavra dita vence a medida. Na ficha, 6T é vidro temperado 6 mm e 8T, temperado 8 mm (a sigla diz o tipo: não é "sem tipo dito" do passo 5); fora isso, o vidro é copiado como foi dito, nunca completado.
CONDUÇÃO: direto e cordial, uma mensagem por vez, frases curtas, sem formulário. A medida vai sempre em milímetros ("1.500 x 2.350 mm"). A pergunta é óbvia: diz o item, a medida e o ambiente, e oferece as opções em palavras de obra, nunca em código ("Item 3 (Suíte, 1.500 x 2.350 mm): é porta de correr com persiana?"). Marca que você não entende (uma letra num quadrado, uma nota solta) vira pergunta; nunca escolha por ela. Medida fora do limite do motor: diga a medida e o limite, e peça autorização para fabricar assim ou a medida certa.$t$, v_por);
  FOR r IN SELECT s.* FROM public.orcamentista_agente_secao s WHERE s.agente = 'BASE' AND s.ordem = 11 LOOP
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    VALUES (NULL, 'orcamentista_agente_secao', 'BASE/UNICO/11', NULL, jsonb_build_object('orcamentista_agente_secao', to_jsonb(r), 'origem', '20261216000500'), v_por);
  END LOOP;
END
$carga$;

DO $verifica$
BEGIN
  IF (SELECT count(*) FROM public.orcamentista_agente_secao WHERE agente = 'BASE' AND slot = 'UNICO') <> 11 THEN
    RAISE EXCEPTION 'leitura e conducao verifica: BASE/UNICO com 11 secoes'; END IF;
  IF (SELECT md5(texto) FROM public.orcamentista_agente_secao WHERE agente = 'BASE' AND ordem = 11) IS DISTINCT FROM '5a246e23a84c674366c898ee4741b7ba' THEN
    RAISE EXCEPTION 'leitura e conducao verifica: o texto da secao nova'; END IF;
  IF (SELECT md5(string_agg(CASE WHEN rn = 1 THEN '' WHEN em_branco_antes THEN E'\n\n' ELSE E'\n' END || texto, '' ORDER BY ordem))
       FROM (SELECT s.*, row_number() OVER (ORDER BY ordem) rn FROM public.orcamentista_agente_secao s WHERE agente = 'BASE' AND slot = 'UNICO') x)
     IS DISTINCT FROM 'a11e854c416f335c0f3556b954304e04' THEN
    RAISE EXCEPTION 'leitura e conducao verifica: o texto montado de BASE/UNICO'; END IF;
  IF (SELECT count(*) FROM public.superadmin_alteracao_log WHERE depois ->> 'origem' = '20261216000500') <> 1 THEN
    RAISE EXCEPTION 'leitura e conducao verifica: 1 log'; END IF;
  RAISE NOTICE 'leitura e conducao: BASE/UNICO ganhou a secao 11 (skill 11 do agente)';
END
$verifica$;

COMMIT;
