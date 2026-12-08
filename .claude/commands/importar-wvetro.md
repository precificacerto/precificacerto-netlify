---
description: Importa do WVetro (Chrome, só leitura) os pagamentos e recebimentos que faltam no Precifica Certo, por categoria, e gera a migração.
---

Importar os títulos do WVetro que ainda não estão no Precifica Certo. Respostas curtas. O WVetro é só leitura (nunca enviar nada a ele); o login é do usuário; o banco de produção o assistente só lê; a migração entra pelo repositório e o pipeline aplica depois do merge (nível 3, PR e merge são do dono do produto).

Argumentos: período (ex.: `set-dez-2026`) e o primeiro dia a importar (padrão: o 1º dia do primeiro mês sem detalhe no PC).

1. **Coleta (Chrome do Cristiano Fernandes).** Em `sistema.wvetro.com.br/concept` › Financeiro › Contas a pagar/receber (`app.wvetro.wwtitulo`): filtrar `Pagar` por vencimento (período + 1 mês antes) e `Receber` idem; 50 por página; percorrer todas as páginas por script (fire-and-forget, guardando em `localStorage`). Campos: id, nome, documento, venc, valor, pago, baixa, tipo de lançamento, centro de custo, origem, divisão.
2. **Cruzar com o PC (só leitura, Supabase).** Ler `cash_entries` da empresa `20e08592-f957-4e72-b7eb-251387e34eb9` do período. Casar por valor (±2 centavos), data (±40 dias) e fornecedor. Resultado: já está certo (pular) · está "a pagar" e o WVetro mostra pago (**baixa**, só `paid_date`) · falta (**novo**).
3. **Exportar** do navegador (injetar `<pre>` na página e `get_page_text`, ≤ 50 mil caracteres por vez) para `scripts/importacao-wvetro/dados/`: `lancamentos-<período>.txt`, `dicionario-<período>.json`, `baixas-<período>.txt` (formato nos arquivos de `set-dez-2026`).
4. **Categorias:** `scripts/importacao-wvetro/mapa-centros.json` (centro do WVetro → grupo/categoria do PC, com a grafia que já existe em `cash_entries`). Centro novo sem mapa aborta o gerador: acrescentar ao mapa (marcar `"revisar"` se for juízo) e rodar de novo.
5. **Gerar:** `node scripts/importacao-wvetro/gerar-migracao.mjs <período> <versão maior que a última da pasta> <nome>`. Rodar o portão (`scripts/migracoes/portao.js`) e testar duas vezes num banco local descartável (a segunda não pode duplicar: a marca `[WV#id]` na descrição).
6. **Entregar:** branch própria a partir de `origin/main`, PR com o nível 3 e a migração nomeada; relatar por mês (pago/aberto, divisão 1/2) e as categorias marcadas `revisar`.
