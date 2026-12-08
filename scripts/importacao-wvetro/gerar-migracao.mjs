// Gera a migração de importação do WVetro -> Precifica Certo (cash_entries) a partir dos três arquivos de `dados/`.
// Uso: node scripts/importacao-wvetro/gerar-migracao.mjs <sufixo-dos-dados> <versao> <nome> [--primeiro-dia AAAAMMDD]
//   ex.: node scripts/importacao-wvetro/gerar-migracao.mjs set-dez-2026 20261208000500 importacao_wvetro_set_dez
// Só leitura de arquivos locais. Nada vai ao banco: o SQL sai em supabase/migrations/ e o pipeline o aplica depois do merge.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const aqui = dirname(fileURLToPath(import.meta.url))
const [sufixo, versao, nome, ...resto] = process.argv.slice(2)
if (!sufixo || !versao || !nome) {
  console.error('uso: gerar-migracao.mjs <sufixo> <versao> <nome> [--primeiro-dia AAAAMMDD]')
  process.exit(2)
}
const iPD = resto.indexOf('--primeiro-dia')
const PRIMEIRO_DIA = iPD >= 0 ? resto[iPD + 1] : '20260901' // antes disso, o PC ja tem os blocos/resumos do DRE (Jan-Ago)
const TENANT = '20e08592-f957-4e72-b7eb-251387e34eb9' // Esquadrias De Paula Ltda (as duas divisoes do WVetro entram nesta conta)

const dic = JSON.parse(readFileSync(join(aqui, 'dados', `dicionario-${sufixo}.json`), 'utf8'))
const mapa = JSON.parse(readFileSync(join(aqui, 'mapa-centros.json'), 'utf8'))
const linhas = readFileSync(join(aqui, 'dados', `lancamentos-${sufixo}.txt`), 'utf8').split('\n').filter(Boolean)
const baixas = readFileSync(join(aqui, 'dados', `baixas-${sufixo}.txt`), 'utf8').trim().split(';').map((x) => x.split(','))

const FORMA = {
  'Boleto Bancário': 'BOLETO', Pix: 'PIX', 'Pix Boleto': 'BOLETO', 'Débito Automático': 'TRANSFERENCIA', Transferencia: 'TRANSFERENCIA',
  'Depósito': 'TRANSFERENCIA', Dinheiro: 'DINHEIRO', 'Cartão de Crédito': 'CARTAO_CREDITO', 'Cartão de Débito': 'CARTAO_DEBITO',
  'Pagamento Em Cheque': 'CHEQUE', 'Cheque Pré Emitidos': 'CHEQUE_PRE_DATADO',
}
const data = (s) => (s ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : '')
const q = (s) => `'${String(s).replace(/'/g, "''")}'`
const semMapa = new Set()
const fora = { antes: [], ajuste: [] }
const linhasSql = []
const resumo = {}
const revisar = {}
for (const l of linhas) {
  const [tipo, id, n, venc, baixa, valor, pago, tl, c, div] = l.split('|')
  const centro = dic.centro[+c]
  const quem = dic.nome[+n]
  if (baixa && baixa < PRIMEIRO_DIA) { fora.antes.push(id); continue }
  if (centro.startsWith('AJUSTE DE CAIXA')) { fora.ajuste.push(id); continue }
  const pg = baixa && +pago > 0
  const cents = pg ? +pago : +valor
  const forma = FORMA[dic.tl[+tl]] ?? ''
  let grupo = '', cat = ''
  if (tipo === 'P') {
    const m = mapa[centro]
    if (!m) { semMapa.add(centro); continue }
    ;[grupo, cat] = m
    if (m[2]) revisar[centro] = (revisar[centro] ?? 0) + 1
  }
  const desc = tipo === 'P' ? `${cat} — ${quem} [WV#${id}]` : `Recebimento WVetro: ${quem} [WV#${id}]`
  linhasSql.push(`(${q(id)},${q(tipo === 'P' ? 'EXPENSE' : 'INCOME')},${cents},${q(data(venc))},${pg ? q(data(baixa)) : 'NULL'},${q(desc)},${forma ? q(forma) : 'NULL'},${grupo ? q(grupo) : 'NULL'},${cat ? q(cat) : 'NULL'})`)
  const mes = (pg ? baixa : venc).slice(0, 6)
  const k = `${tipo} ${mes} ${pg ? 'pago' : 'aberto'} E${div}`
  resumo[k] = resumo[k] ?? [0, 0]
  resumo[k][0]++
  resumo[k][1] += cents
}
if (semMapa.size) { console.error('centros sem mapa:', [...semMapa]); process.exit(1) }
const N = linhasSql.length
const B = baixas.length
const sql = `-- ${versao}_${nome}.sql
--
-- IMPORTACAO DO WVETRO PARA O PRECIFICA CERTO (dono do produto, 08/12/2026): "ver todos os pagamentos deste ano que ainda nao foram
-- introduzidos no sistema, dividindo em categorias, tanto saidas como entradas". Coleta feita no WVetro (so leitura, pelo Chrome do
-- Cristiano Fernandes) em 08/12/2026; cruzada com cash_entries da empresa por valor (+-2 centavos), data (+-40 dias) e fornecedor.
-- Decisoes do dono do produto (08/12/2026): so de ${data(PRIMEIRO_DIA)} em diante (Jan-Ago ja entraram como blocos do DRE); as duas
-- divisoes do WVetro (EMPRESA 1 e EMPRESA 2) entram na mesma conta; lancamento do PC ainda "a pagar" que o WVetro mostra pago ganha
-- paid_date (UPDATE), sem duplicar.
--
-- ==> ESTA MIGRACAO GRAVA DADO DE CONTA (dinheiro): ${N} lancamentos novos em cash_entries e ${B} baixas (paid_date) em lancamentos que ja existem.
--     Cada lancamento novo leva no fim da descricao a marca [WV#<id do titulo no WVetro>]; reaplicar nao duplica (NOT EXISTS pela marca).
--     Lancamentos de origem MANUAL, recorrencia ONCE, sem cashier_month_id/category_id (como os manuais do app). Nada e apagado.
-- Fora desta carga: ${fora.antes.length} titulo(s) pagos antes de ${data(PRIMEIRO_DIA)} (ja nos blocos Jan-Ago) e ${fora.ajuste.length} "AJUSTE DE CAIXA" (nao e dinheiro real).
--
-- GUARDA (aborta, nada e alterado): a empresa nao existe; cash_entries sem as colunas usadas.
-- VERIFICACAO (aborta): todos os ${N} lancamentos existem com a marca; todas as ${B} baixas ficaram com paid_date; nenhuma marca duplicada.

BEGIN;

DO $guarda$
DECLARE v_falta text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = '${TENANT}') THEN
    RAISE EXCEPTION 'guarda: a empresa ${TENANT} nao existe no banco % (usuario %). Nada foi alterado.', current_database(), current_user;
  END IF;
  SELECT string_agg(c, ', ') INTO v_falta
    FROM unnest(ARRAY['tenant_id','type','amount','due_date','paid_date','description','origin_type','recurrence_type','payment_method','expense_group','expense_category']) c
   WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'cash_entries' AND column_name = c);
  IF v_falta IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: falta(m) a(s) coluna(s) % em cash_entries. Nada foi alterado.', v_falta;
  END IF;
END
$guarda$;

CREATE TEMP TABLE _wv_novos (wv_id text, tipo text, cents bigint, venc date, baixa date, descricao text, forma text, grupo text, categoria text);
INSERT INTO _wv_novos VALUES
${linhasSql.join(',\n')};

INSERT INTO public.cash_entries (tenant_id, type, amount, due_date, paid_date, description, origin_type, recurrence_type, payment_method, expense_group, expense_category)
SELECT '${TENANT}'::uuid, n.tipo::cash_direction, n.cents / 100.0, n.venc, n.baixa, n.descricao, 'MANUAL', 'ONCE'::recurrence_type,
       n.forma::payment_method, n.grupo, n.categoria
  FROM _wv_novos n
 WHERE NOT EXISTS (SELECT 1 FROM public.cash_entries e WHERE e.tenant_id = '${TENANT}'::uuid AND e.description LIKE '%[WV#' || n.wv_id || ']');

CREATE TEMP TABLE _wv_baixas (wv_id text, prefixo text, baixa date);
INSERT INTO _wv_baixas VALUES
${baixas.map(([w, p, d]) => `(${q(w)},${q(p)},${q(data(d))})`).join(',\n')};

UPDATE public.cash_entries e
   SET paid_date = b.baixa
  FROM _wv_baixas b
 WHERE e.tenant_id = '${TENANT}'::uuid AND e.id::text LIKE b.prefixo || '%' AND e.paid_date IS NULL;

DO $verifica$
DECLARE v_faltam int; v_dup int; v_sem_baixa int;
BEGIN
  SELECT count(*) INTO v_faltam FROM _wv_novos n
   WHERE NOT EXISTS (SELECT 1 FROM public.cash_entries e WHERE e.tenant_id = '${TENANT}'::uuid AND e.description LIKE '%[WV#' || n.wv_id || ']');
  IF v_faltam > 0 THEN RAISE EXCEPTION 'verifica: % lancamento(s) novo(s) nao entraram.', v_faltam; END IF;
  SELECT count(*) INTO v_dup FROM (SELECT substring(description from '\\[WV#([0-9]+)\\]$') k FROM public.cash_entries
                                    WHERE tenant_id = '${TENANT}'::uuid AND description ~ '\\[WV#[0-9]+\\]$' GROUP BY 1 HAVING count(*) > 1) d;
  IF v_dup > 0 THEN RAISE EXCEPTION 'verifica: % marca(s) WV# duplicada(s).', v_dup; END IF;
  SELECT count(*) INTO v_sem_baixa FROM _wv_baixas b
   WHERE NOT EXISTS (SELECT 1 FROM public.cash_entries e WHERE e.tenant_id = '${TENANT}'::uuid AND e.id::text LIKE b.prefixo || '%' AND e.paid_date IS NOT NULL);
  IF v_sem_baixa > 0 THEN RAISE EXCEPTION 'verifica: % baixa(s) sem paid_date.', v_sem_baixa; END IF;
END
$verifica$;

COMMIT;
`
const saida = join(aqui, '..', '..', 'supabase', 'migrations', `${versao}_${nome}.sql`)
writeFileSync(saida, sql)
console.log(`gerado: ${saida}\n${N} lancamentos novos; ${B} baixas; fora: ${fora.antes.length} anteriores a ${PRIMEIRO_DIA}, ${fora.ajuste.length} ajuste de caixa`)
const o = {}
Object.keys(resumo).sort().forEach((k) => (o[k] = `${resumo[k][0]} | R$ ${(resumo[k][1] / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`))
console.log(o)
console.log('categorias a revisar (centro: qtd):', revisar)
