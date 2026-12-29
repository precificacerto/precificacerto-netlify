/**
 * POST /api/sped/gerar — GERA o arquivo EFD ICMS/IPI do mês `{ competencia, finalidade }`: o TXT em ISO-8859-1 (CR LF), como download, depois
 * do gerador e do validador estrutural; grava no histórico quem, quando e o sha256. Faltando dado: 422 com a lista do que falta e onde
 * preencher (nada é gravado). Módulo `fiscal` (editar).
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoSped, responderErroDoSped } from '@/lib/sped/rota-do-sped'
import { gerarArquivo } from '@/lib/sped/sped-servidor'
import { validarGeracao } from '@/utils/sped/validacao-do-sped'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoSped(req, res, 'POST', 'editar')
    if (!caller) return
    const v = validarGeracao(req.body)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        const r = await gerarArquivo(caller.tenant_id, caller.user_id, v.valor.competencia, v.valor.finalidade)
        if ('faltas' in r) return res.status(422).json({ error: 'O arquivo não foi gerado: falta dado.', faltas: r.faltas, avisos: r.avisos, errosDoValidador: r.errosDoValidador ?? [] })
        res.setHeader('Content-Type', 'text/plain; charset=ISO-8859-1')
        res.setHeader('Content-Disposition', `attachment; filename="${r.nome}"`)
        res.setHeader('X-Sped-Sha256', r.sha256)
        res.setHeader('X-Sped-Linhas', String(r.linhas))
        res.setHeader('Cache-Control', 'no-store')
        return res.status(200).send(r.bytes)
    } catch (e) { return responderErroDoSped(res, e, 'gerar o arquivo') }
}
