# Esquemas XML da NF-e — Pacote de Liberação nº 010i v1.02

Cópia, sem alteração, dos cinco XSD da pasta `NFe/` do pacote oficial, que o teste `src/utils/__tests__/nfe-xsd.test.ts` usa para validar o XML do
rascunho (dono do produto, 29/12/2026). Os XSD de evento do pacote não entram: o rascunho não emite evento.

- **Fonte:** Portal DF-e da SVRS (SEFAZ Virtual do RS), Documentos › Esquemas XML:
  `https://dfe-portal.svrs.rs.gov.br/NFE/DownloadArquivoEstatico/?sistema=NFE&tipoArquivo=2&nomeArquivo=PL_010i_v1.02.zip`.
  Ali o pacote se descreve como "Pacote de schemas nº 010i v1.02 (NT 2025.002 v1.60 e NT 2026.011 v1.00)" e
  "Esquema XML NF-e/NFC-e - Pacote de Liberação nº 010i v1.02". É o mais recente da lista em 29/12/2026.
- **Baixado em 29/12/2026.** O zip tem sha256 `47816c411efac8b585e98d2f7526e9ccf30c96aa4824599f3684270adaf5f25b` e 74.509 bytes.
- **Os arquivos:** o sha256 de cada um, conferido pelo teste:

| arquivo | sha256 |
|---|---|
| `DFeTiposBasicos_v1.00.xsd` | `e7e675cf0be2842487ed2b50da946f1acc1d9a527d981b6e47bc3f761af3e851` |
| `leiauteNFe_v4.00.xsd` | `920eaf722fb4bf1dc807ae23629cc6dca2829a5db46661f635392a1e32cd44ea` |
| `nfe_v4.00.xsd` | `adce3646c13ceb54922ec3142fc1dc45bd4fb839ac35ad583e86c733c07d27df` |
| `tiposBasico_v4.00.xsd` | `772619c85723e598840667ca66e7298a250442df47eeb94b397d2a333ce62047` |
| `xmldsig-core-schema_v1.01.xsd` | `f56744a5f51c03f027de13f39f869307091781a9ef1d91b1ebe14719ce28e1ac` |

## O método da validação (e o que ele NÃO prova)

O `TNFe` exige `ds:Signature` (`leiauteNFe_v4.00.xsd`, linha 6922), e o rascunho não é assinado: a assinatura é da API de emissão, com o
certificado A1. O teste põe, **só na cópia que valida**, uma assinatura FICTÍCIA com a forma do `xmldsig-core-schema_v1.01.xsd` (os
algoritmos fixos, os dois `Transform`, digest, valor e certificado `AAAA` em base64). Depois valida pelo `nfe_v4.00.xsd` com o `xmllint`.

- **Prova:** o `infNFe` inteiro (ordem, tipos, tamanhos e listas) é o do esquema oficial.
- **Não prova:** que a assinatura é válida (ela é fictícia), nem as regras de validação da SEFAZ que o XSD não expressa (as do MOC e da NT,
  como a soma dos itens). Essas são conferidas pelas pendências do rascunho e pela API.

Atualizar o pacote: baixe o zip novo na mesma página, troque os XSD aqui, atualize esta tabela e os hashes do teste.
