/**
 * O PAINEL DA CATEGORIA de uma obra (dono do produto, 24/12 e 26/12/2026): o estado, as datas (cotação, compra, recebimento, fim da produção,
 * entrega) e as AÇÕES — Comprado, Recebido, Reabrir. Abre no chip da agenda do PCP e, desde 26/12/2026, no pop-up da célula do quadro dos Pedidos
 * ("As ações Comprado/Recebido ficam dentro do pop-up"). A gravação é a mesma rota (`/api/compras/pedidos`, PUT) e a mesma transição.
 */
import React, { useState } from 'react'
import { Button, DatePicker, Space } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { dataBR } from '@/utils/pcp/datas-do-pcp'
import type { Acao, PedidoDeCompra } from '@/utils/pcp/pedidos-de-compra'

/** Marcar uma categoria de uma obra: devolve nulo quando gravou, ou a mensagem da recusa. */
export type AoAgir = (corpo: { vendaId: string; categoria: string; acao: Acao; data: string | null }) => Promise<string | null>

const ROTULO_DO_STATUS = { ABERTO: 'Não comprado', COMPRADO: 'Comprado', RECEBIDO: 'Recebido (na empresa)' } as const

export function PainelDaCategoria({ pedido, rotulo, podeAgir, aoAgir, aoAbrirMateriais }: {
    pedido: PedidoDeCompra; rotulo: string; podeAgir: boolean; aoAgir: AoAgir; aoAbrirMateriais?: (c: Pick<PedidoDeCompra, 'vendaId' | 'categoria' | 'chave'>) => void
}) {
    const c = pedido
    const [data, setData] = useState<Dayjs | null>(dayjs())
    const [erro, setErro] = useState<string | null>(null)
    const [gravando, setGravando] = useState(false)
    const agir = async (acao: Acao) => {
        if (acao !== 'REABRIR' && !data) { setErro('Informe a data.'); return }
        setGravando(true); setErro(null)
        const e = await aoAgir({ vendaId: c.vendaId, categoria: c.categoria, acao, data: acao === 'REABRIR' ? null : (data as Dayjs).format('YYYY-MM-DD') })
        setGravando(false); setErro(e)
    }
    const lim = (m: PedidoDeCompra['limiteCompra']) => (m.estado === 'DATA' ? dataBR(m.data) : 'prazo não configurado')
    return (
        <div data-painel-da-categoria={c.chave} style={{ width: 260, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
            <strong>{rotulo} · {c.cliente ?? 'cliente não informado'}</strong>
            <span data-status={c.status}>{ROTULO_DO_STATUS[c.status]}{c.recebidoEm ? ` em ${dataBR(c.recebidoEm)}` : c.compradoEm ? ` em ${dataBR(c.compradoEm)}` : ''}</span>
            <span style={{ color: 'var(--color-neutral-500)' }}>
                {c.inicioCotacao.estado === 'DATA' && <>Cotação desde {dataBR(c.inicioCotacao.data)} · </>}Comprar até {lim(c.limiteCompra)} · Receber até {lim(c.limiteRecebimento)} · Fim da produção {dataBR(c.fimProducao)}{c.fimProducaoManual ? ' (manual)' : ''} · Finalização da obra {dataBR(c.entrega)}
            </span>
            {podeAgir && c.status !== 'RECEBIDO' && (
                <DatePicker size="small" value={data} onChange={setData} format="DD/MM/YYYY" disabledDate={(d) => d.isAfter(dayjs(), 'day')} />
            )}
            {erro && <span style={{ color: '#dc2626' }} data-erro-da-acao="">{erro}</span>}
            <Space size={4} wrap>
                {podeAgir && c.status === 'ABERTO' && <Button size="small" type="primary" loading={gravando} data-acao="COMPRAR" onClick={() => agir('COMPRAR')}>Comprado</Button>}
                {podeAgir && c.status === 'COMPRADO' && <Button size="small" type="primary" loading={gravando} data-acao="RECEBER" onClick={() => agir('RECEBER')}>Recebido</Button>}
                {podeAgir && c.status !== 'ABERTO' && <Button size="small" danger loading={gravando} data-acao="REABRIR" onClick={() => agir('REABRIR')}>Reabrir</Button>}
                {aoAbrirMateriais && <Button size="small" type="link" data-abrir-materiais={c.chave} onClick={() => aoAbrirMateriais(c)}>Materiais</Button>}
            </Space>
        </div>
    )
}

