-- 20261223000200_wvetro_dezembro_baixas_faltantes.sql
--
-- CORRECAO da importacao do WVetro de dezembro (PR #633, 20261223000100). Dono do produto, 23/12/2026: o que o WVetro mostra como
-- pago/recebido e o efetivado e deve estar liquidado no Precifica Certo.
-- Defeito: 14 titulos ja existiam no PC (importacao de 08/12, com a marca [WV#id]) como "a pagar"; o cruzamento truncou a descricao
-- (marca fora da janela lida), tratou-os como novos, e o NOT EXISTS pela marca os pulou: ficaram sem paid_date mesmo pagos no WVetro.
--
-- ==> GRAVA DADO DE CONTA (dinheiro): so paid_date, em 14 lancamentos que ja existem, achados pela marca [WV#id], e so onde paid_date e NULL.
--     Nada e criado nem apagado. Reaplicar nao muda nada.
-- GUARDA (aborta): a empresa nao existe. VERIFICACAO (aborta): os 14 ficaram com a data do WVetro.

BEGIN;

DO $guarda$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = '20e08592-f957-4e72-b7eb-251387e34eb9') THEN
    RAISE EXCEPTION 'guarda: a empresa 20e08592-f957-4e72-b7eb-251387e34eb9 nao existe no banco % (usuario %). Nada foi alterado.', current_database(), current_user;
  END IF;
END
$guarda$;

CREATE TEMP TABLE _wv_baixas (wv_id text, baixa date);
INSERT INTO _wv_baixas VALUES
('12119934','2026-12-11'),
('11454142','2026-12-14'),
('11454168','2026-12-14'),
('12106230','2026-12-16'),
('12120162','2026-12-17'),
('11476173','2026-12-15'),
('11982901','2026-12-21'),
('10867629','2026-12-18'),
('11943544','2026-12-18'),
('11946773','2026-12-18'),
('11946794','2026-12-18'),
('11946799','2026-12-18'),
('12007597','2026-12-18'),
('12119859','2026-12-21');

UPDATE public.cash_entries e
   SET paid_date = b.baixa
  FROM _wv_baixas b
 WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'::uuid
   AND e.description LIKE '%[WV#' || b.wv_id || ']'
   AND e.paid_date IS NULL;

DO $verifica$
DECLARE v_sem int;
BEGIN
  SELECT count(*) INTO v_sem FROM _wv_baixas b
   WHERE NOT EXISTS (SELECT 1 FROM public.cash_entries e
                      WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'::uuid
                        AND e.description LIKE '%[WV#' || b.wv_id || ']' AND e.paid_date IS NOT NULL);
  IF v_sem > 0 THEN RAISE EXCEPTION 'verifica: % baixa(s) sem paid_date.', v_sem; END IF;
END
$verifica$;

COMMIT;
