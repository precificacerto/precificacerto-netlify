/**
 * @jest-environment node
 *
 * A rota /api/maos-de-obra (dono do produto, 08/12/2026): só o administrador da empresa; a empresa é a da SESSÃO
 * (corpo com `tenant_id` é recusa); a principal só se renomeia; vertente de outra empresa não se edita nem arquiva.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { lerPedidoMaoDeObra } from '@/lib/pedido-mao-de-obra'

type Linha = Record<string, unknown>
const estado = { admin: true, linhas: [] as Linha[], gravacoes: [] as Array<{ op: string; valores: Linha; filtros: Array<[string, unknown]> }>, erroDeGravacao: null as null | { code: string; message: string } }

jest.mock('@/lib/get-caller-tenant', () => ({
  requireTenantAdmin: async (_req: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }) => {
    if (!estado.admin) { res.status(403).json({ error: 'Apenas administradores do tenant podem realizar esta ação' }); return null }
    return { user_id: 'u-1', tenant_id: 't-1', role: 'admin', is_super_admin: false }
  },
}))
jest.mock('@/supabase/admin', () => ({
  supabaseAdmin: {
    from: () => {
      const filtros: Array<[string, unknown]> = []
      let op: 'select' | 'insert' | 'update' = 'select'
      let valores: Linha = {}
      const q: Record<string, unknown> = {}
      const linhas = () => estado.linhas.filter((l) => filtros.every(([c, v]) => l[c] === v))
      const grava = () => {
        estado.gravacoes.push({ op, valores, filtros: [...filtros] })
        return { data: { id: 'novo' }, error: estado.erroDeGravacao }
      }
      q.select = () => q
      q.eq = (c: string, v: unknown) => { filtros.push([c, v]); return q }
      q.order = () => q
      q.limit = () => q
      q.insert = (v: Linha) => { op = 'insert'; valores = v; return q }
      q.update = (v: Linha) => { op = 'update'; valores = v; return q }
      q.maybeSingle = async () => (op === 'select' ? { data: linhas()[0] ?? null, error: null as unknown } : grava())
      q.single = async () => (op === 'select' ? { data: linhas()[0] ?? null, error: null as unknown } : grava())
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve(op === 'select' ? { data: linhas(), error: null } : grava()).then(ok)
      return q
    },
  },
}))

/* eslint-disable @typescript-eslint/no-require-imports */
const handler = require('@/pages/api/maos-de-obra').default as (req: NextApiRequest, res: NextApiResponse) => Promise<void>
/* eslint-enable @typescript-eslint/no-require-imports */

const VERTENTE_A = '11111111-0000-0000-0000-00000000a1a1'
const VERTENTE_OUTRA_EMPRESA = '22222222-0000-0000-0000-00000000b2b2'
const PRINCIPAL_A = '33333333-0000-0000-0000-00000000c3c3'

function chamar(body: unknown, method = 'POST') {
  const out = { status: 0, body: undefined as unknown }
  const res = { status: (n: number) => { out.status = n; return { json: (b: unknown) => { out.body = b } } } }
  return handler({ method, body } as unknown as NextApiRequest, res as unknown as NextApiResponse).then(() => out)
}

beforeEach(() => {
  estado.admin = true
  estado.erroDeGravacao = null
  estado.gravacoes = []
  estado.linhas = [
    { id: VERTENTE_A, tenant_id: 't-1', principal: false, ordem: 2, arquivada_em: null },
    { id: VERTENTE_OUTRA_EMPRESA, tenant_id: 't-2', principal: false, ordem: 2, arquivada_em: null },
  ]
})

describe('/api/maos-de-obra', () => {
  it('quem não é administrador recebe 403 e nada é gravado', async () => {
    estado.admin = false
    expect((await chamar({ acao: 'criar', nome: 'Alumínio', funcionarios: 3, horas: 176 })).status).toBe(403)
    expect(estado.gravacoes).toEqual([])
  })

  it('só POST', async () => {
    expect((await chamar({}, 'GET')).status).toBe(405)
  })

  it('criar grava na empresa da sessão, com o autor da sessão, depois da última ordem', async () => {
    const r = await chamar({ acao: 'criar', nome: ' Alumínio ', funcionarios: 3, horas: 176 })
    expect(r.status).toBe(200)
    expect(estado.gravacoes).toHaveLength(1)
    expect(estado.gravacoes[0].op).toBe('insert')
    expect(estado.gravacoes[0].valores).toMatchObject({
      tenant_id: 't-1', nome: 'Alumínio', principal: false, ordem: 3,
      funcionarios: 3, horas_mensais_por_funcionario: 176, atualizado_por: 'u-1',
    })
  })

  it('corpo com tenant_id é recusa, e nada é gravado', async () => {
    const r = await chamar({ acao: 'criar', nome: 'Alumínio', funcionarios: 3, horas: 176, tenant_id: 't-2' })
    expect(r.status).toBe(400)
    expect(estado.gravacoes).toEqual([])
  })

  it('editar vertente de outra empresa é 404, e nada é gravado', async () => {
    const r = await chamar({ acao: 'editar', id: VERTENTE_OUTRA_EMPRESA, nome: 'X', funcionarios: 1, horas: 10 })
    expect(r.status).toBe(404)
    expect(estado.gravacoes).toEqual([])
  })

  it('arquivar a vertente da empresa marca arquivada_em, filtrando pela empresa', async () => {
    const r = await chamar({ acao: 'arquivar', id: VERTENTE_A })
    expect(r.status).toBe(200)
    expect(estado.gravacoes[0].op).toBe('update')
    expect(typeof estado.gravacoes[0].valores.arquivada_em).toBe('string')
    expect(estado.gravacoes[0].filtros).toEqual(expect.arrayContaining([['id', VERTENTE_A], ['tenant_id', 't-1']]))
  })

  it('a principal não se arquiva', async () => {
    estado.linhas.push({ id: PRINCIPAL_A, tenant_id: 't-1', principal: true, ordem: 1, arquivada_em: null })
    const r = await chamar({ acao: 'arquivar', id: PRINCIPAL_A })
    expect(r.status).toBe(400)
    expect(estado.gravacoes).toEqual([])
  })

  it('renomear a principal que ainda não tem linha cria a linha principal sem minutos', async () => {
    const r = await chamar({ acao: 'renomear_principal', nome: 'Esquadrias' })
    expect(r.status).toBe(200)
    expect(estado.gravacoes[0]).toMatchObject({ op: 'insert', valores: { tenant_id: 't-1', nome: 'Esquadrias', principal: true } })
    expect(estado.gravacoes[0].valores).not.toHaveProperty('funcionarios')
  })

  it('renomear a principal que já tem linha atualiza só o nome dela', async () => {
    estado.linhas.push({ id: PRINCIPAL_A, tenant_id: 't-1', principal: true, ordem: 1, arquivada_em: null })
    await chamar({ acao: 'renomear_principal', nome: 'Esquadrias' })
    expect(estado.gravacoes[0].op).toBe('update')
    expect(estado.gravacoes[0].valores).toMatchObject({ nome: 'Esquadrias' })
    expect(estado.gravacoes[0].filtros).toEqual(expect.arrayContaining([['id', PRINCIPAL_A], ['tenant_id', 't-1']]))
  })

  it('rótulo repetido (23505) vira 409 com a frase', async () => {
    estado.erroDeGravacao = { code: '23505', message: 'duplicate key' }
    const r = await chamar({ acao: 'criar', nome: 'Alumínio', funcionarios: 3, horas: 176 })
    expect(r.status).toBe(409)
    expect(r.body).toEqual({ error: 'Já existe uma mão de obra com esse nome' })
  })
})

describe('a leitura do pedido', () => {
  it('criar sem horas é recusa com o nome do campo', () => {
    expect(lerPedidoMaoDeObra({ acao: 'criar', nome: 'Alumínio', funcionarios: 3 })).toEqual({ erro: 'Informe as horas por funcionário no mês (mais que 0 e até 744)' })
  })
  it('criar com zero funcionários é recusa', () => {
    expect(lerPedidoMaoDeObra({ acao: 'criar', nome: 'Alumínio', funcionarios: 0, horas: 176 })).toEqual({ erro: 'Informe o número de funcionários da mão de obra (1 ou mais)' })
  })
  it('nome vazio é recusa', () => {
    expect(lerPedidoMaoDeObra({ acao: 'renomear_principal', nome: '   ' })).toEqual({ erro: 'O nome da mão de obra precisa ter de 1 a 60 caracteres' })
  })
  it('id que não é uuid é recusa', () => {
    expect(lerPedidoMaoDeObra({ acao: 'arquivar', id: "1' or 1=1" })).toEqual({ erro: 'id da mão de obra inválido' })
  })
})
