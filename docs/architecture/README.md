# Índice dos ADRs

Decisões de arquitetura do motor de margem e do preço. Número único por arquivo (renumerados em 05/12/2026: o antigo 010 de cascata virou 023, e o antigo 011 de sub-itens virou 024). Os números 006, 007, 012 e 014 nunca foram usados.

| ADR | Assunto | Status |
|---|---|---|
| [001](adr-001-single-source-of-truth-motor.md) | Single source of truth do Motor de Reapuração de Margem V2 | Accepted |
| [002](adr-002-versionamento-engine-version.md) | Versionamento do motor via coluna `engine_version` | Accepted |
| [003](adr-003-snapshot-fiscal-invariante.md) | Snapshot fiscal invariante para documentos em Approved/Done | Accepted |
| [004](adr-004-separacao-motor-pure-vs-policies.md) | Separação entre motor puro (cálculo) e policies (aplicação) | Accepted |
| [005](adr-005-deprecacao-edge-function.md) | Estratégia de deprecação da edge function `calc-tax-engine` | Accepted (atualizado em 2026-05-22 — vide Change Log no fi |
| [008](adr-008-pis-cofins-apuracao-formula.md) | Fórmula PIS/COFINS na reapuração tributária (motor RR V5) | Accepted (estratégico — critérios técnicos 3/4/5 cumpri |
| [009](adr-009-discount-modes-revival.md) | Reativação dos 3 Modos de Desconto (PROPORTIONAL, SELLER_REDUCTION, PROFIT_REDUCTION) — Reversão da Decisão R2 | ACCEPTED (Quinn aprovou QA-VALIDATION-EPIC-MRM-V6 v1.0 em 20 |
| [010](adr-010-display-vs-fiscal-snapshot.md) | Separação Motor RR (snapshot fiscal) vs Distribuição Display (UI consumer-friendly) | SUPERSEDED (PARCIAL) BY ADR-019 (2026-06-26) — originalmen |
| [011](adr-011-product-cost-resolution-chain.md) | Cadeia de Resolução de Custo do Produto (Product Cost Resolution Chain) | ACCEPTED |
| [013](adr-013-pis-cofins-apuracao-cascade.md) | PIS/COFINS apuração na cascata via fórmula `/(1−ICMS)` | SUPERSEDED por [ADR-016](adr-016-pis-cofins-base-ancora-icms |
| [015](adr-015-motor-v17-policies-absorption.md) | Motor V17: Policies of Absorption (Camada 1 + Camada 2) | ACCEPTED (2026-05-28 — confirmado pelo Founder) |
| [016](adr-016-pis-cofins-base-ancora-icms-iss.md) | PIS/COFINS sobre (Âncora − ICMS − ISS) + alíquota efetiva consolidada | ACCEPTED (Founder 2026-05-29) |
| [017](adr-017-tributos-por-fora-conferencia-fiscal.md) | Bases individualizadas dos tributos por fora + ICMS Complementar (Conferência Fiscal) | ACCEPTED (Founder 2026-06-05) |
| [018](adr-018-desconto-base-cheia-st-difal-ancora.md) | Desconto incide sobre a base cheia (ST/DIFAL) e Desp. Acessória fixa absorvida pela âncora | — |
| [019](adr-019-cards-etapa16-rro.md) | Cards de Distribuição = Etapa 16 do Motor RRO (Regra Inviolável) | ACCEPTED (Orion, 2026-06-26 — review @qa Quinn = PASS, @ar |
| [020](adr-020-rro-cmv-custo-produto-e-item17-pai-filhos.md) | CMV do Item 4 = "Custo produto" canônico + Item 17 = Σ Filhos (Pai = Σ Filhos) | ACCEPTED (Orion, 2026-06-28 — review @qa Quinn = CONCERNS� |
| [021](adr-021-step17-op-externa-redistribuicao-pesos-step8.md) | Step 17 redistribui a Op. Externa pós-desconto (Step 12) pelos pesos pré-desconto do Step 8 | ACCEPTED (Orion, 2026-06-28 — review @qa Quinn = PASS, @ar |
| [022](adr-022-fator-reducao-iva-dual-referencia-por-item.md) | Fator de Redução IVA Dual — referência bruta por item + derivação determinística on-read | ACCEPTED (Orion, 2026-06-29 — review @qa Quinn = PASS, @ar |
| [023](adr-023-cascade-sequential-base-propagation.md) | Cascade Sequential Base Propagation (V9) | ACCEPTED (Founder Hyago aprovou em 2026-05-25) |
| [024](adr-024-cascade-granular-children.md) | Cascade granular com sub-itens (children) | ACCEPTED (Founder Hyago confirmou via planilha 2026-05-25) |
