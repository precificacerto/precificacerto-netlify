/**
 * AS DATAS DO PCP (dono do produto, 24/12/2026): "vidro [...] deve ser comprado 25 dias antes [...] Ele vai chegar a 10 dias antes, 5 dias antes
 * da entrega. Vai ser encaixilhado [...] O perfil já de PVC ele precisa de estar na empresa, né, em 30 dias. Então ele tem que ser comprado em 50
 * dias." O módulo é puro: `hoje` entra como argumento, e cada caso usa os números do pedido.
 */
import {
    AVISO_ESTRUTURA_AUSENTE, DIAS_DA_JANELA_PROXIMA, dataBR, dataValida, diasAntes, diasAte, ehEstruturaAusente, hojeEmSaoPaulo,
    cronogramaDaObra, diaDaSemana, marcosDaCategoria, montarCalendario, recusaDoFimManual, validarAdicional, TAMANHO_MAXIMO_DO_ADICIONAL, DIAS_DE_INSTALACAO_PADRAO, diaUtilAnterior, ehFimDeSemana, resumoDasCompras, situacaoDaData, validarFimManual, validarPrazos, type ObraDoPcp, type PrazoDaCategoria,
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

// 25/12/2026 (dono do produto): "a entrega [...] a instalação: se for 5 dias, [...] os 5 dias anteriores à entrega. E a produção, que representa a
// finalização dentro da empresa, vai ser aquele último dia [...] A partir desse dia conta como se fosse uma engenharia reversa."
// 26/12/2026 (dono do produto): "a data que foi inserida lá nos orçamentos [...] é a data que vai estar aqui como finalização da obra [...] sempre
// existem percalços que se estendem. E a finalização da obra considera 5 dias a mais, em média. Lembrando que não se trabalha no sábado e no domingo."
describe('o cronograma da obra: finalização da obra → instalação em dias úteis → finalização da produção → recebimento → compra → cotação', () => {
    const PERFIL: PrazoDaCategoria = { categoria: 'PERFIL', diasCompra: 48, diasRecebimento: 35, diasPreparo: 20, diasCotacao: 5 }
    it('a obra finaliza numa SEGUNDA (12/04) com 5 dias úteis: a instalação de terça 06/04 a segunda 12/04, e a produção finaliza na segunda anterior (05/04)', () => {
        expect(cronogramaDaObra('2027-04-12', 5, null)).toEqual({
            entrega: '2027-04-12', diasDaInstalacao: ['2027-04-06', '2027-04-07', '2027-04-08', '2027-04-09', '2027-04-12'], inicioInstalacao: '2027-04-06', fimInstalacao: '2027-04-12',
            diasDeInstalacao: 5, instalacaoPadrao: false, fimProducao: '2027-04-05', fimProducaoCalculado: '2027-04-05', fimProducaoManual: false,
        })
    })
    it('quinta 15/04 com 5 dias úteis: sábado e domingo pulados (09, 12, 13, 14, 15/04), a produção finaliza na quinta 08/04; os prazos contam em dias CORRIDOS dela', () => {
        const c = cronogramaDaObra('2027-04-15', 5, null)
        expect([c.diasDaInstalacao, c.fimProducao]).toEqual([['2027-04-09', '2027-04-12', '2027-04-13', '2027-04-14', '2027-04-15'], '2027-04-08'])
        const m = marcosDaCategoria(c.fimProducao, 'PERFIL', PERFIL, '2026-12-25')
        expect([m.preparo, m.recebimento, m.compra, m.cotacao].map((x) => (x.estado === 'DATA' ? x.data : null))).toEqual(['2027-03-19', '2027-03-04', '2027-02-19', '2027-02-14'])
    })
    it('1 dia útil numa segunda: a instalação é a própria segunda, e a produção finaliza na sexta; a obra num sábado instala até a sexta', () => {
        expect(cronogramaDaObra('2027-04-12', 1, null)).toMatchObject({ diasDaInstalacao: ['2027-04-12'], fimProducao: '2027-04-09' })
        expect(cronogramaDaObra('2027-04-17', 5, null)).toMatchObject({ diasDaInstalacao: ['2027-04-12', '2027-04-13', '2027-04-14', '2027-04-15', '2027-04-16'], fimProducao: '2027-04-09' })
        expect(cronogramaDaObra('2027-04-18', 2, null)).toMatchObject({ diasDaInstalacao: ['2027-04-15', '2027-04-16'], fimProducao: '2027-04-14' })
    })
    it('SEM os dias de instalação (nulo, ou inválidos): vale o PADRÃO de 5 dias úteis, marcado como padrão (não como dado da obra)', () => {
        expect(DIAS_DE_INSTALACAO_PADRAO).toBe(5)
        for (const sem of [null, 0, -2, 2.5]) {
            expect(cronogramaDaObra('2027-04-12', sem, null)).toMatchObject({ diasDeInstalacao: 5, instalacaoPadrao: true, inicioInstalacao: '2027-04-06', fimProducao: '2027-04-05' })
        }
        expect(cronogramaDaObra('2027-04-12', 3, null)).toMatchObject({ diasDeInstalacao: 3, instalacaoPadrao: false, fimProducao: '2027-04-07' })
        const m = marcosDaCategoria(cronogramaDaObra('2027-04-15', null, null).fimProducao, 'PERFIL', PERFIL, '2026-12-25')
        expect(m.compra).toMatchObject({ data: '2027-02-19' })
    })
    it('ehFimDeSemana e diaUtilAnterior', () => {
        expect(['2027-04-09', '2027-04-10', '2027-04-11', '2027-04-12'].map(ehFimDeSemana)).toEqual([false, true, true, false])
        expect([diaUtilAnterior('2027-04-12'), diaUtilAnterior('2027-04-13'), diaUtilAnterior('2027-04-11')]).toEqual(['2027-04-09', '2027-04-12', '2027-04-09'])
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

// 26/12/2026 (dono do produto): "essa data [o fim da produção] pode ser alterada manualmente"; "não pode cair depois do término da instalação"
describe('o fim da produção manual no cronograma, a recusa e a validação do corpo', () => {
    it('a data manual substitui a calculada (que continua ao lado); a instalação não muda; a manual inválida é ignorada', () => {
        expect(cronogramaDaObra('2027-04-15', 5, '2027-04-01')).toMatchObject({
            inicioInstalacao: '2027-04-09', fimInstalacao: '2027-04-15', fimProducao: '2027-04-01', fimProducaoCalculado: '2027-04-08', fimProducaoManual: true,
        })
        // o manual prevalece também sobre o padrão
        expect(cronogramaDaObra('2027-04-15', null, '2027-04-14')).toMatchObject({ fimProducao: '2027-04-14', fimProducaoCalculado: '2027-04-08', fimProducaoManual: true, instalacaoPadrao: true })
        expect(cronogramaDaObra('2027-04-15', 5, '2027-02-30')).toMatchObject({ fimProducao: '2027-04-08', fimProducaoManual: false })
        const m = marcosDaCategoria(cronogramaDaObra('2027-04-15', 5, '2027-04-01').fimProducao, 'PERFIL', { categoria: 'PERFIL', diasCompra: 48, diasRecebimento: 35, diasPreparo: 20, diasCotacao: 5 }, '2026-12-25')
        expect([m.compra, m.cotacao].map((x) => (x.estado === 'DATA' ? x.data : null))).toEqual(['2027-02-12', '2027-02-07'])
    })
    it('a recusa: depois da entrega (o término da instalação) é recusada com as duas datas; no próprio dia e antes vale', () => {
        expect(recusaDoFimManual('2027-04-16', '2027-04-15')).toBe('O fim da produção (16/04/2027) não pode cair depois da finalização da obra (15/04/2027).')
        expect(recusaDoFimManual('2027-04-15', '2027-04-15')).toBeNull()
        expect(recusaDoFimManual('2027-04-01', '2027-04-15')).toBeNull()
    })
    it('o corpo: { vendaId, data } com a data AAAA-MM-DD ou nula; campo a mais, venda inválida e data fora da forma são recusados', () => {
        const V = '11111111-1111-4111-8111-111111111111'
        expect(validarFimManual({ vendaId: V, data: '2027-04-01' })).toEqual({ ok: true, fim: { vendaId: V, data: '2027-04-01' } })
        expect(validarFimManual({ vendaId: V, data: null })).toEqual({ ok: true, fim: { vendaId: V, data: null } })
        expect(validarFimManual({ vendaId: V, data: '2027-04-01', tenant_id: 'x' }).erro).toBe('Campo não aceito: tenant_id.')
        expect(validarFimManual({ vendaId: 'v1', data: null }).erro).toBe('A venda (vendaId) é obrigatória.')
        for (const data of ['2027-02-30', ' 2027-04-01', '01/04/2027', undefined, 3]) {
            expect(validarFimManual({ vendaId: V, data }).erro).toBe('A data do fim da produção é inválida (AAAA-MM-DD, ou nula para voltar à calculada).')
        }
        for (const corpo of [null, [], 'x'] as unknown[]) expect(validarFimManual(corpo).erro).toBe('Corpo inválido: envie { vendaId, data }.')
    })
})

describe('o calendário: os dias em linha, o cliente ao lado do dia', () => {
    const obra = (vendaId: string, cliente: string | null, entrega: string): ObraDoPcp => ({ vendaId, codigoDaVenda: `VD-${vendaId}`, cliente, entrega, diasInstalacao: null, itens: [], categoriasComMaterial: null, portasSemTipo: [], fimProducaoManual: null, adicional: null })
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
        // hoje 24/12, sem dias de instalação (o padrão de 5 dias úteis): perfil compra 50 antes da produção; vidro compra 25 antes; recebimento 10 antes
        const dias = montarCalendario([obra('1', 'Ana', '2027-02-10'), obra('2', 'Bia', '2027-01-25')], ['PERFIL', 'VIDRO', 'FERRAGENS'], [VIDRO, PERFIL], '2026-12-24')
        const r = resumoDasCompras(dias)
        // Ana (obra qua 10/02, produção qua 03/02): perfil compra 14/12 VENCIDO, receb 04/01 FUTURO; vidro compra 09/01 FUTURO, receb 24/01 FUTURO
        // Bia (obra seg 25/01, produção seg 18/01): perfil compra 29/11 VENCIDO, receb 19/12 VENCIDO; vidro compra 24/12 HOJE, receb 08/01 FUTURO
        expect(r.compra).toEqual({ VENCIDO: 2, HOJE: 1, PROXIMO: 0 })
        expect(r.recebimento).toEqual({ VENCIDO: 1, HOJE: 0, PROXIMO: 0 })
    })
    it('o próximo entra no resumo', () => {
        // obra seg 01/02, produção seg 25/01: vidro compra 25 antes = 31/12 (7 dias: PROXIMO); recebimento 15/01 (FUTURO)
        const dias = montarCalendario([obra('1', 'Ana', '2027-02-01')], ['VIDRO'], [VIDRO], '2026-12-24')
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

describe('o dia da semana (25/12/2026: "a data, o dia da semana, o cliente")', () => {
    it('os sete dias, em português, sem fuso', () => {
        expect(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'].map(diaDaSemana))
            .toEqual(['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'])
        expect(diaDaSemana('2027-03-03')).toBe('qua')
        expect(diaDaSemana('2028-02-29')).toBe('ter')
    })
})

// 26/12/2026: o item adicional — "escrever alguma coisa importante que eu sei que aquele pedido tem. E aí a gente consegue mensurar com a data"
describe('validarAdicional: o corpo do item adicional', () => {
    const V = '11111111-1111-4111-8111-111111111111'
    it('aceita a descrição (sem os espaços das pontas), a data de compra e a de recebimento opcional (vazia ou nula = a de compra)', () => {
        expect(validarAdicional({ vendaId: V, descricao: '  Fechadura  ', limiteCompra: '2027-01-10', limiteRecebimento: '2027-01-20' })).toEqual({ ok: true, vendaId: V, item: { descricao: 'Fechadura', limiteCompra: '2027-01-10', limiteRecebimento: '2027-01-20' } })
        for (const r of [null, '', undefined]) expect(validarAdicional({ vendaId: V, descricao: 'X', limiteCompra: '2027-01-10', limiteRecebimento: r })).toMatchObject({ ok: true, item: { limiteRecebimento: null } })
        expect(validarAdicional({ vendaId: V, descricao: 'x'.repeat(500), limiteCompra: '2027-01-10' }).ok).toBe(true)
        // o recebimento no mesmo dia da compra vale
        expect(validarAdicional({ vendaId: V, descricao: 'X', limiteCompra: '2027-01-10', limiteRecebimento: '2027-01-10' }).ok).toBe(true)
    })
    it('recusa com a frase: corpo, campo a mais, venda, descrição vazia ou longa, compra ausente ou inválida, recebimento inválido ou antes da compra', () => {
        const erro = (c: unknown) => (validarAdicional(c) as { erro?: string }).erro
        expect(erro(null)).toBe('Corpo inválido: envie { vendaId, descricao, limiteCompra, limiteRecebimento }.')
        expect(erro({ vendaId: V, descricao: 'X', limiteCompra: '2027-01-10', tenant_id: 't' })).toBe('Campo não aceito: tenant_id.')
        expect(erro({ vendaId: 'v', descricao: 'X', limiteCompra: '2027-01-10' })).toBe('A venda (vendaId) é obrigatória.')
        for (const d of ['', '   ', null, 3]) expect(erro({ vendaId: V, descricao: d, limiteCompra: '2027-01-10' })).toBe('Escreva o item adicional: o que precisa ser comprado para este pedido.')
        expect(erro({ vendaId: V, descricao: 'x'.repeat(501), limiteCompra: '2027-01-10' })).toBe('O item adicional tem 501 caracteres; o máximo é 500.')
        for (const l of [undefined, '', '10/01/2027', '2027-02-30']) expect(erro({ vendaId: V, descricao: 'X', limiteCompra: l })).toBe('Informe a data limite de compra do item adicional (AAAA-MM-DD).')
        expect(erro({ vendaId: V, descricao: 'X', limiteCompra: '2027-01-10', limiteRecebimento: '20/01/2027' })).toBe('A data limite de recebimento é inválida (AAAA-MM-DD, ou vazia para usar a de compra).')
        expect(erro({ vendaId: V, descricao: 'X', limiteCompra: '2027-01-10', limiteRecebimento: '2027-01-09' })).toBe('O recebimento (09/01/2027) não pode ser antes da compra (10/01/2027).')
        expect(TAMANHO_MAXIMO_DO_ADICIONAL).toBe(500)
    })
})
