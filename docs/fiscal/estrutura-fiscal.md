# Estrutura fiscal — emissão de NF-e e SPED com um provedor externo

> Pedido do dono do produto, 08/12/2026. O contador de uma conta em Lucro Real pediu que o SPED Fiscal saia do sistema, com o
> estoque dentro (Bloco H e Bloco K). A decisão é **contratar** o que muda com a lei — emissão, captura de XML, geração da EFD —
> de um provedor (Tecnospeed: PlugNotas + PlugStorage SPED) e manter no Precifica Certo **os dados** que só ele tem.
> Migração: `supabase/migrations/20261208000100_estrutura_fiscal_para_emissao_e_sped.sql`. Harness: `scripts/harness/estrutura-fiscal/`.

## Quem faz o quê

| Parte | Quem faz |
|---|---|
| Assinar e transmitir a NF-e, cancelar, carta de correção, DANFE | provedor (PlugNotas) |
| Guardar o certificado A1 | provedor — **o `.pfx` e a senha nunca são gravados no nosso banco** |
| Baixar as notas de entrada pela SEFAZ (manifestação) | provedor (PlugStorage) |
| Gerar e validar a EFD ICMS/IPI e a EFD-Contribuições, apurar o E110 | provedor (PlugStorage SPED), a partir dos XMLs e do que mandamos |
| Cadastro fiscal de item, produto, cliente, fornecedor e emitente | **Precifica Certo** |
| Estoque movimentado por documento, inventário (H), produção e consumo (K) | **Precifica Certo** |
| Conferir, assinar e transmitir o SPED | contador |

## O que a migração cria, e para que registro cada campo vai

### Emitente — `fiscal_estabelecimentos` (um por CNPJ)

| Campo | NF-e (PlugNotas `POST /empresa`) | EFD | SPED (PlugStorage) |
|---|---|---|---|
| `cnpj`, `razao_social`, `nome_fantasia` | `cpfCnpj`, `razaoSocial`, `nomeFantasia` | 0000 | `cnpj` |
| `inscricao_estadual`, `inscricao_municipal` | `inscricaoEstadual` | 0000 IE, IM | `inscricaoEstadual` |
| endereço + `codigo_municipio_ibge` | `endereco.codigoCidade` | 0000 COD_MUN, 0005 | — |
| `crt`, `regime_tributario`, `regime_tributario_especial` | `regimeTributario`, `simplesNacional`, `regimeTributarioEspecial` | — | `regimeTributario` |
| `contribuinte_ibs_cbs` | `contribuinteIbsCbs` | — | — |
| `tipo_empresa` | — | — | `tipoEmpresa` |
| `efd_perfil`, `efd_ind_ativ` | — | 0000 IND_PERFIL, IND_ATIV | (sem campo público; confirmar com a Tecnospeed) |
| `efd_obrigado_bloco_k` | — | K010 | — |
| `contador_*` | — | 0100 | `POST /contador` |
| `nfe_ambiente`, `nfe_serie`, `nfe_proximo_numero` | `nfe.config` | — | — |
| `provedor_empresa_id`, `certificado_validade`, `certificado_situacao` | id do cadastro e do certificado | — | — |

`empresa_cnpj_id` liga o emitente ao CNPJ de `orcamentista_empresa_cnpj` (a família de produto já aponta por qual CNPJ sai).

### Participantes — `customers`, `suppliers`

`codigo_municipio_ibge` (NF-e `codigoCidade`, 0150 COD_MUN), `codigo_pais` (0150 COD_PAIS), `customers.ind_ie_dest`
(`indicadorInscricaoEstadual` 1/2/9), e em `suppliers` a IE e o endereço estruturado. `customers` já tinha IE e endereço.

### Item e produto — `items`, `products`, `fiscal_unidade_conversao`

| Campo | NF-e | EFD |
|---|---|---|
| `ncm_code` (já existia) | `ncm` | 0200 COD_NCM |
| `cest`, `gtin` (`SEM GTIN` quando não há) | `cest`, `codigoBarras` | 0200 CEST, COD_BARRA |
| `origem_mercadoria` (0 a 8) | `tributos.icms.origem` | — |
| `cst_icms`, `cst_ipi`, `cst_pis_cofins` (no item já existiam; no produto, novos) | `tributos.*.cst` | C170 |
| `ipi_enquadramento` (produto) | `ipi.codigoEnquadramentoLegal` | — |
| `unidade_fiscal` | `unidade.tributavel` | 0190, 0200 UNID_INV |
| `efd_tipo_item` (00 a 10, 99) | — | 0200 TIPO_ITEM — o PlugStorage assume 99 se não vier |
| `fiscal_unidade_conversao` (ex.: 1 BR = 6 M) | — | 0220 (sem rota pública no PlugStorage; confirmar) |

### Notas de entrada — `purchase_invoices` + `purchase_invoice_items`

A nota de compra já existia com o crédito por tributo. Ganhou o emitente (`estabelecimento_id`), o fornecedor (`supplier_id`),
`modelo`, `situacao_documento` (COD_SIT), `xml_path`, `importada_de` e `estoque_lancado_em`, e passou a ter **itens** (C170):
produto vinculado, CFOP, CSTs, bases e valores, `destinacao` (R/I/C/A/O, a regra DePara do SPED) e a quantidade já convertida
para a unidade do estoque (`quantidade_estoque`). Item sem vínculo ou sem conversão **não entra no estoque** (recusa nomeada).

### Notas de saída — `fiscal_notas_saida`, `fiscal_notas_saida_itens`, `fiscal_nota_eventos`

O que foi emitido, como foi emitido (fato histórico: o item guarda NCM, CFOP, CST e valores do momento; o destinatário fica em
`destinatario` jsonb). Situação: `RASCUNHO → PROCESSANDO → AUTORIZADA | REJEITADA | DENEGADA`, depois `CANCELADA`.
Autorizada exige chave, número e protocolo. **Só o servidor grava** (o navegador só lê): a situação vem do provedor.
Eventos: cancelamento e carta de correção, justificativa de 15 a 1000 caracteres.

### Estoque por documento — `stock_movements`

Cada movimento novo diz a origem (`NOTA_ENTRADA`, `NOTA_SAIDA`, `PRODUCAO_ENTRADA`, `PRODUCAO_CONSUMO`, `AJUSTE`, `INVENTARIO`,
`VENDA_SEM_NOTA`, `AGENDA`), a data do fato, a unidade e o custo unitário, e aponta o documento. O banco recusa `NOTA_*` sem o
item da nota e recusa baixar duas vezes o mesmo item. Movimento antigo (origem nula) continua aceito: o código atual segue
gravando enquanto as telas não migram.

### Inventário — `fiscal_inventarios`, `fiscal_inventario_itens` (Bloco H)

H005 (data, motivo 01 a 06, total) e H010 (item, unidade, quantidade, valor, IND_PROP, participante). Inventário FECHADO é fato
histórico. **Atenção:** a tabela da Tecnospeed lista `indicadorPropriedade` como 1/2/3, mas o exemplo e o Guia Prático usam
0/1/2. Gravamos 0/1/2 (o Guia); a tradução fica na integração, depois de confirmar com o suporte.

### Produção — `productions`, `production_items` (Bloco K)

As tabelas já existiam (vazias em 08/12/2026). Ganharam emitente, código da ordem (K230 COD_DOC_OP), situação, datas de início
e fim, vínculo com a venda e a data do consumo (K235). O PlugStorage documenta só o K200 por API; **K230/K235 precisam ser
confirmados com a Tecnospeed** antes da integração. O motor de corte já calcula o consumo de perfil, vidro e acessório por
esquadria: é a fonte natural do K235.

## Próximas etapas (código, depois de a migração estar aplicada e verificada em produção)

1. Telas do cadastro fiscal: emitente (Configurações), campos fiscais em itens, produtos, clientes e fornecedores, conversões.
2. Importação do XML de entrada → `purchase_invoices` + itens, com o vínculo item a item e a entrada no estoque.
3. Emissão: montar a NF-e a partir da venda, chamar o PlugNotas pela rota do servidor (chave em segredo do ambiente), gravar a
   nota e baixar o estoque.
4. Ordem de produção a partir do pedido, com o consumo vindo do motor de corte.
5. Inventário de fechamento (gerado do estoque em 31/12) e envio ao PlugStorage; pedido do SPED.

## Perguntas para a Tecnospeed antes da etapa 5

- Como enviar K230/K235/K280 (há rota além do K200?) e o 0220.
- Onde vão IND_PERFIL e IND_ATIV.
- `indicadorPropriedade`: 0/1/2 ou 1/2/3.
- Preço por CNPJ e por volume de notas, para emissão + armazenamento + SPED.

Fontes: docs.plugnotas.com.br; atendimento.tecnospeed.com.br (artigos do SPED XML); Guia Prático da EFD ICMS/IPI 3.2.4.
