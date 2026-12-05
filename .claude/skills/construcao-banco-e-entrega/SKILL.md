---
name: construcao-banco-e-entrega
description: Etapa transversal "Banco e entrega" do Precifica Certo. Use ao criar migração Supabase, política RLS, função SQL, harness de migração, ao escolher o nível de portão (1, 2 ou 3), rodar os portões, commitar, empurrar ou preparar o texto do PR.
---

# Banco e entrega

## Resumo: papel, regras, ordem e instruções

> Mesmo conteúdo do ramo desta etapa em `docs/mapa-das-skills.png`.

- **Papel da skill:** Levar a mudança até a produção com segurança.
- **Regras:**
  - Produção é só leitura para o assistente.
  - Apagar dado exige autorização escrita do dono.
  - PR e merge são do dono do produto.
- **Ordem de construção:**
  1. Classificar o nível (1, 2 ou 3).
  2. Escrever o teste que falha.
  3. Fazer a correção.
  4. Rodar os testes do nível.
  5. Enviar e abrir o PR com nível e migração.
- **Instruções:**
  - Não pular teste; se não rodou, dizer.
  - Nunca enviar direto na versão principal.

## Conceito (macro)

Toda mudança termina aqui. O banco de produção é **só leitura** para o assistente; schema entra por **migração no
repositório**, aplicada pelo pipeline depois do merge com os portões verdes. O rigor local é **graduado** (níveis 1 a
3); o CI roda tudo de qualquer jeito. PR e merge são do dono do produto.

## Onde mora (micro)

| Peça | Arquivo |
|---|---|
| Migrações | `supabase/migrations/` |
| Pipeline de migração | `.github/workflows/migrar.yml`, `scripts/migracoes/{portao,check-migracao,aplicar,api}.js` |
| CI | `.github/workflows/ci.yml` |
| Portões locais | `scripts/portoes-antes-de-empurrar.sh`, `scripts/tsc-linha-de-base.js` |
| Harness SQL | `scripts/harness/<assunto>/run.sh` |
| Mutação | `scripts/mutacoes/*.py` |
| Rede nos testes | `scripts/jest/portao-de-rede.js` |

## Como mudar

**Escolher o nível** (`.claude/CLAUDE.md`), na dúvida suba:
- **1** — texto, prompt, rótulo, `.md`: suítes dos arquivos tocados + `npm run check-tsc`.
- **2** — código sem migração e sem preço/imposto/gravação: suítes afetadas + `check-tsc` + lint dos arquivos
  tocados; mutação só do trecho novo.
- **3** — migração, dinheiro, gravação de dado de conta, ou algo que apaga: `npm run test:ci` (conferir `Test Suites`
  **e** `Tests`), `check-tsc`, `check-pricing-engine`, `check-edge-imports`, `build`, lint comparado com a main por
  arquivo + regra + nível, mutações e harness da migração.

**Migração:** leia `.claude/rules/migracao.md`. Nome com prefixo de data único (há prefixos duplicados no histórico:
confira com `ls`). `DROP`, `TRUNCATE`, `DELETE`, `ALTER ... DROP` exigem a linha `-- AUTORIZADO-PO` escrita pelo PO.
Tabela nova: `tenant_id` + RLS por tenant, sem política permissiva paralela.

**Commit e push:** commits convencionais em português; teste vermelho antes da correção quando pedido; push ao fim de
cada etapa. O PR diz no começo o nível escolhido e por quê, e nomeia a migração.

## Regras que valem

`.claude/rules/migracao.md`, `docs/regras/portao-que-nao-alcanca.md`, `docs/regras/baseline-measurement.md`,
`docs/regras/mutacao-na-arvore-de-trabalho.md`, `docs/regras/mutacao-que-nao-se-aplica.md`,
`docs/regras/harness-sobrescrito-por-nome.md`, `docs/regras/trabalho-que-vive-no-container.md`,
`docs/regras/pr-aberto-no-relato.md`, `docs/regras/estado-relatado-vs-real.md`.

## Segurança e multiempresa

- Nunca aplicar SQL de escrita em produção pelo assistente; consultas só de leitura.
- Algumas funções e tabelas existem no banco e não no repositório: confira o banco real antes de escrever migração que
  dependa delas.

## Portão

Esta skill **define** os portões.

## Armadilhas conhecidas

- Lint e typecheck do CI rodam com `continue-on-error: true`; o portão real de tipos é `check-tsc` (linha de base).
- `docs/migrations/*.sql` estão fora de `supabase/migrations` e não são aplicados.
- O AIOS foi removido em 05/12/2026; o `AGENTS.md` antigo está em `docs/regras/arquivo/AGENTS-aios.md`. Vale o CLAUDE.md.

## Não fazer

- Não fazer merge, não empurrar na `main`.
- Não pular portão para "ganhar tempo"; se não rodou, diga qual e por quê.
