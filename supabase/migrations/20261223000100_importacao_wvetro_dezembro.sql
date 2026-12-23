-- 20261223000100_importacao_wvetro_dezembro.sql
--
-- IMPORTACAO DO WVETRO PARA O PRECIFICA CERTO (dono do produto, 23/12/2026): "ver todas as contas pagas e recebidas em dezembro e efetivar o lancamento no PC; no WVetro e so leitura". (Base: "pagamentos que ainda nao foram
-- introduzidos no sistema, dividindo em categorias, tanto saidas como entradas". Coleta feita no WVetro (so leitura, pelo Chrome do
-- Cristiano Fernandes) em 23/12/2026; cruzada com cash_entries da empresa por valor (+-2 centavos), data (+-40 dias) e fornecedor.
-- Decisoes do dono do produto (08/12 e 23/12/2026): so de 2026-12-01 em diante (Jan-Ago ja entraram como blocos do DRE); as duas
-- divisoes do WVetro (EMPRESA 1 e EMPRESA 2) entram na mesma conta; lancamento do PC ainda "a pagar" que o WVetro mostra pago ganha
-- paid_date (UPDATE), sem duplicar.
--
-- ==> ESTA MIGRACAO GRAVA DADO DE CONTA (dinheiro): 100 lancamentos novos em cash_entries e 118 baixas (paid_date) em lancamentos que ja existem.
--     Cada lancamento novo leva no fim da descricao a marca [WV#<id do titulo no WVetro>]; reaplicar nao duplica (NOT EXISTS pela marca).
--     Lancamentos de origem MANUAL, recorrencia ONCE, sem cashier_month_id/category_id (como os manuais do app). Nada e apagado.
-- Fora desta carga: 0 titulo(s) pagos antes de 2026-12-01 (ja nos blocos Jan-Ago) e 1 "AJUSTE DE CAIXA" (nao e dinheiro real).
--
-- GUARDA (aborta, nada e alterado): a empresa nao existe; cash_entries sem as colunas usadas.
-- VERIFICACAO (aborta): todos os 100 lancamentos existem com a marca; todas as 118 baixas ficaram com paid_date; nenhuma marca duplicada.

BEGIN;

DO $guarda$
DECLARE v_falta text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = '20e08592-f957-4e72-b7eb-251387e34eb9') THEN
    RAISE EXCEPTION 'guarda: a empresa 20e08592-f957-4e72-b7eb-251387e34eb9 nao existe no banco % (usuario %). Nada foi alterado.', current_database(), current_user;
  END IF;
  SELECT string_agg(c, ', ') INTO v_falta
    FROM unnest(ARRAY['tenant_id','type','amount','due_date','paid_date','description','origin_type','recurrence_type','payment_method','expense_group','expense_category']) c
   WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'cash_entries' AND column_name = c);
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) a(s) coluna(s) % em cash_entries. Nada foi alterado.', v_falta;
  END IF;
END
$guarda$;

CREATE TEMP TABLE _wv_novos (wv_id text, tipo text, cents bigint, venc date, baixa date, descricao text, forma text, grupo text, categoria text);
INSERT INTO _wv_novos VALUES
('12018430','EXPENSE',75532,'2026-11-27','2026-12-02','Matéria Prima - Base dos produtos — INDUSTRIA DE VIDROS TEMPERADOS ESTRELA LTDA [WV#12018430]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12043905','EXPENSE',27501,'2026-12-02','2026-12-02','Matéria Prima - Base dos produtos — DE TONI PERFIS METALICOS E COMPONENTES LTDA [WV#12043905]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12081956','EXPENSE',45795,'2026-12-02','2026-12-02','Matéria Prima - Base dos produtos — PERFIX INDUSTRIA DE MASSA VIDRACEIRA LTDA [WV#12081956]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12044053','EXPENSE',97737,'2026-12-03','2026-12-03','Matéria Prima - Base dos produtos — METALÚRGICA CRISMA - ADAO DE OLIVEIRA RODRIGUES [WV#12044053]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('11936248','EXPENSE',27333,'2026-12-04','2026-12-04','Matéria Prima - Base dos produtos — INDUSTRIA DE VIDROS TEMPERADOS ESTRELA LTDA [WV#11936248]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('11904003','EXPENSE',357617,'2026-12-06','2026-12-07','Matéria Prima - Base dos produtos — NEW COLLOR PINTURAS ELETROSTATICAS EIRELI [WV#11904003]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12212782','EXPENSE',354,'2026-12-07','2026-12-08','Taxas Bancárias — TAXAS/TARIFAS [WV#12212782]','TRANSFERENCIA','DESPESA_FINANCEIRA','Taxas Bancárias'),
('12212734','EXPENSE',9422,'2026-12-08','2026-12-08','Pedágios e Estacionamentos — PEDÁGIOS [WV#12212734]','TRANSFERENCIA','DESPESA_VARIAVEL','Pedágios e Estacionamentos'),
('12213935','EXPENSE',2990,'2026-12-09','2026-12-09','Matéria Prima - Base dos produtos — FUTURARTE MATERIAIS DE CONSTRUCAO LTDA [WV#12213935]','PIX','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12216999','EXPENSE',35000,'2026-12-09','2026-12-10','Matéria Prima - Base dos produtos — ESQUADRIAS BRILL [WV#12216999]','DINHEIRO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12221254','EXPENSE',5448,'2026-12-09','2026-12-09','Uso e Consumo — CLIP DIENTMANN PORTÃO [WV#12221254]','PIX','DESPESA_VARIAVEL','Uso e Consumo'),
('12223052','EXPENSE',200000,'2026-12-10','2026-12-10','Fornecedores - Produtos para Revenda — RC PORTAS EM ACM [WV#12223052]','PIX','CUSTO_PRODUTOS','Fornecedores - Produtos para Revenda'),
('12229325','EXPENSE',5590,'2026-12-10','2026-12-10','Pedágios e Estacionamentos — PEDÁGIOS [WV#12229325]','TRANSFERENCIA','DESPESA_VARIAVEL','Pedágios e Estacionamentos'),
('12229340','EXPENSE',154,'2026-12-10','2026-12-10','Taxas Bancárias — TAXAS/TARIFAS [WV#12229340]','TRANSFERENCIA','DESPESA_FINANCEIRA','Taxas Bancárias'),
('12229645','EXPENSE',26997,'2026-12-10','2026-12-10','Marketing (publicidades e relacionados) — CACAU SHOW SAO SEBASTIAO DO CAI [WV#12229645]','PIX','DESPESA_VARIAVEL','Marketing (publicidades e relacionados)'),
('12119934','EXPENSE',102436,'2026-12-11','2026-12-11','Matéria Prima - Base dos produtos — EMTECO COMERCIO E SERVICOS EM AUTOMACAO EIRELI [WV#12119934]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12224756','EXPENSE',678713,'2026-12-11','2026-12-11','Fornecedores - Produtos para Revenda — NOVA VISAO MOVEIS LTDA [WV#12224756]','CHEQUE','CUSTO_PRODUTOS','Fornecedores - Produtos para Revenda'),
('12238208','EXPENSE',11238,'2026-12-11','2026-12-11','Pedágios e Estacionamentos — PEDÁGIOS [WV#12238208]','TRANSFERENCIA','DESPESA_VARIAVEL','Pedágios e Estacionamentos'),
('12238344','EXPENSE',800,'2026-12-11','2026-12-11','Taxas Bancárias — TAXAS/TARIFAS [WV#12238344]','TRANSFERENCIA','DESPESA_FINANCEIRA','Taxas Bancárias'),
('11454142','EXPENSE',646944,'2026-12-13','2026-12-14','Matéria Prima - Base dos produtos — SICREDI - DÉBITO FATURA CARTÃO DE CRÉDITO EMPRESA 1 [WV#11454142]','TRANSFERENCIA','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('11454168','EXPENSE',184460,'2026-12-13','2026-12-14','Vale Alimentação (Setor Produtivo) — CUSTOS ALIMENTAÇÃO FUNCIONÁRIOS TRABALHO EXTERNO [WV#11454168]','TRANSFERENCIA','MAO_DE_OBRA_PRODUTIVA','Vale Alimentação (Setor Produtivo)'),
('12233905','EXPENSE',3290,'2026-12-13','2026-12-14','Sistema de Gestão / Softwares — ZAPSIGN PROCESSAMENTO DE DADOS LTDA [WV#12233905]','CARTAO_CREDITO','DESPESA_FIXA','Sistema de Gestão / Softwares'),
('12234990','EXPENSE',7900,'2026-12-13','2026-12-14','Sistema de Gestão / Softwares — RD STATION [WV#12234990]','CARTAO_CREDITO','DESPESA_FIXA','Sistema de Gestão / Softwares'),
('12235016','EXPENSE',11668,'2026-12-13','2026-12-14','Marketing (publicidades e relacionados) — CYBERDIM SERVIÇOS (AGENDAS 2026) [WV#12235016]','CARTAO_CREDITO','DESPESA_VARIAVEL','Marketing (publicidades e relacionados)'),
('12106230','EXPENSE',65398,'2026-12-14','2026-12-16','Matéria Prima - Base dos produtos — INDUSTRIA DE VIDROS TEMPERADOS ESTRELA LTDA [WV#12106230]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12120162','EXPENSE',117023,'2026-12-14','2026-12-17','Matéria Prima - Base dos produtos — ICILEGEL INDUSTRIA E COMERCIO IBAITI LTDA [WV#12120162]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12231648','EXPENSE',8571,'2026-12-14','2026-12-14','Comissões de Venda — JULIO CESAR DA SILVA [WV#12231648]','PIX','COMISSOES','Comissões de Venda'),
('12231650','EXPENSE',17230,'2026-12-14','2026-12-14','Comissões de Venda — SIMONE DA ROSA MELLO BICO [WV#12231650]','PIX','COMISSOES','Comissões de Venda'),
('12231651','EXPENSE',25000,'2026-12-14','2026-12-14','Comissões de Venda — BRUNO PIANCA [WV#12231651]','DINHEIRO','COMISSOES','Comissões de Venda'),
('12231652','EXPENSE',51378,'2026-12-14','2026-12-14','Comissões de Venda — ALINE SANTOS DA LUZ [WV#12231652]','PIX','COMISSOES','Comissões de Venda'),
('12231654','EXPENSE',55250,'2026-12-14','2026-12-14','Comissões de Venda — MAICON LUCAS SILVA DO NASCIMENTO [WV#12231654]','PIX','COMISSOES','Comissões de Venda'),
('12231655','EXPENSE',38628,'2026-12-14','2026-12-14','Comissões de Venda — MOTTA & SELAIMEN CONSTRUTORA E INCORPORADORA LTDA [WV#12231655]','PIX','COMISSOES','Comissões de Venda'),
('12231656','EXPENSE',87795,'2026-12-14','2026-12-14','Comissões de Venda — DANIELA APARECIDA AZEVEDO MARTINS [WV#12231656]','PIX','COMISSOES','Comissões de Venda'),
('12231687','EXPENSE',10500,'2026-12-14','2026-12-14','Comissões de Venda — GERSON LUIS TADDAY MOREIRA [WV#12231687]','PIX','COMISSOES','Comissões de Venda'),
('12231693','EXPENSE',26310,'2026-12-14','2026-12-14','Comissões de Venda — ANDRÉIA GONÇALVES NEVES [WV#12231693]','PIX','COMISSOES','Comissões de Venda'),
('12231706','EXPENSE',100000,'2026-12-14','2026-12-14','Comissões de Venda — MAICON LUCAS SILVA DO NASCIMENTO [WV#12231706]','PIX','COMISSOES','Comissões de Venda'),
('12233227','EXPENSE',46796,'2026-12-14','2026-12-14','Comissões de Venda — PAULO ROBERTO KUMER [WV#12233227]','PIX','COMISSOES','Comissões de Venda'),
('12246912','EXPENSE',1263,'2026-12-14','2026-12-14','Pedágios e Estacionamentos — PEDÁGIOS [WV#12246912]','TRANSFERENCIA','DESPESA_VARIAVEL','Pedágios e Estacionamentos'),
('11476173','EXPENSE',321583,'2026-12-15','2026-12-15','INVESTIMENTOS (Máquinas, Equipamentos, Expansão e Melhorias) — AMORTIZAÇÃO PARCELA INVESTIMENTO MÁQUINAS [WV#11476173]','TRANSFERENCIA','LUCRO','INVESTIMENTOS (Máquinas, Equipamentos, Expansão e Melhorias)'),
('12255152','EXPENSE',6251,'2026-12-15','2026-12-15','Pedágios e Estacionamentos — PEDÁGIOS [WV#12255152]','TRANSFERENCIA','DESPESA_VARIAVEL','Pedágios e Estacionamentos'),
('12255171','EXPENSE',55639,'2026-12-15','2026-12-15','Taxas Bancárias — TAXAS/TARIFAS [WV#12255171]','TRANSFERENCIA','DESPESA_FINANCEIRA','Taxas Bancárias'),
('12256115','EXPENSE',35000,'2026-12-16','2026-12-16','Terceirizações — RODOBIO TRANSPORTES LTDA [WV#12256115]','PIX','DESPESA_VARIAVEL','Terceirizações'),
('12257631','EXPENSE',850000,'2026-12-16','2026-12-16','Manutenções — LEANDRO RADIADORES [WV#12257631]','DINHEIRO','DESPESA_VARIAVEL','Manutenções'),
('12257955','EXPENSE',12300,'2026-12-16','2026-12-16','Matéria Prima - Base dos produtos — ALUMETTA ESQUADRIAS DE ALUMÍNIO [WV#12257955]','PIX','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12264278','EXPENSE',7514,'2026-12-16','2026-12-16','Pedágios e Estacionamentos — PEDÁGIOS [WV#12264278]','TRANSFERENCIA','DESPESA_VARIAVEL','Pedágios e Estacionamentos'),
('12272854','EXPENSE',2394,'2026-12-16','2026-12-17','Pedágios e Estacionamentos — PEDÁGIOS [WV#12272854]','TRANSFERENCIA','DESPESA_VARIAVEL','Pedágios e Estacionamentos'),
('11982901','EXPENSE',340952,'2026-12-17','2026-12-21','Matéria Prima - Base dos produtos — INDUSTRIA DE VIDROS TEMPERADOS ESTRELA LTDA [WV#11982901]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12044054','EXPENSE',97700,'2026-12-17',NULL,'Matéria Prima - Base dos produtos — METALÚRGICA CRISMA - ADAO DE OLIVEIRA RODRIGUES [WV#12044054]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12249380','EXPENSE',10412,'2026-12-17','2026-12-17','Multas de Trânsito — GUIA DE ARRECADAÇÃO/MULTA DE TRÂNSITO (GAD/M) [WV#12249380]','BOLETO','DESPESA_VARIAVEL','Multas de Trânsito'),
('12270220','EXPENSE',7590,'2026-12-17','2026-12-17','Uso e Consumo — BAZAR CAIENSE LTDA [WV#12270220]','PIX','DESPESA_VARIAVEL','Uso e Consumo'),
('12272743','EXPENSE',200,'2026-12-17','2026-12-17','Taxas Bancárias — TAXAS/TARIFAS [WV#12272743]','TRANSFERENCIA','DESPESA_FINANCEIRA','Taxas Bancárias'),
('12272824','EXPENSE',308,'2026-12-17','2026-12-17','Taxas Bancárias — TAXAS/TARIFAS [WV#12272824]','TRANSFERENCIA','DESPESA_FINANCEIRA','Taxas Bancárias'),
('10867629','EXPENSE',66564,'2026-12-18','2026-12-18','Matéria Prima - Base dos produtos — SICREDI - DÉBITO FATURA CARTÃO DE CRÉDITO EMPRESA 2 [WV#10867629]','TRANSFERENCIA','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('11943544','EXPENSE',15000,'2026-12-18','2026-12-18','Vale Alimentação (Setor Produtivo) — VALE ALIMENTACAO FUNCIONARIOS NÃO FICHADOS [WV#11943544]','PIX','MAO_DE_OBRA_PRODUTIVA','Vale Alimentação (Setor Produtivo)'),
('11946773','EXPENSE',615384,'2026-12-18','2026-12-18','Férias Colaboradores (Setor Produtivo) — FÉRIAS COLETIVAS 14 DIAS FUNCIONÁRIOS - EMPRESA 1 [WV#11946773]',NULL,'MAO_DE_OBRA_PRODUTIVA','Férias Colaboradores (Setor Produtivo)'),
('11946784','EXPENSE',361633,'2026-12-18',NULL,'Décimo Terceiro (Setor Produtivo) — DIFERENÇA 13º SALÁRIO FUNCIONÁRIOS QUE RECEBEM VALOR POR FORA [WV#11946784]',NULL,'MAO_DE_OBRA_PRODUTIVA','Décimo Terceiro (Setor Produtivo)'),
('11946794','EXPENSE',390964,'2026-12-18','2026-12-18','Décimo Terceiro (Setor Produtivo) — 2ª PARCELA 13º SALÁRIO REF ANO 2026 - EMPRESA 1 [WV#11946794]',NULL,'MAO_DE_OBRA_PRODUTIVA','Décimo Terceiro (Setor Produtivo)'),
('11946799','EXPENSE',143177,'2026-12-18','2026-12-18','Décimo Terceiro (Setor Produtivo) — 2ª PARCELA 13º SALÁRIO REF ANO 2026 - EMPRESA 2 [WV#11946799]',NULL,'MAO_DE_OBRA_PRODUTIVA','Décimo Terceiro (Setor Produtivo)'),
('11946801','EXPENSE',307427,'2026-12-18',NULL,'Férias Colaboradores (Setor Produtivo) — DIFERENÇA FÉRIAS 14 DIAS FUNCIONÁRIOS - EMPRESA 1 (POR FORA) [WV#11946801]',NULL,'MAO_DE_OBRA_PRODUTIVA','Férias Colaboradores (Setor Produtivo)'),
('11985119','EXPENSE',182120,'2026-12-18',NULL,'Matéria Prima - Base dos produtos — EMTECO COMERCIO E SERVICOS EM AUTOMACAO EIRELI [WV#11985119]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12007597','EXPENSE',224072,'2026-12-18','2026-12-18','Férias Colaboradores (Setor Produtivo) — PAGAMENTO FÉRIAS FUNCIONÁRIOS P/FORA [WV#12007597]',NULL,'MAO_DE_OBRA_PRODUTIVA','Férias Colaboradores (Setor Produtivo)'),
('12215971','EXPENSE',240322,'2026-12-18','2026-12-18','Férias Colaboradores (Setor Produtivo) — FÉRIAS COLETIVAS 14 DIAS FUNCIONÁRIOS - EMPRESA 2 [WV#12215971]',NULL,'MAO_DE_OBRA_PRODUTIVA','Férias Colaboradores (Setor Produtivo)'),
('12230161','EXPENSE',176473,'2026-12-18','2026-12-18','Décimo Terceiro (Setor Produtivo) — 2ª PARCELA 13º SALÁRIO FUNCIONÁRIOS POR FORA [WV#12230161]',NULL,'MAO_DE_OBRA_PRODUTIVA','Décimo Terceiro (Setor Produtivo)'),
('12254133','EXPENSE',85998,'2026-12-18','2026-12-18','Décimo Terceiro (Setor Produtivo) — MARCIA DA SILVA AMARAL-PENSÃO FUNC.WENDLER DIAS [WV#12254133]','TRANSFERENCIA','MAO_DE_OBRA_PRODUTIVA','Décimo Terceiro (Setor Produtivo)'),
('12254142','EXPENSE',70000,'2026-12-18','2026-12-18','Décimo Terceiro (Setor Produtivo) — GRASIELE CERVEIRA DE MELLO - PENSÃO FUNC. RAFAEL RUHMANN [WV#12254142]','PIX','MAO_DE_OBRA_PRODUTIVA','Décimo Terceiro (Setor Produtivo)'),
('12257829','EXPENSE',27159,'2026-12-18','2026-12-18','INSS (Setor Produtivo) — GUIA IMPOSTO 13º SALARIO / RECEITA FEDERAL [WV#12257829]','BOLETO','MAO_DE_OBRA_PRODUTIVA','INSS (Setor Produtivo)'),
('12257984','EXPENSE',70000,'2026-12-18','2026-12-18','Décimo Terceiro (Setor Produtivo) — GRASIELE CERVEIRA DE MELLO - PENSÃO FUNC. RAFAEL RUHMANN [WV#12257984]','PIX','MAO_DE_OBRA_PRODUTIVA','Décimo Terceiro (Setor Produtivo)'),
('12257989','EXPENSE',49430,'2026-12-18','2026-12-18','Décimo Terceiro (Setor Produtivo) — MARCIA DA SILVA AMARAL-PENSÃO FUNC.WENDLER DIAS [WV#12257989]','TRANSFERENCIA','MAO_DE_OBRA_PRODUTIVA','Décimo Terceiro (Setor Produtivo)'),
('12275937','EXPENSE',12000,'2026-12-18','2026-12-18','Uso e Consumo — SPG LOJA DE UTILIDADES E BRINQUEDOS LTDA [WV#12275937]','PIX','DESPESA_VARIAVEL','Uso e Consumo'),
('12276027','EXPENSE',3900,'2026-12-18','2026-12-18','Uso e Consumo — BAZAR CALCADAO LTDA [WV#12276027]','PIX','DESPESA_VARIAVEL','Uso e Consumo'),
('12278535','EXPENSE',1420,'2026-12-18','2026-12-18','Pedágios e Estacionamentos — PEDÁGIOS [WV#12278535]','TRANSFERENCIA','DESPESA_VARIAVEL','Pedágios e Estacionamentos'),
('12279770','EXPENSE',200,'2026-12-18','2026-12-18','Taxas Bancárias — TAXAS/TARIFAS [WV#12279770]','TRANSFERENCIA','DESPESA_FINANCEIRA','Taxas Bancárias'),
('12119859','EXPENSE',29657,'2026-12-21','2026-12-21','Matéria Prima - Base dos produtos — DE TONI PERFIS METALICOS E COMPONENTES LTDA [WV#12119859]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12128519','EXPENSE',115910,'2026-12-21',NULL,'Matéria Prima - Base dos produtos — EMTECO COMERCIO E SERVICOS EM AUTOMACAO EIRELI [WV#12128519]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12224317','EXPENSE',1717000,'2026-12-21',NULL,'Fornecedores - Produtos para Revenda — NOVA VISAO MOVEIS LTDA [WV#12224317]','CHEQUE','CUSTO_PRODUTOS','Fornecedores - Produtos para Revenda'),
('12233670','EXPENSE',15580,'2026-12-21','2026-12-21','Matéria Prima - Base dos produtos — TECNICA TINTAS [WV#12233670]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12285018','EXPENSE',5070,'2026-12-21','2026-12-21','Pedágios e Estacionamentos — PEDÁGIOS [WV#12285018]','TRANSFERENCIA','DESPESA_VARIAVEL','Pedágios e Estacionamentos'),
('12249381','EXPENSE',15618,'2026-12-22',NULL,'Multas de Trânsito — GUIA DE ARRECADAÇÃO/MULTA DE TRÂNSITO (GAD/M) [WV#12249381]','BOLETO','DESPESA_VARIAVEL','Multas de Trânsito'),
('12018431','EXPENSE',73333,'2026-12-25',NULL,'Matéria Prima - Base dos produtos — INDUSTRIA DE VIDROS TEMPERADOS ESTRELA LTDA [WV#12018431]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12274980','EXPENSE',46744,'2026-12-25',NULL,'Uso e Consumo — MAIS PAPEIS INDUSTRIA E COMERCIO LTDA [WV#12274980]','BOLETO','DESPESA_VARIAVEL','Uso e Consumo'),
('12119935','EXPENSE',102435,'2026-12-28',NULL,'Matéria Prima - Base dos produtos — EMTECO COMERCIO E SERVICOS EM AUTOMACAO EIRELI [WV#12119935]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12248558','EXPENSE',375200,'2026-12-30',NULL,'Fornecedores - Produtos para Revenda — MJ ESQUADRIAS LTDA [WV#12248558]','BOLETO','CUSTO_PRODUTOS','Fornecedores - Produtos para Revenda'),
('12251988','EXPENSE',57746,'2026-12-30',NULL,'INSS (Setor Produtivo) — GUIA IMPOSTO FOLHA DE PAGAMENTO / RECEITA FEDERAL [WV#12251988]','BOLETO','MAO_DE_OBRA_PRODUTIVA','INSS (Setor Produtivo)'),
('12267093','EXPENSE',15104,'2026-12-30',NULL,'Matéria Prima - Base dos produtos — ALUITA ALUMINIO PORTO ALEGRE LTDA [WV#12267093]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12190283','EXPENSE',297267,'2026-12-31',NULL,'Matéria Prima - Base dos produtos — INDUSTRIA DE VIDROS TEMPERADOS ESTRELA LTDA [WV#12190283]','BOLETO','CUSTO_PRODUTOS','Matéria Prima - Base dos produtos'),
('12260420','EXPENSE',10412,'2026-12-31',NULL,'Multas de Trânsito — PRF - POLÍCIA RODOVIÁRIA FEDERAL [WV#12260420]','BOLETO','DESPESA_VARIAVEL','Multas de Trânsito'),
('12267227','INCOME',150000,'2026-11-06','2026-12-21','Recebimento WVetro: LEANDRO (CRISTIANO) [WV#12267227]','CHEQUE',NULL,NULL),
('12221043','INCOME',974,'2026-12-10','2026-12-10','Recebimento WVetro: MANUTEÇÃO LINK SICREDI [WV#12221043]','TRANSFERENCIA',NULL,NULL),
('12237541','INCOME',58000,'2026-12-14','2026-12-14','Recebimento WVetro: SIRLEI (GEOVANE KAYSER) [WV#12237541]','DINHEIRO',NULL,NULL),
('12237547','INCOME',100000,'2026-12-14','2026-12-14','Recebimento WVetro: ROSANGELA (PATRICK) [WV#12237547]','DINHEIRO',NULL,NULL),
('12247238','INCOME',1690,'2026-12-15','2026-12-15','Recebimento WVetro: JANINE RODRIGUES TRINDADE NUNES [WV#12247238]','PIX',NULL,NULL),
('12248396','INCOME',1300,'2026-12-15','2026-12-15','Recebimento WVetro: PATRICK OLIVEIRA FERNANDES [WV#12248396]','PIX',NULL,NULL),
('12257598','INCOME',850000,'2026-12-16','2026-12-16','Recebimento WVetro: LEANDRO (CRISTIANO) [WV#12257598]','DINHEIRO',NULL,NULL),
('12257599','INCOME',500000,'2026-12-16','2026-12-16','Recebimento WVetro: LEANDRO (CRISTIANO) [WV#12257599]','DINHEIRO',NULL,NULL),
('12226390','INCOME',435000,'2026-12-20',NULL,'Recebimento WVetro: COMÉRCIO DE PEÇAS E ACESSÓRIOS VALE DO CAÍ [WV#12226390]','BOLETO',NULL,NULL),
('12226391','INCOME',140000,'2026-12-20',NULL,'Recebimento WVetro: COMÉRCIO DE PEÇAS E ACESSÓRIOS VALE DO CAÍ [WV#12226391]','PIX',NULL,NULL),
('12279632','INCOME',1300,'2026-12-21','2026-12-21','Recebimento WVetro: PATRICK OLIVEIRA FERNANDES [WV#12279632]','PIX',NULL,NULL),
('12279639','INCOME',50000,'2026-12-21','2026-12-21','Recebimento WVetro: PATRICK OLIVEIRA FERNANDES [WV#12279639]','PIX',NULL,NULL),
('12212882','INCOME',1300000,'2026-12-25',NULL,'Recebimento WVetro: KETRIN MÜLLER [WV#12212882]','DINHEIRO',NULL,NULL),
('12264081','INCOME',2500000,'2026-12-30',NULL,'Recebimento WVetro: TIAGO STOFEL [WV#12264081]','PIX',NULL,NULL);

INSERT INTO public.cash_entries (tenant_id, type, amount, due_date, paid_date, description, origin_type, recurrence_type, payment_method, expense_group, expense_category)
SELECT '20e08592-f957-4e72-b7eb-251387e34eb9'::uuid, n.tipo::cash_direction, n.cents / 100.0, n.venc, n.baixa, n.descricao, 'MANUAL', 'ONCE'::recurrence_type,
       n.forma::payment_method, n.grupo, n.categoria
  FROM _wv_novos n
 WHERE NOT EXISTS (SELECT 1 FROM public.cash_entries e WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'::uuid AND e.description LIKE '%[WV#' || n.wv_id || ']');

CREATE TEMP TABLE _wv_baixas (wv_id text, prefixo text, baixa date);
INSERT INTO _wv_baixas VALUES
('11731772','034fac1b','2026-12-01'),
('10568690','cfaf77ee','2026-12-08'),
('11489696','38cdf867','2026-12-08'),
('12081486','f0318c99','2026-12-08'),
('12081649','e736821a','2026-12-08'),
('12082300','492c1685','2026-12-08'),
('11838918','136bba57','2026-12-09'),
('11838989','5991d953','2026-12-09'),
('12055262','a161f6d0','2026-12-09'),
('12081115','be3d07b2','2026-12-09'),
('12081503','d2215840','2026-12-09'),
('12081616','4a4c7422','2026-12-09'),
('12135353','61a5796d','2026-12-11'),
('12177677','559eca75','2026-12-09'),
('10362537','a604fe92','2026-12-10'),
('10362608','f26e23ae','2026-12-10'),
('10373282','e73795f4','2026-12-10'),
('10497919','bd58d015','2026-12-10'),
('10957127','d2212dc9','2026-12-10'),
('11839574','46b291cb','2026-12-10'),
('11839658','39fdf8be','2026-12-10'),
('11934579','19c922eb','2026-12-10'),
('12081896','f9d7c013','2026-12-10'),
('12125547','fa6d43db','2026-12-10'),
('12139045','de7bbe40','2026-12-10'),
('11809903','27f43683','2026-12-11'),
('11839715','a26f9bd3','2026-12-11'),
('11942149','90eba30c','2026-12-11'),
('11977761','494c6160','2026-12-11'),
('12081134','e41da9b2','2026-12-11'),
('12082997','ae94867b','2026-12-11'),
('12106506','5fde0618','2026-12-11'),
('12146794','d3f69ad9','2026-12-11'),
('11932918','b5825ec0','2026-12-14'),
('11932937','5aa1b1aa','2026-12-14'),
('11932979','2800d7a6','2026-12-14'),
('11933649','101df2e7','2026-12-14'),
('12081341','9392c97c','2026-12-14'),
('10601220','f73090fe','2026-12-14'),
('10789642','19bac4aa','2026-12-14'),
('10840751','c994e9da','2026-12-14'),
('11771954','8efcdecd','2026-12-14'),
('11926346','99f20b62','2026-12-14'),
('11926356','a79675b1','2026-12-14'),
('11926402','234b61d0','2026-12-14'),
('11926737','cbd43ba5','2026-12-14'),
('11934193','d8898c93','2026-12-14'),
('11934199','1a37a319','2026-12-14'),
('11962885','e275f72c','2026-12-14'),
('11839836','bcd554ef','2026-12-17'),
('12120226','55f2305a','2026-12-16'),
('12120245','03911535','2026-12-14'),
('12120501','addb9ea3','2026-12-14'),
('10862468','21fd85ea','2026-12-15'),
('10948641','761b9ac6','2026-12-15'),
('10979322','2a777177','2026-12-15'),
('11787657','964ccb3c','2026-12-15'),
('11934568','0c28c7b4','2026-12-15'),
('11985064','03b59701','2026-12-16'),
('12120189','7f24f107','2026-12-16'),
('11489593','74c925aa','2026-12-16'),
('11982794','52ef4e6e','2026-12-21'),
('11982837','18826017','2026-12-17'),
('11982934','d2d96979','2026-12-16'),
('11985040','28a9aed1','2026-12-18'),
('12107368','428016dc','2026-12-16'),
('12120238','e94900b2','2026-12-17'),
('12120275','8ea2be52','2026-12-16'),
('12120295','60d10ebd','2026-12-17'),
('10859641','b632e5cb','2026-12-17'),
('10859674','3c685af9','2026-12-17'),
('10995434','3a2c714f','2026-12-21'),
('11765693','5b6e0c94','2026-12-18'),
('12082059','56c3d274','2026-12-17'),
('12120330','5421e798','2026-12-17'),
('12120539','9d571517','2026-12-17'),
('10343935','214ab163','2026-12-18'),
('10344389','4e6ed5d4','2026-12-18'),
('10344436','314995de','2026-12-18'),
('11354563','0f04a513','2026-12-18'),
('11354600','0ea64f01','2026-12-18'),
('11354828','5f252bae','2026-12-18'),
('11597447','1122c37d','2026-12-21'),
('11663383','297aa694','2026-12-18'),
('12085857','e61298a1','2026-12-18'),
('12120053','750e61e5','2026-12-18'),
('10568456','fddfa314','2026-12-21'),
('10552671','13b11b6e','2026-12-21'),
('10995353','62b301f0','2026-12-21'),
('10995403','c24b0ca5','2026-12-21'),
('11839171','7be4ffd6','2026-12-21'),
('11982450','928c2a5d','2026-12-21'),
('11982476','19f6bf47','2026-12-21'),
('11982500','59669c50','2026-12-21'),
('12043464','a5e296e2','2026-12-21'),
('12112113','21ccf199','2026-12-21'),
('12188545','2044ab4c','2026-12-21'),
('11952188','52515532','2026-12-09'),
('11117434','f889809c','2026-12-09'),
('12136721','51ab4ebb','2026-12-11'),
('12136779','31030985','2026-12-11'),
('12194003','2708f758','2026-12-10'),
('12123219','f048f6a3','2026-12-10'),
('11862891','12ef7c0c','2026-12-17'),
('12192345','e0d22561','2026-12-11'),
('11428999','45cc6c0d','2026-12-16'),
('12178230','dde9aad1','2026-12-17'),
('12173682','560f76dd','2026-12-16'),
('11047278','24e683c1','2026-12-18'),
('11951776','5c7323a7','2026-12-17'),
('12075956','73b4bd3f','2026-12-17'),
('12150819','316b6bf2','2026-12-17'),
('12206139','13c19bf5','2026-12-17'),
('11984759','44e6f389','2026-12-21'),
('12015121','b567db52','2026-12-18'),
('10512727','40d59a06','2026-12-21'),
('11801584','95c04ece','2026-12-10'),
('12004909','7aece8a6','2026-12-21');

UPDATE public.cash_entries e
   SET paid_date = b.baixa
  FROM _wv_baixas b
 WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'::uuid AND e.id::text LIKE b.prefixo || '%' AND e.paid_date IS NULL;

DO $verifica$
DECLARE v_faltam int; v_dup int; v_sem_baixa int;
BEGIN
  SELECT count(*) INTO v_faltam FROM _wv_novos n
   WHERE NOT EXISTS (SELECT 1 FROM public.cash_entries e WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'::uuid AND e.description LIKE '%[WV#' || n.wv_id || ']');
  IF v_faltam > 0 THEN RAISE EXCEPTION 'verifica: % lancamento(s) novo(s) nao entraram.', v_faltam; END IF;
  SELECT count(*) INTO v_dup FROM (SELECT substring(description from '\[WV#([0-9]+)\]$') k FROM public.cash_entries
                                    WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'::uuid AND description ~ '\[WV#[0-9]+\]$' GROUP BY 1 HAVING count(*) > 1) d;
  IF v_dup > 0 THEN RAISE EXCEPTION 'verifica: % marca(s) WV# duplicada(s).', v_dup; END IF;
  SELECT count(*) INTO v_sem_baixa FROM _wv_baixas b
   WHERE NOT EXISTS (SELECT 1 FROM public.cash_entries e WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'::uuid AND e.id::text LIKE b.prefixo || '%' AND e.paid_date IS NOT NULL);
  IF v_sem_baixa > 0 THEN RAISE EXCEPTION 'verifica: % baixa(s) sem paid_date.', v_sem_baixa; END IF;
END
$verifica$;

COMMIT;
