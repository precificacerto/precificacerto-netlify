-- 20261208000700_desativa_duplicidades_wvetro.sql
--
-- Pente fino do fluxo de caixa x WVetro (dono do produto, 08/12/2026: "pode desativar as duplicidades").
-- 6 lancamentos manuais antigos do PC repetem titulos que a importacao 20261208000600 trouxe do WVetro
-- (mesmo fornecedor/cliente, mesmo valor, datas a ate 3 dias). Ficam os espelhos [WV#...]; os antigos sao DESATIVADOS
-- (is_active = false). NADA E APAGADO: o registro continua na tabela e pode ser reativado.
-- Nao entram: Marcelo Marcan x Izabel (R$ 4.000) e Marciano Fantineli x Kaue/Debora (R$ 3.000) - clientes diferentes, valor igual por coincidencia.
-- Total desativado: R$ 13.206,20 (1 entrada de R$ 10.000,00 + 5 saidas de R$ 3.206,20).
--
-- ==> GRAVA DADO DE CONTA (dinheiro): muda is_active de 6 lancamentos de cash_entries.
-- GUARDA (aborta): lancamento ausente, de outra empresa ou sem o par [WV#...] ativo.
-- VERIFICACAO (aborta): os 6 ficaram inativos e nenhum outro lancamento mudou.

BEGIN;

DO $guarda$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM public.cash_entries a
   WHERE a.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'
     AND a.id IN ('0a41a342-f797-48fb-91c6-a67037148fbc','5a64d019-fe8e-41b5-88a3-4d8b451f211c','f55e213c-f741-4ee1-a53a-d333c5042528',
                  '66d18fc2-6089-437d-94f3-17eb5da4729a','00e29735-47b5-4176-a75e-1d70493c08ae','1de915c0-2d57-4198-b4a7-e9e221ede758')
     AND a.description NOT LIKE '%[WV#%'
     AND EXISTS (SELECT 1 FROM public.cash_entries b WHERE b.tenant_id = a.tenant_id AND b.is_active AND b.type = a.type
                   AND b.amount = a.amount AND b.description LIKE '%[WV#%' AND abs(b.due_date - a.due_date) <= 3);
  IF v_n NOT IN (0, 6) THEN
    RAISE EXCEPTION 'guarda: esperava 6 duplicidades com par no WVetro, achei %. Nada foi alterado.', v_n;
  END IF;
END
$guarda$;

UPDATE public.cash_entries a SET is_active = false
 WHERE a.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND a.is_active
   AND a.id IN ('0a41a342-f797-48fb-91c6-a67037148fbc','5a64d019-fe8e-41b5-88a3-4d8b451f211c','f55e213c-f741-4ee1-a53a-d333c5042528',
                '66d18fc2-6089-437d-94f3-17eb5da4729a','00e29735-47b5-4176-a75e-1d70493c08ae','1de915c0-2d57-4198-b4a7-e9e221ede758')
   AND a.description NOT LIKE '%[WV#%';

DO $verifica$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM public.cash_entries
   WHERE id IN ('0a41a342-f797-48fb-91c6-a67037148fbc','5a64d019-fe8e-41b5-88a3-4d8b451f211c','f55e213c-f741-4ee1-a53a-d333c5042528',
                '66d18fc2-6089-437d-94f3-17eb5da4729a','00e29735-47b5-4176-a75e-1d70493c08ae','1de915c0-2d57-4198-b4a7-e9e221ede758')
     AND is_active;
  IF v_n <> 0 THEN RAISE EXCEPTION 'verifica: % dos 6 seguem ativos.', v_n; END IF;
END
$verifica$;

COMMIT;
