/**
 * @jest-environment node
 *
 * 0058 (28/11/2026) — A IMPORTAÇÃO POR ABAS GRAVA AS MESMAS COLUNAS QUE O LAYOUT ÚNICO. A tabela f66a1c50 foi trocada pelo arquivo de abas e ficou
 * com valor_metro_interno, valor de 12%, créditos, ipi, unidade, ncm e peso VAZIOS nos 463 itens: o arquivo de abas só trazia REFERÊNCIA, CÓDIGO,
 * DESCRIÇÃO, PREÇO e BARRA. Agora a aba aceita, pelo nome exato, as mesmas colunas opcionais do layout único; o valor do metro, sem a coluna,
 * sai da BARRA ÷ a medida (nomeado em aviso); o valor de 12% e os percentuais só vêm da aba, nunca derivados.
 * O item de teste é o MF52 BRANCO (13091), como está no arquivo do fornecedor de 24/11/2026.
 */
import ExcelJS from 'exceljs'
import { ABAS_DO_LAYOUT_UNICO, COLUNAS_DO_LAYOUT_UNICO, COLUNAS_OPCIONAIS_DO_LAYOUT_UNICO, lerArquivosDaImportacao, type ResultadoDaLeitura } from '@/utils/atendimentos-ia-importacao'
import { COLUNA_DA_CATEGORIA_DO_FORNECEDOR } from '@/utils/atendimentos-ia-importacao-celula'

type Lida = Extract<ResultadoDaLeitura, { ok: true }>
const MF52 = {
    codigo: '13091', descricao: 'MF52 - FOLHA DE TELA MOSQUITEIRA  - BRANCO', secao: 'TABELA WOLFF PERFIS - MAIO DE 2026', unidade: 'MT', ncm: '39162000',
    [COLUNA_DA_CATEGORIA_DO_FORNECEDOR]: 'Perfil PVC', vendido_por: 'barra', medida_barra_m: 6, peso_kg_por_m: 0.46, custo_bruto: 77.58912, valor_metro: 12.93152,
    valor_metro_12: 16.1644, valor_barra_12: 96.9864, cred_icms_pct: 12, cred_pis_cofins_pct: 9.25, cred_ipi_pct: 6.5,
} as Record<string, string | number>

async function layoutUnico(): Promise<Uint8Array> {
    const wb = new ExcelJS.Workbook()
    const cab = wb.addWorksheet(ABAS_DO_LAYOUT_UNICO.cabecalho)
    ;['categoria', 'fornecedor', 'vigencia', 'regime_tributario', 'uf_origem', 'moeda'].forEach((c, k) => { cab.getRow(1).getCell(k + 1).value = c })
    const ws = wb.addWorksheet(ABAS_DO_LAYOUT_UNICO.itens)
    ;[...COLUNAS_DO_LAYOUT_UNICO, ...COLUNAS_OPCIONAIS_DO_LAYOUT_UNICO].forEach((c, k) => { ws.getRow(1).getCell(k + 1).value = c; const v = MF52[c]; if (v !== undefined) ws.getRow(2).getCell(k + 1).value = v })
    return new Uint8Array(await wb.xlsx.writeBuffer())
}
const OPCIONAIS_DA_ABA = ['secao', COLUNA_DA_CATEGORIA_DO_FORNECEDOR, 'unidade', 'ncm', 'peso_kg_por_m', 'valor_metro', 'valor_metro_12', 'valor_barra_12', 'cred_icms_pct', 'cred_pis_cofins_pct', 'cred_ipi_pct']
async function abas(comOpcionais: boolean): Promise<Uint8Array> {
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('BRANCO')
    const cab = ['REFERÊNCIA', 'CÓDIGO DO FORNECEDOR', 'DESCRIÇÃO', 'PREÇO', 'BARRA', ...(comOpcionais ? OPCIONAIS_DA_ABA : [])]
    const linha = ['MF52', MF52.codigo, MF52.descricao, MF52.custo_bruto, MF52.medida_barra_m, ...(comOpcionais ? OPCIONAIS_DA_ABA.map((c) => MF52[c]) : [])]
    cab.forEach((c, k) => { ws.getRow(1).getCell(k + 1).value = c })
    linha.forEach((v, k) => { ws.getRow(2).getCell(k + 1).value = v })
    return new Uint8Array(await wb.xlsx.writeBuffer())
}
const ler = async (bytes: Uint8Array) => {
    const r = await lerArquivosDaImportacao({ tabela: { nome: 'x.xlsx', bytes }, motor: null, coresDoFornecedor: ['BRANCO'] })
    if (r.ok === false) throw new Error('era para ler: ' + r.erro)
    return r as Lida
}
/** O que o banco grava, tirando o que é a identidade da linha por cor (cor, referência, código da referência). */
const colunasGravadas = (i: Record<string, unknown>) => { const { cor, codigo_wvetro, referencia_perfil, ...resto } = i; void cor; void codigo_wvetro; void referencia_perfil; return resto }

describe('0058 — layout único e abas gravam as MESMAS colunas, centavo a centavo', () => {
    it('o mesmo item (MF52 BRANCO) pelo layout único e pela aba com as colunas opcionais: todas as colunas do item são IGUAIS', async () => {
        const unico = (await ler(await layoutUnico())).itens[0] as unknown as Record<string, unknown>
        const porAba = (await ler(await abas(true))).itens[0] as unknown as Record<string, unknown>
        expect(colunasGravadas(porAba)).toEqual(colunasGravadas(unico))
        // e as que o pedido nomeou estão preenchidas, não nulas
        expect(porAba).toMatchObject({ valor_metro_interno: 12.93152, valor_metro_12: 16.1644, valor_barra_12: 96.9864, valor_barra_interno: 77.58912, cred_icms_pct: 12, cred_pis_cofins_pct: 9.25, cred_ipi_pct: 6.5, unidade: 'MT', ncm: '39162000', peso: 0.46 })
        expect(porAba[COLUNA_DA_CATEGORIA_DO_FORNECEDOR]).toBe('Perfil PVC')
    })

    it('SEM as colunas opcionais: o valor do metro sai da BARRA ÷ a medida (igual ao do arquivo do fornecedor, que é a mesma conta) e o aviso o nomeia; 12% e créditos ficam NULOS, nunca zero', async () => {
        const r = await ler(await abas(false))
        const i = r.itens[0] as unknown as Record<string, unknown>
        expect(i.valor_metro_interno).toBe(MF52.valor_metro) // 77.58912 ÷ 6 = 12.93152, o valor do fornecedor
        expect(i.valor_metro_12).toBeNull()
        expect(i.valor_barra_12).toBeNull()
        expect(i.cred_icms_pct).toBeNull()
        expect(i.cred_ipi_pct).toBeNull()
        expect(i.unidade).toBeNull()
        const tipos = r.avisos.map((a) => a.tipo)
        expect(tipos).toContain('valor_do_metro_derivado')
        expect(tipos).toContain('colunas_opcionais_ausentes')
    })

    it('com a coluna valor_metro na aba, o valor é o DO ARQUIVO (nenhuma conta) e não há aviso de metro derivado', async () => {
        const r = await ler(await abas(true))
        expect(r.avisos.map((a) => a.tipo)).not.toContain('valor_do_metro_derivado')
        // as colunas que a aba NÃO trouxe são nomeadas (ficam em branco, não zero)
        const ausentes = r.avisos.find((a) => a.tipo === 'colunas_opcionais_ausentes') as unknown as { colunas: string[] }
        expect(ausentes.colunas).toEqual(['cred_ibs_pct', 'cred_cbs_pct', 'nc_ipi_pct', 'nc_icms_st_pct', 'nc_difal_pct', 'nc_is_pct', 'credito_pct', 'credito_valor', 'custo_liquido'])
    })

    it('célula de texto numa coluna opcional numérica recusa a importação inteira (nunca vira zero)', async () => {
        const wb = new ExcelJS.Workbook()
        const ws = wb.addWorksheet('BRANCO')
        ;['REFERÊNCIA', 'CÓDIGO DO FORNECEDOR', 'DESCRIÇÃO', 'PREÇO', 'BARRA', 'valor_metro_12'].forEach((c, k) => { ws.getRow(1).getCell(k + 1).value = c })
        ;['MF52', '13091', 'x', 77.58912, 6, 'abc'].forEach((v, k) => { ws.getRow(2).getCell(k + 1).value = v })
        const r = await lerArquivosDaImportacao({ tabela: { nome: 'x.xlsx', bytes: new Uint8Array(await wb.xlsx.writeBuffer()) }, motor: null, coresDoFornecedor: ['BRANCO'] })
        expect(r.ok).toBe(false)
        expect((r as { erro: string }).erro).toContain('valor_metro_12')
    })

    it('coluna opcional repetida na aba é recusa nomeada', async () => {
        const wb = new ExcelJS.Workbook()
        const ws = wb.addWorksheet('BRANCO')
        ;['REFERÊNCIA', 'CÓDIGO DO FORNECEDOR', 'DESCRIÇÃO', 'PREÇO', 'BARRA', 'ncm', 'ncm'].forEach((c, k) => { ws.getRow(1).getCell(k + 1).value = c })
        ;['MF52', '13091', 'x', 77.58912, 6, '1', '2'].forEach((v, k) => { ws.getRow(2).getCell(k + 1).value = v })
        const r = await lerArquivosDaImportacao({ tabela: { nome: 'x.xlsx', bytes: new Uint8Array(await wb.xlsx.writeBuffer()) }, motor: null, coresDoFornecedor: ['BRANCO'] })
        expect(r.ok).toBe(false)
        expect((r as { erro: string }).erro).toContain('ncm')
    })
})
