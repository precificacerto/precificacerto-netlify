/**
 * /api/sped/saidas — AS NF-e DE SAÍDA da empresa (dono do produto, 30/12/2026: o sistema não emite NF-e; a empresa emite em outro emissor e
 * importa o XML aqui, para a apuração do Bloco E ser verdadeira).
 *  - GET ?competencia=AAAA-MM: as notas de saída do mês e a declaração "Não houve saídas neste mês" (módulo `fiscal`, ver);
 *  - POST `{ arquivos: [{ nome, texto }] }` (até 50 por envio; a tela abre o .ZIP e divide o lote, como no estoque): cada XML relido pelo leitor
 *    seguro e guardado se a EMITENTE é a própria empresa, autorizada e de saída; a mesma chave não entra duas vezes; o mês declarado sem saídas
 *    recusa. Cada arquivo volta IMPORTADA, DUPLICADA ou RECUSADA com o motivo (módulo `fiscal`, editar). Depois, os itens das notas que entraram
 *    são aplicados ao estoque pela classificação já gravada de cada código (31/12/2026, `aplicarSaidasImportadas`): `estoque` traz o resultado
 *    de cada item (baixado, não baixa, pendente com o motivo), ou o aviso sem a migração 20261231000100.
 * O tenant é sempre o do chamador; campo a mais é recusado.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { portaDoSped, responderErroDoSped } from '@/lib/sped/rota-do-sped'
import { importarSaidas, lerSaidas } from '@/lib/sped/sped-servidor'
import { aplicarSaidasImportadas } from '@/lib/estoque/saidas-no-estoque'
import { validarCompetencia, validarImportacaoDeSaidas } from '@/utils/sped/validacao-do-sped'

export const config = { api: { bodyParser: { sizeLimit: '4mb' } } }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method === 'GET') {
        const caller = await portaDoSped(req, res, 'GET', 'ver')
        if (!caller) return
        const c = validarCompetencia(req.query.competencia)
        if ('erro' in c) return res.status(400).json({ error: c.erro })
        try { return res.status(200).json(await lerSaidas(caller.tenant_id, c.valor)) } catch (e) { return responderErroDoSped(res, e, 'ler as saídas') }
    }
    const caller = await portaDoSped(req, res, 'POST', 'editar')
    if (!caller) return
    const v = validarImportacaoDeSaidas(req.body)
    if ('erro' in v) return res.status(400).json({ error: v.erro })
    try {
        const resultado = await importarSaidas(caller.tenant_id, caller.user_id, v.valor.arquivos)
        const estoque = await aplicarSaidasImportadas(caller.tenant_id, caller.user_id, resultado.filter((x) => x.status === 'IMPORTADA' && x.chave).map((x) => x.chave as string))
        return res.status(200).json({ resultado, estoque })
    } catch (e) { return responderErroDoSped(res, e, 'importar as saídas') }
}
