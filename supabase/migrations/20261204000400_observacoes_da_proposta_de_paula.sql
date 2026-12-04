-- 0127: texto das observações gerais da De Paula (PO 04/12/2026), na ordem pedida, com títulos em negrito e listas.
-- ESCREVE DADO DE CONTA: 1 linha de tenant_settings (tenant 20e08592-f957-4e72-b7eb-251387e34eb9), só orcamento_observacoes.
-- Guarda: só troca se o texto atual for exatamente o medido em 04/12/2026. DEFINIÇÕES (TODOS OS ITENS) e os prazos da família são gerados pelo código.
-- Nada apagado dos campos estruturados (orcamento_observacoes_campos fica como está).
BEGIN;

DO $guarda$
DECLARE atual text;
BEGIN
  SELECT orcamento_observacoes INTO atual FROM public.tenant_settings WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9';
  IF atual IS NULL THEN RAISE EXCEPTION '0127: tenant_settings da De Paula sem texto de observacoes'; END IF;
  IF atual NOT LIKE 'A medição final é feita pela nossa equipe após o vão pronto%' AND atual NOT LIKE '**O QUE ESTÁ INCLUSO**%' THEN
    RAISE EXCEPTION '0127: o texto atual nao e o medido em 04/12/2026; nada foi alterado';
  END IF;
END
$guarda$;

UPDATE public.tenant_settings SET orcamento_observacoes =
'**O QUE ESTÁ INCLUSO**
Fornecimento e instalação das esquadrias descritas em cada item, com os vidros, ferragens e acabamentos especificados.
**NÃO ESTÁ INCLUSO NESTE ORÇAMENTO**
Se for necessário, será orçado à parte e somado ao valor:
- Remoção e descarte de esquadrias existentes
- Locação de plataformas, andaimes e guindastes
- Obras de alvenaria, acabamento ou pintura no vão
- Ajuste de vão fora de esquadro ou fora da medida aprovada
**MEDIÇÃO FINAL**
Feita pela nossa equipe com o vão pronto (reboco e contrapiso concluídos). Diferenças de medida ou quantidade encontradas nessa medição podem alterar o valor desta proposta.
**PRAZO DE ENTREGA**
Contado da medição final; não inclui o período de férias coletivas.
{{PRAZOS}}
**VALIDADE**
Proposta válida por 7 dias a partir da data de emissão.'
WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9';

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.tenant_settings WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'
    AND orcamento_observacoes LIKE '**O QUE ESTÁ INCLUSO**%' AND orcamento_observacoes LIKE '%{{PRAZOS}}%' AND orcamento_observacoes NOT LIKE '%Vidros conforme especificação%';
  IF n <> 1 THEN RAISE EXCEPTION '0127: o texto novo nao ficou gravado (n=%)', n; END IF;
END
$verifica$;

COMMIT;
