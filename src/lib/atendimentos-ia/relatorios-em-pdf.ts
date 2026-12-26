/**
 * OS RELATÓRIOS I.A. EM PDF, PARA IMPRESSÃO (dono do produto, 17/11/2026): "Relatório de material e relatório de corte, ambos devem ter um
 * arquivo para impressão. Então, deve ser em PDF."
 *
 * Puro: recebe o relatório como a rota o devolve (o mesmo que a tela mostra) e devolve os bytes do PDF. Nada é recalculado aqui — o PDF é a
 * tela no papel: as mesmas categorias, na mesma ordem, os mesmos números. A4 retrato, com o cabeçalho do orçamento e "Página N de M".
 */
import { jsPDF } from 'jspdf'
import { fraseDoTotalSemCusto, quantidadeNoRelatorio, reaisNoRelatorio, type MaterialDoRelatorio, type RelatorioDeMateriais, type TotalDoGrupo } from './relatorio-de-materiais'
import type { CodigoDoCorte, RelatorioDeCorte } from './relatorio-de-corte'
import type { BarrasDoPedido, FracaoDaBarra, PlanoDoPerfil } from './barras-do-pedido'
import { desenharFiguraProporcional } from './folha-do-levantamento'
import { EXPLICACAO_DO_MODO, type RotuloDoModo } from './modo-do-custo'
/** O relatório de barras não decide o preço: o modo do orçamento decide (0107). */
export const AVISO_DAS_BARRAS_DO_PEDIDO = 'Barras do PEDIDO: o orçamento PELO CONSUMO cobra só o perfil consumido nas peças; PELA BARRA INTEIRA, cobra estas barras, com a sobra.'
import {
    COLUNAS_DO_VIDRO, COLUNAS_DOS_ACESSORIOS, COLUNAS_DOS_PERFIS, COLUNAS_DOS_SERVICOS, celulasDoAcessorio, celulasDoPerfil, celulasDoVidro,
    fimDoVidro, fimDosPerfis, medidaDaEsquadria, tituloDaEsquadria, type EsquadriaDoOrientativo, type OrientativoDeMontagem,
} from './orientativo-de-montagem'

/** `numero` é o NÚMERO EXIBIDO do orçamento (23/11/2026: `<levantamento>-<SIGLA>`), ou o número próprio quando não há sigla. */
export type CabecalhoDoRelatorio = { numero: number | string; cliente: string; geradoEm: Date; agrupado?: CabecalhoAgrupado }
/** O PEDIDO AGRUPADO (0111): a família única e os orçamentos juntados (o número exibido e o cliente de cada um). */
export type CabecalhoAgrupado = { familia: string; orcamentos: ReadonlyArray<{ numero: number | string; cliente: string }> }
/** A linha do cabeçalho do pedido agrupado: "Pedido agrupado — <família> — <n> orçamentos: nº/cliente, nº/cliente…". */
export const linhaDoAgrupado = (a: CabecalhoAgrupado) =>
    `Pedido agrupado — ${a.familia} — ${a.orcamentos.length} orçamentos: ${a.orcamentos.map((o) => `${o.numero}/${o.cliente}`).join(', ')}`
/** A origem de uma linha somada (0111): "nº / cliente". */
export const origemDoOrcamento = (o: { numero: number | string; cliente: string }) => `${o.numero} / ${o.cliente}`
/** Um aviso por orçamento no agrupado: o item sem cálculo nomeia o orçamento. `avisos` é do relatório agrupado (0111). */
type Extras = { itensSemCalculo: readonly number[]; itensSemPecas?: readonly number[]; avisos?: readonly string[] }

const A4 = { largura: 210, altura: 297, margem: 12 }
const LARGURA = A4.largura - 2 * A4.margem
const FIM = A4.altura - A4.margem - 8
const LINHA = 4.6

const mm = (n: number) => `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(n)} mm`
const pct = (n: number) => `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n)}%`
const dataBR = (d: Date) => d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
const horaBR = (d: Date) => d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })

/** O nome do arquivo: "Relatorio_de_materiais_8_-_Cristiano_Fernandes.pdf" (sem acento nem caractere que o sistema de arquivos estranhe). */
export function nomeDoRelatorio(tipo: 'materiais' | 'corte' | 'barras_do_pedido' | 'orientativo_de_montagem', numero: number | string, cliente: string): string {
    const limpo = cliente.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
    return `Relatorio_de_${tipo}_${numero}${limpo ? `_-_${limpo}` : ''}.pdf`
}
/** O nome do arquivo do relatório agrupado: "Relatorio_de_materiais_agrupado_PVC_3_orcamentos.pdf". */
export function nomeDoRelatorioAgrupado(tipo: 'materiais' | 'corte' | 'barras_do_pedido' | 'orientativo_de_montagem', a: CabecalhoAgrupado): string {
    const limpo = a.familia.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
    return `Relatorio_de_${tipo}_agrupado_${limpo}_${a.orcamentos.length}_orcamentos.pdf`
}

class Folha {
    readonly doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
    y = A4.margem
    /** O que se repete no topo de CADA página depois do cabeçalho do orçamento (o orientativo: o desenho, a tipologia e a medida da esquadria). */
    extra: (() => void) | null = null
    constructor(private readonly titulo: string, private readonly c: CabecalhoDoRelatorio) { this.cabecalho() }
    /** Página nova, com o cabeçalho (e o `extra`). */
    novaPagina() { this.doc.addPage('a4', 'portrait'); this.y = A4.margem; this.cabecalho() }
    private cabecalho() {
        const d = this.doc
        d.setFont('helvetica', 'bold'); d.setFontSize(13); d.text(this.titulo, A4.margem, this.y + 5)
        d.setFont('helvetica', 'normal'); d.setFontSize(9)
        // o AGRUPADO (0111): "Pedido agrupado — <família> — <n> orçamentos: nº/cliente…" + a data; senão, o orçamento de sempre
        const esquerda = this.c.agrupado ? linhaDoAgrupado(this.c.agrupado) : `Orçamento ${this.c.numero} — ${this.c.cliente}`
        const linhas = d.splitTextToSize(esquerda, LARGURA - 44) as string[]
        linhas.forEach((l, k) => d.text(l, A4.margem, this.y + 10.5 + k * 4))
        d.text(`Gerado em ${dataBR(this.c.geradoEm)} ${horaBR(this.c.geradoEm)}`, A4.margem + LARGURA, this.y + 10.5, { align: 'right' })
        const abaixo = (linhas.length - 1) * 4
        d.setDrawColor(0); d.setLineWidth(0.3); d.line(A4.margem, this.y + 13 + abaixo, A4.margem + LARGURA, this.y + 13 + abaixo)
        this.y += 18 + abaixo
        this.extra?.()
    }
    /** Garante `h` mm livres; sem lugar, página nova (com o cabeçalho). */
    cabe(h: number) { if (this.y + h > FIM) this.novaPagina() }
    titulo2(t: string) { this.cabe(10); const d = this.doc; d.setFont('helvetica', 'bold'); d.setFontSize(11); d.text(t, A4.margem, this.y + 4); this.y += 7 }
    paragrafo(t: string, cor: [number, number, number] = [0, 0, 0]) {
        const d = this.doc; d.setFont('helvetica', 'normal'); d.setFontSize(8.5); d.setTextColor(...cor)
        for (const l of d.splitTextToSize(t, LARGURA) as string[]) { this.cabe(LINHA); d.text(l, A4.margem, this.y + 3.4); this.y += LINHA }
        d.setTextColor(0); this.y += 1
    }
    /**
     * Uma tabela simples: cabeçalho cinza e linhas; a coluna marcada 'right' alinha à direita; o texto longo quebra dentro da coluna.
     * `respiro` (mm): o espaço depois de cada linha — o RESPIRO ENTRE OS PERFIS (dono do produto, 22/11/2026: "entre cada perfil tem que ter
     * um respiro de distância"). Só o espaçamento muda: o conteúdo e a ordem são os mesmos.
     */
    tabela(colunas: ReadonlyArray<{ titulo: string; w: number; alinha?: 'right' }>, linhas: readonly string[][], respiro = 0) {
        const d = this.doc
        const desenharCabecalho = () => {
            let x = A4.margem
            d.setFillColor(235, 235, 235); d.setDrawColor(180); d.setLineWidth(0.2)
            d.rect(A4.margem, this.y, LARGURA, 5.5, 'FD')
            d.setFont('helvetica', 'bold'); d.setFontSize(8)
            for (const c of colunas) { d.text(c.titulo, c.alinha === 'right' ? x + c.w - 1.5 : x + 1.5, this.y + 3.8, { align: c.alinha === 'right' ? 'right' : 'left' }); x += c.w }
            this.y += 5.5
        }
        this.cabe(11); desenharCabecalho()
        d.setFont('helvetica', 'normal'); d.setFontSize(8)
        for (const l of linhas) {
            const quebradas = l.map((t, k) => d.splitTextToSize(t, colunas[k].w - 3) as string[])
            const h = Math.max(1, ...quebradas.map((q) => q.length)) * 3.6 + 1.6
            if (this.y + h + respiro > FIM) { this.cabe(h + respiro + 6); desenharCabecalho(); d.setFont('helvetica', 'normal'); d.setFontSize(8) }
            let x = A4.margem
            d.setDrawColor(210); d.line(A4.margem, this.y + h, A4.margem + LARGURA, this.y + h)
            quebradas.forEach((q, k) => {
                const c = colunas[k]
                q.forEach((linha, j) => d.text(linha, c.alinha === 'right' ? x + c.w - 1.5 : x + 1.5, this.y + 3.4 + j * 3.6, { align: c.alinha === 'right' ? 'right' : 'left' }))
                x += c.w
            })
            this.y += h + respiro
        }
        this.y += 3
    }
    fechar(): Uint8Array {
        const d = this.doc
        const n = d.getNumberOfPages()
        for (let p = 1; p <= n; p++) {
            d.setPage(p); d.setFont('helvetica', 'normal'); d.setFontSize(7); d.setTextColor(120)
            d.text(`Página ${p} de ${n}`, A4.margem + LARGURA / 2, A4.altura - A4.margem, { align: 'center' }); d.setTextColor(0)
        }
        d.setProperties({ title: this.c.agrupado ? `${this.titulo} — ${linhaDoAgrupado(this.c.agrupado)}` : `${this.titulo} — Orçamento ${this.c.numero}`, creator: 'Precifica Certo' })
        d.setCreationDate(this.c.geradoEm)
        return new Uint8Array(d.output('arraybuffer'))
    }
}

const AMARELO: [number, number, number] = [150, 100, 0]
const CINZA: [number, number, number] = [90, 90, 90]

/**
 * O RELATÓRIO COMO BLOCOS (dono do produto, 26/12/2026: "os relatórios abrem como se já fossem um arquivo numa folha, quando deveriam abrir no
 * DISPLAY, na tela. Se a pessoa quiser, clica em GERAR PDF"). Cada relatório é montado UMA vez, por uma função pura (`documentoDo…`), numa lista
 * de blocos — título, parágrafo, tabela, o respiro, a esquadria do orientativo e o grupo recolhível. O PDF desenha esses blocos na folha
 * (`desenhar`); a TELA desenha os MESMOS blocos em HTML (`relatorio-na-tela.component.tsx`). Os números saem de um lugar só: a tela e o PDF
 * dizem a mesma coisa por construção (`copia-divergente`).
 */
export type TomDoParagrafo = 'normal' | 'aviso' | 'nota'
export type ColunaDoRelatorio = { titulo: string; w: number; alinha?: 'right' }
export type BlocoDoRelatorio =
    | { tipo: 'titulo'; texto: string }
    | { tipo: 'paragrafo'; texto: string; tom: TomDoParagrafo; /** mm livres exigidos antes, no PDF (o bloco do código no corte) */ cabe?: number }
    | { tipo: 'tabela'; colunas: readonly ColunaDoRelatorio[]; linhas: string[][]; respiro: number }
    | { tipo: 'respiro' }
    | { tipo: 'item'; esquadria: EsquadriaDoOrientativo; novaPagina: boolean }
    | { tipo: 'grupo'; titulo: string; blocos: BlocoDoRelatorio[] }
export type DocumentoDoRelatorio = { titulo: string; blocos: BlocoDoRelatorio[] }
const titulo = (texto: string): BlocoDoRelatorio => ({ tipo: 'titulo', texto })
const paragrafo = (texto: string, tom: TomDoParagrafo = 'normal'): BlocoDoRelatorio => ({ tipo: 'paragrafo', texto, tom })
const tabela = (colunas: readonly ColunaDoRelatorio[], linhas: string[][], respiro = 0): BlocoDoRelatorio => ({ tipo: 'tabela', colunas, linhas, respiro })
const RESPIRO: BlocoDoRelatorio = { tipo: 'respiro' }
const COR_DO_TOM: Record<TomDoParagrafo, [number, number, number]> = { normal: [0, 0, 0], aviso: AMARELO, nota: CINZA }

/** Desenha os blocos na folha, na ordem: o PDF é só isto. */
function desenhar(f: Folha, blocos: readonly BlocoDoRelatorio[]) {
    for (const b of blocos) {
        if (b.tipo === 'titulo') f.titulo2(b.texto)
        else if (b.tipo === 'paragrafo') { if (b.cabe) f.cabe(b.cabe); f.paragrafo(b.texto, COR_DO_TOM[b.tom]) }
        else if (b.tipo === 'tabela') f.tabela(b.colunas, b.linhas, b.respiro)
        else if (b.tipo === 'respiro') respirar(f)
        else if (b.tipo === 'item') { f.extra = () => topoDaEsquadria(f, b.esquadria); if (b.novaPagina) f.novaPagina(); else topoDaEsquadria(f, b.esquadria) }
        else { f.titulo2(b.titulo); desenhar(f, b.blocos) }
    }
}
/** O PDF de um documento: a folha com o cabeçalho, os blocos e o rodapé. */
export function pdfDoDocumento(d: DocumentoDoRelatorio, c: CabecalhoDoRelatorio): Uint8Array {
    const f = new Folha(d.titulo, c)
    desenhar(f, d.blocos)
    f.extra = null
    return f.fechar()
}
/** O RESPIRO ENTRE OS PERFIS, em mm (dono do produto, 22/11/2026): cada perfil, com a sua linha e a sua Observação, é um bloco, e há espaço entre os blocos. */
export const RESPIRO_ENTRE_PERFIS = 3
/** A categoria dos perfis no relatório de materiais: as linhas dela levam o respiro. */
const CATEGORIA_DOS_PERFIS = 'PERFIL'
const lista = (ordens: readonly number[]) => `${ordens.length === 1 ? 'O item' : 'Os itens'} ${ordens.join(', ')}`

// A ORDEM (dono do produto, pedido 0104, 02/12/2026): Referência, Descrição, Código do fornecedor, e depois a quantidade e os custos. A largura
// total é a de antes (186 mm); "Cód. do fornecedor" é o título que cabe na coluna.
export const COLUNAS_DE_MATERIAL = [{ titulo: 'Referência', w: 24 }, { titulo: 'Descrição', w: 58 }, { titulo: 'Cód. do fornecedor', w: 29 }, { titulo: 'Quantidade', w: 25, alinha: 'right' as const },
    { titulo: 'Custo bruto', w: 25, alinha: 'right' as const }, { titulo: 'Custo líquido', w: 25, alinha: 'right' as const }]
/** O AGRUPADO (0111): a mesma ordem de colunas, mais a ORIGEM (orçamento nº / cliente) ao fim; a largura total continua 186 mm. */
export const COLUNAS_DE_MATERIAL_AGRUPADO = [{ titulo: 'Referência', w: 20 }, { titulo: 'Descrição', w: 38 }, { titulo: 'Cód. do fornecedor', w: 24 }, { titulo: 'Quantidade', w: 22, alinha: 'right' as const },
    { titulo: 'Custo bruto', w: 22, alinha: 'right' as const }, { titulo: 'Custo líquido', w: 22, alinha: 'right' as const }, { titulo: 'Origem (nº / cliente)', w: 38 }]
const linhaDeMaterial = (m: MaterialDoRelatorio, descricao: string = m.descricao ?? '—', agrupado = false) =>
    [m.referencia ?? '—', descricao, m.codigo, quantidadeNoRelatorio(m.quantidade, m.unidade), reaisNoRelatorio(m.custo_bruto), reaisNoRelatorio(m.custo_liquido), ...(agrupado ? [m.origem ?? '—'] : [])]
/** A nota do relatório AGRUPADO (0111): é relatório de compra e produção, nunca de preço. */
export const NOTA_DO_AGRUPADO = 'Relatório de compra e produção: soma os itens dos orçamentos escolhidos, por código e cor. Não altera custo, preço nem nada gravado nos orçamentos: cada item segue com o consumo dele.'
export const NOTA_DAS_BARRAS_AGRUPADAS = 'Barras do pedido agrupado: o aproveitamento é calculado sobre o conjunto — os cortes de todos os orçamentos no mesmo plano, por perfil + cor.'
/** A linha do total de um grupo: os dois custos, ou a frase que nomeia os códigos sem custo (nunca a soma com o que falta como zero). */
export const textoDoTotal = (nome: string, t: TotalDoGrupo) =>
    t.codigosSemCusto.length
        ? `${nome}: ${fraseDoTotalSemCusto(t.codigosSemCusto)}.`
        : `${nome}: custo bruto ${reaisNoRelatorio(t.custo_bruto)} · custo líquido ${reaisNoRelatorio(t.custo_liquido)}`

/**
 * O relatório de materiais em PDF: uma tabela por categoria (a da tabela de onde o preço saiu), na ordem da base de conhecimento, com o total
 * dela; à parte, os ambíguos e os sem categoria, cada um com o motivo; no fim, o total geral do pedido.
 */
export function documentoDoRelatorioDeMateriais(r: RelatorioDeMateriais & Extras & { modo?: RotuloDoModo }, agrupado: boolean): DocumentoDoRelatorio {
    const blocos: BlocoDoRelatorio[] = []
    const doc = { titulo: 'Relatório de materiais', blocos }
    const colunas = agrupado ? COLUNAS_DE_MATERIAL_AGRUPADO : COLUNAS_DE_MATERIAL
    // 0107: o modo de custo do perfil, logo abaixo do cabeçalho, com a linha explicativa do dono do produto
    if (agrupado) blocos.push(paragrafo(NOTA_DO_AGRUPADO, 'nota'))
    if (r.modo) blocos.push(paragrafo(`Custo do perfil: ${r.modo}. ${EXPLICACAO_DO_MODO[r.modo]}`))
    if (r.itensSemCalculo.length) blocos.push(paragrafo(`${lista(r.itensSemCalculo)} sem cálculo: os materiais não estão neste relatório.`, 'aviso'))
    for (const a of r.avisos ?? []) blocos.push(paragrafo(a, 'aviso'))
    if (!r.categorias.length && !r.semCategoria.length && !r.ambiguos.length) { blocos.push(paragrafo('Nenhum material calculado neste orçamento.')); return doc }
    for (const cat of r.categorias) {
        blocos.push(titulo(cat.rotulo))
        blocos.push(tabela(colunas, cat.materiais.map((m) => linhaDeMaterial(m, undefined, agrupado)), cat.chave === CATEGORIA_DOS_PERFIS ? RESPIRO_ENTRE_PERFIS : 0))
        blocos.push(paragrafo(textoDoTotal(`Total de ${cat.rotulo}`, cat.total)))
    }
    if (r.ambiguos.length) {
        blocos.push(titulo('Em mais de uma categoria'))
        blocos.push(tabela(colunas, r.ambiguos.map((a) => linhaDeMaterial(a, `${a.descricao ?? '—'} (${a.categorias.join(', ')}: ${a.motivo})`, agrupado))))
    }
    if (r.semCategoria.length) {
        blocos.push(titulo('Sem categoria'))
        blocos.push(tabela(colunas, r.semCategoria.map((m) => linhaDeMaterial(m, `${m.descricao ?? '—'} (${m.motivo})`, agrupado))))
    }
    blocos.push(titulo('Total geral'))
    blocos.push(paragrafo(textoDoTotal('Total geral do pedido', r.totalGeral)))
    return doc
}
export function pdfDoRelatorioDeMateriais(r: RelatorioDeMateriais & Extras & { modo?: RotuloDoModo }, c: CabecalhoDoRelatorio): Uint8Array {
    return pdfDoDocumento(documentoDoRelatorioDeMateriais(r, !!c.agrupado), c)
}

const COLUNAS_DE_CORTE = [{ titulo: 'Medida', w: 40, alinha: 'right' as const }, { titulo: 'Corte', w: 50 }, { titulo: 'Posição', w: 56 }, { titulo: 'Quantidade', w: 40, alinha: 'right' as const }]
/** O AGRUPADO (0111): mais a ORIGEM (orçamento nº / cliente) em cada linha somada. */
const COLUNAS_DE_CORTE_AGRUPADO = [{ titulo: 'Medida', w: 26, alinha: 'right' as const }, { titulo: 'Corte', w: 30 }, { titulo: 'Posição', w: 34 }, { titulo: 'Quantidade', w: 26, alinha: 'right' as const }, { titulo: 'Origem (nº / cliente)', w: 70 }]

function blocosDoCodigo(k: CodigoDoCorte, agrupado = false): BlocoDoRelatorio[] {
    const blocos: BlocoDoRelatorio[] = [{ tipo: 'paragrafo', texto: `${k.codigo}${k.descricao ? ` — ${k.descricao}` : ''} (${k.perfil})${k.cor ? ` · ${k.cor}` : ''}`, tom: 'normal', cabe: 20 }]
    blocos.push(tabela(agrupado ? COLUNAS_DE_CORTE_AGRUPADO : COLUNAS_DE_CORTE, k.linhas.map((l) => [mm(l.comprimento_mm), l.corte ?? '—', l.posicao ?? '—', String(l.quantidade), ...(agrupado ? [l.origem ?? '—'] : [])])))
    if ('semPlano' in k.plano) { blocos.push(paragrafo(`Sem plano de barras: ${k.plano.semPlano.replace(/\.$/, '')}.`, 'aviso')); return blocos }
    const p = k.plano
    blocos.push(paragrafo(`Barra de ${mm(p.barra_mm)}, serra de ${mm(p.serra_mm)}: ${p.n_barras} ${p.n_barras === 1 ? 'barra' : 'barras'}, uso da barra de ${pct(p.aproveitamento_pct)}`))
    p.barras.forEach((b, i) => blocos.push(paragrafo(`Barra ${i + 1}: ${b.pecas_mm.map(mm).join(' + ')} · sobra ${mm(b.sobra_mm)}`)))
    return blocos
}
/** O respiro depois do bloco de um perfil (o código e o plano dele) — o próximo perfil começa separado. */
const respirar = (f: Folha) => { f.y += RESPIRO_ENTRE_PERFIS }

/** O relatório de corte: por categoria, cada código com as peças a cortar e o plano de barras gravado. */
export function documentoDoRelatorioDeCorte(r: RelatorioDeCorte & Extras, agrupado: boolean): DocumentoDoRelatorio {
    const blocos: BlocoDoRelatorio[] = []
    if (agrupado) blocos.push(paragrafo(NOTA_DO_AGRUPADO, 'nota'))
    for (const a of r.avisos ?? []) blocos.push(paragrafo(a, 'aviso'))
    if (r.itensSemCalculo.length) blocos.push(paragrafo(`${lista(r.itensSemCalculo)} sem cálculo: as peças não estão neste relatório.`, 'aviso'))
    if (r.itensSemPecas?.length) blocos.push(paragrafo(`${lista(r.itensSemPecas)} calculado(s) antes do relatório de corte existir: recalcule o orçamento para ver as peças.`, 'aviso'))
    if (!r.categorias.length && !r.semCategoria.length && !r.ambiguos.length) blocos.push(paragrafo('Nenhuma peça de corte neste orçamento.'))
    const codigos = (ks: readonly CodigoDoCorte[]) => { for (const k of ks) blocos.push(...blocosDoCodigo(k, agrupado), RESPIRO) }
    for (const cat of r.categorias) { blocos.push(titulo(cat.rotulo)); codigos(cat.codigos) }
    if (r.ambiguos.length) { blocos.push(titulo('Em mais de uma categoria')); codigos(r.ambiguos) }
    if (r.semCategoria.length) { blocos.push(titulo('Sem categoria')); codigos(r.semCategoria) }
    return { titulo: 'Relatório de corte', blocos }
}
export function pdfDoRelatorioDeCorte(r: RelatorioDeCorte & Extras, c: CabecalhoDoRelatorio): Uint8Array {
    return pdfDoDocumento(documentoDoRelatorioDeCorte(r, !!c.agrupado), c)
}

const kg = (n: number | null) => (n === null ? '—' : `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)} kg`)
/** Uma fração como o WVetro mostra: o comprimento, o tipo de corte e o item/tipologia de origem. */
export const fracaoNoRelatorio = (f: FracaoDaBarra) => `${mm(f.comprimento_mm)}${f.corte ? ` ${f.corte}` : ''} (${f.origem ? `Orç. ${f.origem}, ` : ''}Item ${f.item}${f.tipologia ? ` ${f.tipologia}` : ''})`
/** O título de um perfil: código, descrição, perfil do motor e a cor. */
export const tituloDoPerfil = (p: Pick<PlanoDoPerfil, 'codigo' | 'descricao' | 'perfil' | 'cor'>) =>
    `${p.codigo}${p.descricao ? ` — ${p.descricao}` : ''} (${p.perfil})${p.cor ? ` · ${p.cor}` : ''}`
/** A linha do perfil: a barra, a serra, o refilo, as barras, os pesos e o aproveitamento. */
export const resumoDoPerfil = (p: PlanoDoPerfil) =>
    `Barra de ${mm(p.barra_mm)}, serra de ${mm(p.serra_mm)} por corte, refilo de ${mm(p.refilo_mm)} por ponta: ${p.n_barras} ${p.n_barras === 1 ? 'barra' : 'barras'}, `
    + `peso bruto ${kg(p.peso_bruto_kg)}, peso líquido ${kg(p.peso_liquido_kg)}, uso das barras de ${pct(p.aproveitamento_pct)}`

const COLUNAS_DO_RESUMO_DE_BARRAS = [{ titulo: 'Perfil', w: 66 }, { titulo: 'Cor', w: 26 }, { titulo: 'Barras', w: 18, alinha: 'right' as const },
    { titulo: 'Peso bruto', w: 26, alinha: 'right' as const }, { titulo: 'Peso líquido', w: 26, alinha: 'right' as const }, { titulo: 'Uso', w: 24, alinha: 'right' as const }]
const COLUNAS_DAS_BARRAS = [{ titulo: 'Barra', w: 14, alinha: 'right' as const }, { titulo: 'Frações (medida, corte e origem)', w: 146 }, { titulo: 'Sobra', w: 26, alinha: 'right' as const }]

/** As barras do pedido: o resumo por perfil e o total; depois, por perfil (um grupo recolhível na tela), uma barra por linha com as frações e a sobra. */
export function documentoDasBarrasDoPedido(r: BarrasDoPedido & Extras & { codigosSemPeso?: readonly string[] }, agrupado: boolean): DocumentoDoRelatorio {
    const blocos: BlocoDoRelatorio[] = []
    const doc = { titulo: 'Barras do pedido', blocos }
    if (agrupado) blocos.push(paragrafo(NOTA_DO_AGRUPADO, 'nota'), paragrafo(NOTA_DAS_BARRAS_AGRUPADAS, 'nota'))
    else blocos.push(paragrafo(AVISO_DAS_BARRAS_DO_PEDIDO, 'nota'))
    for (const a of r.avisos ?? []) blocos.push(paragrafo(a, 'aviso'))
    if (r.itensSemCalculo.length) blocos.push(paragrafo(`${lista(r.itensSemCalculo)} sem cálculo: as peças não estão neste relatório.`, 'aviso'))
    if (r.itensSemPecas?.length) blocos.push(paragrafo(`${lista(r.itensSemPecas)} calculado(s) antes do relatório de corte existir: recalcule o orçamento para ver as peças.`, 'aviso'))
    if (r.codigosSemPeso?.length) blocos.push(paragrafo(`Sem peso na tabela de preço: ${r.codigosSemPeso.join(', ')} — o peso desses perfis não sai, e o total de peso também não.`, 'aviso'))
    if (!r.perfis.length && !r.semPlano.length) { blocos.push(paragrafo('Nenhuma peça de corte neste orçamento.')); return doc }
    if (r.perfis.length) {
        blocos.push(titulo('Resumo por perfil'))
        blocos.push(tabela(COLUNAS_DO_RESUMO_DE_BARRAS, [
            ...r.perfis.map((p) => [`${p.codigo}${p.descricao ? ` — ${p.descricao}` : ''}`, p.cor ?? '—', String(p.n_barras), kg(p.peso_bruto_kg), kg(p.peso_liquido_kg), pct(p.aproveitamento_pct)]),
            ['Total', '', String(r.total.n_barras), kg(r.total.peso_bruto_kg), kg(r.total.peso_liquido_kg), r.total.aproveitamento_pct === null ? '—' : pct(r.total.aproveitamento_pct)],
        ], RESPIRO_ENTRE_PERFIS))
    }
    for (const p of r.perfis) {
        blocos.push({ tipo: 'grupo', titulo: tituloDoPerfil(p), blocos: [
            paragrafo(resumoDoPerfil(p)),
            tabela(COLUNAS_DAS_BARRAS, p.barras.map((b, i) => [String(i + 1), b.fracoes.map(fracaoNoRelatorio).join(' + '), mm(b.sobra_mm)])),
            RESPIRO,
        ] })
    }
    if (r.semPlano.length) {
        blocos.push(titulo('Sem plano de barras'))
        for (const s of r.semPlano) blocos.push(paragrafo(`${tituloDoPerfil(s)}: ${s.motivo.replace(/\.$/, '')}.`, 'aviso'))
    }
    return doc
}
export function pdfDasBarrasDoPedido(r: BarrasDoPedido & Extras & { codigosSemPeso?: readonly string[] }, c: CabecalhoDoRelatorio): Uint8Array {
    return pdfDoDocumento(documentoDasBarrasDoPedido(r, !!c.agrupado), c)
}

// ── O ORIENTATIVO DE MONTAGEM ───────────────────────────────────────────────────────────────────────────────────────────────────────
const comLargura = (titulos: readonly string[], larguras: readonly number[], direita: readonly number[] = []) =>
    titulos.map((titulo, i) => ({ titulo, w: larguras[i], ...(direita.includes(i) ? { alinha: 'right' as const } : {}) }))
const COLUNAS_PDF_DOS_PERFIS = comLargura(COLUNAS_DOS_PERFIS, [18, 42, 10, 18, 16, 16, 20, 46], [2, 3, 6])
const COLUNAS_PDF_DOS_ACESSORIOS = comLargura(COLUNAS_DOS_ACESSORIOS, [14, 22, 66, 10, 16, 58], [4])
const COLUNAS_PDF_DO_VIDRO = comLargura(COLUNAS_DO_VIDRO, [50, 18, 18, 22, 12, 22, 22, 22], [4, 5, 6, 7])
const COLUNAS_PDF_DOS_SERVICOS = comLargura(COLUNAS_DOS_SERVICOS, [140, 46], [1])
/** A caixa do desenho no topo da página da esquadria, à direita. */
const CAIXA_DO_DESENHO = { w: 44, h: 32 }

/** O topo da página da esquadria: o título (item e tipologia), a medida e o DESENHO — repetido em cada página dela. */
function topoDaEsquadria(f: Folha, e: EsquadriaDoOrientativo) {
    const d = f.doc
    const y0 = f.y
    const larguraDoTexto = LARGURA - CAIXA_DO_DESENHO.w - 4
    d.setFont('helvetica', 'bold'); d.setFontSize(11)
    const titulo = d.splitTextToSize(tituloDaEsquadria(e), larguraDoTexto) as string[]
    titulo.forEach((l, k) => d.text(l, A4.margem, y0 + 4 + k * 4.6))
    d.setFont('helvetica', 'normal'); d.setFontSize(8.5)
    const medida = d.splitTextToSize(medidaDaEsquadria(e), larguraDoTexto) as string[]
    medida.forEach((l, k) => d.text(l, A4.margem, y0 + 5 + titulo.length * 4.6 + k * 4))
    // a MESMA OBS do orçamento (0126): "a definir" é a pendência a resolver antes de produzir
    const obs = d.splitTextToSize(`OBS: ${e.obs ?? '—'}`, larguraDoTexto) as string[]
    d.setFont('helvetica', 'bold')
    obs.forEach((l, k) => d.text(l, A4.margem, y0 + 5 + titulo.length * 4.6 + medida.length * 4 + 1 + k * 4))
    d.setFont('helvetica', 'normal')
    const caixa = { x: A4.margem + LARGURA - CAIXA_DO_DESENHO.w, y: y0, w: CAIXA_DO_DESENHO.w, h: CAIXA_DO_DESENHO.h }
    d.setDrawColor(200); d.setLineWidth(0.2); d.rect(caixa.x, caixa.y, caixa.w, caixa.h)
    if (e.desenho) desenharFiguraProporcional(d, e.desenho, caixa)
    else {
        d.setFontSize(7); d.setTextColor(120)
        const falta = d.splitTextToSize(e.semDesenho ?? 'Sem desenho para esta tipologia.', caixa.w - 4) as string[]
        falta.slice(0, 6).forEach((l, k) => d.text(l, caixa.x + 2, caixa.y + 5 + k * 3.2))
        d.setTextColor(0)
    }
    f.y = Math.max(y0 + CAIXA_DO_DESENHO.h, y0 + 5 + titulo.length * 4.6 + medida.length * 4 + 1 + obs.length * 4) + 4
}

export function documentoDoOrientativoDeMontagem(r: OrientativoDeMontagem, agrupado: boolean): DocumentoDoRelatorio {
    const blocos: BlocoDoRelatorio[] = []
    const doc = { titulo: 'Orientativo de montagem', blocos }
    if (agrupado) blocos.push(paragrafo(NOTA_DO_AGRUPADO, 'nota'))
    for (const a of r.avisosDoAgrupado ?? []) blocos.push(paragrafo(a, 'aviso'))
    if (r.itensSemCalculo.length) blocos.push(paragrafo(`${lista(r.itensSemCalculo)} sem cálculo: não estão neste orientativo.`, 'aviso'))
    if (!r.esquadrias.length) { blocos.push(paragrafo('Nenhum item calculado neste orçamento.')); return doc }
    r.esquadrias.forEach((e, k) => {
        blocos.push({ tipo: 'item', esquadria: e, novaPagina: k > 0 || r.itensSemCalculo.length > 0 })
        if (e.aviso) blocos.push(paragrafo(e.aviso, 'aviso'))
        blocos.push(titulo('Perfis'), tabela(COLUNAS_PDF_DOS_PERFIS, e.perfis.linhas.map(celulasDoPerfil), RESPIRO_ENTRE_PERFIS), paragrafo(fimDosPerfis(e.perfis)))
        blocos.push(titulo('Acessórios'))
        if (e.acessorios.length) blocos.push(tabela(COLUNAS_PDF_DOS_ACESSORIOS, e.acessorios.map(celulasDoAcessorio)))
        else blocos.push(paragrafo('Nenhum acessório neste item.'))
        blocos.push(titulo('Vidro'))
        if (e.vidros.linhas.length) blocos.push(tabela(COLUNAS_PDF_DO_VIDRO, e.vidros.linhas.map(celulasDoVidro)), paragrafo(fimDoVidro(e.vidros)))
        else blocos.push(paragrafo('Nenhum pano de vidro neste item.'))
        blocos.push(titulo('Serviços'), tabela(COLUNAS_PDF_DOS_SERVICOS, []), paragrafo(e.servicos.falta, 'aviso'))
        for (const l of e.lacunas) blocos.push(paragrafo(l, 'aviso'))
        blocos.push(paragrafo(r.avisosDoRodape.join(' '), 'nota'))
    })
    return doc
}
/**
 * O orientativo de montagem em PDF: UMA esquadria por página (ou mais páginas, se ela não couber), com o desenho, a tipologia e a medida no
 * topo de CADA página dela; os blocos na ordem que a fábrica conhece — PERFIS, ACESSÓRIOS, VIDRO, SERVIÇOS —, as lacunas nomeadas e os avisos.
 */
export function pdfDoOrientativoDeMontagem(r: OrientativoDeMontagem, c: CabecalhoDoRelatorio): Uint8Array {
    return pdfDoDocumento(documentoDoOrientativoDeMontagem(r, !!c.agrupado), c)
}

/** Baixa os bytes como arquivo, no navegador. */
export function baixarPdf(bytes: Uint8Array, nome: string): void {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }))
    const a = document.createElement('a')
    a.href = url; a.download = nome
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 0)
}
