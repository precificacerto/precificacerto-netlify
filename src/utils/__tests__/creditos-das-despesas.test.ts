/**
 * @jest-environment node
 *
 * OS CRÉDITOS DAS DESPESAS (dono do produto, 28/12/2026): a seção "Créditos" de qualquer conta a pagar, o aviso de duplicidade, a lista "sem
 * documento" e a tela "Créditos de impostos". As regras puras (o momento de cada tributo, a matriz, o rateio, o ano de teste, o IS, a leitura
 * do XML, o quadro) e as rotas, sobre um banco fingido. O que a FUNÇÃO do banco faz (a ligação, a duplicidade do documento, a apropriação na
 * baixa) é provado no harness da migração (scripts/harness/creditos-das-despesas). Documentos, CNPJs e nomes fictícios.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { nfeFicticia } from './fixtures/nfe-ficticia'
import {
    AVISO_SEM_DOCUMENTO, MOMENTO_DO_TRIBUTO, RECUSA_DO_IS, ROTULO_DO_TIPO, TIPOS_DE_DOCUMENTO, conferirPelaMatriz, ehAnoDeTeste, exigeNumeroECnpj, fatiasPorParcela, matrizDaDespesa,
    type TipoDeDocumento,
} from '@/utils/creditos/credito-da-despesa'
import { linhasDasNotasAntigas, type ContaDaNotaAntiga } from '@/utils/creditos/creditos-das-notas-antigas'
import { corpoDoDocumento, documentoManualVazio, type DocumentoDaSecao } from '@/utils/creditos/documento-da-secao'
import { processYearEntries } from '@/utils/dre-ano-entradas'
import { LINHAS_DE_APRESENTACAO_DO_CUSTO } from '@/utils/custo-produtos-no-dre'
import { lerDocumentoDoXml } from '@/utils/creditos/documento-do-xml'
import { fraseDaDuplicidade, possiveisDuplicidades, type CandidatoDeDuplicidade } from '@/utils/creditos/duplicidade'
import { montarQuadro, mesesDoPeriodo, type LinhaComOrigem } from '@/utils/creditos/quadro-de-creditos'
import { resumirLivro } from '@/utils/creditos/livro-de-creditos'
import { extensaoDoAnexo, validarPedidoDeDocumento, validarPedidoDeDuplicidade } from '@/utils/creditos/validacao-dos-creditos'

type Linha = Record<string, unknown>
const T = '20e08592-0000-4000-8000-000000000001'
const OUTRO = '14363adf-0000-4000-8000-000000000002'
const LUZ1 = '10000000-0000-4000-8000-000000000001'
const LUZ2 = '10000000-0000-4000-8000-000000000002'
const SEM_DOC = '10000000-0000-4000-8000-000000000003'
const HOJE = '2026-12-28'

// ── as regras puras ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('o momento, a matriz, o rateio e o ano de teste', () => {
    it('ICMS, PIS e COFINS na entrada; CBS e IBS na liquidação', () => {
        expect(MOMENTO_DO_TRIBUTO).toEqual({ ICMS: 'ENTRADA', PIS: 'ENTRADA', COFINS: 'ENTRADA', CBS: 'LIQUIDACAO', IBS: 'LIQUIDACAO' })
    })

    it('o teste (01/01/2026 a 28/02/2027; até 30/12/2026, só 2026) é só para CBS e IBS, pela emissão', () => {
        expect(ehAnoDeTeste('CBS', '2026-12-05')).toBe(true)
        expect(ehAnoDeTeste('IBS', '2026-01-01')).toBe(true)
        expect(ehAnoDeTeste('CBS', '2027-01-02')).toBe(true)
        expect(ehAnoDeTeste('CBS', '2027-03-01')).toBe(false)
        expect(ehAnoDeTeste('ICMS', '2026-12-05')).toBe(false)
        expect(ehAnoDeTeste('CBS', null)).toBe(false)
    })

    it('a luz de 300 em 2 parcelas: o IBS de 20,01 vira 10,01 + 10,00 (a mesma conta do harness)', () => {
        expect(fatiasPorParcela(20.01, [150, 150])).toEqual([10.01, 10])
        expect(fatiasPorParcela(10, [150, 150])).toEqual([5, 5])
        expect(fatiasPorParcela(10, [413.33, 413.33, 413.34])).toEqual([3.33, 3.33, 3.34])
        expect(fatiasPorParcela(10, [])).toEqual([])
    })

    it('o Simples não credita nada: as cinco linhas vedadas, e o valor informado é recusado com o motivo', () => {
        const m = matrizDaDespesa('SIMPLES_NACIONAL', 'REVENDA', 'USO_CONSUMO')
        if ('recusa' in m) throw new Error(m.recusa)
        expect(m.linhas.map((l) => `${l.tributo}:${l.vedado}`)).toEqual(['ICMS:true', 'PIS:true', 'COFINS:true', 'CBS:true', 'IBS:true'])
        const r = conferirPelaMatriz({ CBS: 1 }, m)
        expect(r).toEqual({ ok: false, recusa: expect.stringContaining('CBS: No Simples Nacional e no MEI o imposto da compra não gera crédito') })
        expect(conferirPelaMatriz({}, m)).toEqual({ ok: true })
    })

    it('Lucro Real, uso e consumo: CBS e IBS creditam por padrão; ICMS e PIS/COFINS desligados por padrão, não vedados', () => {
        const m = matrizDaDespesa('LUCRO_REAL', 'REVENDA', 'USO_CONSUMO')
        if ('recusa' in m) throw new Error(m.recusa)
        expect(m.linhas.map((l) => `${l.tributo}:${l.padrao}:${l.vedado}`)).toEqual(['ICMS:false:false', 'PIS:false:false', 'COFINS:false:false', 'CBS:true:false', 'IBS:true:false'])
        expect(conferirPelaMatriz({ ICMS: 30, CBS: 10 }, m)).toEqual({ ok: true })
    })

    it('Lucro Presumido, revenda: o ICMS credita por padrão e o PIS/COFINS não (cumulativo); PIS e COFINS seguem a mesma bandeira', () => {
        const m = matrizDaDespesa('LUCRO_PRESUMIDO', 'REVENDA', 'REVENDA')
        if ('recusa' in m) throw new Error(m.recusa)
        expect(m.linhas.map((l) => `${l.tributo}:${l.padrao}:${l.vedado}`)).toEqual(['ICMS:true:false', 'PIS:false:false', 'COFINS:false:false', 'CBS:true:false', 'IBS:true:false'])
    })

    it('o Simples Híbrido veda ICMS e PIS/COFINS e deixa CBS e IBS', () => {
        const m = matrizDaDespesa('SIMPLES_HIBRIDO', 'REVENDA', 'USO_CONSUMO')
        if ('recusa' in m) throw new Error(m.recusa)
        expect(m.linhas.filter((l) => l.vedado).map((l) => l.tributo)).toEqual(['ICMS', 'PIS', 'COFINS'])
        expect(conferirPelaMatriz({ ICMS: 1 }, m)).toEqual({ ok: false, recusa: expect.stringContaining('ICMS: No Simples Híbrido') })
    })

    it('sem regime configurado, a recusa nomeia o que falta', () => {
        expect(matrizDaDespesa(null, 'REVENDA', 'USO_CONSUMO')).toEqual({ ok: false, recusa: expect.stringContaining('não tem o regime tributário configurado') })
        expect(conferirPelaMatriz({ CBS: 1 }, matrizDaDespesa('', null, 'USO_CONSUMO'))).toEqual({ ok: false, recusa: expect.stringContaining('regime tributário') })
    })

    it('o aviso de sem documento é a frase pedida', () => {
        expect(AVISO_SEM_DOCUMENTO).toBe('Sem documento fiscal: este lançamento não gera crédito de impostos.')
    })
})

describe('a validação do corpo', () => {
    const base = { contaId: LUZ1, documento: { origem: 'MANUAL', tipo: 'NF3E', numero: '778899', serie: '1', emitenteCnpj: '44.444.444/0001-91', emitidaEm: '2026-12-05', dataEntrada: '2026-12-06', destinacao: 'USO_CONSUMO', creditos: { ICMS: 30, CBS: 10, IBS: 20.01 } } }

    it('aceita a conta de luz e normaliza o CNPJ', () => {
        const v = validarPedidoDeDocumento(base, HOJE)
        if ('erro' in v) throw new Error(v.erro)
        expect(v.valor.documento).toMatchObject({ origem: 'MANUAL', emitenteCnpj: '44444444000191', creditos: { ICMS: 30, CBS: 10, IBS: 20.01 } })
    })

    it('o IS é recusado com o nome', () => {
        expect(validarPedidoDeDocumento({ ...base, documento: { ...base.documento, creditos: { IS: 5 } } }, HOJE)).toEqual({ ok: false, erro: RECUSA_DO_IS })
    })

    it('campo a mais, tributo fora da seção, meio centavo e data no futuro são recusados', () => {
        expect(validarPedidoDeDocumento({ ...base, tenant_id: OUTRO }, HOJE)).toEqual({ ok: false, erro: 'corpo: campo não aceito: tenant_id.' })
        expect(validarPedidoDeDocumento({ ...base, documento: { ...base.documento, creditos: { IPI: 1 } } }, HOJE)).toEqual({ ok: false, erro: 'creditos: campo não aceito: IPI.' })
        expect(validarPedidoDeDocumento({ ...base, documento: { ...base.documento, creditos: { CBS: 1.005 } } }, HOJE)).toEqual({ ok: false, erro: 'creditos.CBS: tem de ser um valor positivo em centavos.' })
        expect(validarPedidoDeDocumento({ ...base, documento: { ...base.documento, dataEntrada: '2026-12-29' } }, HOJE)).toEqual({ ok: false, erro: 'documento.dataEntrada: 2026-12-29 está no futuro.' })
    })

    it('o anexo: o tipo é o dos bytes, não o do nome', () => {
        expect(extensaoDoAnexo(Uint8Array.from(Buffer.from('%PDF-1.7\n')))).toBe('pdf')
        expect(extensaoDoAnexo(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg')
        expect(extensaoDoAnexo(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('png')
        expect(extensaoDoAnexo(Uint8Array.from(Buffer.from('<html>')))).toBeNull()
        const html = validarPedidoDeDocumento({ ...base, anexo: { nome: 'conta.pdf', base64: Buffer.from('<html><script>').toString('base64') } }, HOJE)
        expect(html).toEqual({ ok: false, erro: 'anexo: só PDF, JPG ou PNG (o conteúdo do arquivo não é nenhum dos três).' })
        const grande = validarPedidoDeDocumento({ ...base, anexo: { nome: 'x.pdf', base64: Buffer.alloc(2 * 1024 * 1024 + 10, 1).toString('base64') } }, HOJE)
        expect(grande).toEqual({ ok: false, erro: 'anexo: acima de 2 MB.' })
    })

    it('a nota de material vinculada não leva documento junto', () => {
        expect(validarPedidoDeDocumento({ contaId: LUZ1, estoqueNotaId: LUZ2 }, HOJE)).toEqual({ ok: true, valor: { contaId: LUZ1, documento: { origem: 'ESTOQUE', estoqueNotaId: LUZ2 }, anexo: null } })
        expect(validarPedidoDeDocumento({ contaId: LUZ1, estoqueNotaId: LUZ2, documento: base.documento }, HOJE)).toEqual({ ok: false, erro: expect.stringContaining('já é o documento') })
    })

    it('a duplicidade: as parcelas e o CNPJ', () => {
        expect(validarPedidoDeDuplicidade({ parcelas: [{ valor: 150, data: '2027-01-10' }], cnpj: '44.444.444/0001-91' })).toEqual({ ok: true, valor: { parcelas: [{ valor: 150, data: '2027-01-10' }], fornecedor: null, numero: null, cnpj: '44444444000191', ignorar: [] } })
        expect(validarPedidoDeDuplicidade({ parcelas: [] })).toEqual({ ok: false, erro: 'parcelas: de 1 a 60.' })
    })
})

describe('o XML do documento', () => {
    it('a NF-e de serviço ou de uso e consumo: a identificação e a sugestão (o CST que não credita fica fora; o IS só informa)', () => {
        const xml = nfeFicticia({ numero: 55, cnpj: '22222222000191', destinatario: '99999999000191', data: '2026-12-10', itens: [
            { codigo: 'A', quantidade: 1, valorProduto: 100, icms: { cst: '00', valor: 12 }, pis: { cst: '01', valor: 1.65 }, cofins: { cst: '01', valor: 7.6 }, ibscbs: { ibs: 0.1, cbs: 0.9 }, impostoSeletivo: 3 },
            { codigo: 'B', quantidade: 1, valorProduto: 50, icms: { cst: '60', valor: 6 }, pis: { cst: '04', valor: 1 }, cofins: { cst: '04', valor: 2 } },
        ] })
        const l = lerDocumentoDoXml(xml)
        if ('motivo' in l) throw new Error(l.motivo)
        expect(l.documento).toMatchObject({ tipo: 'NFE', numero: '55', emitenteCnpj: '22222222000191', emitidaEm: '2026-12-10', destinatarioCnpj: '99999999000191',
                sugestao: { ICMS: 12, CBS: 0.9, IBS: 0.1 }, isDestacado: 3 })
        expect(l.documento.sugestao).not.toHaveProperty('IS')
        // PIS e COFINS não são sugeridos pelo destacado do fornecedor (30/12/2026): saem as aquisições, para a regra do comprador
        expect(Object.keys(l.documento.sugestao)).toEqual(['ICMS', 'CBS', 'IBS'])
        expect(l.documento.aquisicoesPisCofins).toEqual([{ base: 88, cstPis: '01', cstCofins: '01' }, { base: 44, cstPis: '04', cstCofins: '04' }])
    })

    it('NF3e, NFCom e NFS-e são recusados com o nome e o caminho do anexo; o DOCTYPE é recusado pelo leitor seguro', () => {
        expect(lerDocumentoDoXml('<NF3e><infNF3e Id="NF3e1"/></NF3e>')).toEqual({ ok: false, motivo: expect.stringMatching(/^O XML de NF3e \(energia elétrica\) ainda não é lido aqui.*anexe o PDF ou a imagem/) })
        expect(lerDocumentoDoXml('<nfcomProc><NFCom/></nfcomProc>')).toEqual({ ok: false, motivo: expect.stringContaining('NFCom (telecomunicação)') })
        expect(lerDocumentoDoXml('<CompNfse><Nfse/></CompNfse>')).toEqual({ ok: false, motivo: expect.stringContaining('NFS-e') })
        expect(lerDocumentoDoXml('<!DOCTYPE x [<!ENTITY a "b">]><NFe/>')).toEqual({ ok: false, motivo: expect.stringMatching(/^XML recusado/) })
    })
})

describe('o aviso de duplicidade', () => {
    const parcelaDeNota: CandidatoDeDuplicidade = { id: 'c1', valor: 1240, vencimento: '2026-12-31', pagoEm: null, descricao: 'NF 123-1 · Dup 001 (1/3)', categoria: 'Matéria Prima',
        referencia: { tipo: 'NOTA_DE_MATERIAL', numero: '123', serie: '1', emitente: 'Perfis Ficticios Ltda', cnpj: '11111111000191' } }
    const longe: CandidatoDeDuplicidade = { ...parcelaDeNota, id: 'c2', vencimento: '2027-01-10', referencia: null, descricao: 'outra' }
    const outroValor: CandidatoDeDuplicidade = { ...parcelaDeNota, id: 'c3', valor: 1240.06 }
    const perto: CandidatoDeDuplicidade = { ...parcelaDeNota, id: 'c4', valor: 1239.96, vencimento: '2027-01-04', referencia: null, descricao: 'Compra de perfis' }

    it('a parcela de nota com o mesmo valor, a 2 dias e o mesmo CNPJ vem primeiro; fora da tolerância não aparece', () => {
        const r = possiveisDuplicidades([{ valor: 1240, data: '2027-01-02' }], [longe, outroValor, perto, parcelaDeNota], { fornecedor: null, numero: null, cnpj: '11111111000191' })
        expect(r.map((x) => x.id)).toEqual(['c1', 'c4'])
        expect(r[0].motivos).toEqual(['o mesmo CNPJ do emitente'])
        expect(fraseDaDuplicidade(r[0])).toBe('Possível duplicidade com "NF 123-1 · Dup 001 (1/3)" (parcela da NF 123 · Perfis Ficticios Ltda), R$ 1.240,00 em 31/12/2026 — o mesmo CNPJ do emitente.')
    })

    it('sem número informado, nenhum número é procurado (o padrão vazio não casa qualquer descrição)', () => {
        const r = possiveisDuplicidades([{ valor: 1240, data: '2026-12-31' }], [perto], { fornecedor: null, numero: null, cnpj: null })
        expect(r[0].motivos).toEqual([])
        const comNumero = possiveisDuplicidades([{ valor: 1240, data: '2026-12-31' }], [parcelaDeNota], { fornecedor: 'Perfis Ficticios', numero: '123', cnpj: null })
        expect(comNumero[0].motivos).toEqual(['o fornecedor está na descrição', 'o número 123 está na descrição'])
    })
})

// ── o quadro da tela ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const L = (id: string, tributo: LinhaComOrigem['tributo'], valor: number, momento: LinhaComOrigem['momento'], status: LinhaComOrigem['status'], competencia: string | null, anoTeste = false): LinhaComOrigem =>
    ({ id, tributo, valor, momento, status, competencia, anoTeste, origem: { conta: null, documento: null, notaAntiga: null } })
const LIVRO: LinhaComOrigem[] = [
    L('a', 'ICMS', 100, 'ENTRADA', 'APROPRIADO', '2026-11-03'),
    L('b', 'ICMS', 30, 'ENTRADA', 'APROPRIADO', '2026-12-06'),
    L('c', 'ICMS', 12, 'ENTRADA', 'ESTORNADO', '2026-12-08'),
    L('d', 'PIS', 1.65, 'ENTRADA', 'APROPRIADO', '2027-01-02'),
    L('e', 'CBS', 5, 'LIQUIDACAO', 'APROPRIADO', '2027-01-09'),
    L('f', 'CBS', 5, 'LIQUIDACAO', 'APROPRIADO', '2026-12-20', true),
    L('g', 'CBS', 4.5, 'LIQUIDACAO', 'A_APROPRIAR', null, true),
    L('h', 'IBS', 7, 'LIQUIDACAO', 'A_APROPRIAR', null),
    L('i', 'CBS', 2, 'LIQUIDACAO', 'APROPRIADO', '2027-01-15'),
]

describe('o quadro de créditos', () => {
    it('os meses do período', () => {
        expect(mesesDoPeriodo('2026-11-15', '2027-02-01')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
    })

    it('o saldo inicial acumula o apropriado antes do período; o estornado não entra; o ano de teste fica à parte', () => {
        const q = montarQuadro(LIVRO, '2026-12-01', '2027-01-31')
        const icms = q.linhas.filter((l) => l.tributo === 'ICMS')
        expect(icms.map((l) => [l.mes, l.saldoInicial, l.entrada, l.liquidado, l.estornado, l.saldoDisponivel])).toEqual([
            ['2026-12', 100, 30, 0, 12, 130],
            ['2027-01', 130, 0, 0, 0, 130],
        ])
        expect(icms[0].ids).toMatchObject({ saldoInicial: ['a'], entrada: ['b'], estornado: ['c'] })
        const cbs = q.linhas.filter((l) => l.tributo === 'CBS')
        expect(cbs.map((l) => [l.mes, l.liquidado, l.saldoDisponivel])).toEqual([['2026-12', 0, 0], ['2027-01', 7, 7]])
        expect(cbs[1].ids.liquidado).toEqual(['e', 'i'])
        expect(q.anoTesteNoPeriodo).toEqual([{ mes: '2026-12', tributo: 'CBS', valor: 5, ids: ['f'] }])
        expect(q.pendentes).toEqual([
            { tributo: 'CBS', aApropriar: 0, anoTeste: 4.5, idsAApropriar: [], idsAnoTeste: ['g'] },
            { tributo: 'IBS', aApropriar: 7, anoTeste: 0, idsAApropriar: ['h'], idsAnoTeste: [] },
        ])
    })

    it('a tela soma igual à rota do livro: entrada + liquidado = apropriado; estornado, a apropriar e ano de teste iguais', () => {
        const de = '2026-12-01'; const ate = '2027-01-31'
        const q = montarQuadro(LIVRO, de, ate)
        const daRota = resumirLivro(LIVRO.filter((l) => (l.competencia && l.competencia >= de && l.competencia <= ate) || l.status === 'A_APROPRIAR'))
        for (const r of daRota) {
            if (r.periodo === 'A_APROPRIAR') {
                const p = q.pendentes.find((x) => x.tributo === r.tributo)
                expect([p?.aApropriar ?? 0, p?.anoTeste ?? 0]).toEqual([r.celula.aApropriar, r.celula.anoTeste])
                continue
            }
            const l = q.linhas.find((x) => x.mes === r.periodo && x.tributo === r.tributo)!
            expect(Math.round((l.entrada + l.liquidado) * 100) / 100).toBe(r.celula.apropriado)
            expect(q.anoTesteNoPeriodo.find((x) => x.mes === r.periodo && x.tributo === r.tributo)?.valor ?? 0).toBe(r.celula.anoTeste)
        }
        // o estornado: a rota o põe em "a apropriar"; a tela, no mês da competência — a soma é a mesma
        const estornadoDaRota = daRota.reduce((s, r) => s + r.celula.estornado, 0)
        expect(q.linhas.reduce((s, l) => s + l.estornado, 0)).toBe(estornadoDaRota)
        expect(estornadoDaRota).toBe(12)
        const totalTela = q.linhas.reduce((s, l) => s + l.entrada + l.liquidado, 0)
        const totalRota = daRota.filter((r) => r.periodo !== 'A_APROPRIAR').reduce((s, r) => s + r.celula.apropriado, 0)
        expect(Math.round(totalTela * 100)).toBe(Math.round(totalRota * 100))
        expect(Math.round(totalTela * 100)).toBe(Math.round((30 + 1.65 + 5 + 2) * 100))
    })
})

// ── as rotas, sobre um banco fingido ────────────────────────────────────────────────────────────────────────────────────────────────────────

const estado = {
    db: {} as Record<string, Linha[]>,
    rpcs: [] as Array<{ nome: string; args: Linha }>,
    rpcErro: null as Linha | null,
    uploads: [] as string[],
    removidos: [] as string[],
    chamador: { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false } as Linha | null,
    podeEditar: true,
}

function cliente() {
    return {
        rpc: (nome: string, args: Linha) => {
            estado.rpcs.push({ nome, args })
            if (estado.rpcErro) return Promise.resolve({ data: null, error: estado.rpcErro })
            return Promise.resolve({ data: { lancamentos: 2, creditos: 5, documento_id: 'd' }, error: null })
        },
        storage: {
            from: () => ({
                upload: (caminho: string) => { estado.uploads.push(caminho); return Promise.resolve({ error: null }) },
                remove: (c: string[]) => { estado.removidos.push(...c); return Promise.resolve({ error: null }) },
                createSignedUrl: () => Promise.resolve({ data: { signedUrl: 'https://assinada' }, error: null }),
            }),
        },
        from: (tabela: string) => {
            const filtros: Array<(l: Linha) => boolean> = []
            const q: Record<string, unknown> = {}
            const rodar = () => Promise.resolve({ data: (estado.db[tabela] ?? []).filter((l) => filtros.every((f) => f(l))), error: null })
            for (const m of ['select', 'order', 'range']) q[m] = () => q
            q.eq = (c: string, v: unknown) => { filtros.push((l) => l[c] === v); return q }
            q.in = (c: string, v: unknown[]) => { filtros.push((l) => v.includes(l[c])); return q }
            q.is = (c: string, v: unknown) => { filtros.push((l) => (l[c] ?? null) === v); return q }
            q.not = (c: string, _op: string, v: unknown) => { filtros.push((l) => l[c] !== v); return q }
            q.gte = (c: string, v: unknown) => { filtros.push((l) => l[c] !== null && l[c] !== undefined && String(l[c]) >= String(v)); return q }
            q.lte = (c: string, v: unknown) => { filtros.push((l) => l[c] !== null && l[c] !== undefined && String(l[c]) <= String(v)); return q }
            q.or = (expr: string) => {
                const m = /^competencia\.lte\.(.+),competencia\.is\.null$/.exec(expr)
                if (m) filtros.push((l) => l.competencia === null || String(l.competencia) <= m[1])
                return q
            }
            q.maybeSingle = () => rodar().then((r) => ({ data: (r.data as Linha[])[0] ?? null, error: null as Linha | null }))
            q.single = q.maybeSingle
            q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => rodar().then(ok, erro)
            return q
        },
    }
}

jest.mock('@/supabase/admin', () => ({ supabaseAdmin: cliente() }))
jest.mock('@/lib/get-caller-tenant', () => ({
    getCallerContext: async (_req: unknown, res: { status: (c: number) => { json: (b: unknown) => void } }) => {
        if (!estado.chamador) { res.status(401).json({ error: 'Unauthorized' }); return null }
        return estado.chamador
    },
}))
jest.mock('@/lib/permissao-do-modulo', () => ({
    podeVerModulo: async () => true,
    podeEditarModulo: async () => estado.podeEditar,
}))

/* eslint-disable @typescript-eslint/no-require-imports */
type Rota = (q: NextApiRequest, s: NextApiResponse) => Promise<unknown>
const documento = require('@/pages/api/creditos/documento').default as Rota
const semDocumento = require('@/pages/api/creditos/sem-documento').default as Rota
const quadro = require('@/pages/api/creditos/quadro').default as Rota
const livro = require('@/pages/api/creditos/livro').default as Rota
const duplicidade = require('@/pages/api/creditos/duplicidade').default as Rota
const conta = require('@/pages/api/creditos/conta').default as Rota
/* eslint-enable @typescript-eslint/no-require-imports */

async function chamar(r0: Rota, method: string, body?: unknown, query: Linha = {}) {
    const r = { status: 0, corpo: undefined as unknown as Linha }
    const res = { status(c: number) { r.status = c; return res }, json(b: Linha) { r.corpo = b; return res }, setHeader() { return res } } as unknown as NextApiResponse
    await r0({ method, body, query, cookies: {} } as unknown as NextApiRequest, res)
    return r
}

const despesa = (id: string, x: Linha = {}): Linha => ({ id, tenant_id: T, type: 'EXPENSE', amount: 150, due_date: '2027-01-10', paid_date: null, description: 'Energia', is_active: true,
    reversed_at: null, reversal_of_entry_id: null, purchase_invoice_id: null, installment_group_id: null, installment_number: null, installment_total: null, ...x })

beforeEach(() => {
    estado.db = {
        tenant_settings: [{ tenant_id: T, tax_regime: 'LUCRO_REAL', calc_type: 'REVENDA' }],
        tenants: [{ id: T, cnpj_cpf: '99.999.999/0001-91' }],
        cash_entries: [], despesa_documento: [], estoque_nota_parcela: [], credito_lancamento: [],
    }
    estado.rpcs = []; estado.rpcErro = null; estado.uploads = []; estado.removidos = []
    estado.chamador = { user_id: 'u', tenant_id: T, role: 'admin', is_super_admin: false }
    estado.podeEditar = true
})

const LUZ = { contaId: LUZ1, documento: { origem: 'MANUAL', tipo: 'NF3E', numero: '778899', serie: '1', emitenteCnpj: '44444444000191', emitenteNome: 'Energia Ficticia SA',
    emitidaEm: '2026-12-05', dataEntrada: '2026-12-06', destinacao: 'USO_CONSUMO', creditos: { ICMS: 30, CBS: 10, IBS: 20.01 }, valorTotal: 530, icmsDestacado: 30 } }

describe('POST /api/creditos/documento', () => {
    it('a conta de luz com CBS e IBS lançados à mão vai à função com a identificação, a destinação e os créditos (PIS e COFINS calculados)', async () => {
        const r = await chamar(documento, 'POST', LUZ)
        expect(r.status).toBe(200)
        expect(estado.rpcs).toEqual([{ nome: 'credito_registrar_documento', args: { p_tenant: T, p_por: 'u', p_conta: LUZ1, p_doc: {
            tipo: 'NF3E', chave: null, numero: '778899', serie: '1', emitente_cnpj: '44444444000191', emitente_nome: 'Energia Ficticia SA', emitida_em: '2026-12-05',
            // a energia elétrica credita PIS/COFINS no Lucro Real (art. 3º III), calculado: (530 − ICMS 30) × 1,65% e × 7,6%
            valor_total: 530, origem: 'MANUAL', data_entrada: '2026-12-06', destinacao: 'USO_CONSUMO', creditos: { ICMS: 30, CBS: 10, IBS: 20.01, PIS: 8.25, COFINS: 38 } } } }])
    })

    it('o Simples não gera crédito: recusado pela matriz antes da função', async () => {
        estado.db.tenant_settings = [{ tenant_id: T, tax_regime: 'SIMPLES_NACIONAL', calc_type: 'REVENDA' }]
        const r = await chamar(documento, 'POST', LUZ)
        expect(r.status).toBe(409)
        expect(String(r.corpo.error)).toMatch(/^ICMS, CBS, IBS: No Simples Nacional/)
        expect(estado.rpcs).toEqual([])
    })

    it('no Simples, o documento SEM crédito ainda é vinculado (tira a despesa da lista "sem documento")', async () => {
        estado.db.tenant_settings = [{ tenant_id: T, tax_regime: 'SIMPLES_NACIONAL', calc_type: 'REVENDA' }]
        const r = await chamar(documento, 'POST', { ...LUZ, documento: { ...LUZ.documento, creditos: {} } })
        expect(r.status).toBe(200)
        expect((estado.rpcs[0].args.p_doc as Linha).creditos).toEqual({})
    })

    it('o IS é recusado (400) e nada vai ao banco', async () => {
        const r = await chamar(documento, 'POST', { ...LUZ, documento: { ...LUZ.documento, creditos: { IS: 3 } } })
        expect(r).toEqual({ status: 400, corpo: { error: RECUSA_DO_IS } })
        expect(estado.rpcs).toEqual([])
    })

    it('o mesmo documento duas vezes: a recusa nomeada da função volta como 409, e o anexo gravado é removido', async () => {
        estado.rpcErro = { code: '23505', message: 'documento ja registrado: NF3E 778899-1 do emitente 44444444000191 (os creditos dele ja estao no livro; o mesmo documento nao gera credito duas vezes)' }
        const r = await chamar(documento, 'POST', { ...LUZ, anexo: { nome: 'conta.pdf', base64: Buffer.from('%PDF-1.7 conta').toString('base64') } })
        expect(r.status).toBe(409)
        expect(String(r.corpo.error)).toMatch(/^documento ja registrado: NF3E 778899-1/)
        expect(estado.uploads).toHaveLength(1)
        expect(estado.uploads[0]).toMatch(new RegExp(`^${T}/documentos-fiscais/[0-9a-f-]{36}\\.pdf$`))
        expect(estado.removidos).toEqual(estado.uploads)
    })

    it('sem permissão de editar o Fluxo de Caixa: 403; sem login: 401', async () => {
        estado.podeEditar = false
        expect((await chamar(documento, 'POST', LUZ)).status).toBe(403)
        estado.chamador = null
        expect((await chamar(documento, 'POST', LUZ)).status).toBe(401)
        expect(estado.rpcs).toEqual([])
    })

    it('o XML de outra empresa (o destinatário não é a empresa) é recusado', async () => {
        const xml = nfeFicticia({ numero: 9, cnpj: '22222222000191', destinatario: '88888888000191', data: '2026-12-10', itens: [{ codigo: 'A', quantidade: 1, valorProduto: 10, ibscbs: { ibs: 0.1, cbs: 0.9 } }] })
        const r = await chamar(documento, 'POST', { contaId: LUZ1, documento: { origem: 'XML', xml, dataEntrada: '2026-12-11', destinacao: 'USO_CONSUMO', creditos: { CBS: 0.9 } } })
        expect(r).toEqual({ status: 409, corpo: { error: 'O destinatário do documento (CNPJ 88888888000191) não é a empresa (CNPJ 99999999000191): o crédito não é dela.' } })
    })
})

describe('a lista "sem documento" e a seção da conta', () => {
    it('a despesa sem documento aparece; a com documento, a parcela de nota, a nota de compra antiga, a receita e a de outra empresa não', async () => {
        estado.db.cash_entries = [
            despesa(SEM_DOC, { description: 'Marketing — anúncio', amount: 99.9, due_date: '2026-12-15' }),
            despesa(LUZ1, { due_date: '2026-12-10' }),
            despesa('p', { due_date: '2026-12-11' }),
            despesa('pi', { due_date: '2026-12-12', purchase_invoice_id: 'nota-antiga' }),
            despesa('rec', { due_date: '2026-12-13', type: 'INCOME' }),
            despesa('out', { due_date: '2026-12-14', tenant_id: OUTRO }),
            despesa('fora', { due_date: '2027-01-14' }),
        ]
        estado.db.despesa_documento = [{ tenant_id: T, cash_entry_id: LUZ1 }]
        estado.db.estoque_nota_parcela = [{ tenant_id: T, cash_entry_id: 'p' }]
        const r = await chamar(semDocumento, 'GET', undefined, { de: '2026-12-01', ate: '2026-12-31' })
        expect(r.status).toBe(200)
        expect((r.corpo.despesas as Linha[]).map((d) => [d.id, d.descricao, d.valor])).toEqual([[SEM_DOC, 'Marketing — anúncio', 99.9]])
    })

    it('a seção da conta sem documento diz SEM_DOCUMENTO e nenhum crédito', async () => {
        estado.db.cash_entries = [despesa(SEM_DOC)]
        const r = await chamar(conta, 'GET', undefined, { id: SEM_DOC })
        expect(r.status).toBe(200)
        expect(r.corpo).toMatchObject({ situacao: 'SEM_DOCUMENTO', documento: null, creditos: [] })
        expect((await chamar(conta, 'GET', undefined, { id: '10000000-0000-4000-8000-000000000099' })).status).toBe(404)
        // a despesa de OUTRA empresa responde 404, como a que não existe
        estado.db.cash_entries.push(despesa('10000000-0000-4000-8000-000000000098', { tenant_id: OUTRO }))
        expect((await chamar(conta, 'GET', undefined, { id: '10000000-0000-4000-8000-000000000098' })).status).toBe(404)
    })

    it('o que o "Resumo da parcela" lê da parcela de nota (29/12/2026): o regime e o CBS/IBS destacados da nota inteira; o que a entrada não grava vai nulo', async () => {
        const NOTA = 'a0000000-0000-4000-8000-0000000000a1'
        estado.db.cash_entries = [despesa(LUZ1, { amount: 500, installment_number: 1 })]
        estado.db.estoque_nota_parcela = [{ tenant_id: T, cash_entry_id: LUZ1, nota_id: NOTA }]
        estado.db.estoque_nota = [{ tenant_id: T, id: NOTA, numero: '555', serie: '1', chave: null, emitida_em: '2027-01-02', data_entrada: '2027-01-02', valor_total: 1000,
            fornecedor: { cnpj: '77777777000191', razao_social: 'Perfis Ficticios Ltda' } }]
        // a linha de OUTRA empresa vem primeiro: só o filtro do tenant a tira
        estado.db.estoque_nota_financeiro = [{ tenant_id: OUTRO, nota_id: NOTA, cbs_destacado: 99, ibs_destacado: 99 }, { tenant_id: T, nota_id: NOTA, cbs_destacado: 18, ibs_destacado: 2 }]
        const r = await chamar(conta, 'GET', undefined, { id: LUZ1 })
        expect(r.status).toBe(200)
        expect(r.corpo).toMatchObject({ situacao: 'PARCELA_DE_NOTA',
            resumo: { regime: 'LUCRO_REAL', nota: { valorDosProdutos: null, contidos: {}, porFora: { ipi: null, cbs: 18, ibs: 2 } } } })
        // a nota sem o CBS destacado: nulo, nunca zero
        estado.db.estoque_nota_financeiro = [{ tenant_id: T, nota_id: NOTA, cbs_destacado: null, ibs_destacado: 2 }]
        expect(((await chamar(conta, 'GET', undefined, { id: LUZ1 })).corpo.resumo as { nota: { porFora: unknown } }).nota.porFora).toEqual({ ipi: null, cbs: null, ibs: 2 })
    })
})

describe('o aviso de duplicidade (rota)', () => {
    it('encontra a parcela da nota com o mesmo valor e data próxima, com a nota como referência', async () => {
        estado.db.cash_entries = [despesa('parc', { amount: 1240, due_date: '2026-12-31', description: 'NF 123-1 · Dup 001 (1/3)', expense_category: 'Matéria Prima' })]
        estado.db.estoque_nota_parcela = [{ tenant_id: T, cash_entry_id: 'parc', nota: { numero: '123', serie: '1', fornecedor: { cnpj: '11111111000191', razao_social: 'Perfis Ficticios Ltda' } } }]
        const r = await chamar(duplicidade, 'POST', { parcelas: [{ valor: 1240, data: '2027-01-02' }], cnpj: '11111111000191' })
        expect(r.status).toBe(200)
        const p = (r.corpo.possiveis as Linha[])
        expect(p.map((x) => [x.id, (x.referencia as Linha).tipo, x.motivos])).toEqual([['parc', 'NOTA_DE_MATERIAL', ['o mesmo CNPJ do emitente']]])
    })
})

describe('a tela soma igual à rota do livro (as duas rotas sobre o mesmo banco)', () => {
    it('apropriado, a apropriar, ano de teste e estornado batem por mês × tributo', async () => {
        estado.db.credito_lancamento = LIVRO.map((l) => ({ id: l.id, tenant_id: T, tributo: l.tributo, valor: l.valor, momento: l.momento, status: l.status, competencia: l.competencia,
            ano_teste: l.anoTeste, cash_entry_id: null as string | null, documento_id: null as string | null, estoque_nota_id: null as string | null }))
        const q = await chamar(quadro, 'GET', undefined, { de: '2026-12-01', ate: '2027-01-31' })
        const v = await chamar(livro, 'GET', undefined, { de: '2026-12-01', ate: '2027-01-31' })
        expect([q.status, v.status]).toEqual([200, 200])
        const tela = (q.corpo.quadro as { linhas: Array<Linha> }).linhas
        for (const r of v.corpo.resumo as Array<{ periodo: string; tributo: string; celula: Linha }>) {
            if (r.periodo === 'A_APROPRIAR') continue
            const l = tela.find((x) => x.mes === r.periodo && x.tributo === r.tributo) as Linha
            expect(Math.round(((l.entrada as number) + (l.liquidado as number)) * 100) / 100).toBe(r.celula.apropriado)
        }
        expect((q.corpo.linhas as Linha[]).map((l) => l.id).sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'])
    })
})

// ── as NOTAS ANTIGAS na tela e a DRE (dono do produto, 28/12/2026: "permanece o que foi identificado já como crédito das notas antigas") ─────

describe('as notas antigas: a tela lê o que a DRE lê, e os totais batem', () => {
    // o que o bloco fiscal antigo gravou nas contas (valor_* em cash_entries), no formato que a DRE recebe
    const entrada = (id: string, x: Linha): Linha => ({ id, type: 'EXPENSE', amount: 1000, due_date: '2027-03-10', paid_date: '2027-03-10', is_active: true, expense_group: 'CUSTO_PRODUTOS',
        expense_category: 'Fornecedores - Produtos para Revenda', valor_icms: null, valor_pis: null, valor_cofins: null, valor_ipi: null, valor_cbs: null, valor_ibs: null, ...x })
    const ENTRADAS: Linha[] = [
        entrada('a1', { due_date: '2027-03-10', valor_icms: 120, valor_pis: 16.5, valor_cofins: 76, valor_ipi: 50 }),
        entrada('a2', { due_date: '2027-03-25', paid_date: '2027-04-05', valor_icms: 30.4, valor_pis: 0, valor_cofins: 0 }), // paga em abril: a DRE a põe em março
        entrada('a3', { due_date: '2027-04-02', valor_icms: 18, valor_cbs: 9, valor_ibs: 1 }),
        entrada('a4', { due_date: '2026-12-15', valor_icms: 7, valor_cbs: 0.9, valor_ibs: 0.1 }), // 2026: CBS e IBS do ano de teste
        entrada('n1', { due_date: '2027-03-12', paid_date: null, valor_icms: 44 }),                // não paga: a DRE não conta
        entrada('i1', { due_date: '2027-03-12', is_active: false, valor_icms: 55 }),               // inativa: a DRE não conta
        entrada('g1', { due_date: '2027-03-12', expense_group: 'DESPESA_FIXA', valor_icms: 66 }),   // outro grupo: fora do bloco da DRE
        entrada('z1', { due_date: '2027-04-20', valor_icms: 0, valor_pis: 0 }),                    // zeros: nada a creditar
    ]
    const contas = (es: Linha[]): ContaDaNotaAntiga[] => es.map((e): ContaDaNotaAntiga => ({ id: String(e.id), descricao: null, valor: Number(e.amount), vencimento: e.due_date as string,
        pagoEm: (e.paid_date as string | null) ?? null, parcela: null, de: null, ativa: e.is_active as boolean, grupo: e.expense_group as string,
        tributos: { icms: e.valor_icms as number | null, pis: e.valor_pis as number | null, cofins: e.valor_cofins as number | null, ipi: e.valor_ipi as number | null,
            cbs: e.valor_cbs as number | null, ibs: e.valor_ibs as number | null }, nota: null }))
    const MES_DA_DRE: Record<string, string> = { '2026-12': 'dec', '2027-03': 'mar', '2027-04': 'apr' }
    // a linha "(−) Créditos recuperáveis sobre compras" da DRE, por mês (o valor é negativo: é dedução). A página da DRE (`pages/dre/[year].tsx`)
    // lê só as contas ATIVAS do ano (`.eq('is_active', true)` e o vencimento no ano) e as passa a `processYearEntries`: o mesmo aqui
    const creditoDaDre = (es: Linha[], regime: string, ano: number) => {
        const r = processYearEntries(es.filter((e) => e.is_active === true && String(e.due_date).startsWith(String(ano))), ano, regime)
        return r.expenseData.find((l) => l.category === LINHAS_DE_APRESENTACAO_DO_CUSTO.creditos.label) as unknown as Record<string, number> | undefined
    }
    // na tela, por mês: o apropriado (entrada + liquidado), somados os tributos. O teste (CBS/IBS até 28/02/2027) aparece à parte e NÃO entra na
    // DRE desde 30/12/2026 (dono do produto, "Tirar da DRE e Hub"); até então a DRE era apropriado + ano de teste
    const daTela = (q: ReturnType<typeof montarQuadro>, mes: string) => Math.round(q.linhas.filter((l) => l.mes === mes).reduce((s, l) => s + l.entrada + l.liquidado, 0) * 100) / 100

    it.each(['LUCRO_REAL', 'LUCRO_PRESUMIDO', 'SIMPLES_HIBRIDO'])('no %s, cada mês da tela bate com a DRE, centavo a centavo', (regime) => {
        const q = montarQuadro(linhasDasNotasAntigas(contas(ENTRADAS), regime), '2026-12-01', '2027-04-30')
        for (const [mes, chave] of Object.entries(MES_DA_DRE)) {
            const dre = creditoDaDre(ENTRADAS, regime, Number(mes.slice(0, 4)))
            expect([mes, daTela(q, mes)]).toEqual([mes, Math.round(-(dre?.[chave] ?? 0) * 100) / 100 + 0])
        }
        // e os números não são zero por acaso: março no Real é 120 + 16,5 + 76 + 50 + 30,4; no Híbrido, só CBS e IBS (nenhum em março)
        if (regime === 'LUCRO_REAL') expect(daTela(q, '2027-03')).toBe(292.9)
        // dezembro/2026 no Híbrido: só o CBS 0,90 + IBS 0,10 do teste, que ficam à parte e fora da DRE
        if (regime === 'SIMPLES_HIBRIDO') expect([daTela(q, '2027-03'), daTela(q, '2027-04'), daTela(q, '2026-12')]).toEqual([0, 10, 0])
        if (regime === 'SIMPLES_HIBRIDO') expect(q.anoTesteNoPeriodo.filter((x) => x.mes === '2026-12').reduce((s, x) => s + x.valor, 0)).toBe(1)
    })

    it('a paga é apropriada no mês do vencimento; a não paga fica a apropriar; inativa, outro grupo e zero não viram linha; 2026 é teste', () => {
        const l = linhasDasNotasAntigas(contas(ENTRADAS), 'LUCRO_REAL')
        expect(l.map((x) => `${x.id}:${x.valor}:${x.momento}:${x.status}:${x.competencia ?? '-'}:${x.anoTeste}`)).toEqual([
            'nota-antiga:a1:ICMS:120:ENTRADA:APROPRIADO:2027-03-10:false', 'nota-antiga:a1:PIS:16.5:ENTRADA:APROPRIADO:2027-03-10:false',
            'nota-antiga:a1:COFINS:76:ENTRADA:APROPRIADO:2027-03-10:false', 'nota-antiga:a1:IPI:50:ENTRADA:APROPRIADO:2027-03-10:false',
            'nota-antiga:a2:ICMS:30.4:ENTRADA:APROPRIADO:2027-03-25:false',
            'nota-antiga:a3:ICMS:18:ENTRADA:APROPRIADO:2027-04-02:false', 'nota-antiga:a3:CBS:9:LIQUIDACAO:APROPRIADO:2027-04-02:false', 'nota-antiga:a3:IBS:1:LIQUIDACAO:APROPRIADO:2027-04-02:false',
            'nota-antiga:a4:ICMS:7:ENTRADA:APROPRIADO:2026-12-15:false', 'nota-antiga:a4:CBS:0.9:LIQUIDACAO:APROPRIADO:2026-12-15:true', 'nota-antiga:a4:IBS:0.1:LIQUIDACAO:APROPRIADO:2026-12-15:true',
            'nota-antiga:n1:ICMS:44:ENTRADA:A_APROPRIAR:-:false',
        ])
        expect(l.every((x) => x.origem.notaAntiga !== null && x.origem.documento === null)).toBe(true)
        expect(linhasDasNotasAntigas(contas(ENTRADAS), 'SIMPLES_NACIONAL')).toEqual([])
    })
})

describe('os comprovantes que não são nota fiscal (fatura, boleto, cupom, recibo)', () => {
    const fatura = { contaId: LUZ1, documento: { origem: 'MANUAL', tipo: 'FATURA', emitenteNome: 'Saneamento Ficticio', emitidaEm: '2026-12-03', dataEntrada: '2026-12-04',
        destinacao: 'USO_CONSUMO', creditos: { CBS: 1.8 } } }

    it('a fatura de consumo sem número e sem CNPJ é aceita, com os dois nulos (nunca um default)', () => {
        const v = validarPedidoDeDocumento(fatura, HOJE)
        if ('erro' in v) throw new Error(v.erro)
        expect(v.valor.documento).toMatchObject({ origem: 'MANUAL', tipo: 'FATURA', numero: null, emitenteCnpj: null, emitenteNome: 'Saneamento Ficticio', creditos: { CBS: 1.8 } })
    })

    it('a nota fiscal continua exigindo número e CNPJ; o comprovante com CNPJ incompleto é recusado', () => {
        expect(validarPedidoDeDocumento({ ...fatura, documento: { ...fatura.documento, tipo: 'NFSE' } }, HOJE)).toEqual({ ok: false, erro: 'documento.numero: o número do documento (1 a 60 caracteres): a NFS-e (serviço) tem número.' })
        expect(validarPedidoDeDocumento({ ...fatura, documento: { ...fatura.documento, tipo: 'NF3E', numero: '5' } }, HOJE)).toEqual({ ok: false, erro: 'documento.emitenteCnpj: o CNPJ (14 dígitos) ou o CPF (11) do emitente.' })
        expect(validarPedidoDeDocumento({ ...fatura, documento: { ...fatura.documento, tipo: 'BOLETO', emitenteCnpj: '123' } }, HOJE)).toEqual({ ok: false, erro: 'documento.emitenteCnpj: o CNPJ (14 dígitos) ou o CPF (11) do emitente.' })
    })

    it('os quatro tipos têm rótulo em português claro e não exigem número nem CNPJ; as quatro notas exigem', () => {
        expect(['FATURA', 'BOLETO', 'CUPOM', 'RECIBO'].map((t) => ROTULO_DO_TIPO[t as TipoDeDocumento])).toEqual(['Conta de consumo / fatura', 'Boleto', 'Cupom', 'Recibo'])
        expect(TIPOS_DE_DOCUMENTO.filter((t) => exigeNumeroECnpj(t))).toEqual(['NFE', 'NFSE', 'NF3E', 'NFCOM'])
    })

    it('a tela manda a fatura sem número e sem CNPJ; a nota fiscal sem eles diz o que falta', () => {
        const doc = { ...(documentoManualVazio('2026-12-04') as Extract<DocumentoDaSecao, { modo: 'MANUAL' }>), tipo: 'FATURA' as const, emitenteNome: 'Saneamento Ficticio', creditos: { CBS: 1.8 } }
        const c = corpoDoDocumento(LUZ1, doc)
        if (!('corpo' in c) || !c.corpo) throw new Error(JSON.stringify(c))
        expect(c.corpo.documento).toEqual({ origem: 'MANUAL', tipo: 'FATURA', emitidaEm: '2026-12-04', dataEntrada: '2026-12-04', destinacao: 'USO_CONSUMO', creditos: { CBS: 1.8 }, emitenteNome: 'Saneamento Ficticio' })
        expect(corpoDoDocumento(LUZ1, { ...doc, tipo: 'NF3E' })).toEqual({ falta: 'Informe o número, o CNPJ do emitente do documento.' })
        expect(corpoDoDocumento(LUZ1, { ...doc, emitenteCnpj: '12.345' })).toEqual({ falta: 'Informe o CNPJ do emitente completo (ou deixe-o em branco) do documento.' })
        // PIS e COFINS que ficassem no estado da tela (de antes de 30/12/2026) não vão no corpo: são calculados no servidor; o ICMS destacado vai
        const comPis = corpoDoDocumento(LUZ1, { ...doc, creditos: { CBS: 1.8, PIS: 2.97, COFINS: 13.68 }, icmsDestacado: 0 })
        const docComPis = ('corpo' in comPis ? comPis.corpo?.documento : null) as Linha
        expect([docComPis.creditos, docComPis.icmsDestacado]).toEqual([{ CBS: 1.8 }, 0])
        // e a fatura com o CNPJ completo o leva
        const comCnpj = corpoDoDocumento(LUZ1, { ...doc, emitenteCnpj: '44.444.444/0001-91' })
        expect('corpo' in comCnpj && (comCnpj.corpo?.documento as Linha).emitenteCnpj).toBe('44.444.444/0001-91')
    })

    it('o boleto repetido sem CNPJ não é bloqueado: o aviso de possível duplicidade o acha pelo valor, a data e o fornecedor', () => {
        const boleto: CandidatoDeDuplicidade = { id: 'b1', valor: 350, vencimento: '2026-12-27', pagoEm: null, descricao: 'Manutenção do ar', categoria: 'Manutenção',
            referencia: { tipo: 'DOCUMENTO', rotulo: 'Boleto', numero: null, serie: null, emitente: 'Manutencao Ficticia', cnpj: null } }
        const r = possiveisDuplicidades([{ valor: 350, data: '2026-12-27' }], [boleto], { fornecedor: 'Manutencao Ficticia', numero: null, cnpj: null })
        expect(r.map((x) => [x.id, x.motivos])).toEqual([['b1', ['o fornecedor está na descrição']]])
        expect(fraseDaDuplicidade(r[0])).toBe('Possível duplicidade com "Manutenção do ar" (Boleto · Manutencao Ficticia), R$ 350,00 em 27/12/2026 — o fornecedor está na descrição.')
    })
})

describe('as rotas com nota antiga e comprovante', () => {
    it('o quadro traz as notas antigas, marcadas, junto com o livro; a nota de compra dá o número e o fornecedor', async () => {
        estado.db.cash_entries = [
            despesa('ant1', { amount: 1000, due_date: '2026-12-10', paid_date: '2026-12-10', expense_group: 'CUSTO_PRODUTOS', purchase_invoice_id: 'pi1', valor_icms: 120, valor_pis: 16.5, valor_cofins: 76 }),
            despesa('ant2', { amount: 500, due_date: '2026-12-20', paid_date: null, expense_group: 'CUSTO_PRODUTOS', valor_icms: 60 }),
            despesa('fora', { amount: 500, due_date: '2026-12-20', paid_date: '2026-12-20', expense_group: 'DESPESA_FIXA', valor_icms: 60 }),
        ]
        estado.db.purchase_invoices = [{ id: 'pi1', tenant_id: T, invoice_number: '4512', supplier_name: 'Perfis Ficticios Ltda', supplier_document: '11111111000191' }]
        estado.db.credito_lancamento = [{ id: 'novo', tenant_id: T, tributo: 'ICMS', valor: 30, momento: 'ENTRADA', status: 'APROPRIADO', competencia: '2026-12-06', ano_teste: false,
            cash_entry_id: null, documento_id: null, estoque_nota_id: null }]
        const r = await chamar(quadro, 'GET', undefined, { de: '2026-12-01', ate: '2026-12-31' })
        expect(r.status).toBe(200)
        const icms = (r.corpo.quadro as { linhas: Linha[] }).linhas.find((l) => l.tributo === 'ICMS') as Linha
        expect([icms.entrada, icms.ids]).toEqual([150, expect.objectContaining({ entrada: ['novo', 'nota-antiga:ant1:ICMS'] })])
        const pendentes = (r.corpo.quadro as { pendentes: Linha[] }).pendentes
        expect(pendentes).toEqual([expect.objectContaining({ tributo: 'ICMS', aApropriar: 60, idsAApropriar: ['nota-antiga:ant2:ICMS'] })])
        const ant = (r.corpo.linhas as LinhaComOrigem[]).find((l) => l.id === 'nota-antiga:ant1:ICMS')!
        expect(ant.origem.notaAntiga).toEqual({ numero: '4512', fornecedor: 'Perfis Ficticios Ltda', cnpj: '11111111000191' })
        expect((r.corpo.linhas as LinhaComOrigem[]).find((l) => l.id === 'novo')!.origem.notaAntiga).toBeNull()
        expect((r.corpo.linhas as LinhaComOrigem[]).some((l) => String(l.id).includes('fora'))).toBe(false)
    })

    it('a conta com crédito no bloco antigo (sem nota de compra) não é "sem documento" e a seção diz nota antiga; a de zeros é sem documento', async () => {
        estado.db.cash_entries = [
            despesa('bloco', { due_date: '2026-12-10', valor_icms: 72 }),
            despesa('zeros', { due_date: '2026-12-11', valor_icms: 0, valor_pis: 0 }),
        ]
        const r = await chamar(semDocumento, 'GET', undefined, { de: '2026-12-01', ate: '2026-12-31' })
        expect((r.corpo.despesas as Linha[]).map((d) => d.id)).toEqual(['zeros'])
        estado.db.cash_entries = [despesa(SEM_DOC, { valor_cofins: 3 })]
        expect((await chamar(conta, 'GET', undefined, { id: SEM_DOC })).corpo).toMatchObject({ situacao: 'NOTA_DE_COMPRA_ANTIGA' })
        // e a conta com a nota de compra antiga (purchase_invoices), mesmo sem valor_*
        estado.db.cash_entries = [despesa(SEM_DOC, { purchase_invoice_id: 'pi9' })]
        expect((await chamar(conta, 'GET', undefined, { id: SEM_DOC })).corpo).toMatchObject({ situacao: 'NOTA_DE_COMPRA_ANTIGA' })
    })

    it('a fatura sem número e sem CNPJ vai à função com os dois nulos', async () => {
        const r = await chamar(documento, 'POST', { contaId: LUZ1, documento: { origem: 'MANUAL', tipo: 'FATURA', emitenteNome: 'Saneamento Ficticio', emitidaEm: '2026-12-03',
            dataEntrada: '2026-12-04', destinacao: 'USO_CONSUMO', creditos: { CBS: 1.8 } } })
        expect(r.status).toBe(200)
        expect(estado.rpcs[0].args.p_doc).toMatchObject({ tipo: 'FATURA', numero: null, emitente_cnpj: null, emitente_nome: 'Saneamento Ficticio', creditos: { CBS: 1.8 } })
    })

    it('na duplicidade, o candidato com boleto sem número e sem CNPJ leva o rótulo do tipo e os nulos', async () => {
        estado.db.cash_entries = [despesa('b1', { amount: 350, due_date: '2026-12-27', description: 'Manutenção do ar' })]
        estado.db.despesa_documento = [{ tenant_id: T, cash_entry_id: 'b1', documento: { tipo: 'BOLETO', numero: null, serie: null, emitente_cnpj: null, emitente_nome: 'Manutencao Ficticia' }, nota: null }]
        const r = await chamar(duplicidade, 'POST', { parcelas: [{ valor: 350, data: '2026-12-27' }], fornecedor: 'Manutencao Ficticia' })
        expect((r.corpo.possiveis as Linha[]).map((x) => [x.id, x.referencia, x.motivos])).toEqual([['b1',
            { tipo: 'DOCUMENTO', rotulo: 'Boleto', numero: null, serie: null, emitente: 'Manutencao Ficticia', cnpj: null }, ['o fornecedor está na descrição']]])
    })
})
