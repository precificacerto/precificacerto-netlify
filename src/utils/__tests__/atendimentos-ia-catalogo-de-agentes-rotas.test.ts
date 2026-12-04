/**
 * @jest-environment node
 *
 * PORTÃO — as três rotas da aba Agentes (0135, 04/12/2026): só super admin; o corpo é conferido ANTES da função; os códigos do banco chegam a quem clicou.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { NextApiRequest, NextApiResponse } from 'next'

const U = '00000000-0000-4000-8000-0000000000aa'
const E = '00000000-0000-4000-8000-0000000000e1'
let super_: boolean
const gravarSecao = jest.fn()
const gravarFamilia = jest.fn()
const lerPainel = jest.fn()
jest.mock('@/lib/get-caller-tenant', () => ({
    requireSuperAdmin: async (_req: unknown, res: any) => { if (!super_) { res.status(404).json({ error: 'Not found' }); return null } return { user_id: 'u-super' } },
}))
jest.mock('@/lib/atendimentos-ia/repositorio', () => ({
    codigoDoErro: (e: any) => e?.code ?? null,
    falhaInterna: (res: any, _onde: string, _e: unknown, frase: string) => res.status(500).json({ error: frase }),
}))
jest.mock('@/lib/atendimentos-ia/catalogo-de-agentes', () => ({
    gravarSecaoDoAgente: (...a: unknown[]) => gravarSecao(...a),
    gravarInstrucaoDaFamilia: (...a: unknown[]) => gravarFamilia(...a),
    lerPainelDosAgentes: (...a: unknown[]) => lerPainel(...a),
}))
import painel from '@/pages/api/super-admin/atendimentos-ia/catalogo/agentes/index'
import secao from '@/pages/api/super-admin/atendimentos-ia/catalogo/agentes/secao/[id]'
import familia from '@/pages/api/super-admin/atendimentos-ia/catalogo/agentes/familia'
import { LIMITE_DA_INSTRUCAO_DA_FAMILIA, LIMITE_DA_SECAO } from '@/utils/atendimentos-ia-agentes'

async function chamar(h: (q: NextApiRequest, r: NextApiResponse) => unknown, method: string, body?: unknown, query: Record<string, string> = {}) {
    let status = 0; let json: any
    const res = { status(c: number) { status = c; return this }, json(b: unknown) { json = b; return this } } as unknown as NextApiResponse
    await h({ method, body, query } as unknown as NextApiRequest, res)
    return { status, json }
}
beforeEach(() => { super_ = true; gravarSecao.mockReset(); gravarFamilia.mockReset(); lerPainel.mockReset() })

describe('GET /agentes', () => {
    it('só GET; quem não é super admin recebe 404 e a leitura nem acontece', async () => {
        expect((await chamar(painel, 'POST')).status).toBe(405)
        super_ = false
        expect((await chamar(painel, 'GET')).status).toBe(404)
        expect(lerPainel).not.toHaveBeenCalled()
    })
    it('devolve o painel; a falha do banco vira a frase fixa, sem vazar a mensagem', async () => {
        lerPainel.mockResolvedValueOnce({ agentes: [], familias: [] })
        expect(await chamar(painel, 'GET')).toEqual({ status: 200, json: { agentes: [], familias: [] } })
        lerPainel.mockRejectedValueOnce(new Error('relation "x" does not exist'))
        const r = await chamar(painel, 'GET')
        expect(r.status).toBe(500)
        expect(JSON.stringify(r.json)).not.toContain('relation')
    })
})

describe('PATCH /agentes/secao/[id]', () => {
    it('só PATCH, só super admin, id que não é uuid é 404 — e nada chega à função', async () => {
        expect((await chamar(secao, 'PUT', { texto: 'x' }, { id: U })).status).toBe(405)
        expect((await chamar(secao, 'PATCH', { texto: 'x' }, { id: 'abc' })).status).toBe(404)
        super_ = false
        expect((await chamar(secao, 'PATCH', { texto: 'x' }, { id: U })).status).toBe(404)
        expect(gravarSecao).not.toHaveBeenCalled()
    })
    it('corpo sem texto, texto vazio ou acima do limite: 400, antes da função', async () => {
        expect((await chamar(secao, 'PATCH', {}, { id: U })).status).toBe(400)
        expect((await chamar(secao, 'PATCH', { texto: '   ' }, { id: U })).status).toBe(400)
        expect((await chamar(secao, 'PATCH', { texto: 'a'.repeat(LIMITE_DA_SECAO + 1) }, { id: U })).status).toBe(400)
        expect(gravarSecao).not.toHaveBeenCalled()
    })
    it('o limite exato passa, com o autor da sessão e o texto como veio', async () => {
        gravarSecao.mockResolvedValueOnce({ ok: true })
        const texto = 'a'.repeat(LIMITE_DA_SECAO)
        expect((await chamar(secao, 'PATCH', { texto }, { id: U })).status).toBe(200)
        expect(gravarSecao).toHaveBeenCalledWith('u-super', U, texto)
    })
    it.each([[ 'P0002', 404 ], [ '42501', 403 ], [ '22023', 409 ]])('o código %s do banco chega como %s', async (code, status) => {
        gravarSecao.mockRejectedValueOnce(Object.assign(new Error('nada mudou'), { code }))
        expect((await chamar(secao, 'PATCH', { texto: 'x' }, { id: U })).status).toBe(status)
    })
    it('código desconhecido é 500 com a frase fixa', async () => {
        gravarSecao.mockRejectedValueOnce(Object.assign(new Error('boom'), { code: 'XX000' }))
        const r = await chamar(secao, 'PATCH', { texto: 'x' }, { id: U })
        expect([r.status, JSON.stringify(r.json).includes('boom')]).toEqual([500, false])
    })
})

describe('PUT /agentes/familia', () => {
    const ok = { familia: 'PVC', etapa_catalogo_id: E, instrucao: 'Pergunte o andar.' }
    it('só PUT e só super admin', async () => {
        expect((await chamar(familia, 'POST', ok)).status).toBe(405)
        super_ = false
        expect((await chamar(familia, 'PUT', ok)).status).toBe(404)
        expect(gravarFamilia).not.toHaveBeenCalled()
    })
    it.each([
        ['família em minúscula', { ...ok, familia: 'pvc' }],
        ['etapa que não é uuid', { ...ok, etapa_catalogo_id: 'x' }],
        ['instrução que não é texto', { ...ok, instrucao: 3 }],
        ['instrução vazia', { ...ok, instrucao: '  ' }],
        ['instrução acima do limite', { ...ok, instrucao: 'a'.repeat(LIMITE_DA_INSTRUCAO_DA_FAMILIA + 1) }],
    ])('%s: 400 e a função não é chamada', async (_nome, corpo) => {
        expect((await chamar(familia, 'PUT', corpo)).status).toBe(400)
        expect(gravarFamilia).not.toHaveBeenCalled()
    })
    it('grava com o autor da sessão; os códigos do banco chegam a quem clicou', async () => {
        gravarFamilia.mockResolvedValueOnce({ versao: 2 })
        expect(await chamar(familia, 'PUT', ok)).toEqual({ status: 200, json: { versao: 2 } })
        expect(gravarFamilia).toHaveBeenCalledWith('u-super', 'PVC', E, 'Pergunte o andar.')
        gravarFamilia.mockRejectedValueOnce(Object.assign(new Error('a etapa não usa o modelo'), { code: '22023' }))
        const r = await chamar(familia, 'PUT', ok)
        expect([r.status, r.json.error]).toEqual([409, 'a etapa não usa o modelo'])
        gravarFamilia.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'P0002' }))
        expect((await chamar(familia, 'PUT', ok)).status).toBe(404)
    })
})
