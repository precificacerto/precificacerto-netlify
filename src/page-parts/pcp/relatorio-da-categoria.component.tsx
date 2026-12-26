/**
 * O RELATÓRIO DA CATEGORIA de uma obra, por família (dono do produto, 26/12/2026): "Uma obra pode conter PVC e alumínio ao mesmo tempo. Clicando
 * na célula de Perfis daquele cliente, abre um pop-up com as opções 'Perfis de PVC' e 'Perfis de alumínio', e eu acesso cada uma. Deve
 * apresentar como um relatório de cada categoria."
 *
 * Lê pelo MESMO leitor dos Materiais (`lerMateriaisDaObra`, a rota `/api/compras/pedidos/materiais`): o relatório de materiais da precificação I.A.
 * de cada item da venda, na categoria pedida, com a FAMÍLIA do orçamento de onde o material veio. Primeiro as famílias presentes, com a contagem;
 * escolhida uma (ou "Todas as famílias"), a tabela: referência, código, descrição, quantidade e unidade, e o orçamento de origem. O material sem
 * família fica no grupo "Sem família", nomeado. O leitor não traz barras nem comprimento de corte: a tabela não os inventa. Imprimir gera a folha
 * no tema escuro do sistema.
 *
 * O PEDIDO É O AGRUPAMENTO (dono do produto, 26/12/2026: "clico na coluna do Vidro do cliente 1 e tenho acesso a TODOS os relatórios de vidro
 * desse pedido. O cliente é o pedido, que é o agrupamento dos orçamentos [...] de vários levantamentos e precificações"). A célula traz a
 * categoria de TODAS as precificações I.A. da venda, em duas visões:
 *  - CONSOLIDADO PARA COMPRA: o mesmo código somado entre as precificações, com a origem de cada parcela. A chave é o CÓDIGO CRU do fornecedor
 *    mais a unidade (`codigo-do-motor-nao-se-normaliza`): nem maiúscula, nem espaço, nem zero à esquerda juntam dois códigos. A cor e a medida
 *    não são campos à parte no relatório: estão no próprio código (o sufixo da cor, a espessura do vidro), e por isso o código cru as separa;
 *  - POR PRECIFICAÇÃO: um bloco por precificação, com o número (IA-n) e o produto da venda, e a contagem de materiais do bloco (as quantidades
 *    não se somam num subtotal: há metros, unidades e m² no mesmo bloco).
 * O item da venda que não é precificação I.A. (produto manual) fica nomeado à parte, sem materiais.
 */
import React, { useEffect, useMemo, useState } from 'react'
import { Button } from 'antd'
import { dataBR } from '@/utils/pcp/datas-do-pcp'
import type { MateriaisDaObra } from '@/page-parts/compras/pedidos-de-compra.component'

export const SEM_FAMILIA = 'SEM_FAMILIA'
export const TODAS_AS_FAMILIAS = 'TODAS'
export type GrupoDeFamilia = { chave: string; rotulo: string; materiais: MateriaisDaObra['materiais'] }

/** Os grupos por família, na ordem em que aparecem; o material sem família vai para "Sem família" (o último). */
export function gruposPorFamilia(m: MateriaisDaObra): GrupoDeFamilia[] {
    const rotuloDe = new Map((m.familias ?? []).map((f) => [f.chave, f.rotulo]))
    const grupos = new Map<string, GrupoDeFamilia>()
    for (const x of m.materiais) {
        const chave = x.familia ?? SEM_FAMILIA
        let g = grupos.get(chave)
        if (!g) { g = { chave, rotulo: chave === SEM_FAMILIA ? 'Sem família' : rotuloDe.get(chave) ?? chave, materiais: [] }; grupos.set(chave, g) }
        g.materiais.push(x)
    }
    return [...grupos.values()].sort((a, b) => (a.chave === SEM_FAMILIA ? 1 : 0) - (b.chave === SEM_FAMILIA ? 1 : 0))
}

/** Uma linha CONSOLIDADA para a compra: o código somado entre as precificações, com a parcela de cada uma (na ordem em que aparecem). */
export type LinhaConsolidada = {
    codigo: string; referencia: string | null; descricao: string | null; unidade: string; quantidade: number
    /** Nas colunas de porta, a parte ("Porta" ou "Marco"); nula fora delas. */
    parte: string | null
    familias: string[]; parcelas: Array<{ origem: string; quantidade: number }>
}
const arredondar = (x: number) => Math.round(x * 1000) / 1000
/** A ordem das precificações: pelo número (IA-9 antes de IA-10); a origem fora da forma IA-n vem depois, na ordem em que apareceu. */
const numeroDaOrigem = (o: string) => { const m = /^IA-(\d+)$/.exec(o); return m ? Number(m[1]) : Number.POSITIVE_INFINITY }
const pelaOrigem = (a: { origem: string }, b: { origem: string }) => numeroDaOrigem(a.origem) - numeroDaOrigem(b.origem)
/**
 * Soma o MESMO código (cru) na MESMA unidade entre as precificações (`codigo-do-motor-nao-se-normaliza`: a identidade é o código como o
 * fornecedor o tem). Códigos diferentes nunca se juntam, ainda que a descrição seja igual. A ordem é a da primeira aparição.
 */
export function consolidarParaCompra(materiais: MateriaisDaObra['materiais']): LinhaConsolidada[] {
    const porChave = new Map<string, LinhaConsolidada>()
    for (const m of materiais) {
        const chave = JSON.stringify([m.codigo, m.unidade])
        let l = porChave.get(chave)
        if (!l) {
            l = { codigo: m.codigo, referencia: m.referencia, descricao: m.descricao, unidade: m.unidade, quantidade: 0, parte: m.parte ?? null, familias: [], parcelas: [] }
            porChave.set(chave, l)
        }
        l.quantidade = arredondar(l.quantidade + m.quantidade)
        const familia = m.familia ?? SEM_FAMILIA
        if (!l.familias.includes(familia)) l.familias.push(familia)
        const p = l.parcelas.find((x) => x.origem === m.origem)
        if (p) p.quantidade = arredondar(p.quantidade + m.quantidade); else l.parcelas.push({ origem: m.origem, quantidade: m.quantidade })
    }
    for (const l of porChave.values()) l.parcelas.sort(pelaOrigem)
    return [...porChave.values()]
}

/** Os blocos POR PRECIFICAÇÃO: um por origem (IA-n), na ordem em que aparecem, com o produto da venda quando o leitor o traz. */
export type BlocoDaPrecificacao<T> = { origem: string; produto: string | null; materiais: T[] }
export function porPrecificacao<T extends MateriaisDaObra['materiais'][number]>(materiais: readonly T[]): Array<BlocoDaPrecificacao<T>> {
    const blocos = new Map<string, BlocoDaPrecificacao<T>>()
    for (const m of materiais) {
        let b = blocos.get(m.origem)
        if (!b) { b = { origem: m.origem, produto: m.produto ?? null, materiais: [] }; blocos.set(m.origem, b) }
        b.materiais.push(m)
    }
    return [...blocos.values()].sort(pelaOrigem)
}
export const VISOES_DO_RELATORIO = { CONSOLIDADO: 'Consolidado para compra', POR_PRECIFICACAO: 'Por precificação' } as const
type Visao = keyof typeof VISOES_DO_RELATORIO
const qtd = (x: number) => x.toLocaleString('pt-BR', { maximumFractionDigits: 3 })

/**
 * A impressão do relatório: só ele, no TEMA ESCURO do sistema ("que fique com um fundo escuro, com o padrão do display do sistema"), em A4 retrato.
 * Vale só enquanto o corpo da página leva a classe `imprimindo-relatorio` (o botão a põe e tira): a folha do quadro, com a regra dela, não sai junto.
 */
export const REGRA_DE_IMPRESSAO_DO_RELATORIO = `
@media print {
  @page { size: A4 portrait; margin: 8mm; }
  body.imprimindo-relatorio { background: var(--bg-page) !important; }
  body.imprimindo-relatorio * { visibility: hidden !important; }
  body.imprimindo-relatorio .pcp-folha { display: none !important; }
  body.imprimindo-relatorio .ant-modal-wrap, body.imprimindo-relatorio .ant-modal, body.imprimindo-relatorio .ant-modal-content,
  body.imprimindo-relatorio .ant-modal-body { position: static !important; overflow: visible !important; width: auto !important; max-width: none !important;
    top: 0 !important; padding: 0 !important; margin: 0 !important; box-shadow: none !important; }
  body.imprimindo-relatorio .relatorio-da-categoria, body.imprimindo-relatorio .relatorio-da-categoria * { visibility: visible !important; }
  body.imprimindo-relatorio .relatorio-da-categoria { position: absolute; left: 0; top: 0; width: 100%; padding: 12px;
    background: var(--bg-card) !important; color: var(--color-text-primary) !important; }
  body.imprimindo-relatorio .relatorio-da-categoria .relatorio-nao-imprime { display: none !important; }
  body.imprimindo-relatorio .relatorio-da-categoria * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
}`

export function imprimirRelatorio() {
    document.body.classList.add('imprimindo-relatorio')
    const tirar = () => { document.body.classList.remove('imprimindo-relatorio'); window.removeEventListener('afterprint', tirar) }
    window.addEventListener('afterprint', tirar)
    window.print()
    // navegadores que não disparam o afterprint: a impressão é síncrona, então tira logo depois
    setTimeout(tirar, 0)
}

type Props = {
    obra: { vendaId: string; cliente: string | null; codigoDaVenda: string | null; entrega: string }
    categoria: string
    rotuloDaCategoria: string
    lerMateriais: (vendaId: string, categoria: string) => Promise<MateriaisDaObra | string>
}

const th: React.CSSProperties = { textAlign: 'left', padding: '4px 8px', borderBottom: '1px solid var(--color-neutral-100)', color: 'var(--color-text-secondary)', fontSize: 11, textTransform: 'uppercase', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '3px 8px', borderBottom: '1px solid var(--color-neutral-100)', fontSize: 12, verticalAlign: 'top' }

export function RelatorioDaCategoria({ obra, categoria, rotuloDaCategoria, lerMateriais }: Props) {
    const [estado, setEstado] = useState<{ carregando: boolean; erro: string | null; dados: MateriaisDaObra | null }>({ carregando: true, erro: null, dados: null })
    const [familia, setFamilia] = useState<string | null>(null)
    const [visao, setVisao] = useState<Visao>('CONSOLIDADO')
    useEffect(() => {
        let vivo = true
        lerMateriais(obra.vendaId, categoria).then((r) => {
            if (!vivo) return
            setEstado({ carregando: false, erro: typeof r === 'string' ? r : null, dados: typeof r === 'string' ? null : r })
        })
        return () => { vivo = false }
    }, [obra.vendaId, categoria, lerMateriais])
    const grupos = useMemo(() => (estado.dados ? gruposPorFamilia(estado.dados) : []), [estado.dados])
    // com uma família só, ela já abre; com mais de uma, a pessoa escolhe (ou "Todas")
    const escolhida = familia ?? (grupos.length === 1 ? grupos[0].chave : null)
    const rotuloDaFamilia = useMemo(() => new Map(grupos.map((g) => [g.chave, g.rotulo])), [grupos])
    const linhas = escolhida === TODAS_AS_FAMILIAS ? grupos.flatMap((g) => g.materiais.map((m) => ({ ...m, grupo: g.rotulo })))
        : (grupos.find((g) => g.chave === escolhida)?.materiais ?? []).map((m) => ({ ...m, grupo: grupos.find((g) => g.chave === escolhida)?.rotulo ?? '' }))
    const consolidadas = useMemo(() => consolidarParaCompra(linhas), [linhas])
    // nas colunas de porta (Portas internas leva a porta e o marco), a coluna "Parte" identifica cada linha
    const comParte = linhas.some((m) => !!m.parte)
    const tdParte = (parte: string | null | undefined) => (comParte ? <td style={td} data-parte-do-material="">{parte ?? ''}</td> : null)
    const blocos = useMemo(() => porPrecificacao(linhas), [linhas])
    const titulo = `${rotuloDaCategoria} — ${obra.cliente ?? 'cliente não informado'}${obra.codigoDaVenda ? ` · ${obra.codigoDaVenda}` : ''} · finalização da obra ${dataBR(obra.entrega)}`
    const botao = (chave: string, rotulo: string, n: number) => (
        <Button key={chave} size="small" type={escolhida === chave ? 'primary' : 'default'} data-familia-da-categoria={chave} onClick={() => setFamilia(chave)}>
            {rotulo} ({n})
        </Button>
    )
    if (estado.carregando) return <div style={{ color: 'var(--color-text-secondary)' }}>Lendo os materiais da obra…</div>
    if (estado.erro || !estado.dados) return <div style={{ color: '#f87171' }} data-erro-do-relatorio="">{estado.erro}</div>
    const d = estado.dados
    return (
        <div className="relatorio-da-categoria" data-relatorio-da-categoria={`${obra.vendaId}/${categoria}`} style={{ color: 'var(--color-text-primary)' }}>
            <style>{REGRA_DE_IMPRESSAO_DO_RELATORIO}</style>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <strong data-titulo-do-relatorio="">{titulo}</strong>
                <Button className="relatorio-nao-imprime" size="small" style={{ marginLeft: 'auto' }} data-imprimir-relatorio="" onClick={imprimirRelatorio} disabled={!linhas.length}>Imprimir</Button>
            </div>
            {grupos.length > 0 && (
                <div className="relatorio-nao-imprime" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }} data-familias="">
                    {grupos.map((g) => botao(g.chave, g.chave === SEM_FAMILIA ? `${rotuloDaCategoria} sem família` : `${rotuloDaCategoria} de ${g.rotulo}`, g.materiais.length))}
                    {grupos.length > 1 && botao(TODAS_AS_FAMILIAS, 'Todas as famílias', grupos.reduce((n, g) => n + g.materiais.length, 0))}
                </div>
            )}
            {grupos.length === 0 && <div data-sem-materiais="" style={{ color: 'var(--color-text-secondary)', marginBottom: 8 }}>Nenhum material calculado nesta categoria para esta obra.</div>}
            {grupos.length > 1 && escolhida === null && <div data-escolha-a-familia="" style={{ color: 'var(--color-text-secondary)' }}>Escolha a família para ver o relatório.</div>}
            {linhas.length > 0 && (
                <div className="relatorio-nao-imprime" style={{ display: 'flex', gap: 6, marginBottom: 8 }} data-visoes-do-relatorio="">
                    {(Object.keys(VISOES_DO_RELATORIO) as Visao[]).map((v) => (
                        <Button key={v} size="small" type={visao === v ? 'primary' : 'text'} data-visao-do-relatorio={v} onClick={() => setVisao(v)}>{VISOES_DO_RELATORIO[v]}</Button>
                    ))}
                </div>
            )}
            {linhas.length > 0 && visao === 'CONSOLIDADO' && (
                <table data-tabela-do-relatorio="" data-visao="CONSOLIDADO" style={{ borderCollapse: 'collapse', width: '100%' }}>
                    <thead><tr>{[...(comParte ? ['Parte'] : []), 'Referência', 'Código', 'Descrição', 'Quantidade', 'Unidade', 'Família', 'Precificações'].map((t) => <th key={t} style={th}>{t}</th>)}</tr></thead>
                    <tbody>
                        {consolidadas.map((m) => (
                            <tr key={`${m.codigo}|${m.unidade}`} data-material-do-relatorio={m.codigo}>
                                {tdParte(m.parte)}
                                <td style={td}>{m.referencia ?? ''}</td>
                                <td style={{ ...td, whiteSpace: 'nowrap' }}>{m.codigo}</td>
                                <td style={td}>{m.descricao ?? ''}</td>
                                <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap', fontWeight: m.parcelas.length > 1 ? 700 : 400 }} data-quantidade-consolidada="">{qtd(m.quantidade)}</td>
                                <td style={td}>{m.unidade}</td>
                                <td style={td}>{m.familias.map((f) => (f === SEM_FAMILIA ? 'Sem família' : rotuloDaFamilia.get(f) ?? f)).join(', ')}</td>
                                <td style={td} data-parcelas="">{m.parcelas.map((p) => (m.parcelas.length > 1 ? `${p.origem} (${qtd(p.quantidade)})` : p.origem)).join(' + ')}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            {linhas.length > 0 && visao === 'POR_PRECIFICACAO' && (
                <table data-tabela-do-relatorio="" data-visao="POR_PRECIFICACAO" style={{ borderCollapse: 'collapse', width: '100%' }}>
                    <thead><tr>{[...(comParte ? ['Parte'] : []), 'Referência', 'Código', 'Descrição', 'Quantidade', 'Unidade', 'Família'].map((t) => <th key={t} style={th}>{t}</th>)}</tr></thead>
                    {blocos.map((b) => (
                        <tbody key={b.origem} data-bloco-da-precificacao={b.origem}>
                            <tr>
                                <td colSpan={comParte ? 7 : 6} style={{ ...td, fontWeight: 700, background: 'var(--bg-elevated)' }} data-cabeca-do-bloco="">
                                    {b.origem}{b.produto ? ` · ${b.produto}` : ''} — {b.materiais.length} material(is)
                                </td>
                            </tr>
                            {b.materiais.map((m, k) => (
                                <tr key={`${m.codigo}-${k}`} data-material-do-relatorio={m.codigo}>
                                    {tdParte(m.parte)}
                                    <td style={td}>{m.referencia ?? ''}</td>
                                    <td style={{ ...td, whiteSpace: 'nowrap' }}>{m.codigo}</td>
                                    <td style={td}>{m.descricao ?? ''}</td>
                                    <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>{qtd(m.quantidade)}</td>
                                    <td style={td}>{m.unidade}</td>
                                    <td style={td}>{m.grupo}</td>
                                </tr>
                            ))}
                        </tbody>
                    ))}
                </table>
            )}
            {d.itensSemCalculo.length > 0 && (
                <div data-itens-sem-calculo="" style={{ marginTop: 8, fontSize: 12, color: 'var(--color-text-secondary)' }}>
                    Itens da venda sem lista de materiais (produto manual, não é precificação I.A.), fora deste relatório: {d.itensSemCalculo.join('; ')}.
                </div>
            )}
            {d.semCategoria.length > 0 && (
                <div data-sem-categoria="" style={{ marginTop: 8, fontSize: 12, color: 'var(--color-text-secondary)' }}>
                    Códigos sem categoria (ou em mais de uma) nesta obra, que não entram aqui: {d.semCategoria.join(', ')}.
                </div>
            )}
        </div>
    )
}
