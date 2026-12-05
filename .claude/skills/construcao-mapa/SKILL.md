---
name: construcao-mapa
description: Ponto de entrada das skills de construção do Precifica Certo. Use ANTES de qualquer mudança no sistema para descobrir em que etapa ela cai (repositórios e integrações, conta, acesso, cadastros, preço, comercial, financeiro, agenda, agente, motor do fornecedor, banco e entrega) e qual skill de etapa carregar. Também define a ficha padrão que toda skill de construção segue.
---

# Mapa da construção

O Precifica Certo é um SaaS multiempresa. Toda mudança cai em uma (ou mais) etapas abaixo. **Carregue a skill
da etapa antes de mexer**; se a mudança cruza etapas, carregue todas as que ela toca.

## O fluxo do produto (macro)

```
Conta e configuração ─► Acesso e menu ─► Cadastros ─► Formação de preço
                                                          │
                     Agente orçamentista ◄── Motor do fornecedor
                                                          ▼
                     Comercial (orçamento → pedido → venda) ─► Financeiro
                                   ▲
                     Agenda (também gera venda e caixa)

Repositórios e integrações: a base de tudo (onde mora o código, chaves, serviços externos).
Banco e entrega: atravessa todas (migração, portões, push).
```

| Etapa | Skill | Cai aqui quando a mudança mexe em… |
|---|---|---|
| Conta e configuração | `construcao-conta-e-configuracao` | onboarding, Configurações, regime, segmento, plano, Stripe |
| Acesso e menu | `construcao-acesso-e-menu` | papel, módulo, permissão, item de menu, rota nova, auth de API, RLS |
| Cadastros | `construcao-cadastros` | itens de custo, produtos, serviços, estoque, clientes, funcionários |
| Formação de preço | `construcao-formacao-de-preco` | `pricing-engine`, matriz fiscal, tributo, despesas, edge `calc-tax-engine` |
| Comercial | `construcao-comercial` | orçamento, pedido, venda, desconto, RRO/MRM, decomposição, comissão |
| Financeiro | `construcao-financeiro` | fluxo de caixa, caixa, controle financeiro, DFC, comissões a pagar |
| Agenda | `construcao-agenda` | agenda, agendamento público, lembretes do agendamento |
| Agente orçamentista | `construcao-agente-orcamentista` | conversa no WhatsApp, prompts, ferramenta da IA, levantamento |
| Motor do fornecedor | `construcao-motor-do-fornecedor` | tipologia, perfil, vidro, barras, corte, tabela de fornecedor |
| Repositórios e integrações | `construcao-repositorios-e-integracoes` | os dois repositórios, bridge, Vercel, crons, variáveis, Supabase, Stripe, WhatsApp, Anthropic, SMTP, Eduzz, conectores do Claude |
| Banco e entrega | `construcao-banco-e-entrega` | migração, portões, commit, push, PR |

Visão completa e inventário: `docs/mapa-do-sistema.md`. Mapa mental das skills: `docs/mapa-das-skills.html`.

## Princípios que valem em toda etapa

1. **Multiempresa primeiro.** Todo dado tem `tenant_id`. O tenant vem da sessão (servidor), nunca do corpo da
   requisição nem da IA.
2. **Quem calcula é o código.** Preço, imposto, desconto e quantidade saem de função pura testada; a tela e a IA só
   exibem e propõem.
3. **Falta de dado é recusa com nome** (`docs/regras/faltou-dado-recusa-nomeada.md`), nunca aproximação nem default
   (`docs/regras/ausente-vs-falso.md`).
4. **Uma fonte de verdade.** Antes de acrescentar campo ou item, procure a segunda cópia
   (`docs/regras/copia-divergente.md`). O sistema tem várias (menu desktop × mobile, motor V17 × V16, edge × motor).
5. **Banco de produção é só leitura** para o assistente. Mudança de schema entra por migração no repositório.
6. **Estado externo é consultado na fonte** (`docs/regras/estado-relatado-vs-real.md`): o repositório diverge do
   banco em algumas funções e políticas.

## A ficha padrão de uma skill de construção

Toda skill `construcao-*` tem as mesmas seções, nesta ordem. Use-a para escrever skill nova.

- **Conceito (macro):** o que a etapa é no produto e a regra de negócio central.
- **Onde mora (micro):** telas, APIs, bibliotecas, tabelas que lê e grava.
- **Como mudar:** o passo a passo das mudanças mais comuns.
- **Cópias que andam juntas:** o que precisa mudar junto para não divergir.
- **Regras que valem:** links para `.claude/rules/` e `docs/regras/`.
- **Segurança e multiempresa:** o que protege o dado de uma empresa da outra e de quem não pode.
- **Portão:** nível 1, 2 ou 3 do `.claude/CLAUDE.md`.
- **Armadilhas conhecidas:** defeitos e dívidas já levantados.
- **Não fazer.**
