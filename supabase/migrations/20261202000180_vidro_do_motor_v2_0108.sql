-- 20261202000180 — pedido 0108 (02/12/2026): o VIDRO do motor "VEZA Alumínio v2" (f0c69f9a-a650-49d7-a430-0401bb72779f).
-- AUTORIZADO-PO: 2026-12-02 remove 2 regras de vidro duplicadas da RO60-JC200 no motor v2 (pedido 0108)
-- A mesma autorização cobre as 2 da RO60-JC230 com P=650 escrito por extenso ("-796" = -P-146 e "589" = P-61): mesmas peças (pedido 0108, item 2).
--
-- O QUE FAZ, só em orcamentista_motor_vidro do motor v2 (o catálogo global; nenhum dado de conta):
--   * 4 DELETE: RO60-JC200 ordens 3 e 4 (as duplicadas: mesma medida em outra combinação de C/F/G/R); RO60-JC230 ordens 7 e 8 (P=650 fixo).
--   * 9 UPDATE só da condicao, para 'sempre' (a fórmula não muda): RO60-JC200 (a que fica, ROUND), RO60-JC230 (as 2 de (F=2) and (G=1)),
--     RO60-JC401, RO60-PC201, RO60-PCTS303, BL65-PC201, L30-PG100ST, L30-PPIVVID. Fecho, reforço, roldana, baguete e arremate não mudam o vidro.
--   * A tabela NÃO tem coluna obs: a nota "corrigido 0108: condição sem relação com o vidro; validar no corpus WVetro" vai, linha a linha, ao
--     superadmin_alteracao_log (antes = a linha inteira; depois = a linha nova com a nota, ou nulo na removida).
--   * Não mexe: L-30-PCVI, ACOPLE. JVD04, L30-PG107VVZ, MAXL-30-001.
-- GUARDA: cada linha tem de estar como medida em 02/12/2026 (id, tipologia, condição, largura, altura) e o motor com 115 vidros; reaplicar
--   (já corrigido: 111 vidros, as 9 em 'sempre', as 4 ausentes) não faz nada. Qualquer outro estado aborta sem gravar.
-- VERIFICA: 111 vidros; as 9 em 'sempre' com a fórmula de antes; as 4 ausentes; 13 linhas no log com a marca.
-- A correção, como dado (o teste do aceite lê ESTE bloco; não há segunda cópia):
-- @@CORRECAO_0108 {"remover":["3d62187b-d198-4003-8498-7b6554bf9c53","a343b608-a63f-434d-9538-d2e964dcf5ed","0d6702a9-3ada-4ae2-8087-1f75a73faaa1","40ef5276-fa5c-4444-904f-ebc11b5e1adb"],"sempre":["565a6389-02eb-4116-bfb3-3e3453fbf496","33ac81db-bf94-406c-91fa-27035504ec73","f00b4262-a3c5-495f-aee8-259865a6e536","687d81be-96bf-430b-9b9c-e76cb88b4a7c","10e58140-057c-4f45-87b5-aa69f7de807a","a44a285d-5991-4971-9079-eb0a647b23b9","271e0575-0374-475c-9b85-e4b84da4ea97","da14aa27-804e-472e-a193-fbb76ec4dbd4","d3c42dd7-e626-4878-b364-daadc9b8539b"]}

BEGIN;

CREATE TEMP TABLE correcao_0108 (id uuid PRIMARY KEY, acao text NOT NULL, tipologia text NOT NULL, condicao text NOT NULL, largura text NOT NULL, altura text NOT NULL) ON COMMIT DROP;
INSERT INTO correcao_0108 VALUES
  ('3d62187b-d198-4003-8498-7b6554bf9c53', 'remover', 'RO60-JC200', '(C=2) and (F=1) and (G=2) and (R=1)', '(L-FEL)/2-95.5', '(H-FEH)-136'),
  ('a343b608-a63f-434d-9538-d2e964dcf5ed', 'remover', 'RO60-JC200', '(C=2) and (F=2) and (G=1)', 'ROUND((L-FEL)/2-95.5)', '(H-FEH)-136'),
  ('0d6702a9-3ada-4ae2-8087-1f75a73faaa1', 'remover', 'RO60-JC230', '(F=1) and (G=2) and (R=1)', '(L-FEL)/2-97.5', '(H-FEH)-796'),
  ('40ef5276-fa5c-4444-904f-ebc11b5e1adb', 'remover', 'RO60-JC230', '(F=1) and (G=2) and (R=1)', 'ROUND((L-FEL)/2-74.5)', '589'),
  ('565a6389-02eb-4116-bfb3-3e3453fbf496', 'sempre', 'RO60-JC200', '(C=1) and (F=1) and (G=2) and (R=1)', 'ROUND((L-FEL)/2-95.5)', '(H-FEH)-136'),
  ('33ac81db-bf94-406c-91fa-27035504ec73', 'sempre', 'RO60-JC230', '(F=2) and (G=1)', '(L-FEL)/2-97.5', '(H-FEH)-P-146'),
  ('f00b4262-a3c5-495f-aee8-259865a6e536', 'sempre', 'RO60-JC230', '(F=2) and (G=1)', 'ROUND((L-FEL)/2-74.5)', 'P-61'),
  ('687d81be-96bf-430b-9b9c-e76cb88b4a7c', 'sempre', 'RO60-JC401', '(G=2)', 'ROUND((L-FEL)/4-83)', '(H-FEH)-137'),
  ('10e58140-057c-4f45-87b5-aa69f7de807a', 'sempre', 'RO60-PC201', '(C=2) and (G=1)', 'ROUND((L-FEL)/2-95.5)', '(H-FEH)-224'),
  ('a44a285d-5991-4971-9079-eb0a647b23b9', 'sempre', 'RO60-PCTS303', '(G=2)', 'ROUND((L-FEL)/3-76.5)', '(H-FEH)-224'),
  ('271e0575-0374-475c-9b85-e4b84da4ea97', 'sempre', 'BL65-PC201', '(C=2)', '(L-FEL)/2-94.5', '(H-FEH)-185'),
  ('da14aa27-804e-472e-a193-fbb76ec4dbd4', 'sempre', 'L30-PG100ST', '(C=2)', '(L-X)-273', '(H-Y)-244'),
  ('d3c42dd7-e626-4878-b364-daadc9b8539b', 'sempre', 'L30-PPIVVID', '(B<>1)', '(L-X)-296', '(H-Y)-249');

DO $guarda$
DECLARE
  v_motor constant uuid := 'f0c69f9a-a650-49d7-a430-0401bb72779f';
  v_total integer; v_antes integer; v_ja integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_motor WHERE id = v_motor AND nome = 'VEZA Alumínio v2') THEN
    RAISE EXCEPTION 'guarda: o motor "VEZA Alumínio v2" (%) nao existe neste banco. Nada foi gravado.', v_motor;
  END IF;
  SELECT count(*) INTO v_total FROM public.orcamentista_motor_vidro WHERE motor_id = v_motor;
  -- como medido: as 13 linhas exatamente como estavam
  SELECT count(*) INTO v_antes FROM correcao_0108 c JOIN public.orcamentista_motor_vidro v
    ON v.id = c.id AND v.motor_id = v_motor AND v.tipologia = c.tipologia AND v.condicao = c.condicao AND v.largura = c.largura AND v.altura = c.altura;
  -- já aplicada: as 4 ausentes e as 9 em 'sempre' com a fórmula de antes
  SELECT count(*) INTO v_ja FROM correcao_0108 c
   WHERE (c.acao = 'remover' AND NOT EXISTS (SELECT 1 FROM public.orcamentista_motor_vidro v WHERE v.id = c.id))
      OR (c.acao = 'sempre' AND EXISTS (SELECT 1 FROM public.orcamentista_motor_vidro v WHERE v.id = c.id AND v.motor_id = v_motor
            AND v.tipologia = c.tipologia AND v.condicao = 'sempre' AND v.largura = c.largura AND v.altura = c.altura));
  IF v_total = 115 AND v_antes = 13 THEN RETURN; END IF;
  IF v_total = 111 AND v_ja = 13 THEN RAISE NOTICE '0108 ja aplicada: nada a fazer'; RETURN; END IF;
  RAISE EXCEPTION 'guarda: o vidro do motor v2 nao esta como medido em 02/12/2026 (total %, esperado 115; linhas como medidas %/13; ja corrigidas %/13). Nada foi gravado.', v_total, v_antes, v_ja;
END
$guarda$;

-- o log primeiro (a linha inteira antes de mudar), só das linhas que ainda vão mudar
INSERT INTO public.superadmin_alteracao_log (id, tenant_id, tabela, chave, antes, depois, por, em)
SELECT gen_random_uuid(), NULL, 'orcamentista_motor_vidro', v.id::text, to_jsonb(v),
       CASE WHEN c.acao = 'remover' THEN NULL
            ELSE to_jsonb(v) || jsonb_build_object('condicao', 'sempre') END
         || jsonb_build_object('obs', 'corrigido 0108: condição sem relação com o vidro; validar no corpus WVetro', 'pedido', '0108', 'acao', c.acao),
       NULL, now()
  FROM correcao_0108 c JOIN public.orcamentista_motor_vidro v ON v.id = c.id AND v.condicao = c.condicao;

UPDATE public.orcamentista_motor_vidro v SET condicao = 'sempre'
  FROM correcao_0108 c WHERE c.acao = 'sempre' AND v.id = c.id AND v.condicao = c.condicao;

DELETE FROM public.orcamentista_motor_vidro v
 USING correcao_0108 c WHERE c.acao = 'remover' AND v.id = c.id AND v.condicao = c.condicao;

DO $verifica$
DECLARE
  v_motor constant uuid := 'f0c69f9a-a650-49d7-a430-0401bb72779f';
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_vidro WHERE motor_id = v_motor;
  IF v_n <> 111 THEN RAISE EXCEPTION 'verifica: o motor v2 ficou com % vidros (esperado 111)', v_n; END IF;
  SELECT count(*) INTO v_n FROM correcao_0108 c JOIN public.orcamentista_motor_vidro v ON v.id = c.id
   WHERE c.acao = 'sempre' AND v.condicao = 'sempre' AND v.largura = c.largura AND v.altura = c.altura AND v.tipologia = c.tipologia;
  IF v_n <> 9 THEN RAISE EXCEPTION 'verifica: % de 9 linhas em sempre com a formula de antes', v_n; END IF;
  SELECT count(*) INTO v_n FROM correcao_0108 c JOIN public.orcamentista_motor_vidro v ON v.id = c.id WHERE c.acao = 'remover';
  IF v_n <> 0 THEN RAISE EXCEPTION 'verifica: % linha(s) a remover continuam la', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_vidro WHERE motor_id = v_motor AND tipologia IN ('RO60-JC200', 'RO60-JC230');
  IF v_n <> 3 THEN RAISE EXCEPTION 'verifica: JC200 + JC230 com % regras de vidro (esperado 1 + 2)', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.superadmin_alteracao_log WHERE tabela = 'orcamentista_motor_vidro' AND depois IS DISTINCT FROM NULL AND depois->>'pedido' = '0108'
     OR (tabela = 'orcamentista_motor_vidro' AND depois IS NULL AND antes->>'motor_id' = v_motor::text AND chave IN (SELECT id::text FROM correcao_0108 WHERE acao = 'remover'));
  IF v_n < 13 THEN RAISE EXCEPTION 'verifica: % linha(s) no log do 0108 (esperado 13)', v_n; END IF;
END
$verifica$;

COMMIT;
