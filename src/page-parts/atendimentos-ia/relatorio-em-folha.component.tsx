/**
 * O RELATÓRIO NA FOLHA (pedido 0111): a leitura de um relatório (o de UM orçamento, ou o AGRUPADO por família) e a folha A4 com o PDF dele. As
 * quatro abas dos Relatórios I.A. (materiais, corte, barras do pedido e orientativo) usam este, e só mudam a rota, a frase de erro e a função do PDF.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Spin } from 'antd'
import { FolhaA4 } from './folha-a4.component'
import type { CabecalhoDoRelatorio } from '@/lib/atendimentos-ia/relatorios-em-pdf'
import type { CabecalhoDoAgrupado } from '@/lib/atendimentos-ia/relatorios-agrupados-servidor'

/** O pedido agrupado na tela: os orçamentos escolhidos (a família é a deles, e é conferida no servidor). */
export type AgrupadoNaTela = { ids: readonly string[] }
type Estado<R> = { tipo: 'carregando' } | { tipo: 'erro'; mensagem: string } | { tipo: 'pronto'; relatorio: R; agrupado: CabecalhoDoAgrupado | null }
export type TipoDoArquivo = 'materiais' | 'corte' | 'barras_do_pedido' | 'orientativo_de_montagem'

export function RelatorioEmFolha<R>({ aba, rotaDoOrcamento, mensagemDoErro, titulo, tipoDoArquivo, pdf, orcamentoId, numero, cliente, agrupado, atributo }: {
    /** A aba do relatório agrupado (`/api/atendimentos-ia/relatorios-agrupados?aba=`). */
    aba: 'materiais' | 'corte' | 'barras' | 'orientativo'
    /** O fim da rota do orçamento (`relatorio-de-materiais`…). */
    rotaDoOrcamento: string
    mensagemDoErro: string
    titulo: string
    tipoDoArquivo: TipoDoArquivo
    pdf: (m: typeof import('@/lib/atendimentos-ia/relatorios-em-pdf'), r: R, c: CabecalhoDoRelatorio) => Uint8Array
    orcamentoId: string
    numero: number | string
    cliente: string
    agrupado?: AgrupadoNaTela
    /** O atributo `data-*` que o teste e o CSS usam para achar o relatório. */
    atributo: string
}) {
    const [estado, setEstado] = useState<Estado<R>>({ tipo: 'carregando' })
    const chaveDoAgrupado = agrupado ? agrupado.ids.join(',') : ''
    const pronto = estado.tipo === 'pronto' ? estado : null
    const cabecalho = useCallback((geradoEm: Date): CabecalhoDoRelatorio => {
        const a = pronto?.agrupado
        return a
            ? { numero: '', cliente: '', geradoEm, agrupado: { familia: a.familia_rotulo, orcamentos: a.orcamentos.map((o) => ({ numero: o.numero_exibido, cliente: o.cliente })) } }
            : { numero, cliente, geradoEm }
    }, [pronto, numero, cliente])
    const gerar = useCallback(async () => {
        const m = await import('@/lib/atendimentos-ia/relatorios-em-pdf')
        return pdf(m, (pronto as NonNullable<typeof pronto>).relatorio, cabecalho(new Date()))
    }, [pronto, pdf, cabecalho])
    const baixar = useCallback(async () => {
        const m = await import('@/lib/atendimentos-ia/relatorios-em-pdf')
        const a = pronto?.agrupado
        m.baixarPdf(await gerar(), a
            ? m.nomeDoRelatorioAgrupado(tipoDoArquivo, { familia: a.familia_rotulo, orcamentos: a.orcamentos.map((o) => ({ numero: o.numero_exibido, cliente: o.cliente })) })
            : m.nomeDoRelatorio(tipoDoArquivo, numero, cliente))
    }, [gerar, pronto, tipoDoArquivo, numero, cliente])
    useEffect(() => {
        let vivo = true
        setEstado({ tipo: 'carregando' })
        void (async () => {
            try {
                const url = chaveDoAgrupado
                    ? `/api/atendimentos-ia/relatorios-agrupados?aba=${aba}&ids=${encodeURIComponent(chaveDoAgrupado)}`
                    : `/api/atendimentos-ia/orcamentos/${orcamentoId}/${rotaDoOrcamento}`
                const r = await fetch(url)
                const corpo = (await r.json().catch(() => ({}))) as { relatorio?: R; agrupado?: CabecalhoDoAgrupado; error?: string }
                if (!vivo) return
                if (!r.ok || !corpo.relatorio) return setEstado({ tipo: 'erro', mensagem: corpo.error ?? mensagemDoErro })
                setEstado({ tipo: 'pronto', relatorio: corpo.relatorio, agrupado: corpo.agrupado ?? null })
            } catch {
                if (vivo) setEstado({ tipo: 'erro', mensagem: mensagemDoErro })
            }
        })()
        return () => { vivo = false }
    }, [orcamentoId, chaveDoAgrupado, aba, rotaDoOrcamento, mensagemDoErro])

    if (estado.tipo === 'carregando') return <div style={{ padding: 24, textAlign: 'center' }}><Spin /></div>
    if (estado.tipo === 'erro') return <Alert type="error" showIcon message={estado.mensagem} />
    return <div {...{ [atributo]: '' }}><FolhaA4 gerar={gerar} titulo={titulo} baixar={baixar} /></div>
}
