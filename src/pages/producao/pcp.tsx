/**
 * Produção › PCP — a AGENDA do Programa de Controle de Produção: um dia por linha, com a entrega, a instalação, o fim da produção e o que orçar,
 * comprar e receber em cada dia. Até 26/12/2026 esta tela se chamava "Pedidos"; o dono do produto trocou os nomes das duas telas ("Aonde está
 * hoje PCP, nós vamos trocar para pedidos. E aonde está pedidos, nós vamos trocar para pcp"). A programação por setores de produção será a parte
 * seguinte desta tela. Confere o módulo `pcp` (ver); a rota confere de novo no servidor (`/api/compras/pedidos`, o endereço interno de antes), e
 * as ações conferem o editar do mesmo módulo.
 */
import React, { useEffect } from 'react'
import { Alert, Spin } from 'antd'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { PainelDosPedidos, usePedidosDeCompra } from '@/page-parts/compras/pedidos-de-compra.component'
import { ControleDoExemplo, useModoExemplo } from '@/page-parts/pcp/modo-exemplo.component'
import { materiaisDoExemplo } from '@/utils/pcp/pcp-exemplo'

export default function Pcp() {
    const { canView } = usePermissions()
    const podeVer = canView(MODULES.PCP)
    const { dados, erro, carregar, aoAgir, lerMateriais } = usePedidosDeCompra()
    useEffect(() => { if (podeVer) void carregar() }, [podeVer, carregar])
    // o MODO EXEMPLO (25/12/2026): só fora da produção; as ações mudam só o estado local (e o PCP desta aba)
    const exemplo = useModoExemplo()
    if (!podeVer) return <Layout title="PCP"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    return (
        <Layout title="PCP" subtitle="Programa de Controle de Produção — a agenda de cada dia: finalização da obra, instalação (dias úteis), finalização da produção, e o que orçar, comprar e receber">
            <ControleDoExemplo disponivel={exemplo.disponivel} ativo={exemplo.ativo} alternar={exemplo.alternar} />
            {exemplo.quadro ? (
                <PainelDosPedidos dados={exemplo.quadro} aoAgir={exemplo.agir}
                    lerMateriais={async (venda, categoria) => materiaisDoExemplo(venda, categoria)} />
            ) : (
                <>
                    {erro && <Alert type="error" showIcon message={erro} style={{ marginBottom: 12 }} />}
                    {!dados && !erro && <div style={{ padding: 40, textAlign: 'center' }}><Spin /></div>}
                    {dados && <PainelDosPedidos dados={dados} aoAgir={aoAgir} lerMateriais={lerMateriais} />}
                </>
            )}
        </Layout>
    )
}
