/**
 * O RELATÓRIO (pedido 0111; na TELA desde 26/12/2026): a leitura de um relatório (o de UM orçamento, ou o AGRUPADO por família) e o relatório
 * desenhado no display, com "Gerar PDF" (`relatorio-na-tela.component.tsx`). As quatro abas dos Relatórios I.A. (materiais, corte, barras do
 * pedido e orientativo) e os botões "Ver relatório" do pop-up dos Pedidos usam este, e só mudam a rota, a frase de erro e o montador do documento.
 *
 * Dono do produto, 26/12/2026: "abrem como se já fossem um arquivo numa folha, quando deveriam abrir no DISPLAY, na tela". O visor de PDF
 * (`FolhaA4`) saiu daqui — era o único uso dele. O montador (`documentoDo…`) é o MESMO que o gerador `jsPDF` desenha: a tela e o PDF de antes
 * dizem a mesma coisa por construção.
 */
import React, { useEffect, useState } from 'react'
import { Alert, Spin } from 'antd'
import { RelatorioNaTela } from './relatorio-na-tela.component'
import type { DocumentoDoRelatorio } from '@/lib/atendimentos-ia/relatorios-em-pdf'
import type { CabecalhoDoAgrupado } from '@/lib/atendimentos-ia/relatorios-agrupados-servidor'

/** O pedido agrupado na tela: os orçamentos escolhidos (a família é a deles, e é conferida no servidor). */
export type AgrupadoNaTela = { ids: readonly string[] }
type Estado = { tipo: 'carregando' } | { tipo: 'erro'; mensagem: string } | { tipo: 'pronto'; documento: DocumentoDoRelatorio; cabecalho: string; nomeDoArquivo: string }
export type TipoDoArquivo = 'materiais' | 'corte' | 'barras_do_pedido' | 'orientativo_de_montagem'
type Modulo = typeof import('@/lib/atendimentos-ia/relatorios-em-pdf')

export function RelatorioEmFolha<R>({ aba, rotaDoOrcamento, mensagemDoErro, tipoDoArquivo, documento, orcamentoId, numero, cliente, agrupado, atributo }: {
    /** A aba do relatório agrupado (`/api/atendimentos-ia/relatorios-agrupados?aba=`). */
    aba: 'materiais' | 'corte' | 'barras' | 'orientativo'
    /** O fim da rota do orçamento (`relatorio-de-materiais`…). */
    rotaDoOrcamento: string
    mensagemDoErro: string
    tipoDoArquivo: TipoDoArquivo
    /** O montador do documento (o mesmo que o gerador `jsPDF` desenha), com o relatório como a rota o devolve. */
    documento: (m: Modulo, r: R, agrupado: boolean) => DocumentoDoRelatorio
    orcamentoId: string
    numero: number | string
    cliente: string
    agrupado?: AgrupadoNaTela
    /** O atributo `data-*` que o teste e o CSS usam para achar o relatório. */
    atributo: string
}) {
    const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' })
    const chaveDoAgrupado = agrupado ? agrupado.ids.join(',') : ''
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
                const m = await import('@/lib/atendimentos-ia/relatorios-em-pdf')
                if (!vivo) return
                const a = corpo.agrupado
                const doAgrupado = a ? { familia: a.familia_rotulo, orcamentos: a.orcamentos.map((o) => ({ numero: o.numero_exibido, cliente: o.cliente })) } : null
                setEstado({
                    tipo: 'pronto',
                    documento: documento(m, corpo.relatorio, !!doAgrupado),
                    cabecalho: doAgrupado ? m.linhaDoAgrupado(doAgrupado) : `Orçamento ${numero} — ${cliente}`,
                    nomeDoArquivo: doAgrupado ? m.nomeDoRelatorioAgrupado(tipoDoArquivo, doAgrupado) : m.nomeDoRelatorio(tipoDoArquivo, numero, cliente),
                })
            } catch {
                if (vivo) setEstado({ tipo: 'erro', mensagem: mensagemDoErro })
            }
        })()
        return () => { vivo = false }
        // o montador é estável por aba; a leitura muda com o orçamento, o agrupado e a rota
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [orcamentoId, chaveDoAgrupado, aba, rotaDoOrcamento, mensagemDoErro, numero, cliente, tipoDoArquivo])

    if (estado.tipo === 'carregando') return <div style={{ padding: 24, textAlign: 'center' }}><Spin /></div>
    if (estado.tipo === 'erro') return <Alert type="error" showIcon message={estado.mensagem} />
    return <div {...{ [atributo]: '' }}><RelatorioNaTela documento={estado.documento} cabecalho={estado.cabecalho} nomeDoArquivo={estado.nomeDoArquivo} /></div>
}
