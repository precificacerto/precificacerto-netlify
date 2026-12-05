# Referências do produto

Documentos que o dono do produto e a equipe produziram: especificações, relatórios de correção, planilhas-oráculo,
contrato e imagens. Ficavam soltos na raiz do repositório e foram organizados aqui em 05/12/2026, sem mudar o conteúdo
nem o nome dos arquivos.

| Pasta | O que tem |
|---|---|
| `motor-rro/` | Motor de reapuração de margem e resultado residual operacional (RRO): documentação oficial, adendos, dossiês e planilhas-oráculo (`Motor RRO 11.06 (1).xlsx`, `Motor de descontos do resultado residual operacional.xlsx`) |
| `fiscal-e-cascata/` | Tributos, IBS/CBS, IVA dual, ICMS complementar, cascata de preço, ponto de equilíbrio, reserva técnica (RT) |
| `relatorios-de-correcao/` | Relatórios de correção e de alterações, por data, e as listas de tarefas antigas |
| `mobile/` | Alterações e correções do mobile e do menu |
| `planilhas/` | Planilhas por regime, despesas por regime, fluxo de caixa e tabela NCM (lida por `scripts/seed-ncm-from-csv.js`) |
| `produto/` | Contrato, onboarding e alinhamento da construção do produto |
| `auditorias/` | Auditorias de segurança e desempenho de 27/05/2026 |
| `design/` | Protótipo de tela (Stitch) do painel de vendas e caixa |
| `imagens/` | Prints enviados pelo WhatsApp para correções |
| `legado/` | Coleção de API antiga (swagger, Thunder) e a nota do app único |

**Fonte da verdade:** o código e as regras em `docs/regras/` e `.claude/rules/`. Estes documentos são o histórico das
decisões; quando um deles contradiz o código, valem o código e as regras. Ao usar uma especificação em um PR, cite qual.
