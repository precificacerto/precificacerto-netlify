/**
 * /api/atendimentos-ia/orcamentos/[id]/precificacao — a PRECIFICAÇÃO FINAL do orçamento I.A. (o 1b, dono do produto, 09/11/2026).
 *   GET: o orçamento com os valores do cálculo e o bloco fiscal, para a tela de precificação (o modo "orçamento" da tela de Produtos).
 *   PATCH: grava o valor de venda, o bloco fiscal e os percentuais NO ORÇAMENTO. Recusa nomeando (400) o que falta, e (409) quando o cálculo
 *   gravado não está completo. Depois do preço, GRAVA O PRODUTO do orçamento na tabela do vendedor da conversa (23/12/2026), pelo gravador
 *   único do servidor (`gravarProdutoDoOrcamento`) — o mesmo do agente e do Novo Orçamento; antes era a tela que o gravava (`gravarComoProduto`).
 * Ver ver: GET; quem edita: PATCH. O tenant entra em toda leitura e escrita.
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { chamadorDoOrcamentista, MODULO_DO_ORCAMENTISTA } from '@/lib/atendimentos-ia/orcamentista-da-empresa'
import { ErroNaoEncontrado } from '@/lib/atendimentos-ia/orcamentos-ia'
import { responderErroDoOrcamento } from '@/lib/atendimentos-ia/orcamentos-ia-rota'
import {
    ErroDoEstado, ErroSemMigracaoDaPrecificacao, FRASE_SEM_MIGRACAO_DA_PRECIFICACAO, gravarPrecificacao, lerOrcamentoParaPrecificar,
} from '@/lib/atendimentos-ia/orcamento-precificado'
import { itensDoArquivo, lerClienteDoOrcamento } from '@/lib/atendimentos-ia/arquivo-do-orcamento-servidor'
import { fiscalDivergente } from '@/lib/atendimentos-ia/precificacao-do-orcamento'
import { numeroExibidoDoOrcamento } from '@/lib/atendimentos-ia/numero-do-orcamento-servidor'
import { lerCnpjDasFamilias } from '@/lib/atendimentos-ia/preco-do-orcamento-servidor'
import { gravarProdutoDoOrcamento } from '@/lib/atendimentos-ia/produto-do-orcamento-servidor'
import type { DestinoDoProdutoDoOrcamento } from '@/lib/atendimentos-ia/precificacao-do-orcamento'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET' && req.method !== 'PATCH') return res.status(405).json({ error: 'Method not allowed' })
    const caller = await chamadorDoOrcamentista(req, res, req.method === 'GET' ? 'ver' : 'editar', MODULO_DO_ORCAMENTISTA)
    if (!caller) return
    const id = typeof req.query.id === 'string' ? req.query.id : ''
    try {
        if (!UUID.test(id)) throw new ErroNaoEncontrado()
        if (req.method === 'GET') {
            const orcamento = await lerOrcamentoParaPrecificar(caller.tenant_id, id)
            // os itens como o arquivo os mostra: a faixa da tela, antes do salvar, lê a MESMA montagem que o PDF (11/11/2026)
            const [itens, cliente] = await Promise.all([itensDoArquivo(caller.tenant_id, id), lerClienteDoOrcamento(caller.tenant_id, id)])
            // o TOPO do orçamento (11/11/2026): as credenciais do cliente, as mesmas do PDF
            // o fiscal gravado fora do preset (só por fora do código): a tela avisa, e o salvar o sobrescreve registrando (11/11/2026)
            const numero_exibido = await numeroExibidoDoOrcamento(caller.tenant_id, id).catch(() => String(orcamento.numero))
            // o CNPJ da família (07/12/2026): a tela mostra o DAS único quando a família é do Simples; a falha da leitura não derruba a tela
            const vinculo = await lerCnpjDasFamilias(caller.tenant_id, orcamento.itens.map((i) => String((i as { familia?: unknown }).familia ?? ''))).catch((): { cnpj: null } => ({ cnpj: null }))
            const cnpj_da_familia = 'cnpj' in vinculo && vinculo.cnpj ? { regime: vinculo.cnpj.regime, das_pct: vinculo.cnpj.dasPct } : null
            const cnpj_da_familia_recusa = 'recusa' in vinculo ? vinculo.recusa : null
            return res.status(200).json({ orcamento: { ...orcamento, numero_exibido, cnpj_da_familia, cnpj_da_familia_recusa }, cliente, fiscal_divergente: fiscalDivergente(orcamento), itens_do_arquivo: 'recusa' in itens ? null : itens.itens, recusa_dos_itens: 'recusa' in itens ? itens.recusa : null })
        }
        const corpo = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>
        const r = await gravarPrecificacao(caller.tenant_id, id, corpo, caller.user_id)
        // O PRODUTO DO ORÇAMENTO na tabela do vendedor da conversa (16/11/2026), gravado AQUI pelo gravador único (23/12/2026). A precificação JÁ
        // está salva: a recusa ou a falha do produto não a desfaz, vira aviso nomeado.
        let destino: Required<DestinoDoProdutoDoOrcamento>
        try {
            const p = await gravarProdutoDoOrcamento(caller.tenant_id, id)
            destino = 'recusa' in p
                ? { tabela: null, aviso: `A precificação foi salva, mas o orçamento não entrou em tabela de produtos: ${p.recusa}`, produto: null }
                : { tabela: p.tabela, aviso: null, produto: p.produto }
        } catch (e) {
            destino = { tabela: null, aviso: `A precificação foi salva, mas o produto do orçamento não foi gravado: ${e instanceof Error ? e.message : String(e)}`, produto: null }
        }
        return res.status(200).json({ orcamento: r.orcamento, arquivo: r.arquivo, recusas_do_arquivo: r.recusasDoArquivo, fiscal_sobrescrito: r.fiscalSobrescrito, tabela_do_vendedor: destino.tabela, aviso_da_tabela: destino.aviso, produto_do_orcamento: destino.produto })
    } catch (e) {
        if (e instanceof ErroDoEstado) return res.status(409).json({ error: e.message })
        if (e instanceof ErroSemMigracaoDaPrecificacao) return res.status(503).json({ error: FRASE_SEM_MIGRACAO_DA_PRECIFICACAO, sem_migracao: true })
        return responderErroDoOrcamento(res, e, 'precificacao')
    }
}
