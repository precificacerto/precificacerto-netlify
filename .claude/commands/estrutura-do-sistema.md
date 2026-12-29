---
description: Confere e aplica a estrutura oficial do sistema (menu, ícones, Configurações, permissões por item, setores do orquestrador) aprovada pelo dono do produto em 07/12/2026.
argument-hint: "[conferir | aplicar]  (padrão: conferir)"
---

# Estrutura do sistema — a configuração oficial

O dono do produto aprovou, em 07/12/2026, o preview do branch `claude/estoque-materiais-e-produtos` como o **formato estrutural do
sistema**. Este comando é a fonte dessa estrutura. Modo pedido: `$ARGUMENTS` (vazio = `conferir`).

- `conferir`: lê o código, compara com as tabelas abaixo e devolve só as divergências (arquivo, linha, o que está e o que devia estar).
  Não muda nada.
- `aplicar`: faz o código voltar a estas tabelas, roda os portões e empurra. Antes, confira se o branch já contém os commits de
  07/12/2026 (`git log --oneline | grep -E "Produção|ícone por item|Minha conta e Planos|Cadastros sai|permissões de acesso por item|setores do orquestrador|menu da esquerda oculto"`):
  se contém, traga-os (merge ou cherry-pick) em vez de reescrever.

Mudar a estrutura só com a palavra do dono do produto, e no MESMO commit em que este arquivo muda.

## 1. Menu lateral (desktop e celular iguais)

Comportamento no computador (acima de 768 px): o menu fica **oculto** e a página usa a largura inteira. Abre ao encostar o mouse na
borda esquerda (atraso de 120 ms) e fecha ao sair dele (250 ms); o botão ☰ no canto superior esquerdo abre e segura até clicar fora,
Esc ou o botão de novo. No celular e no tablet, nada muda. Fonte: `src/components/layout/layout.component.tsx` e o bloco
"MENU OCULTO NO COMPUTADOR" de `src/styles/globals.scss`.

Seções em ordem alfabética, sem a seção Cadastros. Só a Conectividade I.A. leva "I.A." no nome.

| Seção | Itens, nesta ordem | Ícone (`@ant-design/icons`) |
|---|---|---|
| (topo, sem título) | Home | Home |
| Clientes | Clientes | Team |
| Comercial | Levantamentos · Precificação · Orçamentos · Vendas · Relatório de Vendas · Comissões | Profile · Calculator · FileText · Dollar · LineChart · Percentage |
| Compras | Pedidos · Compras | ShoppingCart · Shopping |
| Financeiro | Fluxo de Caixa · Caixa · Controle Financeiro · Análise Financeira · Comissão de Vendedor · RT Comissões | Fund · Wallet · AccountBook · Stock · Solution · Audit |
| Fiscal | Notas fiscais · Créditos · SPED · Configuração fiscal | Container · Reconciliation · FileZip · Control |
| Operacional | Conectividade I.A. · Funcionários | Robot · Idcard |
| Produção (chave `estoque`) | Componentes · Produtos · Serviços · Movimentações · Relatórios | Database · Appstore · Tool · Swap · AreaChart |

- Serviços só aparece em Prestação de Serviços (segmentação).
- O item "SPED" (antes "SPED e arquivos") foi renomeado pelo dono do produto em 29/12/2026; a tela tem abas por bloco (Resumo do mês, Blocos 0, C, E, H, K, 1 e Configuração).
- Ocultos (rota e permissão mantidas): Recorrência, Custos Itens (é aba de Produtos), Produção (tela antiga), Agenda, Relatório Agenda,
  Conectividade antiga, Agentes I.A., Usuários.
- Um ícone por item, sem repetição; o celular usa o mesmo do desktop. Fonte única: `src/constants/icones-do-menu.tsx`.
- Rodapé: Configurações (admin), Suporte, Sair. Minha conta e Planos **não** ficam no menu. O super admin, que não tem Configurações,
  mantém o perfil dele no rodapé.
- Textos ao vendedor apontam para "seção Precificação" (não "Orçamentos I.A.").

Fontes: `src/components/layout/nav.component.tsx`, `src/components/layout/mobile-more-drawer.component.tsx`,
`src/constants/page-titles.ts`, `src/constants/module-labels.ts`, `src/constants/secoes-escondidas-do-super-admin.ts`.

## 2. Configurações

Abas: Empresa · Fiscal / Tributário · Equipe · Configurações de Cálculo · **Minha conta** (`?tab=conta`) · **Planos**
(`?tab=planos`). As rotas `/minha-conta` e `/planos` continuam existindo: o Stripe volta para `/planos` e a conta com plano bloqueado
é levada para lá (`_app.tsx`). O botão de upgrade em Funcionários abre `/configuracoes?tab=planos`.

## 3. Permissões de Acesso (Funcionários)

- Mostram o menu à vista: cada seção da tabela 1 com os seus itens, mais "Custos Itens (aba de Produtos)" em Produção.
- Cada item: Não ver · Visualizar · Editar. O rótulo da seção tem as mesmas três e aplica a todos os itens dela, que continuam
  ajustáveis; sem marca quando os itens diferem.
- A opção de administrador continua como está.
- Chaves: item único do módulo usa a chave do módulo; item que divide o módulo ganha `menu:<chave do item>` (13 hoje: Fluxo de Caixa,
  Controle Financeiro, Compras, Componentes, Movimentações, os 4 do Fiscal, Levantamentos, Precificação, Relatórios, Conectividade I.A.).
- Ler: item sem linha herda o módulo. Gravar: o módulo dividido vem dos itens (vê se algum vê, edita se algum edita).
- Menu: sem o módulo, nenhum item dele aparece; com o módulo, o item de chave própria vale pela linha dele.
- Módulos fora do menu (Agenda, Relatório Agenda, Recorrência, Conectividade antiga) não aparecem, mas a linha gravada é preservada.
- A rota `api/admin/users/[id]/permissions` apaga só linhas de módulo, nunca as `menu:`.

Fontes: `src/constants/permissoes-do-menu.ts`, `src/lib/permissao-por-secao.ts`, `src/hooks/use-permissions.hook.ts`
(`canViewMenuItem`), `src/pages/funcionarios/index.tsx`.

## 4. Conectividade I.A.

Abas: Conexão do orquestrador · Agentes e setores. **Sem Dicionário**: ele deixou de existir (dono do produto, 07/12/2026). O agente não lê nem grava mais; o contexto dos vidros e dos croquis mora no prompt do agente e no motor. A tabela `orcamentista_dicionario` some na etapa 2 (migração com `-- AUTORIZADO-PO`).

### Conexão do orquestrador

Setores, em ordem alfabética e **todos habilitados** ao abrir: Comercial · Compras · Financeiro · Fiscal · Produção. Comercial é o
orçamentista (autorização real); os demais são demonstração até os agentes de cada um serem construídos. Fontes:
`SETORES_DOS_AGENTES` em `src/page-parts/fluxo-da-venda/demonstracao.component.tsx`,
`src/page-parts/conectividade/atribuicoes-por-setor.component.tsx`, `src/page-parts/conectividade/setores-dos-agentes-da-empresa.component.tsx`.

## 5. Portões

As suítes que afirmam esta estrutura, e que precisam ficar verdes:

```
npx jest src/utils/__tests__/atendimentos-ia-secao-do-orcamentista-tela.test.tsx \
  src/utils/__tests__/menu-oculto-no-computador.test.tsx \
  src/utils/__tests__/agendamentos-e-secao-propria.test.tsx \
  src/utils/__tests__/clientes-vira-secao-propria.test.ts \
  src/utils/__tests__/menu-toda-secao-recolhe.test.ts \
  src/utils/__tests__/uma-fonte-de-rotulos-de-modulo.test.ts \
  src/utils/__tests__/atribuicoes-por-setor.test.tsx \
  src/utils/__tests__/setores-dos-agentes-da-empresa.test.tsx \
  src/lib/__tests__/permissoes-do-menu.test.ts \
  src/lib/__tests__/permissao-por-secao.test.ts
```

Nível de `aplicar` (CLAUDE.md): menu, ícones, Configurações e setores são nível 2; qualquer mudança em `permissoes-do-menu.ts`, na
gravação de Funcionários ou na rota de permissões é **nível 3** (grava permissão de conta): `test:ci`, `check-tsc`,
`check-pricing-engine`, `check-edge-imports`, `build`, lint comparado com `origin/main` por arquivo + regra.

## 6. Relato

Curto, em português: o modo, o que divergia (ou "nenhuma divergência"), o que mudou, os portões com número, o commit empurrado e o
link do preview. PR e merge são do dono do produto.
