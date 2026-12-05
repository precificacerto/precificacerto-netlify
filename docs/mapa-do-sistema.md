# Mapa do sistema — Precifica Certo

Levantamento de 05/12/2026, feito só por leitura nos repositórios `precificacerto-netlify` (main em `38d2c18`) e
`precificacerto-ai-bridge`. É a base para criar as skills da organização e para a arrumação. Onde diz
"conferido", o trecho foi aberto e lido; o resto vem do inventário e deve ser conferido antes de virar premissa
(`docs/regras/estado-relatado-vs-real.md`).

---

## 1. Visão de cima

| Peça | Onde | O que é |
|---|---|---|
| App web | `src/pages` (Next.js, Pages Router) | Telas da conta e do super admin |
| APIs | `src/pages/api` | ~150 rotas, auth por helper (`get-caller-tenant.ts`, `permissao-do-modulo.ts`) |
| Motor de preço | `src/utils/pricing-engine.ts` + `matriz-fiscal.ts` | Construção do preço "por dentro", fonte única, sem I/O |
| Motor RRO / MRM | `src/utils/mrm-engine-v17*` (telas) e `margin-reapuration.ts` (V16, gravação) | Reapuração de margem e resultado residual |
| Desconto | `calculate-discount.ts`, `distribute-discount.ts`, `limite-de-desconto.ts` | Limite, autorização, rateio |
| Motor do fornecedor | `src/lib/atendimentos-ia/avaliador-de-formulas.ts` e vizinhos | Esquadrias: tipologia, perfis, vidro, barras, corte |
| Agente do produto | `src/lib/atendimentos-ia/conversa-da-ia.ts` | Orçamentista no WhatsApp (4 agentes, modelo Claude) |
| Edge functions | `supabase/functions/calc-tax-engine`, `transcribe-audio` | Espelho do motor (Deno) e transcrição de áudio |
| Banco | `supabase/migrations` (346) | RLS por tenant; migração aplicada por `.github/workflows/migrar.yml` |
| Bridge | repo `precificacerto-ai-bridge` | Fila chat → executor (GitHub Actions) → respostas no Drive |
| Regras do dev | `.claude/CLAUDE.md`, `.claude/rules/`, `docs/regras/` | Portões graduados, classes de defeito |

---

## 2. Seções, menus e rotas

**Menu desktop:** `src/components/layout/nav.component.tsx` (itens 114–193, seções 228–257, filtro 212–226, rodapé 408–498).
**Menu mobile:** `mobile-bottom-nav.component.tsx` (barra) + `mobile-more-drawer.component.tsx` (gaveta "Mais", itens 89–157). É uma **segunda lista copiada à mão**.

| Seção | Item → rota | Módulo | Filtro |
|---|---|---|---|
| (geral) | Home → `/` | `home` | — |
| Cadastros | Custos Itens → `/itens` | `items` | |
| | Produtos → `/produtos` | `products` | |
| | Serviços → `/servicos` | `services` | só `calc_type = SERVICO` |
| | Estoque → `/estoque` | `stock` | |
| | Produção → `/producao` | — | `hidden` |
| | Funcionários → `/funcionarios` | `employees` | adminOnly |
| Clientes | Clientes → `/clientes` | `customers` | |
| Agentes I.A. | Levantamentos, Orçamentos e Relatórios I.A. → `/atendimentos-ia/*` | `orcamentista` | seção ligada; some p/ super admin |
| | Contas ligadas, Catálogo, Valores aproximados | — | superAdminOnly |
| Comercial | Orçamentos, Pedidos, Vendas | vários | |
| | Recorrência → `/recorrencia` | `recurrence` | `hidden` (oculta em 05/12/2026) |
| | Relatório de Vendas / de Comissões → `/relatorio-vendas[?tab=COMMISSIONS]` | `sales_report` / `commissions_report` | |
| Financeiro | Fluxo de Caixa, Caixa | `cash_flow`, `cashier` | hideForRepresentative (morto) |
| | Controle Financeiro (`cash_flow`), Análise Financeira (`/dfc`), Comissão de Vendedor, RT Comissões | | |
| Agendamentos | Agenda, Relatório Agenda → `/relatorios` | `agenda`, `reports` | |
| Operacional | Conectividade, Conectividade I.A., Usuários → `/admin/usuarios` | `connectivity`, `orcamentista`, — | Usuários: adminOnly |
| Super Admin | Painel, Notificações, Tenants, Usuários, Pagamentos, Convites, Cadastros, Planos Expirando | — | superAdminOnly |
| Rodapé | Minha Conta, Configurações, Planos (admin), Suporte, Sair | | |

**Fora do menu / mortas:** `smart-price`, `introducao`, `onboarding-expenses`, `dre/[year]`, `producao`,
`admin/mrm-divergences` (exige super admin, mas o `AuthGuard` tira o super admin dessa rota: ninguém abre),
constantes `ROUTES.CATEGORIES` e `CASHIER_SUMMARY`.

**Desktop × mobile divergem:** Caixa usa `cashier` num e `cash_flow` no outro; muda de seção; a barra inferior
(Orçamentos, Vendas, Agenda) aparece **sem checar permissão**; Home sem módulo no mobile.

**Nomes confusos:** "Relatórios" é da Agenda; três entradas de comissão em duas seções; Fluxo de Caixa e Controle
Financeiro com o mesmo módulo; "Usuários" e "Funcionários → Permissões" fazem a mesma coisa em duas telas.

---

## 3. Papéis e permissões

**Papéis reais** (`users.role`): `super_admin`, `admin`, `user` (+ coluna `is_super_admin`). "Dono" é o admin dono do
tenant; "vendedor"/"gerente" não são papéis (`employees.position` é só cargo). `PERMISSIONS.REPRESENTATIVE` nunca é
atribuído.

**Camadas de controle — e o que cada uma de fato cobre:**

| Camada | Onde | Cobre | Não cobre |
|---|---|---|---|
| `AuthGuard` | `src/pages/_app.tsx:65` | sessão, tenant bloqueado, plano TRIAL/ACTIVE, onboarding, confina super admin | módulo |
| `canView`/`canEdit` | `hooks/use-permissions.hook.ts` | 23 módulos, checado página a página | **admin passa sempre** (conferido, linhas 68–80); páginas sem guarda: `index`, `clientes/[id]`, `produtos/[id]`/`criar`, `servicos/[id]`/`criar`, `conectividade`, `dre`, `smart-price` |
| Menu | nav desktop + mobile | esconde itens | barra inferior do mobile ignora tudo |
| API | `getCallerContext`, `requireTenantAdmin`, `requireSuperAdmin`, `chamadorDoOrcamentista` | tenant, papel, parte dos módulos | ver lista de risco abaixo |
| RLS | migrações | tenant; orders/sales/budgets: admin OR criador OR responsável | **módulos**; `customers_tenant_isolation` permissiva anula a restritiva |

**Planos** (`constants/plans.ts`): individual / intermediario / pro / advanced, por faixa de faturamento; só limitam
número de usuários (`api/employees/send-invite.ts:41`). Nenhuma funcionalidade é bloqueada por plano.

**Flags:** `config/feature-flags.ts` (constantes no código: `mrm.legacy_modes_visible = true`,
`shadow_mode_enabled = false`); `orcamentista_config` (liga a seção I.A. por conta, no banco); `calc_type` (segmento).

**Riscos a tratar primeiro**
1. `api/whatsapp/send-recurrence.ts` **sem autenticação** e com `supabaseAdmin` (conferido): qualquer POST dispara a fila.
2. `stripe/confirm-checkout-session` aceita só `sessionId`; `orcamentos/preview-pdf` e `auth/session` sem checagem.
3. Admin convidado nunca é restringido por módulo (comentário em `auth.context.tsx:300` diz o contrário).
4. Barra inferior do mobile sem permissão.
5. `customers`: política permissiva anula a restritiva.
6. Deriva de schema: `get_my_employee_id`, `get_my_tenant_id`, `user_module_permissions`, `user_item_access` não estão
   em nenhuma migração do repo — conferir no banco real.

`docs/logica-permissoes-users.md` está desatualizado em 6 pontos (visibilidade de orçamentos, guarda de rota, admin
convidado, clientes, super admin, planos/segmento/I.A.).

---

## 4. Configuração da conta

| Tela | Grava em |
|---|---|
| `configuracoes` → Empresa | `tenants` (razão social, CNPJ, **Segmento em texto livre**) |
| → Fiscal/Tributário | `tenant_settings` (regime, anexo do Simples, presunções LP, RET, IBS/CBS, ISS) |
| → Equipe | `tenant_settings` (produtivos/administrativos, carga horária) |
| → Dicionário | `/api/atendimentos-ia/dicionario` (aparece mesmo sem a seção I.A.) |
| → Configurações de Cálculo | `calc_type`, `workload_unit` → `tenant_settings`, `tenant_expense_config` |
| `onboarding` | `users`, `tenants`, `tenant_settings` |
| `funcionarios/[id]/permissoes` | `user_module_permissions`, `user_item_access` **direto do cliente** |
| `admin/usuarios` | mesma coisa via `/api/admin/users/[id]/permissions` |

"Segmento" tem dois sentidos (`tenants.segment` livre × `calc_type`); apagar o primeiro manda o admin de volta ao
onboarding (`auth.context.tsx:282`).

---

## 5. Motores

**Preço:** `calculatePricing` (`pricing-engine.ts`), matriz em `matriz-fiscal.ts` (só colocação, sem alíquota).
Espelhado em `supabase/functions/calc-tax-engine/` por `scripts/sync-pricing-engine.js`; os portões
`check-pricing-engine` (espelho byte a byte) e `check-edge-imports` (imports resolvem) rodam no CI. Oráculo congelado
em `src/utils/__oraculos__/`.

**RRO / MRM — duas gerações vivas:** telas usam V17 (`calculateMotorV17`); `src/lib/items-snapshot.ts:35` ainda grava
`tax_breakdown` com V16 (`calculateMarginReapuration`, conferido). `legacy-adapter.ts` faz a ponte.

**Edge `calc-tax-engine`:** ADR-005 manda aposentar; ainda chamada por `pages/produtos/index.tsx:670,761`, e o
`index.ts` remonta a entrada do motor por conta própria (segunda cópia).

**Desconto:** lógica espalhada (`calculate-discount.ts` se diz canônica, mas a produção calcula inline). O portão
`test:legacy-guard` reprova hoje, não está no CI e contradiz o ADR-009.

**Fornecedor (esquadrias):** `avaliador-de-formulas.ts` (BigInt racional, sem `eval`), barras, corte, vidro,
tipologia; catálogo em `src/utils/atendimentos-ia-catalogo-de-motores.ts`; dados Wolff em
`abas-do-motor-wolff-DP-02.json`.

---

## 6. O agente do produto (Orçamentista no WhatsApp)

- Entrada: `POST /api/atendimentos-ia/inbound?c=<segredo>` → `conduzirMensagem`.
- Portões: segredo → `whatsapp_conexao` → tenant; `orcamentista_config.ativo`; remetente em
  `orcamentista_remetente_autorizado` (desconhecido vai para `orcamentista_tentativa_desconhecida`).
- Modelo: um lugar só, `src/lib/atendimentos-ia/modelo-da-ia.ts`; chave `ANTHROPIC_API_KEY`.
- Textos dos agentes no banco (`orcamentista_agente_secao`), editados pelo super admin.

| Agente | Ferramenta | Faz |
|---|---|---|
| BASE | — | Prompt base de toda empresa |
| LEVANTAMENTO (ANTES/DEPOIS) | `registrar_levantamento` | Extrai esquadrias, cliente, condições |
| REDACAO | — | Reescreve o rascunho; código valida números e nomes |
| REFERENCIA | — | Propõe referência do catálogo; código confere |

**Permissões do agente:** a LLM só propõe; o código valida (`aplicarProposta`) e grava. Nunca escolhe tenant nem
remetente, nunca vê dinheiro. Alterar levantamento: criador ou admin (`permissao-do-remetente.ts`, falha fechada).
Regras de produto em `docs/regras-do-agente/` — **fora** do teste de paridade.

---

## 7. Governança do desenvolvimento

**Vale:** `.claude/CLAUDE.md` (portões nível 1–3, banco só leitura, `-- AUTORIZADO-PO`), `.claude/rules/` (9 com
`paths:`), `docs/regras/` (25 classes), teste `paridade-regras-e-indice`.

**Contradiz o que vale:**
- AIOS instalado em 8 lugares (`.aios-core`, `.claude/commands/AIOS`, `.github/agents`, `.codex`, `.cursor`,
  `.gemini`, `.antigravity`, `.agent`) e `AGENTS.md` manda usá-lo — o CLAUDE.md diz que não é usado.
- Merge: CLAUDE.md "do dono do produto"; `AGENTS.md` e bridge `AUTORIZACOES.md`/`executor.yml` "o executor faz";
  bridge `README.md` "sempre do Cristiano".
- Migração: três versões no bridge (PO aplica / chat aplica / pipeline aplica).
- `.claude/settings.json` só tem `language`; hooks em `.claude/hooks` mortos; o README deles descreve scripts `.py`
  que não existem.
- Lint e typecheck no CI com `continue-on-error: true`.

**Bridge:** chat grava pedido no Drive → Apps Script copia para `canal/` → `executor.yml` (claude-code-action)
executa uma tarefa, abre PR, faz merge com portões verdes → respostas voltam ao Drive. Desde 02/12 nenhuma tarefa nova
passou por ele (o netlify está na 0137, feita fora do bridge); `ESTADO.md` acumula "rodada sem novidade"; numeração
com buracos e duplicatas; SQL espalhado entre `respostas/` e `propostas/`.

**Documentos:** ~95 arquivos soltos na raiz (specs RRO em docx/pdf/xlsx sem versão canônica, relatórios datados,
imagens de WhatsApp, `_tmp_*`, `jest_out.txt`, `tsc_out.txt`, duplicatas exatas); ADRs com número repetido
(010, 011); `docs/motor-reapuracao-margem.md` descreve o V5; `docs/migrations/*.sql` fora de `supabase/migrations`;
prefixos de migração duplicados (`20260310000003`, `20260327000001`, `20260419000002`).

---

## 8. Skills propostas para a organização

Ideia: cada skill é **o roteiro de uma mudança** que hoje se perde entre arquivos. Cada uma lista onde mexer,
as cópias que precisam andar juntas (`copia-divergente`), o nível de portão e o que não fazer.

| Skill | Quando dispara | Conteúdo principal |
|---|---|---|
| `menu-e-modulo` | criar/mover/renomear tela, item de menu ou módulo | nav desktop + gaveta mobile + barra, `ROUTES`, `ModuleKey`, `ALL_MODULES`, `canView` na página, checagem na API, segmento/flag |
| `permissao-e-acesso` | papel, permissão por módulo, RLS, rota de API nova | as 5 camadas da §3, helpers de API, política RLS sem permissiva paralela, teste por papel |
| `configuracao-da-conta` | campo novo em Configurações/onboarding | tabela que grava, o que lê do campo (motor? onboarding?), ausente ≠ default |
| `motor-de-preco` | `pricing-engine`, matriz, tributo | matriz regime × segmento, sync da edge, oráculo, portões nível 3 |
| `motor-rro-e-desconto` | MRM, decomposição, desconto | V17 × V16, quem grava, limite de desconto, regras `cascata-lucro-real`/`decomposicao-na-tela`/`limite-do-desconto` |
| `motor-do-fornecedor` | tipologia, perfil, vidro, barras, tabela de fornecedor | avaliador, catálogo de motores, regras de cor/vidro/código cru, gabaritos WVetro |
| `agente-orcamentista` | prompt, ferramenta ou fluxo do agente do WhatsApp | 4 agentes, seção no banco, "LLM propõe / código valida", portões de entrada, `docs/regras-do-agente` |
| `migracao-supabase` | qualquer migração | regra `migracao`, harness, `-- AUTORIZADO-PO`, pipeline `migrar.yml` |
| `portoes-graduados` | antes de empurrar | classificar nível 1/2/3 e rodar exatamente o conjunto |
| `ciclo-do-bridge` | tarefa/resposta no bridge | formatos `_MODELO.md`, numeração, onde vai SQL, o que escreve em `ESTADO.md` |

**Onde guardar:** em `.claude/skills/<nome>/SKILL.md` deste repositório (versionadas, valem para toda sessão do
Claude Code e para o executor do bridge). O Claude **chat** que especifica não lê o GitHub: para ele, as mesmas skills
podem ser subidas como skills da organização no claude.ai.

---

## 9. Arrumação sugerida, por prioridade

1. **Segurança:** autenticar `send-recurrence`; revisar `confirm-checkout-session`, `preview-pdf`, `auth/session`;
   barra inferior do mobile com `canView`; decidir se admin convidado respeita módulo; política de `customers`;
   conferir no banco real as funções/tabelas sem migração.
2. **Uma fonte de verdade por regra:** remover AIOS e `AGENTS.md` (ou reescrevê-lo apontando para o CLAUDE.md);
   uma única regra de merge e de migração, igual no netlify e no bridge; ligar ou apagar os hooks.
3. **Uma fonte de verdade por estrutura:** um só arquivo de menu (desktop e mobile leem dele); um só motor MRM gravando;
   aposentar `calc-tax-engine` ou eliminar a segunda montagem; desconto num lugar; apagar ou ajustar `test:legacy-guard`.
4. **Documentos:** mover a raiz para `docs/referencias/<tema>/` com uma versão canônica por spec; renumerar ADRs;
   atualizar `logica-permissoes-users.md` e `motor-reapuracao-margem.md`; apagar resíduos (`_tmp_*`, `*_out.txt`, `pip`).
5. **Bridge:** decidir se continua; se sim, `ESTADO.md` só com mudança real e uma pasta só para SQL.
