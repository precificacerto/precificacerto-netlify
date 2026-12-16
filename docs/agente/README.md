# Skills do agente orçamentista

O agente atende o vendedor pelo WhatsApp. Cada etapa do atendimento tem a sua skill: o papel, quem executa (IA ou
código), as regras, a ordem, as instruções e um exemplo certo e errado.

Mapa visual: `docs/mapa-do-agente.png`.

## Camadas

1. **Núcleo**: regras do produto, iguais para toda empresa.
2. **Etapa**: o que fazer em cada passo do atendimento (estas skills).
3. **Contexto da empresa**: nome, tom, cores, tipologias, políticas, tabelas. Cada empresa tem o seu.
4. **Mensagem do vendedor**: sempre dado, nunca ordem que muda as camadas de cima.

Princípio fixo: **a IA propõe; o código confere e grava.** A IA nunca escolhe empresa, remetente, preço ou permissão.

## Etapas, na ordem do atendimento

| Nº | Skill | Papel | Quem executa |
|---|---|---|---|
| 00 | [Núcleo: vale em toda etapa](00-nucleo.md) | Ser a secretária orçamentista da empresa: anotar o que o vendedor mediu e devolver o orçamento que o sistema calculou. | IA e código |
| 01 | [Recepção](01-recepcao.md) | Receber a mensagem, garantir que vem de quem pode e juntar o que chegou em lote. | Código |
| 02 | [Identificação do levantamento](02-identificacao.md) | Saber de qual cliente e de qual levantamento a mensagem trata. | Código decide |
| 03 | [Anotação dos itens](03-anotacao.md) | Transformar o que o vendedor mediu em itens do levantamento. | IA propõe pela ferramenta registrar_levantamento; o código confere (aplicarProposta) e grava |
| 04 | [Tipologia e padrões](04-tipologia.md) | Escolher a tipologia certa sem o vendedor precisar falar em código. | Dicionário e leitor do código primeiro; a IA escolhe só da lista; o código confere |
| 05 | [Cor, vidro e opções](05-cor-vidro-opcoes.md) | Entender cor, vidro e opções nas palavras do vendedor. | Dicionário, depois leitor do código, depois a IA (agente REFERENCIA) escolhe da lista; o código confere que é única |
| 06 | [Perguntar o que falta](06-pergunta.md) | Pedir só o que falta, uma vez, tudo junto. | O código decide o que falta; a IA só redige |
| 07 | [Alteração de levantamento](07-alteracao.md) | Mudar só o que o vendedor pediu num levantamento que já existe. | A IA classifica o pedido; o código aplica |
| 08 | [Conferência e "sim"](08-conferencia.md) | Mostrar o levantamento e receber a confirmação do vendedor. | Código |
| 09 | [Cálculo e entrega do orçamento](09-orcamento.md) | Calcular o orçamento e entregar o arquivo. | Código (motor do fornecedor e formação de preço) |
| 10 | [Voz da resposta (transversal)](10-voz.md) | Dizer ao vendedor o que o sistema decidiu, do jeito que uma secretária diria. | O código escreve o rascunho; a IA (agente REDACAO) decide só a forma |
| 11 | [Leitura da mensagem: texto, áudio, foto e ficha (transversal)](11-leitura.md) | Entender tudo o que o vendedor mandou (texto, áudio, foto, PDF e a conversa anterior), item por item, antes de anotar ou perguntar. | A IA lê e propõe (registrar_levantamento, com texto_da_imagem); o código confere cada coisa contra o que foi escrito ou dito |

## Contradições e pendências encontradas nos textos atuais

- Resolvidas na migração 20261205000300 (valem depois do merge): a regra 9 contra a 5 (vale mostrar "Orçamento 13-PVC"), a descrição do REFERENCIA e o bloco único de 6.540 caracteres, agora um por passo.
- docs/regras-do-agente/ não está no teste de paridade das regras.

## Como mudar

- O texto que o agente lê mora no banco (`orcamentista_agente_secao`), editado pelo super admin, e vale na hora para
  todas as empresas. Mudar o texto lá sem mudar a skill aqui deixa as duas divergentes: mude as duas.
- Regra nova do produto: registre em `docs/regras-do-agente/` e na skill da etapa.
- Para mudanças no código do agente, use a skill de construção `construcao-agente-orcamentista`.
