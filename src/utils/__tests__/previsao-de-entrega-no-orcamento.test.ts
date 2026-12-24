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
import { AVISO_PREVISAO_SEM_ESTRUTURA, gravarComPrevisao, previsaoParaGravar } from '@/utils/pcp/previsao-de-entrega'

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
    it('o método de pagamento e o "válido até" na mesma linha, o válido à borda direita', () => {
        const linha = pos('data-linha-do-pagamento=""')
        const fim = pos('</Row>', linha)
        const trecho = fonte.slice(linha, fim)
        const abertura = fonte.slice(fonte.lastIndexOf('<Row', linha), linha + 80)
        expect(abertura).toContain('justify="space-between"')
        const pagamento = trecho.indexOf('name="payment_method" label="Método de Pagamento"')
        const valido = trecho.indexOf('name="expiration_date" label="Orçamento válido até"')
        expect(pagamento).toBeGreaterThan(0)
        expect(valido).toBeGreaterThan(pagamento)
        // o válido é a última coluna da linha (encostada à direita pelo space-between)
        expect(trecho.slice(valido).match(/<Col /g)).toBeNull()
        expect(trecho.match(/<Col /g)?.length).toBe(2)
    })
    it('a ordem: cliente → pagamento e validade → previsão de entrega → observação', () => {
        const cliente = pos('data-linha-do-cliente=""')
        const pagamento = pos('data-linha-do-pagamento=""')
        const previsao = pos('name="delivery_forecast" label="Previsão de entrega"')
        const observacao = pos('name="notes" label="Observação"')
        expect(cliente).toBeLessThan(pagamento)
        expect(pagamento).toBeLessThan(previsao)
        expect(previsao).toBeLessThan(observacao)
        // nenhum outro campo entre a previsão e a observação
        expect(fonte.slice(previsao, fonte.lastIndexOf('<Form.Item', observacao)).match(/<Form\.Item /g)).toBeNull()
        // a previsão vem depois da linha do pagamento fechar
        expect(fonte.indexOf('</Row>', pagamento)).toBeLessThan(previsao)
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
        expect(r).toEqual({ data: { id: 'o1' }, error: null, semEstrutura: false })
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
    it('a data vazia é nula (não informada), nunca uma data inventada; e o aviso nomeia a migração', () => {
        expect(previsaoParaGravar(null)).toBeNull()
        expect(previsaoParaGravar(undefined)).toBeNull()
        expect(previsaoParaGravar({ format: (f: string) => (f === 'YYYY-MM-DD' ? '2027-02-10' : 'errado') })).toBe('2027-02-10')
        expect(AVISO_PREVISAO_SEM_ESTRUTURA).toContain('20261224000001')
    })
})
