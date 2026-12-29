/**
 * GET /api/sped/estado?competencia=AAAA-MM — a tela Fiscal › SPED: a configuração do arquivo, os fechamentos do estoque, as pendências do mês
 * (o gerador rodado sem gravar: o que falta e onde preencher), os itens do estoque com o tipo e o NCM, as NF-e de saída do mês e a declaração
 * "Não houve saídas", e o histórico das gerações. Login e o
 * módulo `fiscal` (ver); o tenant é o do chamador.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoSped, responderErroDoSped, ehAdministrador } from '@/lib/sped/rota-do-sped'
import { lerConfiguracao, lerFechamentos, lerHistorico, lerPendencias, lerSaidas } from '@/lib/sped/sped-servidor'
import { validarCompetencia } from '@/utils/sped/validacao-do-sped'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const caller = await portaDoSped(req, res, 'GET', 'ver')
    if (!caller) return
    const c = validarCompetencia(req.query.competencia)
    if ('erro' in c) return res.status(400).json({ error: c.erro })
    try {
        const [configuracao, fechamentos, historico, pendencias, saidas] = await Promise.all([
            lerConfiguracao(caller.tenant_id), lerFechamentos(caller.tenant_id), lerHistorico(caller.tenant_id), lerPendencias(caller.tenant_id, c.valor), lerSaidas(caller.tenant_id, c.valor),
        ])
        return res.status(200).json({ competencia: c.valor, configuracao, fechamentos, historico, pendencias, saidas, podeReabrir: ehAdministrador(caller) })
    } catch (e) { return responderErroDoSped(res, e, 'ler o SPED') }
}
