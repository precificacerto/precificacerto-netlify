import type { NextApiRequest, NextApiResponse } from 'next'
import { rotaDoDicionario } from '@/lib/atendimentos-ia/dicionario-rota'

/** O dicionario (empresa): GET lista, POST cria. Ver `dicionario-rota.ts`. */
export default function handler(req: NextApiRequest, res: NextApiResponse) { return rotaDoDicionario('empresa', req, res) }
