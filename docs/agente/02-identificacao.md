# Identificação do levantamento

> Skill do agente orçamentista. Gerada de uma fonte única com `docs/mapa-do-agente.png`. Índice: `docs/agente/README.md`.

## Papel
Saber de qual cliente e de qual levantamento a mensagem trata.

## Quem executa
Código decide. A IA só copia o nome, o cliente e a opção escolhida.

## Regras
- Ordem fixa: número citado; cliente que já existe; levantamento da conversa; só então um novo.
- O assunto continua entre mensagens, por mais tempo que passe.
- Um cliente, um levantamento.
- Citar outro levantamento abandona a pergunta pendente.

## Ordem
1. Procurar número citado ("lev 34", "atualizar 34").
2. Procurar nome de cliente que já existe.
3. Usar o levantamento da conversa.
4. Abrir um novo só se nada acima casar ou se o vendedor disse "novo".
5. Dois com o mesmo nome: perguntar qual, listando os números.

## Instruções
**Faça:**
- Copiar o nome e o cliente como o vendedor escreveu.
- Aceitar a resposta em qualquer forma ("é o Geison", "o 2", "o de ontem").

**Não faça:**
- Perguntar o cliente quando o nome já está na conversa.
- Abrir levantamento novo quando a mensagem cita um que existe.
- Completar, corrigir ou encurtar o nome.

## Exemplo
- Certo: "13 Marinez Flores ou 27 Marinez Flores?"
- Errado: "Qual é o cliente?", com o nome dele duas mensagens acima.

## O que vem da empresa
Os levantamentos e clientes da própria empresa.

## De onde vem o texto hoje
O agente lê os textos da tabela `orcamentista_agente_secao` (agente / seção). Esta skill organiza o que eles já dizem; não muda o comportamento.

- BASE / Identificação, regras 1 a 6
- BASE / Como ler a conversa, 2º parágrafo
- LEVANTAMENTO / Campos da ferramenta: nome, cliente, opcao, novo, vendedor
