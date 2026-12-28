/**
 * O MODO EXEMPLO na tela (dono do produto, 25/12/2026) — ver `src/utils/pcp/pcp-exemplo.ts`. Só fora da produção; nada é gravado: o estado
 * das ações fica no `sessionStorage` desta aba do navegador, para o PCP refletir o que se marcou nos Pedidos.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Button } from 'antd'
import { hojeEmSaoPaulo } from '@/utils/pcp/datas-do-pcp'
import { FAIXA_DO_EXEMPLO, adicionaisDoExemplo, adicionalNoExemplo, agirNoExemplo, exemploDisponivel, finalizadasDoExemplo, finalizarNoExemplo, finsDoExemplo, fimManualNoExemplo, quadroDoExemplo, registrosDoExemplo, type AdicionaisDoExemplo, type FinalizadasDoExemplo, type FinsDoExemplo } from '@/utils/pcp/pcp-exemplo'
import type { Acao, RegistroDoPedido } from '@/utils/pcp/pedidos-de-compra'

const CHAVE = 'pc.pcp.exemplo'
type Guardado = { ativo: boolean; hoje: string; registros: RegistroDoPedido[]; fins?: FinsDoExemplo; adicionais?: AdicionaisDoExemplo; finalizadas?: FinalizadasDoExemplo }

function ler(): Guardado | null {
    try {
        const t = typeof window === 'undefined' ? null : window.sessionStorage.getItem(CHAVE)
        return t ? (JSON.parse(t) as Guardado) : null
    } catch {
        return null
    }
}
function guardar(g: Guardado) {
    try { window.sessionStorage.setItem(CHAVE, JSON.stringify(g)) } catch { /* sem sessionStorage, o exemplo vale só para esta tela */ }
}

export function useModoExemplo() {
    const disponivel = exemploDisponivel()
    const [estado, setEstado] = useState<Guardado>(() => ({ ativo: false, hoje: hojeEmSaoPaulo(), registros: [] }))
    useEffect(() => {
        const g = ler()
        // um exemplo de outro dia recomeça: as datas da fixture são relativas a hoje
        if (g && g.hoje === hojeEmSaoPaulo()) setEstado(g)
    }, [])
    const alternar = useCallback(() => {
        setEstado((e) => {
            const novo: Guardado = e.ativo ? { ...e, ativo: false } : { ativo: true, hoje: hojeEmSaoPaulo(), registros: e.registros.length ? e.registros : registrosDoExemplo(hojeEmSaoPaulo()) }
            guardar(novo)
            return novo
        })
    }, [])
    const agir = useCallback(async (corpo: { vendaId: string; categoria: string; acao: Acao; data: string | null }): Promise<string | null> => {
        const r = agirNoExemplo(estado.registros, corpo, estado.adicionais ?? adicionaisDoExemplo(estado.hoje))
        if (!r.ok) return r.erro
        const novo = { ...estado, registros: r.registros }
        guardar(novo)
        setEstado(novo)
        return null
    }, [estado])
    const gravarFim = useCallback(async (vendaId: string, data: string | null): Promise<string | null> => {
        const r = fimManualNoExemplo(estado.hoje, estado.fins ?? finsDoExemplo(estado.hoje), vendaId, data)
        if (!r.ok) return r.erro
        const novo = { ...estado, fins: r.fins }
        guardar(novo)
        setEstado(novo)
        return null
    }, [estado])
    const gravarAdicional = useCallback(async (vendaId: string, item: { descricao: string; limiteCompra: string; limiteRecebimento: string | null }): Promise<string | null> => {
        const r = adicionalNoExemplo(estado.adicionais ?? adicionaisDoExemplo(estado.hoje), { vendaId, ...item })
        if (!r.ok) return r.erro
        const novo = { ...estado, adicionais: r.adicionais }
        guardar(novo)
        setEstado(novo)
        return null
    }, [estado])
    // finalizar ou reabrir a produção (27/12/2026): só o mapa desta aba
    const finalizar = useCallback(async (vendaId: string, finalizada: boolean): Promise<string | null> => {
        const r = finalizarNoExemplo(estado.finalizadas ?? finalizadasDoExemplo(estado.hoje), vendaId, finalizada)
        if (!r.ok) return r.erro
        const novo = { ...estado, finalizadas: r.finalizadas }
        guardar(novo)
        setEstado(novo)
        return null
    }, [estado])
    return {
        disponivel,
        finalizar,
        gravarAdicional,
        ativo: disponivel && estado.ativo,
        alternar,
        agir,
        gravarFim,
        quadro: disponivel && estado.ativo ? quadroDoExemplo(estado.hoje, estado.registros, estado.fins ?? finsDoExemplo(estado.hoje), estado.adicionais ?? adicionaisDoExemplo(estado.hoje), estado.finalizadas ?? finalizadasDoExemplo(estado.hoje)) : null,
    }
}

/** O botão (só fora da produção) e a faixa do topo quando o exemplo está ligado. */
export function ControleDoExemplo({ disponivel, ativo, alternar }: { disponivel: boolean; ativo: boolean; alternar: () => void }) {
    if (!disponivel) return null
    return (
        <>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }} className="pcp-nao-imprime">
                <Button size="small" type={ativo ? 'primary' : 'default'} onClick={alternar} data-alternar-exemplo="">
                    {ativo ? 'Voltar aos dados reais' : 'Ver com dados de exemplo'}
                </Button>
            </div>
            {ativo && <Alert type="info" showIcon banner style={{ marginBottom: 12 }} message={FAIXA_DO_EXEMPLO} data-faixa-do-exemplo="" />}
        </>
    )
}
