import type { NextApiRequest, NextApiResponse } from 'next'
import { rotaDasReferenciasDoDicionario } from '@/lib/atendimentos-ia/dicionario-rota'

/** O dicionario (empresa): as referencias do catalogo para a tela escolher. */
export default function handler(req: NextApiRequest, res: NextApiResponse) { return rotaDasReferenciasDoDicionario('empresa', req, res) }
