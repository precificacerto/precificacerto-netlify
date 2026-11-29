import type { NextApiRequest, NextApiResponse } from 'next'
import { rotaDaLinhaDoDicionario } from '@/lib/atendimentos-ia/dicionario-rota'

/** O dicionario (geral): PATCH edita, desativa ou reativa uma linha (nunca apaga). */
export default function handler(req: NextApiRequest, res: NextApiResponse) { return rotaDaLinhaDoDicionario('geral', req, res) }
