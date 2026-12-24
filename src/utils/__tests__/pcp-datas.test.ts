/**
 * AS DATAS DO PCP (dono do produto, 24/12/2026): "vidro [...] deve ser comprado 25 dias antes [...] Ele vai chegar a 10 dias antes, 5 dias antes
 * da entrega. Vai ser encaixilhado [...] O perfil já de PVC ele precisa de estar na empresa, né, em 30 dias. Então ele tem que ser comprado em 50
 * dias." O módulo é puro: `hoje` entra como argumento, e cada caso usa os números do pedido.
 */
import {
    AVISO_ESTRUTURA_AUSENTE, DIAS_DA_JANELA_PROXIMA, dataBR, dataValida, diasAntes, diasAte, ehEstruturaAusente, hojeEmSaoPaulo,
    calendarioDoPeriodo, marcosDaCategoria, montarCalendario, periodoPadrao, resumoDasCompras, situacaoDaData, validarPrazos, type ObraDoPcp, type PrazoDaCategoria,
} from '@/utils/pcp/datas-do-pcp'

const VIDRO: PrazoDaCategoria = { categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: 5 }
const PERFIL: PrazoDaCategoria = { categoria: 'PERFIL', diasCompra: 50, diasRecebimento: 30, diasPreparo: null, diasCotacao: null }

describe('entrega − dias, em dias de calendário', () => {
    it('os números do pedido: vidro 25/10/5 e perfil 50/30 antes de 10/02/2027', () => {
        const m = marcosDaCategoria('2027-02-10', 'VIDRO', VIDRO, '2026-12-24')
        expect(m.compra).toEqual({ estado: 'DATA', data: '2027-01-16', situacao: 'FUTURO' })
        expect(m.recebimento).toEqual({ estado: 'DATA', data: '2027-01-31', situacao: 'FUTURO' })
        expect(m.preparo).toEqual({ estado: 'DATA', data: '2027-02-05', situacao: 'FUTURO' })
        const p = marcosDaCategoria('2027-02-10', 'PERFIL', PERFIL, '2026-12-24')
        expect(p.compra).toMatchObject({ data: '2026-12-22', situacao: 'VENCIDO' })
        expect(p.recebimento).toMatchObject({ data: '2027-01-11' })
        expect(p.preparo).toEqual({ estado: 'SEM_PRAZO' })
    })
    it('atravessa mês, ano e fevereiro bissexto, e o horário de verão não muda o dia', () => {
        expect(diasAntes('2028-03-01', 1)).toBe('2028-02-29')
        expect(diasAntes('2027-03-01', 1)).toBe('2027-02-28')
        expect(diasAntes('2027-01-05', 10)).toBe('2026-12-26')
        expect(diasAntes('2026-11-05', 30)).toBe('2026-10-06')
        expect(diasAntes('2027-02-10', 0)).toBe('2027-02-10')
        expect(diasAte('2027-01-01', '2026-12-24')).toBe(8)
        expect(diasAte('2026-12-20', '2026-12-24')).toBe(-4)
    })
})

describe('vencido, hoje, próximos 7 dias, futuro', () => {
    it('as quatro situações, com as bordas da janela', () => {
        expect(situacaoDaData('2026-12-23', '2026-12-24')).toBe('VENCIDO')
        expect(situacaoDaData('2026-12-24', '2026-12-24')).toBe('HOJE')
        expect(situacaoDaData('2026-12-25', '2026-12-24')).toBe('PROXIMO')
        expect(DIAS_DA_JANELA_PROXIMA).toBe(7)
        expect(situacaoDaData('2026-12-31', '2026-12-24')).toBe('PROXIMO')
        expect(situacaoDaData('2027-01-01', '2026-12-24')).toBe('FUTURO')
    })
})

describe('o prazo ausente não é zero', () => {
    it('sem prazo da categoria, os três marcos são SEM_PRAZO — e 0 dias é o próprio dia da entrega', () => {
        const sem = marcosDaCategoria('2027-02-10', 'FERRAGENS', undefined, '2026-12-24')
        expect([sem.compra, sem.recebimento, sem.preparo]).toEqual([{ estado: 'SEM_PRAZO' }, { estado: 'SEM_PRAZO' }, { estado: 'SEM_PRAZO' }])
        const zero = marcosDaCategoria('2027-02-10', 'FERRAGENS', { categoria: 'FERRAGENS', diasCompra: 0, diasRecebimento: null, diasPreparo: null, diasCotacao: 0 }, '2026-12-24')
        expect(zero.compra).toMatchObject({ estado: 'DATA', data: '2027-02-10' })
        expect(zero.recebimento).toEqual({ estado: 'SEM_PRAZO' })
        // 0 dias de cotação: a cotação começa no próprio dia do limite de compra
        expect(zero.cotacao).toMatchObject({ estado: 'DATA', data: '2027-02-10' })
        expect(sem.cotacao).toEqual({ estado: 'SEM_PRAZO' })
    })
    // 24/12/2026: "eu preciso de 5 dias para fazer um orçamento de vidro" — o início da cotação = limite de compra − dias de cotação
    it('a cotação conta a partir do LIMITE DE COMPRA: vidro com compra 25 e cotação 5 começa 30 dias antes da entrega; sem cotação ou sem compra, SEM_PRAZO', () => {
        expect(marcosDaCategoria('2027-02-10', 'VIDRO', VIDRO, '2026-12-24').cotacao).toEqual({ estado: 'DATA', data: '2027-01-11', situacao: 'FUTURO' })
        expect(marcosDaCategoria('2027-02-10', 'PERFIL', PERFIL, '2026-12-24').cotacao).toEqual({ estado: 'SEM_PRAZO' })
        expect(marcosDaCategoria('2027-02-10', 'X', { categoria: 'X', diasCompra: null, diasRecebimento: 3, diasPreparo: null, diasCotacao: 5 }, '2026-12-24').cotacao).toEqual({ estado: 'SEM_PRAZO' })
        expect(marcosDaCategoria('2026-12-30', 'VIDRO', VIDRO, '2026-12-24').cotacao).toMatchObject({ data: '2026-11-30', situacao: 'VENCIDO' })
    })
})

describe('o calendário: os dias em linha, o cliente ao lado do dia', () => {
    const obra = (vendaId: string, cliente: string | null, entrega: string): ObraDoPcp => ({ vendaId, codigoDaVenda: `VD-${vendaId}`, cliente, entrega, itens: [] })
    it('uma linha por dia de entrega, do mais cedo ao mais tarde; as obras do dia pelo nome; uma coluna por categoria, na ordem dada', () => {
        const dias = montarCalendario(
            [obra('3', 'Zeca', '2027-02-10'), obra('1', 'Ana', '2027-01-20'), obra('2', 'Bruno', '2027-02-10')],
            ['PERFIL', 'VIDRO', 'FERRAGENS'], [VIDRO, PERFIL], '2026-12-24',
        )
        expect(dias.map((d) => d.data)).toEqual(['2027-01-20', '2027-02-10'])
        expect(dias[1].obras.map((o) => o.cliente)).toEqual(['Bruno', 'Zeca'])
        expect(dias[1].obras[0].marcos.map((m) => m.categoria)).toEqual(['PERFIL', 'VIDRO', 'FERRAGENS'])
        expect(dias[1].obras[0].marcos[2].compra).toEqual({ estado: 'SEM_PRAZO' })
        expect(dias[0].situacao).toBe('FUTURO')
        expect(dias[0].obras[0].situacaoDaEntrega).toBe('FUTURO')
    })
    it('o resumo conta compra e recebimento por situação, e o SEM_PRAZO e o FUTURO em nenhuma', () => {
        // hoje 24/12: perfil compra 50 antes de 10/02 = 22/12 (vencido); vidro compra 25 antes de 18/01 = 24/12 (hoje); recebimento 10 antes = 08/01 (futuro)
        const dias = montarCalendario([obra('1', 'Ana', '2027-02-10'), obra('2', 'Bia', '2027-01-18')], ['PERFIL', 'VIDRO', 'FERRAGENS'], [VIDRO, PERFIL], '2026-12-24')
        const r = resumoDasCompras(dias)
        // Ana (10/02): perfil compra 22/12 VENCIDO, receb 11/01 FUTURO; vidro compra 16/01 FUTURO, receb 31/01 FUTURO
        // Bia (18/01): perfil compra 29/11 VENCIDO, receb 19/12 VENCIDO; vidro compra 24/12 HOJE, receb 08/01 FUTURO
        expect(r.compra).toEqual({ VENCIDO: 2, HOJE: 1, PROXIMO: 0 })
        expect(r.recebimento).toEqual({ VENCIDO: 1, HOJE: 0, PROXIMO: 0 })
    })
    it('o próximo entra no resumo', () => {
        const dias = montarCalendario([obra('1', 'Ana', '2027-01-25')], ['VIDRO'], [VIDRO], '2026-12-24')
        // vidro compra 25 antes de 25/01 = 31/12 (7 dias: PROXIMO); recebimento 15/01 (FUTURO)
        expect(resumoDasCompras(dias).compra).toEqual({ VENCIDO: 0, HOJE: 0, PROXIMO: 1 })
    })
})

describe('a entrada dos prazos', () => {
    const CAT = new Set(['PERFIL', 'VIDRO', 'FERRAGENS'])
    it('aceita o pedido, nulo como "não configurado", e 0 e 365 nas bordas', () => {
        const r = validarPrazos({ prazos: [
            { categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: 5 },
            { categoria: 'PERFIL', diasCompra: 365, diasRecebimento: 30, diasPreparo: null, diasCotacao: 365 },
            { categoria: 'FERRAGENS', diasCompra: 0, diasCotacao: 0 },
        ] }, CAT)
        expect(r).toEqual({ ok: true, prazos: [
            { categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: 5 },
            { categoria: 'PERFIL', diasCompra: 365, diasRecebimento: 30, diasPreparo: null, diasCotacao: 365 },
            { categoria: 'FERRAGENS', diasCompra: 0, diasRecebimento: null, diasPreparo: null, diasCotacao: 0 },
        ] })
    })
    it.each([
        [{ prazos: [] }, 'Envie a lista de prazos'],
        [{}, 'Envie a lista de prazos'],
        [null, 'Envie a lista de prazos'],
        [{ prazos: ['x'] }, 'Cada prazo tem de ser um objeto'],
        [{ prazos: [{ categoria: 'OUTRA' }] }, 'A categoria "OUTRA" não está no catálogo'],
        [{ prazos: [{ categoria: 'VIDRO' }, { categoria: 'VIDRO' }] }, 'A categoria VIDRO veio duas vezes'],
        [{ prazos: [{ categoria: 'VIDRO', tenant_id: 'x' }] }, 'Campo desconhecido "tenant_id"'],
        [{ prazos: [{ categoria: 'VIDRO', diasCompra: -1 }] }, 'VIDRO: os dias de compra têm de ser um número inteiro de 0 a 365'],
        [{ prazos: [{ categoria: 'VIDRO', diasRecebimento: 366 }] }, 'VIDRO: os dias de recebimento'],
        [{ prazos: [{ categoria: 'VIDRO', diasPreparo: 2.5 }] }, 'VIDRO: os dias de preparo'],
        [{ prazos: [{ categoria: 'VIDRO', diasCompra: '25' }] }, 'VIDRO: os dias de compra'],
        [{ prazos: [{ categoria: 'VIDRO', diasCompra: 10, diasRecebimento: 25 }] }, 'VIDRO: a compra (10 dias antes) tem de vir antes do recebimento (25 dias antes)'],
        [{ prazos: [{ categoria: 'VIDRO', diasRecebimento: 5, diasPreparo: 10 }] }, 'VIDRO: o recebimento (5 dias antes) tem de vir antes do preparo (10 dias antes)'],
        [{ prazos: [{ categoria: 'VIDRO', diasCompra: 5, diasPreparo: 10 }] }, 'VIDRO: a compra (5 dias antes) tem de vir antes do preparo (10 dias antes)'],
        [{ prazos: [{ categoria: 'VIDRO', diasCompra: 25, diasCotacao: 366 }] }, 'VIDRO: os dias de cotação têm de ser um número inteiro de 0 a 365'],
        [{ prazos: [{ categoria: 'VIDRO', diasCompra: 25, diasCotacao: -1 }] }, 'VIDRO: os dias de cotação'],
        [{ prazos: [{ categoria: 'VIDRO', diasRecebimento: 10, diasCotacao: 5 }] }, 'VIDRO: a cotação conta a partir do limite de compra — configure a compra antes dos dias de cotação.'],
    ])('recusa com nome: %j', (corpo, frase) => {
        const r = validarPrazos(corpo, CAT)
        expect(r.ok).toBe(false)
        if (!r.ok) expect(r.erro).toContain(frase)
    })
    it('a ordem igual é aceita (15/15/15), e mais de 100 itens é recusa', () => {
        expect(validarPrazos({ prazos: [{ categoria: 'VIDRO', diasCompra: 15, diasRecebimento: 15, diasPreparo: 15 }] }, CAT).ok).toBe(true)
        expect(validarPrazos({ prazos: Array.from({ length: 101 }, () => ({ categoria: 'VIDRO' })) }, CAT)).toEqual({ ok: false, erro: 'No máximo 100 categorias por vez.' })
    })
})

describe('as pequenas', () => {
    it('a data válida, a data em português, o hoje de São Paulo, e a estrutura ausente', () => {
        expect(dataValida('2027-02-10')).toBe('2027-02-10')
        expect(dataValida('2027-02-30')).toBeNull()
        expect(dataValida('10/02/2027')).toBeNull()
        expect(dataValida(null)).toBeNull()
        expect(dataBR('2027-02-10')).toBe('10/02/2027')
        // 03:00 UTC de 25/12 ainda é 24/12 em São Paulo
        expect(hojeEmSaoPaulo(new Date('2026-12-25T02:59:00Z'))).toBe('2026-12-24')
        expect(hojeEmSaoPaulo(new Date('2026-12-25T03:00:00Z'))).toBe('2026-12-25')
        for (const code of ['42703', 'PGRST204', '42P01', 'PGRST205']) expect(ehEstruturaAusente({ code })).toBe(true)
        for (const e of [{ code: '23514' }, { code: 'PGRST116' }, null, 'x']) expect(ehEstruturaAusente(e)).toBe(false)
        expect(AVISO_ESTRUTURA_AUSENTE).toContain('ainda não foi aplicada')
    })
})

describe('o calendário sempre existe (24/12/2026): um dia por linha no período, com ou sem obra', () => {
    const obra = (vendaId: string, cliente: string, entrega: string): ObraDoPcp => ({ vendaId, codigoDaVenda: null, cliente, entrega, itens: [] })
    it('o período padrão: 7 dias antes de hoje a 60 depois; o deslocamento anda em dias', () => {
        expect(periodoPadrao('2026-12-24')).toEqual({ inicio: '2026-12-17', fim: '2027-02-22' })
        expect(periodoPadrao('2026-12-24', 30)).toEqual({ inicio: '2027-01-16', fim: '2027-03-24' })
        expect(periodoPadrao('2026-12-24', -30)).toEqual({ inicio: '2026-11-17', fim: '2027-01-23' })
    })
    it('todos os dias do período, em ordem, sem obra vazios; as obras no dia delas; as de fora contadas antes e depois', () => {
        const c = calendarioDoPeriodo(
            [obra('1', 'Ana', '2026-12-26'), obra('2', 'Bia', '2026-12-26'), obra('3', 'Caio', '2026-12-20'), obra('4', 'Dora', '2027-01-05'), obra('5', 'Eva', '2026-12-30')],
            ['VIDRO'], [VIDRO], '2026-12-24', '2026-12-24', '2026-12-30',
        )
        expect(c.dias.map((d) => d.data)).toEqual(['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30'])
        expect(c.dias.map((d) => d.obras.map((o) => o.cliente))).toEqual([[], [], ['Ana', 'Bia'], [], [], [], ['Eva']])
        expect(c.dias[0].situacao).toBe('HOJE')
        expect(c.dias[1].situacao).toBe('PROXIMO')
        expect(c.dias[2].obras[0].marcos[0].compra).toEqual({ estado: 'DATA', data: '2026-12-01', situacao: 'VENCIDO' })
        expect(c.antes).toBe(1)
        expect(c.depois).toBe(1)
        expect(c.inicio).toBe('2026-12-24')
        expect(c.fim).toBe('2026-12-30')
    })
    it('sem obra nenhuma, os dias existem; período de um dia é uma linha; período invertido é erro', () => {
        const c = calendarioDoPeriodo([], [], [], '2026-12-24', '2026-12-17', '2027-02-22')
        expect(c.dias).toHaveLength(68)
        expect(c.dias.every((d) => d.obras.length === 0)).toBe(true)
        expect(c.dias[0].situacao).toBe('VENCIDO')
        expect(c.antes + c.depois).toBe(0)
        expect(calendarioDoPeriodo([], [], [], '2026-12-24', '2026-12-24', '2026-12-24').dias).toHaveLength(1)
        expect(() => calendarioDoPeriodo([], [], [], '2026-12-24', '2026-12-25', '2026-12-24')).toThrow('período invertido')
    })
})
