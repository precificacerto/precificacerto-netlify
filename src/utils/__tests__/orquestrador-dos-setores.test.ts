/**
 * @jest-environment node
 *
 * PORTÃO — o ORQUESTRADOR DOS SETORES (`orquestrador.ts`, a decisão; `orquestrador-servidor.ts`, a leitura e o registro).
 * Especificação: `docs/prd/ORQUESTRADOR-AGENTES-POR-SETOR.md`, 3.1 e 4.2; os casos T vêm da seção 9.
 *
 * O banco é FALSO: cada tabela devolve o que o caso pôs nela (já filtrado), e o falso REGISTRA as tabelas consultadas e as
 * gravações — o portão afirma pelo que foi lido e gravado. O que NÃO alcança: o Postgres real (as CHECKs e as FKs da
 * migração são de `scripts/harness/orquestrador-dos-setores/`).
 */
import { decidirSetor, normalizar, respostaCurta, setoresPorGatilho, setoresPorReferencia, type EntradaDoOrquestrador, type Setor } from '@/lib/atendimentos-ia/orquestrador'

type Resposta = { data: unknown; error: { code?: string; message?: string } | null }
const mockBanco = {
    tabelas: {} as Record<string, Resposta>,
    consultadas: [] as string[],
    gravadas: [] as Array<{ tabela: string; linha: Record<string, unknown> }>,
    erroNaGravacao: null as Resposta['error'],
}
jest.mock('@/supabase/admin', () => {
    const consulta = (tabela: string) => {
        const r = () => mockBanco.tabelas[tabela] ?? { data: [], error: null }
        const q: Record<string, unknown> = {}
        for (const m of ['select', 'eq', 'in', 'not', 'gte', 'order', 'limit']) q[m] = () => q
        q.maybeSingle = async () => {
            const { data, error } = r()
            return { data: Array.isArray(data) ? (data[0] ?? null) : data, error }
        }
        q.then = (ok: (v: Resposta) => unknown, falha: (e: unknown) => unknown) => Promise.resolve(r()).then(ok, falha)
        q.insert = async (linha: Record<string, unknown>) => {
            mockBanco.gravadas.push({ tabela, linha })
            return { data: null as unknown, error: mockBanco.erroNaGravacao }
        }
        return q
    }
    return { supabaseAdmin: { from: (t: string) => { mockBanco.consultadas.push(t); return consulta(t) } } }
})

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { orquestrarEmSombra } = require('@/lib/atendimentos-ia/orquestrador-servidor') as typeof import('@/lib/atendimentos-ia/orquestrador-servidor')

const GATILHOS: EntradaDoOrquestrador['gatilhos'] = {
    COMERCIAL: ['levantamento', 'orçamento', 'atualizar', 'cópia', 'mesmos dados'],
    PRODUCAO: ['medição final', 'o que comprar', 'tem em estoque'],
    FISCAL: ['emitir nota', 'carta de correção', 'SPED'],
    FINANCEIRO: ['fluxo de caixa', 'comissão', 'a receber'],
}
const TODOS: Setor[] = ['COMERCIAL', 'PRODUCAO', 'FISCAL', 'FINANCEIRO']
const entrada = (texto: string, sobre: Partial<EntradaDoOrquestrador> = {}): EntradaDoOrquestrador => ({
    texto, soMidia: false, permitidos: TODOS, gatilhos: GATILHOS, perguntaAberta: null, setorAtivo: null, ...sobre,
})

describe('(1) as peças: normalização, resposta curta, referência e gatilho', () => {
    it('normalizar tira acento, maiúscula e pontuação', () => {
        expect(normalizar('Orçamento  Nº 31, MEDIÇÃO!')).toBe('orcamento n 31 medicao')
    })

    it('resposta curta: "sim", uma palavra, só mídia; frase de pedido não', () => {
        expect([respostaCurta('Sim', false), respostaCurta('pode ser', false), respostaCurta('', true), respostaCurta('Canoas', false)]).toEqual([true, true, true, true])
        expect(respostaCurta('atualizar o 31 por favor', false)).toBe(false)
        expect(respostaCurta('Porto Alegre', false)).toBe(false)
    })

    it('referência: levantamento/orçamento N é COMERCIAL, com erro de digitação de até 2 letras', () => {
        expect(setoresPorReferencia('atualizar o orçamento 31')).toEqual(['COMERCIAL'])
        expect(setoresPorReferencia('levantametno 39')).toEqual(['COMERCIAL'])
        expect(setoresPorReferencia('orçlamento 12')).toEqual(['COMERCIAL'])
        // sem número não é referência: é palavra solta (o gatilho decide)
        expect(setoresPorReferencia('quero um orçamento')).toEqual([])
    })

    it('referência: pedido N com medição é PRODUCAO; nota/NF/SPED é FISCAL; pedido sem medição nem compra não é PRODUCAO', () => {
        expect(setoresPorReferencia('chegou a medição do pedido 12')).toEqual(['PRODUCAO'])
        expect(setoresPorReferencia('a NF do pedido 12')).toEqual(['FISCAL'])
        expect(setoresPorReferencia('qual o prazo do pedido 12')).toEqual([])
    })

    it('gatilho casa por palavra inteira, sem acento: "comissão" casa, "comissionado" não', () => {
        expect(setoresPorGatilho('quanto deu a comissao do mes', GATILHOS)).toEqual(['FINANCEIRO'])
        expect(setoresPorGatilho('o comissionado ligou', GATILHOS)).toEqual([])
        expect(setoresPorGatilho('preciso emitir nota', GATILHOS)).toEqual(['FISCAL'])
    })
})

describe('(2) a ordem de decisão (seção 3.1)', () => {
    it('R0: sem setor nenhum é SEM_PERMISSAO, sem setor pretendido', () => {
        expect(decidirSetor(entrada('oi', { permitidos: [] }))).toEqual({ setor: null, regra: 'SEM_PERMISSAO', setorPretendido: null })
    })

    it('UNICO: com um setor só, tudo vai a ele — mesmo um gatilho de outro setor (o vendedor de hoje não muda)', () => {
        for (const t of ['emitir nota do pedido 12', 'sim', 'fluxo de caixa'])
            expect([t, decidirSetor(entrada(t, { permitidos: ['COMERCIAL'] }))]).toEqual([t, { setor: 'COMERCIAL', regra: 'UNICO', setorPretendido: null }])
    })

    it('R1 vem antes de tudo: "sim" com pergunta aberta do COMERCIAL vai ao COMERCIAL, mesmo com setor ativo FISCAL', () => {
        expect(decidirSetor(entrada('sim', { perguntaAberta: 'COMERCIAL', setorAtivo: 'FISCAL' }))).toEqual({ setor: 'COMERCIAL', regra: 'PERGUNTA_ABERTA', setorPretendido: null })
    })

    it('R1 não captura frase de pedido: "emitir nota do pedido 12" com pergunta aberta do COMERCIAL vai por referência ao FISCAL', () => {
        expect(decidirSetor(entrada('emitir nota do pedido 12', { perguntaAberta: 'COMERCIAL' }))).toEqual({ setor: 'FISCAL', regra: 'REFERENCIA', setorPretendido: null })
    })

    it('R2 antes de R3: "atualizar levantamento 31" é REFERENCIA', () => {
        expect(decidirSetor(entrada('atualizar levantamento 31'))).toEqual({ setor: 'COMERCIAL', regra: 'REFERENCIA', setorPretendido: null })
    })

    it('R3: gatilho de um setor só decide', () => {
        expect(decidirSetor(entrada('me passa o fluxo de caixa'))).toEqual({ setor: 'FINANCEIRO', regra: 'GATILHO', setorPretendido: null })
    })

    it('R3 com dois setores permitidos casando não decide: cai no setor ativo, ou em NENHUM', () => {
        const t = 'comissão e carta de correção'
        expect(decidirSetor(entrada(t, { setorAtivo: 'FINANCEIRO' }))).toEqual({ setor: 'FINANCEIRO', regra: 'SETOR_ATIVO', setorPretendido: null })
        expect(decidirSetor(entrada(t))).toEqual({ setor: null, regra: 'NENHUM', setorPretendido: null })
    })

    it('R4: sem referência nem gatilho, continua no setor ativo', () => {
        expect(decidirSetor(entrada('e o de ontem?', { setorAtivo: 'PRODUCAO' }))).toEqual({ setor: 'PRODUCAO', regra: 'SETOR_ATIVO', setorPretendido: null })
    })

    it('um setor sem permissão nunca é escolhido: se SÓ ele casa, é SEM_PERMISSAO com o setor pretendido', () => {
        expect(decidirSetor(entrada('emitir nota', { permitidos: ['COMERCIAL', 'FINANCEIRO'] }))).toEqual({ setor: null, regra: 'SEM_PERMISSAO', setorPretendido: 'FISCAL' })
    })

    it('o setor ativo sem permissão não decide', () => {
        expect(decidirSetor(entrada('e agora?', { permitidos: ['COMERCIAL', 'FINANCEIRO'], setorAtivo: 'FISCAL' }))).toEqual({ setor: null, regra: 'NENHUM', setorPretendido: null })
    })
})

const PEDIDO = { tenantId: 't1', remetenteId: 'r1', conversaId: 'c1', mensagemId: 'm1', texto: 'me passa o fluxo de caixa', soMidia: false, agora: new Date('2026-12-07T12:00:00Z') }
const SETORES_DA_PLATAFORMA = (implantados: Setor[]) => TODOS.map((chave) => ({ chave, implantado: implantados.includes(chave) }))

beforeEach(() => {
    mockBanco.tabelas = { orquestrador_setor: { data: SETORES_DA_PLATAFORMA(['COMERCIAL']), error: null } }
    mockBanco.consultadas = []
    mockBanco.gravadas = []
    mockBanco.erroNaGravacao = null
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => jest.restoreAllMocks())

describe('(3) orquestrarEmSombra: lê, decide e registra sem o texto', () => {
    it('o vendedor de hoje (só COMERCIAL): UNICO, duas leituras só, e a gravação traz setor, regra e modo SOMBRA — nunca o texto', async () => {
        const r = await orquestrarEmSombra(PEDIDO)
        expect(r).toEqual({ estado: 'registrado', decisao: { setor: 'COMERCIAL', regra: 'UNICO', setorPretendido: null } })
        expect(mockBanco.consultadas.sort()).toEqual(['orquestrador_atribuicao', 'orquestrador_roteamento', 'orquestrador_setor'])
        expect(mockBanco.gravadas).toEqual([{ tabela: 'orquestrador_roteamento', linha: { mensagem_id: 'm1', tenant_id: 't1', setor: 'COMERCIAL', regra: 'UNICO', setor_pretendido: null, modo: 'SOMBRA' } }])
        for (const v of Object.values(mockBanco.gravadas[0].linha)) expect(v).not.toBe(PEDIDO.texto)
    })

    it('a atribuição de um setor NÃO implantado não vale: continua UNICO', async () => {
        mockBanco.tabelas.orquestrador_atribuicao = { data: [{ setor: 'FINANCEIRO' }], error: null }
        mockBanco.tabelas.orquestrador_setor_empresa = { data: [{ setor: 'FINANCEIRO', habilitado: true, gatilhos: null }], error: null }
        expect(await orquestrarEmSombra(PEDIDO)).toEqual({ estado: 'registrado', decisao: { setor: 'COMERCIAL', regra: 'UNICO', setorPretendido: null } })
    })

    it('setor implantado, atribuído e habilitado na empresa: entra, e o gatilho do PADRÃO vale quando o da empresa é nulo', async () => {
        mockBanco.tabelas.orquestrador_setor = { data: SETORES_DA_PLATAFORMA(['COMERCIAL', 'FINANCEIRO']), error: null }
        mockBanco.tabelas.orquestrador_atribuicao = { data: [{ setor: 'FINANCEIRO' }], error: null }
        mockBanco.tabelas.orquestrador_setor_empresa = { data: [{ setor: 'FINANCEIRO', habilitado: true, gatilhos: null }], error: null }
        mockBanco.tabelas.orquestrador_setor_padrao = { data: [{ setor: 'COMERCIAL', gatilhos: ['levantamento'] }, { setor: 'FINANCEIRO', gatilhos: ['fluxo de caixa'] }], error: null }
        mockBanco.tabelas.orcamentista_mensagem = { data: [], error: null }
        expect(await orquestrarEmSombra(PEDIDO)).toEqual({ estado: 'registrado', decisao: { setor: 'FINANCEIRO', regra: 'GATILHO', setorPretendido: null } })
    })

    it('R1 pelo banco: "sim" com a pergunta em aberto de 2 h vai ao COMERCIAL; a de 30 h expirou e não conta', async () => {
        mockBanco.tabelas.orquestrador_setor = { data: SETORES_DA_PLATAFORMA(['COMERCIAL', 'FINANCEIRO']), error: null }
        mockBanco.tabelas.orquestrador_atribuicao = { data: [{ setor: 'FINANCEIRO' }], error: null }
        mockBanco.tabelas.orquestrador_setor_empresa = { data: [{ setor: 'FINANCEIRO', habilitado: true, gatilhos: null }], error: null }
        mockBanco.tabelas.orcamentista_mensagem = { data: [], error: null }
        mockBanco.tabelas.orcamentista_pergunta_em_aberto = { data: [{ criado_em: '2026-12-07T10:00:00Z' }], error: null }
        expect(await orquestrarEmSombra({ ...PEDIDO, texto: 'sim' })).toEqual({ estado: 'registrado', decisao: { setor: 'COMERCIAL', regra: 'PERGUNTA_ABERTA', setorPretendido: null } })
        mockBanco.tabelas.orcamentista_pergunta_em_aberto = { data: [{ criado_em: '2026-12-06T06:00:00Z' }], error: null }
        expect(await orquestrarEmSombra({ ...PEDIDO, texto: 'sim' })).toEqual({ estado: 'registrado', decisao: { setor: null, regra: 'NENHUM', setorPretendido: null } })
    })

    it('R4 pelo banco: sem referência nem gatilho, vale o setor da decisão anterior desta conversa (sem contar esta mensagem)', async () => {
        mockBanco.tabelas.orquestrador_setor = { data: SETORES_DA_PLATAFORMA(['COMERCIAL', 'FINANCEIRO']), error: null }
        mockBanco.tabelas.orquestrador_atribuicao = { data: [{ setor: 'FINANCEIRO' }], error: null }
        mockBanco.tabelas.orquestrador_setor_empresa = { data: [{ setor: 'FINANCEIRO', habilitado: true, gatilhos: null }], error: null }
        mockBanco.tabelas.orcamentista_mensagem = { data: [{ id: 'm1' }, { id: 'm0' }], error: null }
        mockBanco.tabelas.orquestrador_roteamento = { data: [{ setor: 'FINANCEIRO' }], error: null }
        expect(await orquestrarEmSombra({ ...PEDIDO, texto: 'e o de ontem?' })).toEqual({ estado: 'registrado', decisao: { setor: 'FINANCEIRO', regra: 'SETOR_ATIVO', setorPretendido: null } })
        // só a própria mensagem nas últimas 24 h: não há setor ativo
        mockBanco.tabelas.orcamentista_mensagem = { data: [{ id: 'm1' }], error: null }
        expect(await orquestrarEmSombra({ ...PEDIDO, texto: 'e o de ontem?' })).toEqual({ estado: 'registrado', decisao: { setor: null, regra: 'NENHUM', setorPretendido: null } })
    })

    it('o mesmo setor SEM a linha da empresa (desligado) não entra: UNICO', async () => {
        mockBanco.tabelas.orquestrador_setor = { data: SETORES_DA_PLATAFORMA(['COMERCIAL', 'FINANCEIRO']), error: null }
        mockBanco.tabelas.orquestrador_atribuicao = { data: [{ setor: 'FINANCEIRO' }], error: null }
        mockBanco.tabelas.orquestrador_setor_empresa = { data: [], error: null }
        expect(await orquestrarEmSombra(PEDIDO)).toEqual({ estado: 'registrado', decisao: { setor: 'COMERCIAL', regra: 'UNICO', setorPretendido: null } })
    })

    it('sem a migração (PGRST205): "sem-migracao", nada gravado, e não lança', async () => {
        mockBanco.tabelas.orquestrador_setor = { data: null, error: { code: 'PGRST205', message: 'not found' } }
        expect(await orquestrarEmSombra(PEDIDO)).toEqual({ estado: 'sem-migracao' })
        expect(mockBanco.gravadas).toEqual([])
    })

    it('outra falha de leitura: "falhou", nada gravado, e o log não leva o texto', async () => {
        const erros: string[] = []
        ;(console.error as jest.Mock).mockImplementation((...a: unknown[]) => { erros.push(a.join(' ')) })
        mockBanco.tabelas.orquestrador_atribuicao = { data: null, error: { code: '57014', message: 'timeout' } }
        expect(await orquestrarEmSombra(PEDIDO)).toEqual({ estado: 'falhou' })
        expect(mockBanco.gravadas).toEqual([])
        expect(erros.join('\n')).toContain('orquestrador_atribuicao')
        expect(erros.join('\n')).not.toContain(PEDIDO.texto)
    })

    it('a gravação repetida (23505, a mesma mensagem) é aceita; outra falha na gravação é "falhou"', async () => {
        mockBanco.erroNaGravacao = { code: '23505', message: 'duplicate' }
        expect((await orquestrarEmSombra(PEDIDO)).estado).toBe('registrado')
        mockBanco.erroNaGravacao = { code: '23514', message: 'check' }
        expect((await orquestrarEmSombra(PEDIDO)).estado).toBe('falhou')
    })
})
