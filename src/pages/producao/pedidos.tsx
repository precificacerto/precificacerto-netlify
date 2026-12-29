/**
 * Produção › PEDIDOS — o quadro de material por obra (venda × categoria) e os prazos por categoria. Até 26/12/2026 esta tela se chamava "PCP"; o
 * dono do produto trocou os nomes das duas telas ("Aonde está hoje PCP, nós vamos trocar para pedidos. E aonde está pedidos, nós vamos trocar para
 * pcp"): o que fala de comprar é Pedidos. A tela confere o módulo `orders` (ver); a rota confere de novo no servidor (`/api/producao/pcp`, o
 * endereço interno de antes), e a gravação dos prazos confere o editar do mesmo módulo (`/api/producao/pcp/prazos`).
 */
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Spin } from 'antd'
import { useRouter } from 'next/router'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { PainelDoPcp, type DadosDoPcp } from '@/page-parts/pcp/pcp.component'
import type { PrazoDaCategoria } from '@/utils/pcp/datas-do-pcp'
import { ControleDoExemplo, useModoExemplo } from '@/page-parts/pcp/modo-exemplo.component'
import { lerMateriaisPelaRota } from '@/page-parts/compras/pedidos-de-compra.component'
import type { AoAgir } from '@/page-parts/pcp/painel-da-categoria.component'
import { materiaisDoExemplo } from '@/utils/pcp/pcp-exemplo'

export default function Pedidos() {
    const { canView, canEdit } = usePermissions()
    const podeVer = canView(MODULES.ORDERS)
    const router = useRouter()
    // "Emitir NF-e" no pedido (29/12/2026): a confecção da nota daquela venda; a permissão é a do Fiscal (editar), conferida de novo nas rotas
    const emissao = { podeEmitir: canEdit(MODULES.FISCAL), aoEmitir: (vendaId: string) => { void router.push(`/fiscal/notas?venda=${vendaId}`) } }
    const [dados, setDados] = useState<DadosDoPcp | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const carregar = useCallback(async () => {
        try {
            const r = await fetch('/api/producao/pcp')
            const corpo = await r.json().catch(() => ({}))
            if (!r.ok) { setErro(corpo.error ?? `Falha ao ler os pedidos (${r.status}).`); return }
            setErro(null); setDados(corpo as DadosDoPcp)
        } catch {
            setErro('Falha ao ler os pedidos.')
        }
    }, [])
    useEffect(() => { if (podeVer) void carregar() }, [podeVer, carregar])
    const gravarPrazos = useCallback(async (prazos: PrazoDaCategoria[]): Promise<string | null> => {
        try {
            const r = await fetch('/api/producao/pcp/prazos', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prazos }) })
            const corpo = await r.json().catch(() => ({}))
            if (!r.ok) return corpo.error ?? `Falha ao gravar os prazos (${r.status}).`
            await carregar()
            return null
        } catch {
            return 'Falha ao gravar os prazos.'
        }
    }, [carregar])
    // as ações do pop-up da célula (Comprado/Recebido/Reabrir): a mesma rota da agenda do PCP, que aceita o editar do PCP ou dos Pedidos
    const aoAgir = useCallback<AoAgir>(async (corpo) => {
        try {
            const r = await fetch('/api/compras/pedidos', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo.data === null ? { vendaId: corpo.vendaId, categoria: corpo.categoria, acao: corpo.acao } : corpo) })
            const c = await r.json().catch(() => ({}))
            if (!r.ok) return c.error ?? `Falha ao gravar o pedido (${r.status}).`
            await carregar()
            return null
        } catch {
            return 'Falha ao gravar o pedido.'
        }
    }, [carregar])
    // o fim da produção manual da obra (nulo = voltar à calculada)
    const aoGravarFim = useCallback(async (vendaId: string, data: string | null): Promise<string | null> => {
        try {
            const r = await fetch('/api/producao/pcp/fim-da-producao', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vendaId, data }) })
            const c = await r.json().catch(() => ({}))
            if (!r.ok) return c.error ?? `Falha ao gravar o fim da produção (${r.status}).`
            await carregar()
            return null
        } catch {
            return 'Falha ao gravar o fim da produção.'
        }
    }, [carregar])
    // o item ADICIONAL do pedido (26/12/2026): a descrição e as datas, pela rota própria
    const aoGravarAdicional = useCallback(async (vendaId: string, item: { descricao: string; limiteCompra: string; limiteRecebimento: string | null }): Promise<string | null> => {
        try {
            const r = await fetch('/api/compras/pedidos/adicional', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vendaId, ...item }) })
            const c = await r.json().catch(() => ({}))
            if (!r.ok) return c.error ?? `Falha ao gravar o item adicional (${r.status}).`
            await carregar()
            return null
        } catch {
            return 'Falha ao gravar o item adicional.'
        }
    }, [carregar])
    // FINALIZAR / REABRIR a produção (27/12/2026): a obra sai do quadro para a aba Finalizados (e volta)
    const aoFinalizar = useCallback(async (vendaId: string, finalizada: boolean, data?: string | null): Promise<string | null> => {
        try {
            const r = await fetch('/api/producao/pcp/finalizar-producao', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data ? { vendaId, finalizada, data } : { vendaId, finalizada }) })
            const c = await r.json().catch(() => ({}))
            if (!r.ok) return c.error ?? `Falha ao gravar a finalização (${r.status}).`
            await carregar()
            return null
        } catch {
            return 'Falha ao gravar a finalização.'
        }
    }, [carregar])
    // o MODO EXEMPLO (25/12/2026): só fora da produção; nada é gravado
    const exemplo = useModoExemplo()

    if (!podeVer) return <Layout title="Pedidos"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    return (
        <Layout title="Pedidos" subtitle="O material de cada obra, por categoria: o que está na empresa, comprado, na época de comprar ou aguardando — e os prazos por categoria">
            <ControleDoExemplo disponivel={exemplo.disponivel} ativo={exemplo.ativo} alternar={exemplo.alternar} />
            {exemplo.quadro ? (
                // no exemplo nada é gravado: os prazos respondem a recusa; as ações e o fim manual mudam só o estado desta aba
                <PainelDoPcp dados={exemplo.quadro} aoGravarPrazos={async () => 'No modo exemplo os prazos não são gravados.'}
                    lerMateriais={async (venda, categoria) => materiaisDoExemplo(venda, categoria)} aoAgir={exemplo.agir} aoGravarFim={exemplo.gravarFim} aoGravarAdicional={exemplo.gravarAdicional} aoFinalizar={exemplo.finalizar} pdfReal={false} />
            ) : (
                <>
                    {erro && <Alert type="error" showIcon message={erro} style={{ marginBottom: 12 }} />}
                    {!dados && !erro && <div style={{ padding: 40, textAlign: 'center' }}><Spin /></div>}
                    {dados && <PainelDoPcp dados={dados} aoGravarPrazos={gravarPrazos} lerMateriais={lerMateriaisPelaRota} aoAgir={aoAgir} aoGravarFim={aoGravarFim} aoGravarAdicional={aoGravarAdicional} aoFinalizar={aoFinalizar} emissao={emissao} />}
                </>
            )}
        </Layout>
    )
}
