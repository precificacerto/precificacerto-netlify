-- 20261208000700_desativa_duplicidades_wvetro.sql
--
-- Pente fino do fluxo de caixa x WVetro (dono do produto, 08/12/2026: "setembro nao pode ter 30 mil de diferenca, corrija").
-- Conferencia do RECEBIDO por mes (data da baixa) contra o WVetro. O que esta migracao acerta:
--  1) DESATIVA (is_active=false; nada e apagado, da para reativar) 6 lancamentos antigos que repetem titulos ja importados do WVetro:
--     Judite R$ 10.000 (entrada), Bazze, Iupi, Vidros Temperados e 2 parcelas Roller Star (saidas, R$ 3.206,20).
--  2) DESATIVA a parcela 1/7 "Lirio Walmor" R$ 30.000 (marcada paga em 26/09; o WVetro nao tem esse recebimento em 2026).
--  3) INSERE o recebimento de IGOR AVILA R$ 10.000 (Pix, 04/09/2026, WV#11206452) que a importacao anterior nao trouxe.
--  4) AJUSTA o valor do bloco "Venda balcao" (DRE) de jan, abr, mai, jun, jul e ago/2026 para o recebido no WVetro; o valor antigo
--     fica escrito na descricao. Cada UPDATE so age se o valor ainda for o esperado.
-- Nao entram: Marcelo Marcan x Izabel (R$ 4.000) e Marciano Fantineli x Kaue/Debora (R$ 3.000): clientes diferentes.
--
-- ==> GRAVA DADO DE CONTA (dinheiro): desativa 7 lancamentos, insere 1 e muda o valor de 6 blocos em cash_entries.
-- GUARDA (aborta): a empresa nao existe; lancamento a desativar/ajustar ausente ou com valor diferente do esperado.
-- VERIFICACAO (aborta): os 7 inativos, Igor presente uma vez, e o recebido de set/2026 e de cada mes ajustado igual ao WVetro (+-1 centavo).

BEGIN;

DO $guarda$
DECLARE v_n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = '20e08592-f957-4e72-b7eb-251387e34eb9') THEN
    RAISE EXCEPTION 'guarda: a empresa 20e08592-f957-4e72-b7eb-251387e34eb9 nao existe. Nada foi alterado.';
  END IF;
  SELECT count(*) INTO v_n FROM public.cash_entries
   WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'
     AND ((id = '49d3906d-5799-4ed3-92a2-56cd504ae370' AND amount = 357399.47)
       OR (id = '7b585b5f-185d-4eb7-beac-f4c9df1dd2de' AND amount = 303991.20)
       OR (id = '774fa083-8b60-431e-9943-694f5efefb19' AND amount = 310745.63)
       OR (id = 'b1c0aaab-cc57-425a-a850-2293367acf94' AND amount = 458323.83)
       OR (id = 'b38cbdc0-f6e2-43dd-89d8-d1d70fb39c38' AND amount = 296006.38)
       OR (id = '19db9904-a2bd-4e29-8590-441ce6bca162' AND amount = 259076.96)
       OR (id = '9073630b-633f-4338-b2f5-bccd51b5b5aa' AND amount = 30000 AND is_active));
  IF v_n NOT IN (0, 7) THEN
    RAISE EXCEPTION 'guarda: esperava 7 lancamentos com o valor conhecido, achei %. Nada foi alterado.', v_n;
  END IF;
END
$guarda$;

UPDATE public.cash_entries SET is_active = false
 WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND is_active
   AND id IN ('0a41a342-f797-48fb-91c6-a67037148fbc','5a64d019-fe8e-41b5-88a3-4d8b451f211c','f55e213c-f741-4ee1-a53a-d333c5042528',
              '66d18fc2-6089-437d-94f3-17eb5da4729a','00e29735-47b5-4176-a75e-1d70493c08ae','1de915c0-2d57-4198-b4a7-e9e221ede758',
              '9073630b-633f-4338-b2f5-bccd51b5b5aa')
   AND description NOT LIKE '%[WV#%';

INSERT INTO public.cash_entries (tenant_id, type, amount, due_date, paid_date, description, origin_type, recurrence_type, payment_method)
SELECT '20e08592-f957-4e72-b7eb-251387e34eb9', 'INCOME', 10000.00, DATE '2026-09-04', DATE '2026-09-04',
       'Recebimento WVetro: IGOR ÁVILA [WV#11206452]', 'MANUAL', 'ONCE', 'PIX'
 WHERE NOT EXISTS (SELECT 1 FROM public.cash_entries WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'
                     AND description LIKE '%[WV#11206452]%');

UPDATE public.cash_entries c SET amount = v.novo,
       description = c.description || ' — ajustado ao WVetro (era R$ ' || to_char(v.antigo, 'FM999G999D00') || ')'
  FROM (VALUES
    ('49d3906d-5799-4ed3-92a2-56cd504ae370'::uuid, 357399.47::numeric, 353154.16::numeric),
    ('7b585b5f-185d-4eb7-beac-f4c9df1dd2de'::uuid, 303991.20::numeric, 310041.20::numeric),
    ('774fa083-8b60-431e-9943-694f5efefb19'::uuid, 310745.63::numeric, 310895.63::numeric),
    ('b1c0aaab-cc57-425a-a850-2293367acf94'::uuid, 458323.83::numeric, 458473.83::numeric),
    ('b38cbdc0-f6e2-43dd-89d8-d1d70fb39c38'::uuid, 296006.38::numeric, 296154.03::numeric),
    ('19db9904-a2bd-4e29-8590-441ce6bca162'::uuid, 259076.96::numeric, 279226.96::numeric)
  ) AS v(id, antigo, novo)
 WHERE c.id = v.id AND c.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND c.amount = v.antigo;

DO $verifica$
DECLARE v_n int; v_set numeric; v_m text;
BEGIN
  SELECT count(*) INTO v_n FROM public.cash_entries
   WHERE id IN ('0a41a342-f797-48fb-91c6-a67037148fbc','5a64d019-fe8e-41b5-88a3-4d8b451f211c','f55e213c-f741-4ee1-a53a-d333c5042528',
                '66d18fc2-6089-437d-94f3-17eb5da4729a','00e29735-47b5-4176-a75e-1d70493c08ae','1de915c0-2d57-4198-b4a7-e9e221ede758',
                '9073630b-633f-4338-b2f5-bccd51b5b5aa') AND is_active;
  IF v_n <> 0 THEN RAISE EXCEPTION 'verifica: % dos 7 seguem ativos.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.cash_entries WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND description LIKE '%[WV#11206452]%';
  IF v_n <> 1 THEN RAISE EXCEPTION 'verifica: Igor aparece % vezes (esperado 1).', v_n; END IF;
  SELECT string_agg(m, ', ') INTO v_m FROM (
    SELECT to_char(paid_date, 'YYYY-MM') m, sum(amount) s FROM public.cash_entries
     WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND is_active AND type = 'INCOME'
       AND paid_date >= DATE '2026-01-01' AND paid_date < DATE '2026-10-01' GROUP BY 1) t
   WHERE (m = '2026-01' AND abs(s - 353154.16) > 0.02) OR (m = '2026-04' AND abs(s - 310041.20) > 0.02)
      OR (m = '2026-05' AND abs(s - 310895.63) > 0.02) OR (m = '2026-06' AND abs(s - 458473.83) > 0.02)
      OR (m = '2026-07' AND abs(s - 426374.03) > 0.02) OR (m = '2026-08' AND abs(s - 394073.62) > 0.02)
      OR (m = '2026-09' AND abs(s - 321986.06) > 0.02);
  IF v_m IS NOT NULL THEN RAISE EXCEPTION 'verifica: recebido fora do WVetro nos meses %.', v_m; END IF;
END
$verifica$;

COMMIT;
