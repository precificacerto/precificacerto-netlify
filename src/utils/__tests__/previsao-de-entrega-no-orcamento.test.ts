/**
 * O NOVO/EDITAR ORÇAMENTO depois do pedido do dono do produto de 24/12/2026: "o cliente cadastrado e o nome, eles fiquem ao lado do cliente
 * cadastrado. O método de pagamento e o orçamento válido também devem ficar na mesma linha. O orçamento válido à borda direita. E abaixo deles,
 * acima da observação, nós vamos ter ali mais uma forma de previsão de entrega, que também deve ter o asterisco de obrigatório preencher."
 *
 * A página tem 4 mil linhas e arrasta a árvore inteira de componentes: o portão lê o TEXTO dela, como o de ordem de
 * `precificacoes-ia-no-orcamento.test.ts` (a suíte que não carrega não fica vermelha onde se olha — `portao-que-nao-alcanca.md`).
 * O gravador da previsão (`gravarComPrevisao`) é exercitado de verdade, com um banco fingido que responde como o PostgREST.
 */
import fs from 'fs'
import path from 'path'
import { AVISO_ENTRADA_SEM_ESTRUTURA, AVISO_INSTALACAO_NAO_GRAVADA, AVISO_PREVISAO_SEM_ESTRUTURA, diasDeInstalacaoParaGravar, gravarComPrevisao, previsaoParaGravar } from '@/utils/pcp/previsao-de-entrega'

const fonte = fs.readFileSync(path.resolve(__dirname, '../../pages/orcamentos/index.tsx'), 'utf8')
const inicio = fonte.indexOf("title={editingBudgetId ? 'Editar Orçamento' : 'Novo Orçamento'}")
const pos = (t: string, de = inicio) => { const k = fonte.indexOf(t, de); expect(k).toBeGreaterThan(de); return k }

describe('o layout do cliente, do pagamento e da previsão de entrega', () => {
    it('a origem do cliente e o nome na MESMA linha, nos dois modos', () => {
        const linha = pos('data-linha-do-cliente=""')
        const fim = pos('</Row>', linha)
        const trecho = fonte.slice(linha, fim)
        for (const campo of ['<Form.Item label="Cliente"', 'name="customer_id"', 'name="manual_customer_name"', 'name="manual_customer_phone"']) {
            expect(trecho).toContain(campo)
        }
        expect(trecho.indexOf('<Form.Item label="Cliente"')).toBeLessThan(trecho.indexOf('name="customer_id"'))
        // cada campo na sua coluna: a origem, o nome (ou nome + telefone)
        expect(trecho.match(/<Col /g)?.length).toBe(4)
        expect(trecho).not.toContain('maxWidth: 260')
    })
    // 24/12/2026, depois: "Dentro de orçamentos, nós temos orçamento válido. Nós vamos remover ele e vamos colocar naquele local o previsão de entrega."
    it('o formato de pagamento e a PREVISÃO DE ENTREGA na mesma linha, a previsão à borda direita, no lugar do "válido até"', () => {
        const linha = pos('data-linha-do-pagamento=""')
        const fim = pos('</Row>', linha)
        const trecho = fonte.slice(linha, fim)
        const abertura = fonte.slice(fonte.lastIndexOf('<Row', linha), linha + 80)
        expect(abertura).toContain('justify="space-between"')
        const pagamento = trecho.indexOf('name="payment_method" label="Formato de pagamento"')
        const previsao = trecho.indexOf('name="delivery_forecast" label="Previsão de entrega"')
        expect(pagamento).toBeGreaterThan(0)
        expect(previsao).toBeGreaterThan(pagamento)
        // 25/12/2026: a INSTALAÇÃO (dias) ao lado da previsão, opcional, e é a última coluna da linha (encostada à direita pelo space-between)
        const instalacao = trecho.indexOf('name="dias_instalacao" label="Instalação (dias)"')
        expect(instalacao).toBeGreaterThan(previsao)
        expect(trecho.slice(previsao, instalacao).match(/<Col /g)).toHaveLength(1)
        expect(trecho.slice(instalacao).match(/<Col /g)).toBeNull()
        expect(trecho.match(/<Col /g)?.length).toBe(3)
        // opcional: sem `rules` de obrigatório, e a faixa da CHECK no campo (inteiro de 1 a 365)
        const campo = trecho.slice(instalacao, trecho.indexOf('</Form.Item>', instalacao))
        expect(campo).not.toContain('required')
        expect(campo).toContain('min={DIAS_DE_INSTALACAO_MIN} max={DIAS_DE_INSTALACAO_MAX} precision={0}')
    })
    it('o "válido até" saiu da tela e não se grava mais nada novo nele; a coluna fica para os leitores de antes', () => {
        expect(fonte).not.toContain('name="expiration_date"')
        expect(fonte).not.toContain('Orçamento válido até')
        expect(fonte).not.toMatch(/expiration_date:\s*values\./)
        expect(fonte).not.toMatch(/expiration_date:\s*record\./)
        // o detalhe ainda mostra a validade dos orçamentos que a têm
        expect(fonte).toContain('{selectedBudget.expiration_date && <div>')
    })
    it('a ordem: cliente → formato e previsão → parcelamento → observação', () => {
        const cliente = pos('data-linha-do-cliente=""')
        const pagamento = pos('data-linha-do-pagamento=""')
        const previsao = pos('name="delivery_forecast" label="Previsão de entrega"')
        const parcelamento = pos('<ParcelamentoDoOrcamento', previsao)
        const observacao = pos('name="notes" label="Observação"')
        expect(cliente).toBeLessThan(pagamento)
        expect(pagamento).toBeLessThan(previsao)
        expect(fonte.indexOf('</Row>', pagamento)).toBeLessThan(parcelamento)
        expect(parcelamento).toBeLessThan(observacao)
    })
    it('o parcelamento é conferido antes de gravar, no novo e na edição, e grava as colunas e as linhas conferidas', () => {
        expect(fonte.match(/const parcelamentoConferido = conferirOParcelamentoDoFormulario\(\)\n\s+if \(!parcelamentoConferido\.ok\) \{ messageApi\.error\(parcelamentoConferido\.erro\); return \}/g)?.length).toBe(2)
        expect(fonte.match(/\.\.\.parcelamentoConferido\.colunas,/g)?.length).toBe(2)
        expect(fonte.match(/parcelamentoConferido\.linhas\.map\(\(r, i\) => \(\{ budget_id: (budget\.id|editingBudgetId), due_date: r\.data, amount: r\.valor, sort_order: i \}\)\)/g)?.length).toBe(2)
        expect(fonte.match(/messageApi\.warning\(AVISO_ENTRADA_SEM_ESTRUTURA\)/g)?.length).toBe(2)
        expect(fonte).toContain("setBudgetFormWithEntry(parcelamentoGravado.parcelamento_com_entrada === true)")
    })
    it('a previsão de entrega é OBRIGATÓRIA (o asterisco do antd sai da regra required) e é uma data', () => {
        const k = pos('name="delivery_forecast" label="Previsão de entrega"')
        const item = fonte.slice(k, fonte.indexOf('</Form.Item>', k))
        expect(item).toContain("rules={[{ required: true, message: 'Informe a previsão de entrega' }]}")
        expect(item).toContain('<DatePicker style={{ width: \'100%\' }} format="DD/MM/YYYY" />')
    })
    it('grava a previsão no novo e na edição, pelo gravador que degrada, e a edição a relê', () => {
        expect(fonte.match(/delivery_forecast: previsaoParaGravar\(values\.delivery_forecast\),/g)?.length).toBe(2)
        expect(fonte).toContain("}, (p) => (supabase as any).from('budgets').insert(p).select().single())")
        expect(fonte).toContain("}, (p) => (supabase as any).from('budgets').update(p).eq('id', editingBudgetId))")
        expect(fonte.match(/messageApi\.warning\(AVISO_PREVISAO_SEM_ESTRUTURA\)/g)?.length).toBe(2)
        expect(fonte).toContain('delivery_forecast: record.delivery_forecast ? dayjs(record.delivery_forecast) : undefined,')
    })
    it('25/12/2026: grava os DIAS DE INSTALAÇÃO no novo e na edição (nulo quando vazio), avisa sem a coluna, e a edição os relê sem default', () => {
        expect(fonte.match(/dias_instalacao: diasDeInstalacaoParaGravar\(values\.dias_instalacao\),/g)?.length).toBe(2)
        expect(fonte.match(/if \(semColunas(Upd)?\.includes\(CAMPO_DA_INSTALACAO\)\) messageApi\.warning\(AVISO_INSTALACAO_NAO_GRAVADA\)/g)?.length).toBe(2)
        expect(fonte).toContain('dias_instalacao: (record as unknown as { dias_instalacao?: number | null }).dias_instalacao ?? undefined,')
    })
})

describe('o gravador da previsão (degrada sem a migração)', () => {
    type R = { data: unknown; error: unknown }
    const banco = (respostas: R[]) => {
        const recebidos: Array<Record<string, unknown>> = []
        const gravar = (p: Record<string, unknown>) => { recebidos.push(p); return Promise.resolve(respostas[recebidos.length - 1]) }
        return { recebidos, gravar }
    }
    const SEM_COLUNA = { code: 'PGRST204', message: "Could not find the 'delivery_forecast' column of 'budgets' in the schema cache" }

    it('com a coluna, grava uma vez, com a data', async () => {
        const b = banco([{ data: { id: 'o1' }, error: null }])
        const r = await gravarComPrevisao({ notes: 'x', delivery_forecast: '2027-02-10' }, b.gravar)
        expect(r).toEqual({ data: { id: 'o1' }, error: null, semEstrutura: false, semColunas: [] })
        expect(b.recebidos).toEqual([{ notes: 'x', delivery_forecast: '2027-02-10' }])
    })
    it('sem a coluna (PGRST204 e 42703), regrava SEM a previsão e avisa — o orçamento não trava', async () => {
        for (const erro of [SEM_COLUNA, { code: '42703', message: 'column "delivery_forecast" of relation "budgets" does not exist' }]) {
            const b = banco([{ data: null, error: erro }, { data: { id: 'o1' }, error: null }])
            const r = await gravarComPrevisao({ notes: 'x', delivery_forecast: '2027-02-10' }, b.gravar)
            expect(r.semEstrutura).toBe(true)
            expect(r.error).toBeNull()
            expect(b.recebidos[1]).toEqual({ notes: 'x' })
        }
    })
    it('a regravação que também falha devolve o erro dela, sem dizer que só faltou a estrutura', async () => {
        const b = banco([{ data: null, error: SEM_COLUNA }, { data: null, error: { code: '23505', message: 'outra coisa' } }])
        const r = await gravarComPrevisao({ delivery_forecast: '2027-02-10' }, b.gravar)
        expect(r.semEstrutura).toBe(false)
        expect(r.error).toEqual({ code: '23505', message: 'outra coisa' })
    })
    it('OUTRA coluna ausente, ou outro erro, volta como veio — nada é regravado', async () => {
        for (const erro of [{ code: 'PGRST204', message: "Could not find the 'freight_value' column of 'budgets' in the schema cache" }, { code: '23514', message: 'delivery_forecast check' }]) {
            const b = banco([{ data: null, error: erro }])
            const r = await gravarComPrevisao({ delivery_forecast: '2027-02-10' }, b.gravar)
            expect(r.error).toBe(erro)
            expect(r.semEstrutura).toBe(false)
            expect(b.recebidos).toHaveLength(1)
        }
    })
    it('sem a coluna da ENTRADA do parcelamento (20261224000002): regrava sem ela, a previsão fica, e só a entrada é nomeada', async () => {
        const SEM_ENTRADA = { code: 'PGRST204', message: "Could not find the 'parcelamento_com_entrada' column of 'budgets' in the schema cache" }
        const b = banco([{ data: null, error: SEM_ENTRADA }, { data: { id: 'o1' }, error: null }])
        const r = await gravarComPrevisao({ notes: 'x', delivery_forecast: '2027-02-10', parcelamento_com_entrada: true }, b.gravar)
        expect(r.error).toBeNull()
        expect(r.semEstrutura).toBe(false)
        expect(r.semColunas).toEqual(['parcelamento_com_entrada'])
        expect(b.recebidos[1]).toEqual({ notes: 'x', delivery_forecast: '2027-02-10' })
        expect(AVISO_ENTRADA_SEM_ESTRUTURA).toContain('20261224000002')
    })
    it('sem as DUAS colunas: tira uma de cada vez, e as duas são nomeadas; a coluna que não estava no payload não é tirada', async () => {
        const SEM_ENTRADA = { code: '42703', message: 'column "parcelamento_com_entrada" of relation "budgets" does not exist' }
        const b = banco([{ data: null, error: SEM_COLUNA }, { data: null, error: SEM_ENTRADA }, { data: { id: 'o1' }, error: null }])
        const r = await gravarComPrevisao({ notes: 'x', delivery_forecast: '2027-02-10', parcelamento_com_entrada: false }, b.gravar)
        expect(r.semEstrutura).toBe(true)
        expect(r.semColunas).toEqual(['delivery_forecast', 'parcelamento_com_entrada'])
        expect(b.recebidos).toEqual([{ notes: 'x', delivery_forecast: '2027-02-10', parcelamento_com_entrada: false }, { notes: 'x', parcelamento_com_entrada: false }, { notes: 'x' }])
        const c = banco([{ data: null, error: SEM_ENTRADA }])
        const r2 = await gravarComPrevisao({ notes: 'x' }, c.gravar)
        expect(r2.error).toBe(SEM_ENTRADA)
        expect(r2.semColunas).toEqual([])
        expect(c.recebidos).toHaveLength(1)
    })
    it('sem a coluna dos DIAS DE INSTALAÇÃO (20261224000002): regrava sem ela, o resto fica, e só a instalação é nomeada', async () => {
        const SEM_INSTALACAO = { code: 'PGRST204', message: "Could not find the 'dias_instalacao' column of 'budgets' in the schema cache" }
        const b = banco([{ data: null, error: SEM_INSTALACAO }, { data: { id: 'o1' }, error: null }])
        const r = await gravarComPrevisao({ notes: 'x', delivery_forecast: '2027-02-10', dias_instalacao: 7 }, b.gravar)
        expect(r.error).toBeNull()
        expect(r.semEstrutura).toBe(false)
        expect(r.semColunas).toEqual(['dias_instalacao'])
        expect(b.recebidos[1]).toEqual({ notes: 'x', delivery_forecast: '2027-02-10' })
        expect(AVISO_INSTALACAO_NAO_GRAVADA).toContain('20261224000002')
    })
    it('sem as TRÊS colunas novas: tira uma de cada vez, e as três são nomeadas', async () => {
        const erro = (c: string) => ({ code: '42703', message: `column "${c}" of relation "budgets" does not exist` })
        const b = banco([{ data: null, error: erro('delivery_forecast') }, { data: null, error: erro('parcelamento_com_entrada') }, { data: null, error: erro('dias_instalacao') }, { data: { id: 'o1' }, error: null }])
        const r = await gravarComPrevisao({ notes: 'x', delivery_forecast: '2027-02-10', parcelamento_com_entrada: true, dias_instalacao: 3 }, b.gravar)
        expect(r.error).toBeNull()
        expect(r.semColunas).toEqual(['delivery_forecast', 'parcelamento_com_entrada', 'dias_instalacao'])
        expect(b.recebidos[3]).toEqual({ notes: 'x' })
    })
    it('os dias de instalação vazios são nulos (não informados), nunca um default; só o inteiro de 1 a 365 é gravado', () => {
        for (const vazio of [null, undefined, '']) expect(diasDeInstalacaoParaGravar(vazio)).toBeNull()
        expect(diasDeInstalacaoParaGravar(1)).toBe(1)
        expect(diasDeInstalacaoParaGravar(365)).toBe(365)
        expect(diasDeInstalacaoParaGravar('12')).toBe(12)
        for (const fora of [0, -1, 366, 2.5, 'abc']) expect(diasDeInstalacaoParaGravar(fora)).toBeNull()
    })
    it('a data vazia é nula (não informada), nunca uma data inventada; e o aviso nomeia a migração', () => {
        expect(previsaoParaGravar(null)).toBeNull()
        expect(previsaoParaGravar(undefined)).toBeNull()
        expect(previsaoParaGravar({ format: (f: string) => (f === 'YYYY-MM-DD' ? '2027-02-10' : 'errado') })).toBe('2027-02-10')
        expect(AVISO_PREVISAO_SEM_ESTRUTURA).toContain('20261224000001')
    })
})
