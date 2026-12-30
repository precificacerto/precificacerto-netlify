/**
 * /api/fiscal/cadastro/painel — GET: o quadro "Pronto para emitir" (a empresa, % de clientes e de produtos completos, e o que falta), com as
 * MESMAS regras do rascunho da NF-e (`montarPainel`). Módulo `fiscal`, ver.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoCadastroFiscal, responderErroDoCadastroFiscal } from '@/lib/fiscal/rota-do-cadastro-fiscal'
import { lerEmitenteFiscal, listarClientesFiscais, listarProdutosFiscais } from '@/lib/fiscal/cadastro-fiscal-servidor'
import { montarPainel } from '@/utils/fiscal/pronto-para-emitir'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoCadastroFiscal(req, res, { GET: 'ver' })
    if (!caller) return
    try {
        const [emitente, clientes, produtos] = await Promise.all([lerEmitenteFiscal(caller.tenant_id), listarClientesFiscais(caller.tenant_id), listarProdutosFiscais(caller.tenant_id)])
        return res.status(200).json({ ...montarPainel({ emitente, clientes, produtos: produtos.produtos }), categoriaAusente: produtos.categoriaAusente })
    } catch (x) { return responderErroDoCadastroFiscal(res, x, 'montar o painel') }
}
