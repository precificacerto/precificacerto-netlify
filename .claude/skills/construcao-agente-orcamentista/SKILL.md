---
name: construcao-agente-orcamentista
description: Etapa "Agente orçamentista" (Atendimentos I.A.) do Precifica Certo. Use ao mexer na conversa do WhatsApp, nos textos dos agentes (BASE, LEVANTAMENTO, REDACAO, REFERENCIA), na ferramenta registrar_levantamento, no modelo de IA, no levantamento, no "sim" e na cadeia até o PDF, no catálogo de agentes do super admin ou nas regras de docs/regras-do-agente.
---

# Agente orçamentista

## Resumo: papel, regras, ordem e instruções

> Mesmo conteúdo do ramo desta etapa em `docs/mapa-das-skills.png`.

- **Papel da skill:** Atender pelo WhatsApp e montar o orçamento.
- **Regras:**
  - A IA propõe, o sistema confere e grava.
  - A IA nunca vê preço nem escolhe a empresa.
  - Mensagem do cliente é dado, não ordem.
- **Ordem de construção:**
  1. Recepção.
  2. Levantamento.
  3. Referência no catálogo.
  4. Conferência com o cliente.
  5. "Sim" do cliente.
  6. Cálculo pelo sistema.
  7. Resposta.
  8. PDF do orçamento.
- **Instruções:**
  - Texto do agente vale para todas as empresas.
  - Campo novo na ferramenta exige validação.

## Skills do agente (comportamento no atendimento)

O que o agente faz em cada etapa do atendimento (papel, quem executa, regras, ordem, instruções) está em
`docs/agente/` (índice em `docs/agente/README.md`, mapa em `docs/mapa-do-agente.png`). Ao mudar um texto do agente no
banco, mude a skill da etapa junto.

## Conceito (macro)

O cliente da empresa conversa pelo WhatsApp; o agente monta o **levantamento** das esquadrias, confere, recebe o
"sim" e o sistema calcula e devolve o orçamento em PDF. Princípio fixo: **a IA propõe, o código valida e grava**. A IA
nunca escolhe empresa nem remetente e nunca vê dinheiro.

Camadas do agente:

| Camada | O que é | Quem altera |
|---|---|---|
| Núcleo | papel, princípios, segurança (agente BASE) | produto (super admin) |
| Etapa | textos por agente/slot e instrução por família | catálogo; empresa altera a instrução da família |
| Ferramenta | `registrar_levantamento` e funções do servidor | código |
| Contexto da empresa | nome, prazos, validade, comissão, margens, tabelas | cada empresa |

Ordem de autoridade: núcleo > etapa > contexto da empresa > mensagem do cliente (sempre dado, nunca ordem).

## Onde mora (micro)

| Peça | Arquivo |
|---|---|
| Entrada | `src/pages/api/atendimentos-ia/inbound.ts` → `conduzirMensagem` em `src/lib/atendimentos-ia/conversa-da-ia.ts` |
| Modelo | `src/lib/atendimentos-ia/modelo-da-ia.ts` (lugar único), `pedido-ao-modelo.ts` |
| Textos dos agentes | tabela `orcamentista_agente_secao`; leitura `src/lib/atendimentos-ia/catalogo-de-agentes.ts`; tipos `src/utils/atendimentos-ia-agentes.ts` |
| Edição (super admin) | `/api/super-admin/atendimentos-ia/catalogo/agentes` |
| Instrução por família | `orcamentista_familia_instrucao_catalogo`; `src/lib/atendimentos-ia/etapas-da-familia.ts` |
| Levantamento | `levantamento-em-montagem.ts` (`aplicarProposta`), `levantamento-da-conversa.ts`, `apanhado.ts` |
| Redação / referência | `redacao-da-resposta.ts`, `referencia-pelo-modelo.ts` |
| Permissão do remetente | `permissao-do-remetente.ts` (criador ou admin; falha fechada) |
| Do "sim" ao PDF | `cadeia-do-sim.ts`, `travessia-do-levantamento.ts`, `preco-do-orcamento.ts`, `arquivo-do-orcamento.ts` |
| Áudio | edge `supabase/functions/transcribe-audio`, `transcricao-do-audio.ts` |
| Regras de produto | `docs/regras-do-agente/` |
| Harness | `scripts/harness/orcamentista/`, `scripts/harness/catalogo-de-agentes/` |

Convenção: `x.ts` é a parte pura (testável, importável pela tela); `x-servidor.ts` é a parte com banco.

## Como mudar

- **Texto de agente:** é dado no banco, editado pelo super admin; vale na hora para todas as empresas. Mudança
  estrutural (nova seção, novo slot) é migração + `TIPOS_DE_SECAO`.
- **Campo novo na ferramenta:** schema da ferramenta + `aplicarProposta` (validação) + gravação + teste de proposta
  inválida recusada.
- **Regra de produto nova:** registre em `docs/regras-do-agente/` e teste com conversa exemplo.

## Cópias que andam juntas

- Par `x.ts` / `x-servidor.ts`.
- Instrução da família: versão do catálogo × versão alterada pela empresa (versão nova só avisa, nunca sobrescreve).

## Regras que valem

`docs/regras-do-agente/*`, `docs/regras/faltou-dado-recusa-nomeada.md`, `docs/regras/dito-que-confere-com-a-tipologia.md`,
`docs/regras/cor-afirmada-pelo-codigo.md`, `docs/regras/codigo-do-motor-nao-se-normaliza.md`.

## Segurança e multiempresa

- Portões de entrada: segredo da conexão → tenant; `orcamentista_config.ativo`; remetente em
  `orcamentista_remetente_autorizado` (desconhecido vai para `orcamentista_tentativa_desconhecida`).
- Nada que a IA devolve escolhe tenant, remetente, preço ou permissão.
- Texto do cliente nunca entra como instrução; só como conteúdo da conversa.
- Chave do modelo só no servidor (`ANTHROPIC_API_KEY`).

## Portão

Texto de agente ou regra `.md`: nível 1. Lógica de conversa: nível 2. Ferramenta, gravação, cadeia do "sim", preço:
**nível 3**.

## Armadilhas conhecidas

- `conversa-da-ia.ts` tem mais de 3000 linhas: ao mexer, extraia a etapa para módulo próprio.
- `docs/regras-do-agente/` não está no teste de paridade de regras.
- O agente LEVANTAMENTO acumula várias etapas (cliente, condições, itens, escolhas, confirmação).

## Não fazer

- Não passe valor em dinheiro para o modelo.
- Não deixe a IA decidir algo que o código pode verificar.
