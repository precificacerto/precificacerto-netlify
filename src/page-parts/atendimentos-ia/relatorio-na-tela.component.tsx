/**
 * O RELATÓRIO NA TELA (dono do produto, 26/12/2026): "Os relatórios (materiais, corte, barras do pedido, orientativo de montagem) abrem como se
 * já fossem um arquivo numa folha, quando deveriam abrir no DISPLAY, na tela. Se a pessoa quiser, clica em GERAR PDF, e aí sim o relatório vira
 * um arquivo PDF." E, no mesmo dia: "o arquivo gerado em PDF deve seguir a mesma configuração apresentada no display."
 *
 * A tela desenha, em HTML e no tema escuro do sistema, os MESMOS blocos que o montador do relatório produz (`documentoDo…`, em
 * `relatorios-em-pdf.ts`): título, parágrafo (normal, aviso, nota), tabela, o respiro entre perfis, o item do orientativo (título, medida,
 * OBS e o desenho) e o grupo recolhível (cada perfil das barras do pedido). Nada é calculado aqui.
 *
 * "GERAR PDF" é a impressão do navegador desta MESMA tela ("Salvar como PDF"), com a regra abaixo: A4 paisagem, só este relatório, as mesmas
 * tabelas, o cabeçalho de cada tabela repetido em cada página e os grupos recolhidos abertos — numa FOLHA BRANCA, com texto escuro e bordas
 * cinza (dono do produto, 26/12/2026: "No PDF, o fundo tem que ser BRANCO, como se fosse uma folha A4"). A tela continua escura. O nome
 * sugerido do arquivo é o de sempre (`nomeDoRelatorio`). Uma configuração só: a do display.
 */
import React, { useState } from 'react'
import { Button } from 'antd'
import type { BlocoDoRelatorio, DocumentoDoRelatorio, TomDoParagrafo } from '@/lib/atendimentos-ia/relatorios-em-pdf'
import { medidaDaEsquadria, tituloDaEsquadria, type EsquadriaDoOrientativo } from '@/lib/atendimentos-ia/orientativo-de-montagem'

export const ROTULO_GERAR_PDF = 'Gerar PDF'
export const CLASSE_DA_IMPRESSAO = 'imprimindo-relatorio-na-tela'

/** A impressão do relatório: só o marcado, A4 paisagem, no tema escuro, com o cabeçalho das tabelas repetido e os recolhidos abertos. */
export const REGRA_DE_IMPRESSAO_DO_RELATORIO = `
@media print {
  @page { size: A4 landscape; margin: 8mm; }
  /* a FOLHA BRANCA (dono do produto, 26/12/2026: "No PDF, o fundo tem que ser BRANCO, como se fosse uma folha A4") */
  html:has(body.${CLASSE_DA_IMPRESSAO}), body.${CLASSE_DA_IMPRESSAO} { background: #fff !important; }
  body.${CLASSE_DA_IMPRESSAO} * { visibility: hidden !important; }
  body.${CLASSE_DA_IMPRESSAO} .pcp-folha { display: none !important; }
  body.${CLASSE_DA_IMPRESSAO} *:has(.relatorio-na-tela[data-imprimindo]) { position: static !important; transform: none !important; overflow: visible !important;
    width: auto !important; max-width: none !important; max-height: none !important; padding: 0 !important; margin: 0 !important; box-shadow: none !important; }
  body.${CLASSE_DA_IMPRESSAO} .relatorio-na-tela[data-imprimindo], body.${CLASSE_DA_IMPRESSAO} .relatorio-na-tela[data-imprimindo] * { visibility: visible !important; }
  body.${CLASSE_DA_IMPRESSAO} .relatorio-na-tela[data-imprimindo] { position: absolute; left: 0; top: 0; width: 100%; padding: 0 4px; }
  .relatorio-na-tela, .relatorio-na-tela * { background: #fff !important; color: #111827 !important; border-color: #d1d5db !important; }
  .relatorio-na-tela th { background: #f3f4f6 !important; color: #374151 !important; }
  .relatorio-na-tela [data-paragrafo-na-tela="nota"] { color: #4b5563 !important; }
  .relatorio-na-tela [data-paragrafo-na-tela="aviso"] { color: #92400e !important; }
  .relatorio-na-tela .rnt-nao-imprime { display: none !important; }
  .relatorio-na-tela .rnt-recolhido { display: block !important; }
  .relatorio-na-tela thead { display: table-header-group; }
  .relatorio-na-tela tr { break-inside: avoid; }
}`

const COR_DO_TOM: Record<TomDoParagrafo, string> = { normal: 'var(--color-text-primary)', aviso: '#fbbf24', nota: 'var(--color-text-secondary)' }
const th: React.CSSProperties = { padding: '4px 8px', borderBottom: '1px solid var(--color-neutral-700, #334155)', color: 'var(--color-text-secondary)', fontSize: 11, fontWeight: 600, background: 'var(--bg-page)' }
const td: React.CSSProperties = { padding: '3px 8px', borderBottom: '1px solid var(--color-neutral-800, #1e293b)', fontSize: 12, verticalAlign: 'top' }

function Tabela({ b }: { b: Extract<BlocoDoRelatorio, { tipo: 'tabela' }> }) {
    const total = b.colunas.reduce((n, c) => n + c.w, 0)
    return (
        <table data-tabela-na-tela="" style={{ borderCollapse: 'collapse', width: '100%', tableLayout: 'fixed', marginBottom: 8 }}>
            <colgroup>{b.colunas.map((c) => <col key={c.titulo} style={{ width: `${(c.w / total) * 100}%` }} />)}</colgroup>
            <thead><tr>{b.colunas.map((c) => <th key={c.titulo} style={{ ...th, textAlign: c.alinha === 'right' ? 'right' : 'left' }}>{c.titulo}</th>)}</tr></thead>
            <tbody>
                {b.linhas.map((l, i) => (
                    <tr key={i} data-linha-na-tela="">
                        {l.map((t, k) => <td key={k} style={{ ...td, ...(b.respiro ? { paddingBottom: 3 + b.respiro * 3 } : {}), textAlign: b.colunas[k]?.alinha === 'right' ? 'right' : 'left', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{t}</td>)}
                    </tr>
                ))}
            </tbody>
        </table>
    )
}

function Esquadria({ e, novaPagina }: { e: EsquadriaDoOrientativo; novaPagina: boolean }) {
    return (
        <div data-item-na-tela={e.ordem} style={{ display: 'flex', gap: 16, alignItems: 'flex-start', margin: '16px 0 8px', paddingTop: 12, borderTop: '1px solid var(--color-neutral-700, #334155)', ...(novaPagina ? { breakBefore: 'page' as const } : {}) }}>
            <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{tituloDaEsquadria(e)}</div>
                <div style={{ fontSize: 12 }}>{medidaDaEsquadria(e)}</div>
                <div style={{ fontSize: 12, fontWeight: 700 }}>{`OBS: ${e.obs ?? '—'}`}</div>
            </div>
            <div style={{ width: 176, height: 128, border: '1px solid var(--color-neutral-700, #334155)', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff' }}>
                {e.desenho
                    // eslint-disable-next-line @next/next/no-img-element -- o desenho é um data URL gerado pelo servidor, não um arquivo a otimizar
                    ? <img src={e.desenho.dados} alt={`Desenho do item ${e.ordem}`} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                    : <span style={{ fontSize: 11, color: '#475569', padding: 6 }}>{e.semDesenho ?? 'Sem desenho para esta tipologia.'}</span>}
            </div>
        </div>
    )
}

function Grupo({ b }: { b: Extract<BlocoDoRelatorio, { tipo: 'grupo' }> }) {
    const [aberto, setAberto] = useState(false)
    return (
        <div data-grupo-na-tela={b.titulo}>
            <button type="button" onClick={() => setAberto((v) => !v)} data-abrir-grupo="" style={{ background: 'none', border: 0, borderStyle: 'none', padding: '6px 0', color: 'var(--color-text-primary)', fontWeight: 700, fontSize: 13, cursor: 'pointer', textAlign: 'left' }}>
                <span className="rnt-nao-imprime">{aberto ? '▾ ' : '▸ '}</span>{b.titulo}
            </button>
            <div className={aberto ? undefined : 'rnt-recolhido'} style={aberto ? undefined : { display: 'none' }} data-conteudo-do-grupo={aberto ? 'aberto' : 'fechado'}>
                <Blocos blocos={b.blocos} />
            </div>
        </div>
    )
}

function Blocos({ blocos }: { blocos: readonly BlocoDoRelatorio[] }) {
    return (
        <>
            {blocos.map((b, i) => {
                if (b.tipo === 'titulo') return <h4 key={i} data-titulo-na-tela="" style={{ margin: '14px 0 6px', fontSize: 14, color: 'var(--color-text-primary)' }}>{b.texto}</h4>
                if (b.tipo === 'paragrafo') return <p key={i} data-paragrafo-na-tela={b.tom} style={{ margin: '0 0 4px', fontSize: 12, color: COR_DO_TOM[b.tom], whiteSpace: 'pre-wrap' }}>{b.texto}</p>
                if (b.tipo === 'tabela') return <Tabela key={i} b={b} />
                if (b.tipo === 'respiro') return <div key={i} style={{ height: 10 }} />
                if (b.tipo === 'item') return <Esquadria key={i} e={b.esquadria} novaPagina={b.novaPagina} />
                return <Grupo key={i} b={b} />
            })}
        </>
    )
}

/** Gera o PDF desta tela: marca o relatório, põe o nome do arquivo no título da página e abre a impressão do navegador; depois desfaz. */
export function gerarPdfDaTela(elemento: HTMLElement, nomeDoArquivo: string) {
    const tituloDeAntes = document.title
    elemento.setAttribute('data-imprimindo', '')
    document.body.classList.add(CLASSE_DA_IMPRESSAO)
    document.title = nomeDoArquivo.replace(/\.pdf$/i, '')
    const desfazer = () => {
        elemento.removeAttribute('data-imprimindo')
        document.body.classList.remove(CLASSE_DA_IMPRESSAO)
        document.title = tituloDeAntes
        window.removeEventListener('afterprint', desfazer)
    }
    window.addEventListener('afterprint', desfazer)
    window.print()
    // navegadores que não disparam o afterprint: a impressão é síncrona, então desfaz logo depois
    setTimeout(desfazer, 0)
}

export function RelatorioNaTela({ documento, cabecalho, nomeDoArquivo }: { documento: DocumentoDoRelatorio; cabecalho: string; nomeDoArquivo: string }) {
    const ref = React.useRef<HTMLDivElement>(null)
    return (
        <div ref={ref} className="relatorio-na-tela" data-relatorio-na-tela={documento.titulo}
            style={{ background: 'var(--bg-card)', color: 'var(--color-text-primary)', padding: 16, borderRadius: 8, width: '100%' }}>
            <style>{REGRA_DE_IMPRESSAO_DO_RELATORIO}</style>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 8, borderBottom: '1px solid var(--color-neutral-700, #334155)', paddingBottom: 8 }}>
                <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 16, fontWeight: 700 }} data-titulo-do-relatorio-na-tela="">{documento.titulo}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }} data-cabecalho-na-tela="">{cabecalho}</div>
                </div>
                <Button className="rnt-nao-imprime" type="primary" size="small" data-gerar-pdf="" onClick={() => { if (ref.current) gerarPdfDaTela(ref.current, nomeDoArquivo) }}>{ROTULO_GERAR_PDF}</Button>
            </div>
            <Blocos blocos={documento.blocos} />
        </div>
    )
}
