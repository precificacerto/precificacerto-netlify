/**
 * /api/fiscal/cadastro/categorias — GET: as categorias (seções) do produto com a classificação fiscal e quantos produtos herdam dela.
 * PUT `{ id, valores: { campo: valor } }`: grava a classificação da categoria (vazio = nulo; as categorias começam vazias e a empresa
 * preenche). Módulo `fiscal`: ver para ler, editar para gravar.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoCadastroFiscal, responderErroDoCadastroFiscal } from '@/lib/fiscal/rota-do-cadastro-fiscal'
import { gravarCategoria, listarCategorias } from '@/lib/fiscal/cadastro-fiscal-servidor'
import { validarValoresFiscais } from '@/utils/fiscal/classificacao-do-produto'
import { ehUuid } from '@/utils/nfe/validacao-da-nfe'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoCadastroFiscal(req, res, { GET: 'ver', PUT: 'editar' })
    if (!caller) return
    try {
        if (req.method === 'GET') return res.status(200).json({ categorias: await listarCategorias(caller.tenant_id) })
        const b = (req.body ?? {}) as { id?: unknown; valores?: unknown }
        const extras = Object.keys(b).filter((k) => k !== 'id' && k !== 'valores')
        if (extras.length) return res.status(400).json({ error: `campo desconhecido: ${extras.join(', ')}` })
        if (!ehUuid(b.id)) return res.status(400).json({ error: 'id: a categoria' })
        const v = validarValoresFiscais(b.valores)
        if ('erros' in v) return res.status(400).json({ error: v.erros.join('; '), erros: v.erros })
        return res.status(200).json({ categoria: await gravarCategoria(caller.tenant_id, b.id, v.valores) })
    } catch (x) { return responderErroDoCadastroFiscal(res, x, 'ler ou gravar a categoria') }
}
