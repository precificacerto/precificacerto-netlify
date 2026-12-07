-- 20261207000100_cnpj_simples_da_de_paula_anexo_e_faturamento
--
-- DADO DE CONTA (dono do produto, 07/12/2026: "Faturamento do ultimo ano, 500 mil"): o CNPJ do Simples Nacional da De Paula (53.854.800/0001-36) recebe o
-- faturamento dos ultimos 12 meses, R$ 500.000,00, e o Anexo I (Comercio: a revenda das portas internas). Com isso o DAS passa a ser calculado pela
-- tela e pelo preco do orcamento: faixa 3 do Anexo I (360.000,01 a 720.000,00), (500000 x 9,5% - 13860) / 500000 = 6,728% (6,73%).
-- O Anexo I e a leitura do assistente (revenda = comercio) e esta escrito aqui para o dono do produto trocar pela tela de Configuracoes se for outro.
--
-- GUARDA por empresa e por CNPJ, medida em 06/12/2026: a De Paula (20e08592-f957-4e72-b7eb-251387e34eb9) tem o CNPJ 53854800000136 no SIMPLES_NACIONAL, com
-- Anexo e faturamento NULOS. Qualquer outro estado aborta sem alterar nada, exceto o ja gravado por esta migracao (reaplicar nao muda nem loga de novo).
-- Grava pela funcao gravar_cnpj_da_conta (20261206000500), que valida e loga antes e depois (autor nulo: e uma migracao, nao um usuario). ASCII.

BEGIN;

DO $guarda$
DECLARE v public.orcamentista_empresa_cnpj%ROWTYPE;
BEGIN
  IF to_regprocedure('public.gravar_cnpj_da_conta(uuid,uuid,text,text,text,text,numeric)') IS NULL THEN
    RAISE EXCEPTION 'guarda: falta a 20261206000500 (gravar_cnpj_da_conta) no banco %. Nada foi alterado.', current_database();
  END IF;
  SELECT * INTO v FROM public.orcamentista_empresa_cnpj WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND cnpj = '53854800000136';
  IF NOT FOUND OR v.regime_tributario <> 'SIMPLES_NACIONAL' THEN
    RAISE EXCEPTION 'guarda: a De Paula nao tem o CNPJ 53854800000136 no SIMPLES_NACIONAL (esperado, medido em 06/12/2026). Nada foi alterado.';
  END IF;
  IF NOT ((v.simples_anexo IS NULL AND v.simples_receita_12m IS NULL) OR (v.simples_anexo = 'I' AND v.simples_receita_12m = 500000)) THEN
    RAISE EXCEPTION 'guarda: o CNPJ ja tem Anexo/faturamento diferentes do medido (anexo %, faturamento %). Nada foi alterado.', v.simples_anexo, v.simples_receita_12m;
  END IF;
END
$guarda$;

SELECT public.gravar_cnpj_da_conta('20e08592-f957-4e72-b7eb-251387e34eb9'::uuid, NULL::uuid, '53854800000136', c.nome, 'SIMPLES_NACIONAL', 'I', 500000)
  FROM public.orcamentista_empresa_cnpj c WHERE c.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND c.cnpj = '53854800000136';

DO $verifica$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_empresa_cnpj WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND cnpj = '53854800000136'
                   AND regime_tributario = 'SIMPLES_NACIONAL' AND simples_anexo = 'I' AND simples_receita_12m = 500000) THEN
    RAISE EXCEPTION 'verificacao: o CNPJ do Simples nao ficou com Anexo I e faturamento 500000.';
  END IF;
  IF (SELECT count(*) FROM public.orcamentista_empresa_cnpj WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9') <> 2 THEN
    RAISE EXCEPTION 'verificacao: a De Paula deveria seguir com 2 CNPJs.';
  END IF;
END
$verifica$;

COMMIT;
