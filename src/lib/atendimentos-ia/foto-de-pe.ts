/**
 * A FOTO DE PÉ (dono do produto, 21/12/2026: "Atacar a leitura"). A ficha fotografada de lado é lida errado: o modelo não segue cada linha até a
 * coluna marcada. Medido no caso 07 (a ficha de 14 itens, de lado): de pé, a leitura achou 13 itens em vez de 10, e a nota foi de 51,9 a 59,6.
 *
 * Antes de a foto ir ao modelo da leitura, um pedido pequeno ao modelo das tarefas simples (a miniatura de 512 px, ~280 tokens de entrada) diz
 * quantos graus ela precisa girar no sentido horário; o código gira. Medido em 21/12/2026: 8 acertos em 8 (as quatro orientações, duas vezes),
 * cerca de US$ 0,003 e de 2 a 4 s por foto. A orientação gravada no arquivo (EXIF) é aplicada antes, de graça.
 *
 * Nunca lança e nunca bloqueia a leitura: sem chave, com falha, com prazo estourado ou com uma resposta que não é 0, 90, 180 ou 270, a foto segue
 * como veio (`graus: null`).
 */
import sharp from 'sharp'
import { MODELO_DAS_TAREFAS_SIMPLES, URL_DA_API_ANTHROPIC, VERSAO_DA_API_ANTHROPIC } from '@/lib/atendimentos-ia/modelo-da-ia'
import { prazo } from '@/lib/atendimentos-ia/prazo'

export const PRAZO_DO_GIRO_MS = 8_000
export const LADO_DA_MINIATURA = 512
export const PERGUNTA_DO_GIRO = 'Quantos graus esta foto precisa girar no sentido HORÁRIO para o texto impresso ficar de pé (legível)? Responda só com 0, 90, 180 ou 270.'

export type Giro = 0 | 90 | 180 | 270

/** O giro na resposta do modelo: o primeiro 0, 90, 180 ou 270 dela; outra coisa é nulo. */
export function giroDaResposta(texto: unknown): Giro | null {
    if (typeof texto !== 'string') return null
    const m = texto.match(/(?<!\d)(0|90|180|270)(?!\d)/)
    return m ? (Number(m[1]) as Giro) : null
}

export type FotoDePe = { bytes: Uint8Array; graus: Giro | null; detalhe: string }

/** A foto de pé: a orientação do EXIF aplicada e o giro que o modelo disse. Nunca lança. */
export async function fotoDePe(chave: string | undefined, bytes: Uint8Array, perguntar: typeof fetch = fetch): Promise<FotoDePe> {
    let base: Buffer
    try {
        base = await sharp(Buffer.from(bytes)).rotate().toBuffer()
    } catch {
        return { bytes, graus: null, detalhe: 'nao_abriu' }
    }
    if (!chave) return { bytes: new Uint8Array(base), graus: null, detalhe: 'sem_chave' }
    const limite = prazo(PRAZO_DO_GIRO_MS)
    try {
        const miniatura = await sharp(base).resize({ width: LADO_DA_MINIATURA, height: LADO_DA_MINIATURA, fit: 'inside' }).jpeg({ quality: 70 }).toBuffer()
        const r = await perguntar(URL_DA_API_ANTHROPIC, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-api-key': chave, 'anthropic-version': VERSAO_DA_API_ANTHROPIC },
            signal: limite.signal,
            body: JSON.stringify({
                model: MODELO_DAS_TAREFAS_SIMPLES, max_tokens: 1500, output_config: { effort: 'low' },
                messages: [{ role: 'user', content: [
                    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: miniatura.toString('base64') } },
                    { type: 'text', text: PERGUNTA_DO_GIRO },
                ] }],
            }),
        })
        if (!r.ok) return { bytes: new Uint8Array(base), graus: null, detalhe: `status_${r.status}` }
        const corpo = (await r.json().catch((): null => null)) as { content?: Array<{ type?: unknown; text?: unknown }> } | null
        const texto = Array.isArray(corpo?.content) ? corpo.content.find((b) => b.type === 'text')?.text : undefined
        const graus = giroDaResposta(texto)
        if (graus === null) return { bytes: new Uint8Array(base), graus: null, detalhe: 'resposta_sem_giro' }
        if (graus === 0) return { bytes: new Uint8Array(base), graus, detalhe: 'de_pe' }
        const girada = await sharp(base).rotate(graus).jpeg({ quality: 90 }).toBuffer()
        return { bytes: new Uint8Array(girada), graus, detalhe: 'girada' }
    } catch {
        return { bytes: new Uint8Array(base), graus: null, detalhe: limite.estourou() ? 'prazo' : 'falhou' }
    } finally {
        limite.limpar()
    }
}
