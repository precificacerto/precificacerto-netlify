/**
 * OS ARQUIVOS DO LOTE de notas (dono do produto, 28/12/2026: "'Importar XML' aceita VÁRIOS arquivos de uma vez (seleção múltipla e arrastar e
 * soltar) e também um .ZIP com XMLs. Limite: 50 arquivos ou 20 MB por envio. Dentro do ZIP só .xml, sem caminhos e sem zip-bomb: limite de
 * descompactação. Cada XML é uma nota.").
 *
 * Roda no NAVEGADOR (o ZIP é aberto lá: a função da Vercel não recebe corpo acima de 4,5 MB) e só produz TEXTO de XML; o servidor relê cada
 * texto com o leitor seguro e recusa o que não for NF-e. Os limites aqui protegem a tela; os do servidor (`validacao.ts`) protegem o sistema.
 *
 *  - .xml solto: lido como texto (UTF-8); acima de 1 MB é recusado;
 *  - .zip: cada entrada tem de ser um .xml NA RAIZ (nome com pasta, "..", ou outra extensão: recusado com o motivo); a descompactação é lida
 *    em pedaços e PARA em 1 MB por arquivo e 30 MB no total (o tamanho declarado no ZIP não é confiado: é o que sai do fluxo que conta);
 *  - qualquer outro arquivo: recusado;
 *  - no total, até 50 XMLs e 20 MB de arquivos enviados.
 */
import JSZip from 'jszip'

export const LIMITE_DE_ARQUIVOS = 50
export const LIMITE_DO_ENVIO_BYTES = 20 * 1024 * 1024
export const LIMITE_POR_XML_BYTES = 1_000_000
export const LIMITE_DESCOMPACTADO_BYTES = 30 * 1024 * 1024

export type ArquivoDoLote = { nome: string; bytes: Uint8Array }
export type XmlDoLote = { nome: string; texto: string }
export type ArquivoRecusado = { nome: string; motivo: string }
export type LoteLido = { xmls: XmlDoLote[]; recusados: ArquivoRecusado[]; recusaDoEnvio: string | null }

type Fluxo = { on: (ev: string, f: (x: never) => void) => Fluxo; pause: () => void; resume: () => void }
const decodificador = () => new TextDecoder('utf-8', { fatal: false })
/** O texto de um arquivo XML como a importação o lê (UTF-8, sem a marca de ordem): o texto cujo sha256 o aceite grava (o "Anexar XML" usa o mesmo). */
export const textoDoXml = (bytes: Uint8Array | ArrayBuffer) => decodificador().decode(bytes)

/** Lê uma entrada do ZIP em pedaços, parando no limite (nunca confia no tamanho declarado). */
function lerEntrada(entrada: JSZip.JSZipObject, limite: number): Promise<Uint8Array | { excedeu: true }> {
    return new Promise((resolve, reject) => {
        const pedacos: Uint8Array[] = []
        let total = 0
        let parou = false
        // `internalStream` existe no JSZip 3 e não está nos tipos publicados
        const fluxo = (entrada as unknown as { internalStream: (t: 'uint8array') => Fluxo }).internalStream('uint8array')
        fluxo.on('data', (pedaco: Uint8Array) => {
            if (parou) return
            total += pedaco.length
            if (total > limite) { parou = true; fluxo.pause(); resolve({ excedeu: true }); return }
            pedacos.push(pedaco)
        })
        fluxo.on('error', (e: Error) => { if (!parou) { parou = true; reject(e) } })
        fluxo.on('end', () => {
            if (parou) return
            const saida = new Uint8Array(total)
            let i = 0
            for (const p of pedacos) { saida.set(p, i); i += p.length }
            resolve(saida)
        })
        fluxo.resume()
    })
}

export async function lerArquivosDoLote(arquivos: readonly ArquivoDoLote[]): Promise<LoteLido> {
    const xmls: XmlDoLote[] = []
    const recusados: ArquivoRecusado[] = []
    const enviados = arquivos.reduce((s, a) => s + a.bytes.length, 0)
    if (enviados > LIMITE_DO_ENVIO_BYTES) {
        return { xmls, recusados, recusaDoEnvio: `O envio tem ${(enviados / 1024 / 1024).toFixed(1)} MB: o limite é ${LIMITE_DO_ENVIO_BYTES / 1024 / 1024} MB por envio.` }
    }
    let descompactado = 0
    for (const a of arquivos) {
        if (/\.xml$/i.test(a.nome)) {
            if (a.bytes.length > LIMITE_POR_XML_BYTES) { recusados.push({ nome: a.nome, motivo: 'XML acima de 1 MB' }); continue }
            xmls.push({ nome: a.nome, texto: decodificador().decode(a.bytes) })
            continue
        }
        if (!/\.zip$/i.test(a.nome)) { recusados.push({ nome: a.nome, motivo: 'não é .xml nem .zip' }); continue }
        let zip: JSZip
        try { zip = await JSZip.loadAsync(a.bytes) } catch { recusados.push({ nome: a.nome, motivo: 'ZIP ilegível' }); continue }
        for (const entrada of Object.values(zip.files)) {
            const nome = `${a.nome} › ${entrada.name}`
            if (entrada.dir) { recusados.push({ nome, motivo: 'pasta dentro do ZIP (só arquivos .xml na raiz)' }); continue }
            // o nome ORIGINAL (o JSZip normaliza "../" no `name`; `unsafeOriginalName` guarda o que veio no arquivo)
            const original = (entrada as unknown as { unsafeOriginalName?: string }).unsafeOriginalName ?? entrada.name
            if (/[\\/]/.test(original) || original.includes('..')) { recusados.push({ nome, motivo: 'arquivo com caminho dentro do ZIP (só .xml na raiz)' }); continue }
            if (!/\.xml$/i.test(entrada.name)) { recusados.push({ nome, motivo: 'dentro do ZIP só entram arquivos .xml' }); continue }
            const lido = await lerEntrada(entrada, Math.min(LIMITE_POR_XML_BYTES, LIMITE_DESCOMPACTADO_BYTES - descompactado))
            if ('excedeu' in lido) {
                const motivo = descompactado + LIMITE_POR_XML_BYTES > LIMITE_DESCOMPACTADO_BYTES ? `o ZIP passa de ${LIMITE_DESCOMPACTADO_BYTES / 1024 / 1024} MB descompactado` : 'XML acima de 1 MB descompactado'
                recusados.push({ nome, motivo })
                continue
            }
            descompactado += lido.length
            xmls.push({ nome: entrada.name, texto: decodificador().decode(lido) })
        }
    }
    if (xmls.length > LIMITE_DE_ARQUIVOS) {
        return { xmls: [], recusados, recusaDoEnvio: `O envio tem ${xmls.length} XMLs: o limite é ${LIMITE_DE_ARQUIVOS} por envio.` }
    }
    return { xmls, recusados, recusaDoEnvio: null }
}

/** Divide os XMLs em envios que cabem numa requisição (`limite` caracteres somados). */
export function dividirEmEnvios<T extends { texto: string }>(xmls: readonly T[], limite: number): T[][] {
    const envios: T[][] = []
    let atual: T[] = []
    let soma = 0
    for (const x of xmls) {
        if (atual.length && soma + x.texto.length > limite) { envios.push(atual); atual = []; soma = 0 }
        atual.push(x); soma += x.texto.length
    }
    if (atual.length) envios.push(atual)
    return envios
}
