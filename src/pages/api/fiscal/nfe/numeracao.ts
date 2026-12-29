/**
 * /api/fiscal/nfe/numeracao — GET: a série e o próximo número da NF-e da empresa (nulos = não informados). PUT `{ serie, proximoNumero }`.
 * Sem padrão: o rascunho recusa com o nome enquanto faltam; o número definitivo é confirmado pela API de emissão. Módulo `fiscal`.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDaNfe, responderErroDaNfe } from '@/lib/nfe/rota-da-nfe'
import { gravarNumeracao, lerNumeracao } from '@/lib/nfe/nfe-servidor'
import { validarNumeracao } from '@/utils/nfe/validacao-da-nfe'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDaNfe(req, res, { GET: 'ver', PUT: 'editar' })
    if (!caller) return
    try {
        if (req.method === 'GET') return res.status(200).json(await lerNumeracao(caller.tenant_id))
        const v = validarNumeracao(req.body)
        if ('erro' in v) return res.status(400).json({ error: v.erro })
        return res.status(200).json(await gravarNumeracao(caller.tenant_id, caller.user_id, v.valor.serie, v.valor.proximoNumero))
    } catch (e) { return responderErroDaNfe(res, e, 'ler ou gravar a numeração') }
}
