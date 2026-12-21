/**
 * A FOTO DE PÉ (21/12/2026): a ficha de lado vai ao modelo da leitura já girada. O giro é dito pelo modelo das tarefas simples e aplicado pelo
 * código; toda falha deixa a foto como veio.
 */
import sharp from 'sharp'
import { fotoDePe, giroDaResposta, PERGUNTA_DO_GIRO } from '@/lib/atendimentos-ia/foto-de-pe'

/** Uma foto de 40 x 20 (deitada): girada 90°, fica 20 x 40. */
const deitada = async () => new Uint8Array(await sharp({ create: { width: 40, height: 20, channels: 3, background: '#fff' } }).jpeg().toBuffer())
const tamanho = async (b: Uint8Array) => { const m = await sharp(Buffer.from(b)).metadata(); return [m.width, m.height] }
const resposta = (texto: string, status = 200) => jest.fn(async () => ({ ok: status < 300, status, json: async () => ({ content: [{ type: 'thinking' }, { type: 'text', text: texto }] }) })) as unknown as typeof fetch

describe('o giro dito pelo modelo', () => {
    it('lê 0, 90, 180 ou 270 na resposta; o resto é nulo', () => {
        expect(giroDaResposta('**270**')).toBe(270)
        expect(giroDaResposta('0\n\nO texto já está de pé')).toBe(0)
        expect(giroDaResposta('1800')).toBeNull()
        expect(giroDaResposta('45')).toBeNull()
        expect(giroDaResposta(undefined)).toBeNull()
    })
    it('girada: a foto vai girada no sentido dito, e o pedido leva a miniatura e a pergunta', async () => {
        const f = resposta('**90**')
        const r = await fotoDePe('chave', await deitada(), f)
        expect(r).toMatchObject({ graus: 90, detalhe: 'girada' })
        expect(await tamanho(r.bytes)).toEqual([20, 40])
        const corpo = JSON.parse(((f as unknown as jest.Mock).mock.calls[0][1] as RequestInit).body as string)
        expect(corpo.model).toBe('claude-haiku-5-5')
        expect(corpo.messages[0].content[1].text).toBe(PERGUNTA_DO_GIRO)
        expect(corpo.messages[0].content[0].type).toBe('image')
    })
    it('de pé, sem chave, com erro ou com resposta sem giro: a foto segue como veio', async () => {
        for (const [f, chave, detalhe] of [[resposta('0'), 'k', 'de_pe'], [resposta('90'), undefined, 'sem_chave'], [resposta('x', 500), 'k', 'status_500'], [resposta('não sei'), 'k', 'resposta_sem_giro']] as const) {
            const r = await fotoDePe(chave, await deitada(), f)
            expect(r.detalhe).toBe(detalhe)
            expect(await tamanho(r.bytes)).toEqual([40, 20])
        }
        const lanca = jest.fn(async () => { throw new Error('rede') }) as unknown as typeof fetch
        expect((await fotoDePe('k', await deitada(), lanca)).detalhe).toBe('falhou')
        expect(await fotoDePe('k', new Uint8Array([1, 2, 3]), resposta('90'))).toMatchObject({ graus: null, detalhe: 'nao_abriu' })
    })
})
