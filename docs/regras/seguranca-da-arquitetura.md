# Segurança da arquitetura — OWASP, Vercel e Supabase

> **Decisão do dono do produto, 06/12/2026:** o sistema segue as recomendações do OWASP (owasp.org) na montagem da arquitetura, somadas às
> recomendações de segurança da nuvem, da Vercel e do Supabase.
>
> **Limite desta página:** o site owasp.org não pôde ser lido nesta sessão (a rede bloqueou o host); as categorias abaixo são as do OWASP Top 10
> (edição 2021) e do ASVS como o assistente as conhece. Antes de tratar uma linha como definitiva, confira a edição vigente em owasp.org/Top10.
> **O estado "medido" é de 06/12/2026, só leitura** (consultores do Supabase, `next.config.js`, `vercel.json`, `middleware.ts`, `npm audit`).

## Como usar

Leia ao: criar rota de API, política RLS, função SQL, migração, variável de ambiente, cabeçalho HTTP, dependência, upload, integração externa
(Stripe, WhatsApp, Anthropic, e-mail) ou qualquer coisa que receba dado de fora. Cada linha diz **o que vale**, **onde**, e o **estado medido**.
Item sem estado medido é regra, não afirmação de que o sistema já cumpre.

## 1. Controle de acesso (OWASP A01)

| Regra | Estado medido |
|---|---|
| **Isolamento por empresa é inviolável:** toda tabela de conta tem `tenant_id` e RLS por ele; nenhuma empresa lê a de outra. | Mantido pelas regras do projeto. |
| Toda tabela do schema `public` tem RLS **ligada**, e política escrita para cada papel que a usa. | 16 tabelas com RLS ligada **sem política** (`admin_notifications`, `dama_leads`, `orcamentista_levantamento*`, `orcamentista_orcamento*`, `orcamentista_pergunta_em_aberto`, `orcamentista_familia_catalogo`, `orcamentista_tipologia_desenho_wvetro`). Sem política só o `service_role` acessa: é negar por padrão, **e está certo se for a intenção** — escreva um comentário na tabela dizendo isso. |
| Rota de API confere sessão **e** papel **e** tenant no servidor; nunca confia em `tenant_id`, papel ou preço vindo do corpo. | Conferir rota a rota (auditoria pendente). |
| Rotas de super admin só por super admin, conferido no servidor. | Existe `is_super_admin()`. |
| Negar por padrão: rota nova nasce fechada. | — |

## 2. Falhas criptográficas e segredos (A02)

- HTTPS em todo lugar; HSTS ligado. **Estado: falta o cabeçalho `Strict-Transport-Security` em `next.config.js`.**
- Nenhum segredo em `NEXT_PUBLIC_*` nem no código. A chave `SUPABASE_SERVICE_ROLE_KEY` só no servidor (`src/supabase/admin.ts`) e nunca no navegador. **Estado: nenhuma `NEXT_PUBLIC_` com SECRET/SERVICE/PRIVATE encontrada.**
- Segredo novo entra por variável de ambiente da Vercel (marcada **Sensitive**) ou pelo cofre do ambiente, nunca por commit, log ou resposta de API.
- Senha: o Supabase Auth guarda o hash; **proteção contra senha vazada (HaveIBeenPwned) está DESLIGADA** — ligar em Auth → Passwords.
- Dado pessoal (telefone, CNPJ, endereço) não vai a log nem a URL.

## 3. Injeção (A03)

- Consulta ao banco **sempre parametrizada** (cliente Supabase/PostgREST ou parâmetros `$n`); nunca concatenar entrada em SQL.
- Função SQL que monta SQL dinâmico usa `format('%I', …)`/`quote_literal`.
- Saída HTML pelo React (escapa por padrão); proibido `dangerouslySetInnerHTML` com dado de fora sem sanitizar.
- Entrada de fora (corpo, query, cabeçalho, arquivo, texto do WhatsApp) é **validada por esquema** (tipo, tamanho, formato) antes de usar. O texto que vai ao modelo de IA é dado, não instrução (injeção de prompt): o modelo nunca vê dinheiro nem decide preço (regra do agente).
- Upload: conferir tipo real, tamanho máximo e nome; nunca executar nem servir de volta como HTML.

## 4. Desenho inseguro (A04)

- Modelo de ameaça curto em toda funcionalidade que grava dinheiro, dado de conta ou apaga algo (quem abusa, como, o que perde).
- Limite de taxa nas rotas públicas e nas de login/convite/webhook. **Estado: nenhuma limitação de taxa encontrada no código.** Prioridade alta para `/api/auth/*`, convites e webhooks.
- Operações destrutivas exigem confirmação declarada (já é regra: arrasto do catálogo, `-- AUTORIZADO-PO`).

## 5. Configuração insegura (A05)

**Cabeçalhos HTTP** (`next.config.js`). Estado: já há `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `X-XSS-Protection` (obsoleto: pode sair).

| Falta | Valor recomendado |
|---|---|
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` |
| `Content-Security-Policy` | começar em `Content-Security-Policy-Report-Only`, depois impor; sem `unsafe-eval`; origens só as usadas (Supabase, Stripe, Vercel) |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `poweredByHeader` | `false` |

**Supabase** (consultores de segurança, 06/12/2026):
- 9 funções com `search_path` mutável (`set_updated_at_*`, `calc_cost_per_base_unit`, `_reverse_stock_for_sale`, …): fixar `SET search_path = ''` ou `public, pg_temp`.
- 12 funções `SECURITY DEFINER` executáveis por `anon` e `authenticated` pela API REST. As de apoio de RLS (`get_my_tenant_id`, `is_super_admin`, `is_tenant_admin`, …) existem para as políticas; as de gatilho (`handle_new_auth_user`, `set_sales_created_by`, `dama_leads_touch`, `set_is_pj`) **não deveriam ser chamáveis por RPC**: revogar `EXECUTE` de `anon`/`authenticated` (a migração aplica o REVOKE; gatilho não precisa de grant).
- Extensões `pg_trgm` e `unaccent` no schema `public`: mover para `extensions`.
- Chaves: a `anon` é pública por desenho (protegida pela RLS); a `service_role` jamais sai do servidor; rotacionar se vazar.
- Storage: bucket privado por padrão, política por `tenant_id`, URL assinada com prazo curto.
- Auth: confirmação de e-mail, senha mínima forte, proteção contra senha vazada, MFA para super admin, prazo de sessão e de refresh, URLs de redirecionamento só as do sistema.
- Rede do banco: restringir IPs quando possível; conexão só por TLS.
- Backups e PITR ligados; restauração testada.

**Vercel:**
- Variáveis de ambiente separadas por ambiente (Production/Preview/Development); segredos como **Sensitive**; nada de produção em Preview.
- Preview protegido (Deployment Protection / Vercel Authentication) e sem acesso à base de produção.
- Rotas de cron só com `CRON_SECRET` conferido (`Authorization: Bearer`): **conferir** `/api/cron/*` (3 crons em `vercel.json`).
- Firewall/WAF da Vercel e Attack Challenge Mode disponíveis para ataque ativo; ligar regras de limite de taxa por IP nas rotas sensíveis.
- Acesso à equipe com 2FA e papéis mínimos; domínio com HTTPS e DNSSEC onde possível.
- Logs de runtime sem dado pessoal nem segredo.

## 6. Componentes vulneráveis (A06)

- `npm audit` no CI, falhando em **high/critical** de dependência de produção.
- **Estado medido: 49 vulnerabilidades em dependências de produção — 3 críticas, 15 altas, 28 moderadas, 3 baixas.** Tratar primeiro as críticas e as altas.
- Dependabot (ou Renovate) ligado: **hoje não há `.github/dependabot.yml`.**
- Versão fixa em `package-lock.json`; ações do GitHub fixadas por versão (hoje `@v4`; o ideal é o hash do commit).
- Nunca instalar pacote sem checar nome, dono e frequência de uso (cadeia de suprimentos).

## 7. Autenticação (A07)

- Autenticação só pelo Supabase Auth; sessão em cookie `HttpOnly`, `Secure`, `SameSite`.
- Limite de tentativas e atraso progressivo no login; mensagem de erro igual para e-mail inexistente e senha errada.
- MFA obrigatório para super admin e opcional para o resto.
- Convite expira e é de uso único; promoção a super admin (`promote-super-admin`) só por quem já é, com registro.
- Webhook de entrada (WuzAPI, Stripe) valida a **assinatura** e é **idempotente** (`Info.ID` já é).

## 8. Integridade de software e de dados (A08)

- Migração só pelo repositório, aplicada pelo pipeline (`migrar.yml`); `DROP`/`DELETE` só com `-- AUTORIZADO-PO` (já é regra).
- Pipeline com permissões mínimas (`permissions:` em cada workflow) e segredos só nos jobs que os usam. **Estado: `ci.yml` não declara `permissions:`** — declarar `contents: read`.
- Branch `main` protegida: PR obrigatório, CI verde, sem push direto.
- Artefato de build só do pipeline; nada executado de fonte não confiável.

## 9. Registro e monitoramento (A09)

- Registrar login, falha de login, mudança de papel, remoção, arrasto do catálogo, exportação (já há `superadmin_alteracao_log`).
- Log **sem** senha, token, chave, corpo inteiro de cliente.
- Alerta para: pico de 401/403/429, falha de cron, erro 5xx repetido, uso anormal da chave de serviço. Consultar `get_runtime_logs` da Vercel e os logs do Supabase.

## 10. Falsificação de requisição do servidor — SSRF (A10)

- O servidor só busca URL de uma lista de origens permitidas; nunca uma URL que o usuário digitou sem validação (esquema `https`, host na lista, sem IP privado/localhost/metadata da nuvem).
- Arquivo do Storage é lido por caminho conferido contra o tenant, não por URL livre.

## O que NÃO fazer

- Não desligar RLS para "resolver" um erro de permissão.
- Não usar a `service_role` no navegador, em `NEXT_PUBLIC_*` ou em rota sem checar quem chama.
- Não aceitar `tenant_id`, preço, papel ou crédito vindo do cliente.
- Não registrar segredo em log, PR, commit ou resposta.

## Fila de trabalho derivada do estado medido (ordem de risco)

1. Dependências com vulnerabilidade crítica e alta (`npm audit`); ligar Dependabot.
2. `REVOKE EXECUTE` das funções de gatilho `SECURITY DEFINER` para `anon`/`authenticated`; fixar `search_path` nas 9 funções (**migração, Nível 3**).
3. Ligar a proteção contra senha vazada no Auth (configuração do painel, sem código).
4. Cabeçalhos: HSTS, CSP em modo relatório, COOP, `poweredByHeader: false`.
5. Limite de taxa nas rotas de login, convite e webhook.
6. `permissions:` mínimo nos workflows; conferir `CRON_SECRET` nas rotas `/api/cron/*`.
7. Auditoria rota a rota: sessão, papel, tenant e validação de entrada.
8. Comentar as 16 tabelas com RLS sem política (intenção declarada) ou escrever a política.
9. Mover `pg_trgm` e `unaccent` para o schema `extensions`.
