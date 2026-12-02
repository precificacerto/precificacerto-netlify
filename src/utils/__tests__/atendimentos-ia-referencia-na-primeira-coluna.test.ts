/**
 * @jest-environment node
 *
 * PORTÃO — a REFERÊNCIA na 1ª coluna das tabelas de fornecedor (dono do produto, pedido 0104, 02/12/2026): "a tipologia define os materiais; o
 * motor pede cada material pela REFERÊNCIA e a tabela do fornecedor devolve valor e descrição". A planilha passa a vir na ordem REFERÊNCIA,
 * DESCRIÇÃO, CÓDIGO DO FORNECEDOR, cor, unidade, preço bruto, créditos — e as de antes, em outra ordem, não podem quebrar:
 *   (1) o layout único lê PELO NOME: a ordem das colunas não importa, e o cabeçalho "REFERÊNCIA"/"referencia" é a coluna da referência;
 *   (2) as abas por cor leem PELO NOME: a ordem não importa, e "referencia" (minúscula, sem acento) é a coluna da referência;
 *   (3) a referência é lida em TODA categoria declarada (no vidro, na coluna dele);
 *   (4) o RESUMO das linhas sem referência: o total e os códigos, até 50.
 * As planilhas são montadas aqui com o exceljs.
 */
import ExcelJS from 'exceljs'

import {
    ABAS_DO_LAYOUT_UNICO, COLUNAS_DO_LAYOUT_UNICO, COLUNA_DA_CATEGORIA_DO_FORNECEDOR, ehCabecalhoDaReferencia, lerArquivosDaImportacao, referenciasDaCategoria,
    type ResultadoDaLeitura,
} from '@/utils/atendimentos-ia-importacao'
import { LIMITE_DOS_CODIGOS_SEM_REFERENCIA, fraseDoResumoSemReferencia, resumoSemReferencia, textoDoAviso } from '@/utils/atendimentos-ia-importacao-apresentacao'

type Lida = Extract<ResultadoDaLeitura, { ok: true }>
type Valores = Record<string, ExcelJS.CellValue>

/** Um arquivo: cada aba tem o cabeçalho (a lista de nomes, na ordem dada) e as linhas pelo NOME da coluna. */
async function arquivo(abas: Record<string, { cabecalho: readonly string[]; linhas: Valores[] }>): Promise<Uint8Array> {
    const wb = new ExcelJS.Workbook()
    for (const [nome, { cabecalho, linhas }] of Object.entries(abas)) {
        const ws = wb.addWorksheet(nome)
        cabecalho.forEach((c, k) => { ws.getRow(1).getCell(k + 1).value = c })
        linhas.forEach((l, i) => { for (const [c, v] of Object.entries(l)) { const k = cabecalho.indexOf(c); if (k >= 0) ws.getRow(i + 2).getCell(k + 1).value = v } })
    }
    return new Uint8Array(await wb.xlsx.writeBuffer())
}
const ler = async (abas: Parameters<typeof arquivo>[0], cores?: string[]) =>
    lerArquivosDaImportacao({ tabela: { nome: 'Tabela.xlsx', bytes: await arquivo(abas) }, motor: null, coresDoFornecedor: cores })
const lida = async (abas: Parameters<typeof arquivo>[0], cores?: string[]) => {
    const r = await ler(abas, cores)
    if (r.ok === false) throw new Error('era para ler: ' + r.erro)
    return r as Lida
}
const erroDe = (r: ResultadoDaLeitura) => (r.ok ? '' : (r as { erro: string }).erro)

// ── (1) o layout único ───────────────────────────────────────────────────────────────────────────────────────────────────────────
/** As 28 colunas do layout único na ORDEM DO PEDIDO 0104: referência, descrição, código do fornecedor, cor, unidade, preço bruto, créditos, e o resto. */
const NA_ORDEM_NOVA = (referencia: string): string[] => {
    const primeiro = ['codigo_wvetro', 'descricao', 'codigo', 'cor', 'unidade', 'custo_bruto', 'cred_icms_pct', 'cred_pis_cofins_pct', 'cred_ibs_pct', 'cred_cbs_pct', 'cred_ipi_pct', 'credito_pct', 'credito_valor']
    return [...primeiro, ...COLUNAS_DO_LAYOUT_UNICO.filter((c) => !primeiro.includes(c))].map((c) => (c === 'codigo_wvetro' ? referencia : c))
}
const ITENS = (referencia: string): Valores[] => [
    { [referencia]: 'HF88', descricao: 'FOLHA 88 BRANCO', codigo: '9641', cor: 'BRANCO', unidade: 'BR', custo_bruto: 120.5, vendido_por: 'barra', medida_barra_m: 6, [COLUNA_DA_CATEGORIA_DO_FORNECEDOR]: 'Perfis' },
    { [referencia]: 'SF92', descricao: 'MARCO 92 BRANCO', codigo: '9681', cor: 'BRANCO', unidade: 'BR', custo_bruto: 98.25, vendido_por: 'barra', medida_barra_m: 6, [COLUNA_DA_CATEGORIA_DO_FORNECEDOR]: 'Perfis' },
    { descricao: 'CALÇO', codigo: '10457', unidade: 'PC', custo_bruto: 1.5, vendido_por: 'unidade', [COLUNA_DA_CATEGORIA_DO_FORNECEDOR]: 'Perfis' },
]
const ESPERADO = [['9641', 'HF88', 'FOLHA 88 BRANCO', 'BRANCO', 'BR', 120.5], ['9681', 'SF92', 'MARCO 92 BRANCO', 'BRANCO', 'BR', 98.25], ['10457', null, 'CALÇO', null, 'PC', 1.5]]
const doItem = (r: Lida) => r.itens.map((i) => [i.codigo, i.codigo_wvetro, i.descricao, i.cor, i.unidade, i.custo])

describe('(1) o layout único lê pelo NOME do cabeçalho: a ordem das colunas não importa, e REFERÊNCIA é a coluna da referência', () => {
    it('a planilha de antes (codigo na 1ª coluna, a referência como codigo_wvetro) continua lendo igual', async () => {
        const r = await lida({ [ABAS_DO_LAYOUT_UNICO.itens]: { cabecalho: COLUNAS_DO_LAYOUT_UNICO, linhas: ITENS('codigo_wvetro') } })
        expect(r.layout).toBe('unico')
        expect(doItem(r)).toEqual(ESPERADO)
    })

    it.each([['REFERÊNCIA'], ['referencia'], ['Referência'], ['  REFERENCIA '], ['codigo_wvetro']])(
        'a planilha na ORDEM NOVA, com a 1ª coluna "%s": os MESMOS itens da planilha de antes — a referência, a descrição e o código, cada um no seu campo', async (referencia) => {
            const cabecalho = NA_ORDEM_NOVA(referencia)
            // a fixture está mesmo na ordem do pedido: a referência na 1ª, a descrição na 2ª, o código do fornecedor na 3ª
            expect(cabecalho.slice(0, 6)).toEqual([referencia, 'descricao', 'codigo', 'cor', 'unidade', 'custo_bruto'])
            expect(cabecalho).toHaveLength(COLUNAS_DO_LAYOUT_UNICO.length)
            const r = await lida({ [ABAS_DO_LAYOUT_UNICO.itens]: { cabecalho, linhas: ITENS(referencia) } })
            expect(doItem(r)).toEqual(ESPERADO)
        })

    it('as colunas em ordem INVERTIDA leem os mesmos itens', async () => {
        const r = await lida({ [ABAS_DO_LAYOUT_UNICO.itens]: { cabecalho: [...NA_ORDEM_NOVA('REFERÊNCIA')].reverse(), linhas: ITENS('REFERÊNCIA') } })
        expect(doItem(r)).toEqual(ESPERADO)
    })

    it('REFERÊNCIA e codigo_wvetro no MESMO cabeçalho são a mesma coluna duas vezes: recusa nomeada (não se escolhe uma)', async () => {
        const r = await ler({ [ABAS_DO_LAYOUT_UNICO.itens]: { cabecalho: ['REFERÊNCIA', ...COLUNAS_DO_LAYOUT_UNICO], linhas: ITENS('REFERÊNCIA') } })
        expect(r.ok).toBe(false)
        expect(erroDe(r)).toContain('tem coluna repetida no cabeçalho (codigo_wvetro)')
    })

    it('sem a coluna da referência (nem REFERÊNCIA nem codigo_wvetro), a recusa continua nomeando a coluna que falta', async () => {
        const r = await ler({ [ABAS_DO_LAYOUT_UNICO.itens]: { cabecalho: COLUNAS_DO_LAYOUT_UNICO.filter((c) => c !== 'codigo_wvetro'), linhas: ITENS('codigo_wvetro') } })
        expect(erroDe(r)).toContain('não tem 1 coluna obrigatória do layout único: codigo_wvetro')
    })

    it('o cabeçalho da referência é reconhecido sem caixa, acento nem espaço de sobra — e só ele', () => {
        expect(['REFERÊNCIA', 'referencia', 'Referência', ' referência '].map(ehCabecalhoDaReferencia)).toEqual([true, true, true, true])
        expect(['REFERÊNCIA DO PERFIL', 'codigo_wvetro', 'CÓDIGO', 'ref'].map(ehCabecalhoDaReferencia)).toEqual([false, false, false, false])
    })
})

// ── (3) a referência em toda categoria ───────────────────────────────────────────────────────────────────────────────────────────
describe('(3) a referência lida do cabeçalho REFERÊNCIA vale em TODA categoria declarada', () => {
    it.each([['PERFIL'], ['REFORCO'], ['FERRAGENS'], ['ACESSORIOS_VEDACAO'], ['PERSIANAS'], ['INSTALACAO']])('tabela de %s: vai para referencia_perfil', async (categoria) => {
        const r = await lida({ [ABAS_DO_LAYOUT_UNICO.itens]: { cabecalho: NA_ORDEM_NOVA('REFERÊNCIA'), linhas: ITENS('REFERÊNCIA') } })
        expect(referenciasDaCategoria(r, categoria)).toBeNull()
        expect(r.itens.map((i) => [i.codigo, i.referencia_perfil, i.codigo_wvetro])).toEqual([['9641', 'HF88', null], ['9681', 'SF92', null], ['10457', null, null]])
    })
    it('tabela de VIDRO: a referência fica na coluna do vidro (codigo_wvetro)', async () => {
        const r = await lida({ [ABAS_DO_LAYOUT_UNICO.itens]: { cabecalho: NA_ORDEM_NOVA('REFERÊNCIA'), linhas: ITENS('REFERÊNCIA') } })
        expect(referenciasDaCategoria(r, 'VIDRO')).toBeNull()
        expect(r.itens.map((i) => [i.codigo, i.referencia_perfil, i.codigo_wvetro])).toEqual([['9641', null, 'HF88'], ['9681', null, 'SF92'], ['10457', null, null]])
    })
})

// ── (2) as abas por cor ──────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('(2) as abas por cor leem pelo NOME: a ordem das colunas não importa, e "referencia" é a coluna da referência', () => {
    const CORES = ['BRANCO', 'PRETO LISO']
    const LINHAS = (ref: string, cod: string, desc: string, preco: string, barra: string): Valores[] => [
        { [ref]: 'IL42', [desc]: 'INTERLOCK 42 BRANCO', [cod]: 'IL421', unidade: 'BR', [preco]: 19.5, [barra]: 6, credito_pct: 20.14 },
        { [ref]: 'KT42', [desc]: 'CAPA 42 BRANCO', [cod]: 'KT421', unidade: 'BR', [preco]: 21, [barra]: 6, credito_pct: 20.14 },
    ]
    const ESPERADO_DAS_ABAS = [['IL421', 'IL42', 'INTERLOCK 42 BRANCO', 'BRANCO', 'BR', 19.5, 6, 20.14], ['KT421', 'KT42', 'CAPA 42 BRANCO', 'BRANCO', 'BR', 21, 6, 20.14]]
    const daAba = (r: Lida) => r.itens.map((i) => [i.codigo, i.codigo_wvetro, i.descricao, i.cor, i.unidade, i.custo, i.medida_barra_m, i.credito_pct])

    it.each([
        ['a ordem de antes', ['REFERÊNCIA', 'CÓDIGO DO FORNECEDOR', 'DESCRIÇÃO', 'PREÇO', 'BARRA', 'unidade', 'credito_pct']],
        ['a ordem do pedido 0104', ['REFERÊNCIA', 'DESCRIÇÃO', 'CÓDIGO DO FORNECEDOR', 'COR', 'unidade', 'PREÇO', 'credito_pct', 'BARRA']],
        ['a ordem invertida', ['BARRA', 'credito_pct', 'PREÇO', 'unidade', 'CÓDIGO DO FORNECEDOR', 'DESCRIÇÃO', 'REFERÊNCIA']],
        ['os cabeçalhos em minúscula e sem acento', ['referencia', 'descricao', 'codigo do fornecedor', 'unidade', 'preco', 'credito_pct', 'barra']],
    ])('%s: os mesmos itens', async (_nome, cabecalho) => {
        const nome = (canonico: string) => cabecalho.find((c) => c.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase() === canonico) as string
        const linhas = LINHAS(nome('REFERENCIA'), nome('CODIGO DO FORNECEDOR'), nome('DESCRICAO'), nome('PRECO'), nome('BARRA'))
        const r = await lida({ BRANCO: { cabecalho, linhas } }, CORES)
        expect(r.layout).toBe('abas_por_cor')
        expect(daAba(r)).toEqual(ESPERADO_DAS_ABAS)
    })
})

// ── (4) o resumo das linhas sem referência ───────────────────────────────────────────────────────────────────────────────────────
describe('(4) o RESUMO da importação diz quantas linhas ficaram SEM referência e quais', () => {
    const item = (codigo: string, referencia_perfil: string | null = null, codigo_wvetro: string | null = null) => ({ codigo, referencia_perfil, codigo_wvetro })

    it('conta a linha sem referência nas DUAS colunas (a do perfil e a do vidro), na ordem do arquivo, pelo código do fornecedor', () => {
        expect(resumoSemReferencia([item('A', 'HF88'), item('B'), item('C', null, 'VFIN05'), item('D'), item('E', 'SF92')])).toEqual({ total: 2, codigos: ['B', 'D'] })
        expect(resumoSemReferencia([item('A', 'HF88'), item('C', null, 'VFIN05')])).toEqual({ total: 0, codigos: [] })
        expect(resumoSemReferencia([])).toEqual({ total: 0, codigos: [] })
    })

    it('a lista de códigos para em 50, e o total continua o inteiro', () => {
        expect(LIMITE_DOS_CODIGOS_SEM_REFERENCIA).toBe(50)
        const r = resumoSemReferencia(Array.from({ length: 120 }, (_, k) => item(`C${k + 1}`)))
        expect(r.total).toBe(120)
        expect(r.codigos).toHaveLength(50)
        expect([r.codigos[0], r.codigos[49]]).toEqual(['C1', 'C50'])
        // exatamente 50 cabem inteiros; 51 já corta
        expect(resumoSemReferencia(Array.from({ length: 50 }, (_, k) => item(`C${k}`))).codigos).toHaveLength(50)
        expect(resumoSemReferencia(Array.from({ length: 51 }, (_, k) => item(`C${k}`))).codigos).toHaveLength(50)
    })

    it('a frase: zero, uma, várias — e, cortada, diz quantos mostra e o total', () => {
        expect(fraseDoResumoSemReferencia({ total: 0, codigos: [] })).toBe('Nenhuma linha ficou sem referência.')
        expect(fraseDoResumoSemReferencia({ total: 1, codigos: ['10457'] })).toBe(
            '1 linha ficou sem referência — código do fornecedor: 10457. A tipologia pede o material pela referência: preencha a coluna REFERÊNCIA desta linha no arquivo.')
        expect(fraseDoResumoSemReferencia({ total: 2, codigos: ['B', 'D'] })).toBe(
            '2 linhas ficaram sem referência — códigos do fornecedor: B, D. A tipologia pede o material pela referência: preencha a coluna REFERÊNCIA destas linhas no arquivo.')
        const cortada = fraseDoResumoSemReferencia(resumoSemReferencia(Array.from({ length: 1200 }, (_, k) => item(`C${k + 1}`))))
        expect(cortada.startsWith('1.200 linhas ficaram sem referência — códigos do fornecedor (os 50 primeiros de 1.200): C1, C2, ')).toBe(true)
        expect(cortada).toContain(', C50. A tipologia pede')
        expect(cortada.includes('C51')).toBe(false)
    })

    it('o aviso gravado aparece na tela com título próprio e a frase', () => {
        expect(textoDoAviso({ tipo: 'linhas_sem_referencia', total: 1, codigos: ['10457'], mensagem: 'a frase' })).toEqual({ titulo: 'Linhas sem referência', texto: 'a frase' })
    })

    it('de ponta a ponta: lida a planilha e decidido o destino pela categoria, o resumo nomeia a linha sem referência', async () => {
        const r = await lida({ [ABAS_DO_LAYOUT_UNICO.itens]: { cabecalho: NA_ORDEM_NOVA('REFERÊNCIA'), linhas: ITENS('REFERÊNCIA') } })
        expect(referenciasDaCategoria(r, 'PERFIL')).toBeNull()
        expect(resumoSemReferencia(r.itens)).toEqual({ total: 1, codigos: ['10457'] })
    })
})
