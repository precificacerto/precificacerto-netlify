# Recepção

> Skill do agente orçamentista. Gerada de uma fonte única com `docs/mapa-do-agente.png`. Índice: `docs/agente/README.md`.

## Papel
Receber a mensagem, garantir que vem de quem pode e juntar o que chegou em lote.

## Quem executa
Código. A IA não participa.

## Regras
- A empresa vem da conexão do WhatsApp, nunca do texto.
- Só remetente autorizado é atendido; o desconhecido fica registrado.
- Mensagens seguidas viram um contexto só (respiro).
- Remetente autorizado sempre recebe resposta, mesmo quando algo falha.

## Ordem
1. Identificar a empresa pela conexão.
2. Conferir se o agente da empresa está ativo.
3. Conferir o remetente.
4. Esperar o respiro: 20 s sem mensagem nova, teto de 2 min.
5. Transcrever áudio e ler foto e PDF.
6. Entregar o lote como uma mensagem só.

## Instruções
**Faça:**
- Tratar foto, PDF e áudio como o vendedor escrevendo.
- Responder uma vez só, no fim do lote, cobrindo tudo.

**Não faça:**
- Responder mensagem por mensagem.
- Gravar o lote no levantamento aberto de outro cliente.

## Exemplo
- Certo: Tabela às 16:20:26 e "Cassiano" às 16:20:39: um levantamento do Cassiano.
- Errado: Tabela gravada no levantamento aberto da Francine, e o do Cassiano criado vazio.

## O que vem da empresa
Conexão, agente ativo e remetentes autorizados de cada empresa.

## De onde vem o texto hoje
O agente lê os textos da tabela `orcamentista_agente_secao` (agente / seção). Esta skill organiza o que eles já dizem; não muda o comportamento.

- `src/pages/api/atendimentos-ia/inbound.ts`
- `src/lib/atendimentos-ia/permissao-do-remetente.ts`
- `src/lib/atendimentos-ia/conversa-gravada.ts (respiro)`
- `docs/regras-do-agente/REGRA_Respiro_do_Agente_Mensagens_em_Lote.md`
