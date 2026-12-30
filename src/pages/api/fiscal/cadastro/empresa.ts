/**
 * /api/fiscal/cadastro/empresa — GET: o emitente como a NF-e e o SPED o leem (`lerEmitenteFiscal`), com o que falta (`faltasDoEmitente`).
 * PUT `{ campo: valor }`: grava só o que veio, cada campo na sua tabela de sempre (tenants, tenant_settings, sped_configuracao). Ver: módulo
 * `fiscal`; gravar: edição no Fiscal E administrador da conta (as colunas são as de Configurações › Empresa).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoCadastroFiscal, responderErroDoCadastroFiscal } from '@/lib/fiscal/rota-do-cadastro-fiscal'
import { gravarEmitenteFiscal, lerEmitenteFiscal } from '@/lib/fiscal/cadastro-fiscal-servidor'
import { validarEmpresaEmitente } from '@/utils/fiscal/validacao-do-cadastro-fiscal'
import { crtDoEmitente, faltasDoEmitente } from '@/utils/fiscal/emitente-e-destinatario'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoCadastroFiscal(req, res, { GET: 'ver', PUT: 'admin' })
    if (!caller) return
    try {
        let e = await lerEmitenteFiscal(caller.tenant_id)
        if (req.method === 'PUT') {
            const v = validarEmpresaEmitente(req.body, e.uf)
            if ('erros' in v) return res.status(400).json({ error: v.erros.join('; '), erros: v.erros })
            e = await gravarEmitenteFiscal(caller.tenant_id, caller.user_id, v.mudanca)
        }
        return res.status(200).json({ emitente: e, crt: crtDoEmitente(e.regime, e.crtDoSimplesHibrido ?? null), faltas: faltasDoEmitente(e) })
    } catch (x) { return responderErroDoCadastroFiscal(res, x, 'ler ou gravar a empresa emitente') }
}
