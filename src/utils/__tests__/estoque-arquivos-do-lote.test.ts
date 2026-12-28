/**
 * @jest-environment node
 *
 * OS ARQUIVOS DO LOTE (dono do produto, 28/12/2026: vários XMLs ou um .ZIP; até 50 arquivos ou 20 MB; dentro do ZIP só .xml, sem caminhos e
 * sem zip-bomb). O ZIP é montado no teste com o JSZip (o mesmo da leitura).
 */
import JSZip from 'jszip'
import { dividirEmEnvios, lerArquivosDoLote, LIMITE_DO_ENVIO_BYTES } from '@/utils/estoque/arquivos-do-lote'

const bytes = (t: string) => new TextEncoder().encode(t)
async function zip(arquivos: Record<string, string | Uint8Array>, comprimir = false): Promise<Uint8Array> {
    const z = new JSZip()
    for (const [nome, conteudo] of Object.entries(arquivos)) z.file(nome, conteudo)
    return z.generateAsync({ type: 'uint8array', compression: comprimir ? 'DEFLATE' : 'STORE' })
}

describe('os arquivos do lote', () => {
    it('XMLs soltos e um ZIP com XMLs: cada XML vira um texto; o que não é .xml nem .zip é recusado com o motivo', async () => {
        const r = await lerArquivosDoLote([
            { nome: 'a.xml', bytes: bytes('<NFe>a</NFe>') },
            { nome: 'notas.zip', bytes: await zip({ 'b.xml': '<NFe>b</NFe>', 'c.XML': '<NFe>c</NFe>' }) },
            { nome: 'nota.pdf', bytes: bytes('%PDF') },
        ])
        expect(r.xmls).toEqual([{ nome: 'a.xml', texto: '<NFe>a</NFe>' }, { nome: 'b.xml', texto: '<NFe>b</NFe>' }, { nome: 'c.XML', texto: '<NFe>c</NFe>' }])
        expect(r.recusados).toEqual([{ nome: 'nota.pdf', motivo: 'não é .xml nem .zip' }])
        expect(r.recusaDoEnvio).toBeNull()
    })
    it('ZIP com arquivo que não é XML: o arquivo é recusado (os XMLs do mesmo ZIP entram); pasta e caminho também', async () => {
        const r = await lerArquivosDoLote([{ nome: 'misto.zip', bytes: await zip({ 'nota.xml': '<NFe/>', 'virus.exe': 'MZ', 'pasta/outra.xml': '<NFe/>' }) }])
        expect(r.xmls.map((x) => x.nome)).toEqual(['nota.xml'])
        expect(r.recusados).toEqual(expect.arrayContaining([
            { nome: 'misto.zip › virus.exe', motivo: 'dentro do ZIP só entram arquivos .xml' },
            { nome: 'misto.zip › pasta/outra.xml', motivo: 'arquivo com caminho dentro do ZIP (só .xml na raiz)' },
        ]))
    })
    it('ZIP-BOMBA: o XML que descompacta acima de 1 MB é recusado pelo que sai do fluxo (o pequeno do lado entra)', async () => {
        const grande = '<NFe>' + 'A'.repeat(3_000_000) + '</NFe>'      // ~3 MB que comprimem para poucos KB
        const z = await zip({ 'bomba.xml': grande, 'ok.xml': '<NFe/>' }, true)
        expect(z.length).toBeLessThan(100_000)
        const r = await lerArquivosDoLote([{ nome: 'z.zip', bytes: z }])
        expect(r.xmls.map((x) => x.nome)).toEqual(['ok.xml'])
        expect(r.recusados).toEqual([{ nome: 'z.zip › bomba.xml', motivo: 'XML acima de 1 MB descompactado' }])
    })
    it('mais de 50 XMLs ou mais de 20 MB enviados: o envio inteiro é recusado', async () => {
        const muitos = Array.from({ length: 51 }, (_, i) => ({ nome: `${i}.xml`, bytes: bytes('<NFe/>') }))
        expect((await lerArquivosDoLote(muitos)).recusaDoEnvio).toBe('O envio tem 51 XMLs: o limite é 50 por envio.')
        const enorme = [{ nome: 'x.zip', bytes: new Uint8Array(LIMITE_DO_ENVIO_BYTES + 1) }]
        expect((await lerArquivosDoLote(enorme)).recusaDoEnvio).toBe('O envio tem 20.0 MB: o limite é 20 MB por envio.')
    })
    it('o lote é dividido em envios que cabem na requisição, sem partir um XML', () => {
        const x = (n: number) => ({ nome: String(n), texto: 'a'.repeat(n) })
        expect(dividirEmEnvios([x(40), x(40), x(30), x(90)], 100).map((e) => e.map((i) => i.nome))).toEqual([['40', '40'], ['30'], ['90']])
    })
})
