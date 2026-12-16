-- 20261216000400_padrao_wc_social_e_closet
-- DADO DE CONTA — GRAVA 2 LINHAS DA DE PAULA (tenant 20e08592-f957-4e72-b7eb-251387e34eb9) em orcamentista_padrao_ambiente: os ambientes
--   "WC Social" e "Closet", com vidro padrao "mini boreal 4 mm" e tipologia usual "maxim-ar", como os 6 da 20261209000200 (Banho, Banho Suite,
--   Banho Social, Banheiro, Lavabo, WC). Dono do produto, 16/12/2026: "Quando for lavabo, WC social, banheiro, closet e for maxim-ar,
--   normalmente o vidro e mini boreal. Mas pode ser alterado." E PONTO DE PARTIDA, nao regra (leitura-de-croqui.ts): o que o vendedor ou a ficha
--   disserem vence. Uma linha de log por ambiente.
-- Sem DROP, sem DELETE, sem UPDATE de linha existente.
-- GUARDA (aborta sem gravar): a empresa nao existe; algum dos 2 ambientes ja tem padrao gravado nela (sem olhar a caixa).
-- VERIFICA: as 2 linhas com os valores, e os 2 logs com a origem desta migracao.
BEGIN;

DO $guarda$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = '20e08592-f957-4e72-b7eb-251387e34eb9') THEN
    RAISE EXCEPTION 'padrao wc social e closet guarda: a empresa 20e08592-f957-4e72-b7eb-251387e34eb9 nao existe. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_padrao_ambiente WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'
             AND lower(ambiente) IN ('wc social', 'closet')) THEN
    RAISE EXCEPTION 'padrao wc social e closet guarda: a empresa ja tem padrao para WC Social ou Closet. Nada foi gravado.'; END IF;
END
$guarda$;

DO $carga$
DECLARE v_por uuid; r record;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.id LIMIT 1;
  INSERT INTO public.orcamentista_padrao_ambiente (tenant_id, ambiente, vidro_padrao, tipologia_usual, atualizado_por) VALUES
    ('20e08592-f957-4e72-b7eb-251387e34eb9', 'WC Social', 'mini boreal 4 mm', 'maxim-ar', v_por),
    ('20e08592-f957-4e72-b7eb-251387e34eb9', 'Closet', 'mini boreal 4 mm', 'maxim-ar', v_por);
  FOR r IN SELECT p.* FROM public.orcamentista_padrao_ambiente p
           WHERE p.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND p.ambiente IN ('WC Social', 'Closet') LOOP
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', 'orcamentista_padrao_ambiente', r.ambiente, NULL,
            jsonb_build_object('orcamentista_padrao_ambiente', to_jsonb(r), 'origem', '20261216000400'), v_por);
  END LOOP;
END
$carga$;

DO $verifica$
BEGIN
  IF (SELECT count(*) FROM public.orcamentista_padrao_ambiente WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'
        AND ambiente IN ('WC Social', 'Closet') AND vidro_padrao = 'mini boreal 4 mm' AND tipologia_usual = 'maxim-ar') <> 2 THEN
    RAISE EXCEPTION 'padrao wc social e closet verifica: as 2 linhas da empresa'; END IF;
  IF (SELECT count(*) FROM public.superadmin_alteracao_log WHERE depois ->> 'origem' = '20261216000400') <> 2 THEN
    RAISE EXCEPTION 'padrao wc social e closet verifica: os 2 logs'; END IF;
  RAISE NOTICE 'padrao wc social e closet: 2 padroes de ambiente da De Paula (WC Social, Closet)';
END
$verifica$;

COMMIT;
