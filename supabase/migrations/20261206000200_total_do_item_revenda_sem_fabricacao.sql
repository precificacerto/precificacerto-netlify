-- 0142 (dono do produto, 06/12/2026) — O ORÇAMENTO DA PORTA INTERNA (REVENDA) NÃO CALCULAVA. Constraint de tabela; nenhum dado é gravado, nada é apagado.
-- Causa, medida em produção em 06/12/2026 (log [ETAPA 4 calcular] do orçamento 39-PMJ): `calculo=falhou ... violates check constraint
-- 'orcamentista_orcamento_item_total_derivado'`. A CHECK exige custo_liquido_total => (custo_liquido_materiais E custo_fabricacao) preenchidos, mas
-- REVENDA não fabrica: o código grava tempo, valor do minuto e custo de fabricação NULOS (nunca zero: `orcamentista_orcamento_item_fabricacao_derivada`
-- só aceita fabricação com tempo e minuto) e o total = materiais. O item de revenda nunca conseguia gravar o total, e o orçamento da família ficava sem preço.
-- A mudança: o total só exige os materiais (`custo_liquido_total IS NULL OR custo_liquido_materiais IS NOT NULL`). A fabricação continua opcional e, quando
-- existe, continua amarrada ao tempo e ao minuto pela outra CHECK. Relaxar não invalida nenhuma linha existente.
-- AUTORIZADO-PO: 2026-12-06 o dono do produto autorizou, nesta conversa, o assistente a escrever esta linha: relaxar a CHECK total_derivado para o item de revenda (porta interna) calcular sem custo de fabricação
BEGIN;

DO $guarda$
BEGIN
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.orcamentista_orcamento_item'::regclass AND conname = 'orcamentista_orcamento_item_total_derivado')
     IS DISTINCT FROM 'CHECK (((custo_liquido_total IS NULL) OR ((custo_liquido_materiais IS NOT NULL) AND (custo_fabricacao IS NOT NULL))))' THEN
    RAISE EXCEPTION '0142 guarda: a CHECK orcamentista_orcamento_item_total_derivado nao e a esperada. Nada foi alterado.';
  END IF;
END
$guarda$;

ALTER TABLE public.orcamentista_orcamento_item DROP CONSTRAINT orcamentista_orcamento_item_total_derivado;
ALTER TABLE public.orcamentista_orcamento_item ADD CONSTRAINT orcamentista_orcamento_item_total_derivado
  CHECK (custo_liquido_total IS NULL OR custo_liquido_materiais IS NOT NULL);

DO $verifica$
BEGIN
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.orcamentista_orcamento_item'::regclass AND conname = 'orcamentista_orcamento_item_total_derivado')
     IS DISTINCT FROM 'CHECK (((custo_liquido_total IS NULL) OR (custo_liquido_materiais IS NOT NULL)))' THEN
    RAISE EXCEPTION '0142 verifica: a CHECK nova nao tem a forma esperada';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.orcamentista_orcamento_item'::regclass AND conname = 'orcamentista_orcamento_item_fabricacao_derivada') THEN
    RAISE EXCEPTION '0142 verifica: a CHECK da fabricacao (tempo e minuto) sumiu';
  END IF;
END
$verifica$;

COMMIT;
