/**
 * OS PDFs DA CATEGORIA no pop-up da célula (dono do produto, 26/12/2026): "O relatório dos perfis eu acesso clicando num botão. O botão
 * 'Imprimir' deve ser 'Acessar PDF', e é o MESMO relatório gerado na produção [...] É o mesmo arquivo."
 *
 * A correção do mesmo dia: "É o relatório de COMPRA de perfil e o de COMPRA de componentes [...] o total do pedido daquela família". Um botão
 * "Ver relatório" (era "Acessar PDF") POR FAMÍLIA, com o total do pedido (o agrupado da família; com uma precificação só, o individual dela), e os botões por
 * precificação num recolhível. O botão abre o COMPONENTE dos Relatórios I.A. (`BarrasDoPedidoDoOrcamento` / `RelatorioDeMateriais`): a mesma
 * rota e o mesmo montador, desenhado NA TELA com "Gerar PDF" dentro (26/12/2026: "Em Pedidos, o arquivo gerado em PDF deve seguir a mesma
 * configuração apresentada no display"), sem segundo gerador. O mapeamento da coluna e o que cada PDF contém estão em
 * `utils/pcp/pdf-da-categoria.ts`.
 *
 * "Ver consolidado" (botão secundário) mostra o relatório da tela, que soma o código entre as precificações (`RelatorioDaCategoria`), com os
 * materiais já lidos. No modo de exemplo os botões aparecem desligados: não há orçamento de verdade por trás.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, Modal } from 'antd'
import { BarrasDoPedidoDoOrcamento } from '@/page-parts/atendimentos-ia/barras-do-pedido.component'
import { RelatorioDeMateriais } from '@/page-parts/atendimentos-ia/relatorio-de-materiais.component'
import type { MateriaisDaObra } from '@/page-parts/compras/pedidos-de-compra.component'
import { FRASE_DO_PDF_NO_EXEMPLO, ROTULO_DO_BOTAO_DO_PDF, ROTULO_POR_PRECIFICACAO, botoesPorFamilia, botoesPorPrecificacao, pdfDaCategoria, type BotaoDoPdf, type PdfDaCategoria } from '@/utils/pcp/pdf-da-categoria'
import { RelatorioDaCategoria } from './relatorio-da-categoria.component'

export const ROTULO_DO_CONSOLIDADO = 'Ver consolidado'
export const ROTULO_DE_ESCONDER_O_CONSOLIDADO = 'Esconder consolidado'
export const FRASE_SEM_PRECIFICACAO = 'Nenhuma precificação desta obra tem material nesta categoria: não há relatório para abrir.'

type Obra = { vendaId: string; cliente: string | null; codigoDaVenda: string | null; entrega: string }
type Props = {
    obra: Obra
    categoria: string
    rotuloDaCategoria: string
    lerMateriais: (vendaId: string, categoria: string) => Promise<MateriaisDaObra | string>
    /** Falso no modo de exemplo: os botões aparecem, desligados, com a frase. */
    pdfReal: boolean
}

/** O relatório na tela: o componente dos Relatórios I.A. do tipo, com o id da precificação (ou os ids do agrupado). */
export function FolhaDoPdf({ pdf, botao }: { pdf: PdfDaCategoria; botao: BotaoDoPdf }) {
    const comum = { orcamentoId: botao.orcamentoId, numero: botao.numero, cliente: botao.cliente, agrupado: botao.agrupado ?? undefined }
    return pdf.tipo === 'barras' ? <BarrasDoPedidoDoOrcamento {...comum} /> : <RelatorioDeMateriais {...comum} />
}

export function PdfsDaCategoria({ obra, categoria, rotuloDaCategoria, lerMateriais, pdfReal }: Props) {
    const pdf = useMemo(() => pdfDaCategoria(categoria, rotuloDaCategoria), [categoria, rotuloDaCategoria])
    const [estado, setEstado] = useState<{ carregando: boolean; erro: string | null; dados: MateriaisDaObra | null }>({ carregando: true, erro: null, dados: null })
    const [aberto, setAberto] = useState<BotaoDoPdf | null>(null)
    const [consolidado, setConsolidado] = useState(false)
    const [porPrecificacao, setPorPrecificacao] = useState(false)
    const recusa = 'recusa' in pdf ? pdf.recusa : null
    useEffect(() => {
        if (recusa) return
        let vivo = true
        lerMateriais(obra.vendaId, categoria).then((r) => {
            if (vivo) setEstado({ carregando: false, erro: typeof r === 'string' ? r : null, dados: typeof r === 'string' ? null : r })
        })
        return () => { vivo = false }
    }, [obra.vendaId, categoria, lerMateriais, recusa])
    // o consolidado usa os materiais JÁ lidos: nenhuma segunda leitura
    const dados = estado.dados
    const jaLidos = useCallback(async () => dados as MateriaisDaObra, [dados])
    if ('recusa' in pdf) return <div data-recusa-do-pdf="" style={{ color: 'var(--color-text-secondary)', fontSize: 12 }}>{pdf.recusa}</div>
    if (estado.carregando) return <div style={{ color: 'var(--color-text-secondary)' }}>Lendo as precificações da obra…</div>
    if (estado.erro || !dados) return <div style={{ color: '#f87171' }} data-erro-do-relatorio="">{estado.erro}</div>
    const rotuloDaFamilia = new Map((dados.familias ?? []).map((f) => [f.chave, f.rotulo]))
    const botoes = botoesPorFamilia(pdf, dados.precificacoes ?? [], rotuloDaFamilia, obra.cliente)
    const individuais = botoesPorPrecificacao(pdf, dados.precificacoes ?? [], rotuloDaFamilia, obra.cliente)
    const linha = (b: BotaoDoPdf) => (
        <div key={b.chave} data-pdf-da-familia={b.chave} data-rota-do-pdf={b.agrupado ? 'agrupada' : 'individual'} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ flex: 1, fontSize: 12 }} data-rotulo-do-pdf="">{b.rotulo}</span>
            <Button size="small" type={b.chave.startsWith('familia:') ? 'primary' : 'default'} disabled={!pdfReal} title={pdfReal ? undefined : FRASE_DO_PDF_NO_EXEMPLO}
                data-acessar-pdf={b.chave} data-tipo-do-pdf={pdf.tipo} onClick={() => setAberto(b)}>{ROTULO_DO_BOTAO_DO_PDF}</Button>
        </div>
    )
    return (
        <div data-pdfs-da-categoria={`${obra.vendaId}/${categoria}`} style={{ display: 'flex', flexDirection: 'column', gap: 6, color: 'var(--color-text-primary)' }}>
            <strong style={{ fontSize: 12 }}>{pdf.titulo}</strong>
            {botoes.length === 0 && <div data-sem-precificacao="" style={{ color: 'var(--color-text-secondary)', fontSize: 12 }}>{FRASE_SEM_PRECIFICACAO}</div>}
            {botoes.map(linha)}
            {!pdfReal && botoes.length > 0 && <div data-pdf-no-exemplo="" style={{ color: 'var(--color-text-secondary)', fontSize: 12 }}>{FRASE_DO_PDF_NO_EXEMPLO}</div>}
            {botoes.length > 0 && <div data-nota-do-pdf="" style={{ color: 'var(--color-text-secondary)', fontSize: 12 }}>{pdf.nota}</div>}
            {individuais.length > 0 && (
                <div data-recolhivel-por-precificacao={porPrecificacao ? 'aberto' : 'fechado'}>
                    <Button size="small" type="link" style={{ padding: 0 }} data-abrir-por-precificacao="" onClick={() => setPorPrecificacao((v) => !v)}>
                        {`${porPrecificacao ? '▾' : '▸'} ${ROTULO_POR_PRECIFICACAO} (${individuais.length})`}
                    </Button>
                    {porPrecificacao && <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingLeft: 12 }}>{individuais.map(linha)}</div>}
                </div>
            )}
            <div>
                <Button size="small" data-ver-consolidado="" onClick={() => setConsolidado((c) => !c)} disabled={!dados.materiais.length}>
                    {consolidado ? ROTULO_DE_ESCONDER_O_CONSOLIDADO : ROTULO_DO_CONSOLIDADO}
                </Button>
            </div>
            {consolidado && <RelatorioDaCategoria obra={obra} categoria={categoria} rotuloDaCategoria={rotuloDaCategoria} lerMateriais={jaLidos} />}
            <Modal open={!!aberto} onCancel={() => setAberto(null)} footer={null} width={1120} destroyOnClose title={aberto?.rotulo ?? ''}>
                {aberto && <div data-folha-do-pdf={aberto.chave}><FolhaDoPdf key={aberto.chave} pdf={pdf} botao={aberto} /></div>}
            </Modal>
        </div>
    )
}
