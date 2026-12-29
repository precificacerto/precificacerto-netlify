/**
 * /api/fiscal/cadastro/produtos — GET: os produtos com a classificação efetiva e a origem de cada campo (o produto ou a categoria).
 * PUT `{ id, valores }`: o que o produto SOBRESCREVE (vazio = volta a herdar). O par CST do IBS/CBS + cClassTrib do produto não é gravado
 * aqui: é o do bloco "Classificação fiscal" da ficha do produto, que deriva dele a redução do preço. Módulo `fiscal`.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoCadastroFiscal, responderErroDoCadastroFiscal } from '@/lib/fiscal/rota-do-cadastro-fiscal'
import { gravarProdutoFiscal, listarProdutosFiscais } from '@/lib/fiscal/cadastro-fiscal-servidor'
import { CAMPOS_FISCAIS_DO_PRODUTO_NA_TELA_FISCAL, classificacaoEfetiva, validarValoresFiscais } from '@/utils/fiscal/classificacao-do-produto'
import { ehUuid } from '@/utils/nfe/validacao-da-nfe'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoCadastroFiscal(req, res, { GET: 'ver', PUT: 'editar' })
    if (!caller) return
    try {
        if (req.method === 'PUT') {
            const b = (req.body ?? {}) as { id?: unknown; valores?: unknown }
            const extras = Object.keys(b).filter((k) => k !== 'id' && k !== 'valores')
            if (extras.length) return res.status(400).json({ error: `campo desconhecido: ${extras.join(', ')}` })
            if (!ehUuid(b.id)) return res.status(400).json({ error: 'id: o produto' })
            const v = validarValoresFiscais(b.valores, CAMPOS_FISCAIS_DO_PRODUTO_NA_TELA_FISCAL)
            if ('erros' in v) return res.status(400).json({ error: v.erros.join('; '), erros: v.erros })
            await gravarProdutoFiscal(caller.tenant_id, b.id, v.valores)
        }
        const { produtos, categoriaAusente } = await listarProdutosFiscais(caller.tenant_id)
        return res.status(200).json({ categoriaAusente, produtos: produtos.map((p) => ({ ...p, efetiva: classificacaoEfetiva(p.proprio, p.daCategoria) })) })
    } catch (x) { return responderErroDoCadastroFiscal(res, x, 'ler ou gravar o produto') }
}
