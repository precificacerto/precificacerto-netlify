/**
 * GET /api/super-admin/atendimentos-ia/motores/[id]/tipologias — AS TIPOLOGIAS DO MOTOR, na árvore Fornecedor → Linha → Série → Tipologia
 * (dono do produto, 15/12/2026). Com `?tipologia=<código>`, UMA tipologia: a Detalhe e as abas Perfis, Insumos, Vidros, Variáveis e Fórmulas,
 * cada uma na ordem do arquivo. Só leitura. Só o super admin (os outros recebem 404); o motor ou a tipologia que não existe é 404.
 * A árvore é a leitura da coluna `linha` (`arvore-do-motor.ts`); o banco não muda.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { superAdminOu404 } from '@/lib/get-caller-tenant'
import { metodoNaoPermitido } from '@/lib/atendimentos-ia/base-de-conhecimento-servidor'
import { falhaInterna, lerTipologiaDoMotor, lerTipologiasDoMotor } from '@/lib/atendimentos-ia/repositorio'
import { linhaESerie, montarArvore } from '@/lib/atendimentos-ia/arvore-do-motor'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await superAdminOu404(req, res)
    if (!caller) return
    if (req.method !== 'GET') return metodoNaoPermitido(res, ['GET'])
    const id = typeof req.query.id === 'string' ? req.query.id : ''
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'O motor tem de ser um id.' })
    const codigo = req.query.tipologia
    if (codigo !== undefined && (typeof codigo !== 'string' || codigo === '' || codigo.length > 200)) {
        return res.status(400).json({ error: 'A tipologia tem de ser um código.' })
    }
    try {
        if (typeof codigo === 'string') {
            const lida = await lerTipologiaDoMotor(id, codigo)
            if (lida === null) return res.status(404).json({ error: `A tipologia ${codigo} não está neste motor.` })
            return res.status(200).json({ ...lida, ...linhaESerie(lida.linha), linha_do_arquivo: lida.linha })
        }
        const lido = await lerTipologiasDoMotor(id)
        if (lido === null) return res.status(404).json({ error: 'Motor não encontrado.' })
        return res.status(200).json({ motor: lido.motor, total: lido.tipologias.length, linhas: montarArvore(lido.tipologias) })
    } catch (e) {
        return falhaInterna(res, 'ler as tipologias do motor', e, 'Não foi possível ler as tipologias do motor.')
    }
}
