---
name: construcao-acesso-e-menu
description: Etapa "Acesso e menu" do Precifica Certo. Use ao criar, mover, renomear ou esconder tela ou item de menu (desktop ou mobile), criar módulo, mudar papel ou permissão por módulo, criar rota de API, ou mexer em política RLS, guarda de rota ou super admin.
---

# Acesso e menu

## Resumo: papel, regras, ordem e instruções

> Mesmo conteúdo do ramo desta etapa em `docs/mapa-das-skills.png`.

- **Papel da skill:** Garantir que cada pessoa veja e faça só o que pode.
- **Regras:**
  - Esconder no menu não é proteger.
  - Toda rota do servidor exige login.
  - O banco separa uma empresa da outra.
- **Ordem de construção:**
  1. Página com checagem de permissão.
  2. Rota e módulo cadastrados.
  3. Menu do computador e do celular juntos.
  4. Módulo na tela de permissões.
  5. Checagem no servidor e no banco.
- **Instruções:**
  - Não criar mais uma lista de menu.
  - Conferir o banco real antes de confiar.

## Conceito (macro)

Três papéis (`super_admin`, `admin`, `user`) e permissões por módulo (ver/editar) e por item. O acesso precisa ser
garantido em **cinco camadas**; a tela esconder não basta. O super admin administra o SaaS e fica confinado a
`/super-admin/*` e `/minha-conta`.

## Onde mora (micro)

| Camada | Arquivo | Faz |
|---|---|---|
| 1. Guarda de rota | `src/pages/_app.tsx` (`AuthGuard`) | sessão, tenant bloqueado, plano, onboarding, confina super admin. **Não checa módulo** |
| 2. Página | `src/hooks/use-permissions.hook.ts` (`canView`, `canEdit`, `canUseItem`) | checado página a página |
| 3. Menu | desktop `src/components/layout/nav.component.tsx`; mobile `mobile-more-drawer.component.tsx` e `mobile-bottom-nav.component.tsx` | esconde itens |
| 4. API | `src/lib/get-caller-tenant.ts`, `src/lib/permissao-do-modulo.ts`; super admin `requireSuperAdmin` | papel, tenant, módulo |
| 5. Banco | políticas RLS em `supabase/migrations` (`is_super_admin()`, `is_tenant_admin()`) | tenant e visibilidade |

Outros: `src/constants/routes.ts`, `src/constants/rotas-publicas.ts`,
`src/constants/secoes-escondidas-do-super-admin.ts`, `src/utils/segment-visibility.ts`,
`src/shared/enums/permissions.ts`, `src/contexts/auth.context.tsx` (monta `permissions`, `modulePermissions`,
`itemAccess`). Tabelas: `users`, `user_module_permissions`, `user_item_access`. Doc (desatualizado):
`docs/logica-permissoes-users.md`.

## Como mudar

**Tela nova com item de menu** (checklist; todas as linhas):
1. Página em `src/pages/...` com `canView(modulo)` no topo.
2. Rota em `src/constants/routes.ts`.
3. Módulo em `ModuleKey` (`use-permissions.hook.ts`) e em `ALL_MODULES` (`auth.context.tsx`).
4. Item no menu desktop **e** na gaveta mobile (e na barra inferior, se for o caso), com o mesmo módulo e filtros.
5. Rótulo do módulo na tela de permissões (`src/pages/funcionarios/[id]/permissoes.tsx`).
6. API da tela com `getCallerContext` + checagem do módulo.
7. Se a tabela é nova: RLS por tenant (skill `construcao-banco-e-entrega`).
8. Rota pública? Só via `rotas-publicas.ts` e com token.

**Rota de API nova:** escolha o helper pelo público: tenant (`getCallerContext`), admin do tenant
(`requireTenantAdmin`), super admin (`requireSuperAdmin`), agente (`chamadorDoOrcamentista`), cron
(`checkCronAuth`), webhook (assinatura/segredo). **Nunca** rota sem um deles.

## Cópias que andam juntas

- Menu desktop × gaveta mobile × barra inferior: três listas à mão. Hoje divergem (Caixa usa `cashier` num e
  `cash_flow` no outro; muda de seção; barra inferior sem permissão).
- `ModuleKey` × `ALL_MODULES` × tela de permissões.
- Permissões gravadas em três lugares: `funcionarios/[id]/permissoes.tsx` (direto do cliente),
  `api/admin/users/[id]/permissions`, `api/employees/save.ts`.

## Regras que valem

`docs/regras/copia-divergente.md`, `docs/regras/estado-relatado-vs-real.md`, `.claude/rules/migracao.md`,
`.claude/rules/razao-longe-da-restricao.md`.

## Segurança e multiempresa

- Permissão por módulo **não** existe no RLS: a API precisa checar.
- `canView`/`canEdit` devolvem `true` para qualquer admin; admin convidado não é restringido.
- Política permissiva (`FOR ALL` só por tenant) anula a restritiva: ao criar política restritiva, remova a
  permissiva da mesma tabela (aconteceu em `orders`; `customers_tenant_isolation` ainda está assim).
- Funções e tabelas de permissão (`get_my_tenant_id`, `get_my_employee_id`, `user_module_permissions`,
  `user_item_access`) **não estão em migração do repositório**: confira no banco real antes de depender delas.

## Portão

Rótulo/ordem do menu: nível 1. Item de menu, guarda de página: nível 2. RLS, auth de API, papel: **nível 3**.

## Armadilhas conhecidas

- `stripe/confirm-checkout-session`, `orcamentos/preview-pdf`, `auth/session` com proteção fraca.
- Páginas sem `canView`: `index`, `clientes/[id]`, `produtos/[id]` e `criar`, `servicos/[id]` e `criar`,
  `conectividade`, `dre/[year]`, `smart-price`.
- `PERMISSIONS.REPRESENTATIVE` nunca é atribuído: `hideForRepresentative` é código morto.
- `admin/mrm-divergences` exige super admin, mas o `AuthGuard` o tira de lá: ninguém abre.

## Não fazer

- Não confie em esconder o menu como controle de acesso.
- Não crie a quarta lista de menu; se for refatorar, unifique numa fonte que desktop e mobile leiam.
