/**
 * O PCP — Programa de Controle de Produção (dono do produto, 24/12/2026 e 25/12/2026). Duas abas: o PCP e os PRAZOS POR CATEGORIA.
 *
 * O PCP é UMA visão (25/12/2026: "Dentro do PCP, nós temos a seção aba, PCP e calendário. As duas têm que se unificar e elas têm que caber numa
 * folha A4 em paisagem [...] coluna esquerda a data, o cliente. Inclusive tem que ter a data, o dia da semana, o cliente e as colunas"). Uma linha
 * por venda, pela data de entrega: DATA | DIA DA SEMANA | CLIENTE | uma coluna por categoria, com as cores definidas ("verde recebido, azul
 * comprado, cinza não comprado, vermelho prazo vencido"). A célula lê o estado que os Pedidos gravam (`lerQuadroDoPcp`, o mesmo leitor).
 * Desde 26/12/2026 a borda direita é FIM DA PRODUÇÃO | CLIENTE | TÉRMINO DA INSTALAÇÃO, as linhas seguem o fim da produção (que pode ser manual,
 * `EditarFim`), e a célula de estado é um botão: o pop-up traz as ações (Comprado, Recebido, Reabrir) e as famílias da categoria na obra, cada uma
 * com o relatório de componentes (o "arquivo do pedido"), imprimível. O botão "Gerar PDF" (era "Imprimir") usa a regra de impressão (A4 paisagem, sem menu, sem scroll, fonte compacta, categoria abreviada, e desde 26/12/2026 o tema escuro da tela).
 *
 * Os prazos: "em outra aba nós teremos as informações específicas de cada coluna que virá posterior ao nome [...] instruir previsão de data de
 * compra que antecede o limite da previsão de entrega". Sem prazo, a coluna diz "prazo não configurado" — nunca 0 (`ausente-vs-falso.md`).
 */
import React, { useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { EXPLICACAO_SEM_FISCAL } from '@/page-parts/shared/lista-de-vendas.component'
import { Alert, Button, Checkbox, Input, InputNumber, Modal, Table, Tabs, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
    FRASE_SEM_PRAZO, LIMITE_DE_DIAS, TAMANHO_MAXIMO_DO_ADICIONAL, dataBR, montarCalendario, resumoDasCompras,
    type ObraDoPcp, type PrazoDaCategoria,
} from '@/utils/pcp/datas-do-pcp'
import { PdfsDaCategoria } from './pdfs-da-categoria.component'
import { PainelDaCategoria, type AoAgir } from './painel-da-categoria.component'
import { rotuloCurtoDaPorta } from '@/utils/pcp/colunas-de-portas'
import type { MateriaisDaObra } from '@/page-parts/compras/pedidos-de-compra.component'
import { CATEGORIA_ADICIONAL, ROTULO_FINALIZAR, perguntaDeFinalizar, categoriasQueFaltam, fraseDasQueFaltam, type ObraFinalizada, COR_DO_ESTADO_NO_PCP, estadoNoPcp, estiloDoEstado, limiteNoModo, pedidosPorVenda, type EstadoNoPcp, type PedidoDaVenda, type PedidoDeCompra } from '@/utils/pcp/pedidos-de-compra'

export type DadosDoPcp = {
    hoje: string
    estrutura: { previsao: boolean; prazos: boolean; cotacao: boolean; pedidos: boolean; fimManual: boolean; finalizacao?: boolean }
    podeEditar: boolean
    /** As células (venda × categoria) com o estado gravado pelos Pedidos — o mesmo leitor (`lerQuadroDoPcp`). */
    pedidos: PedidoDeCompra[]
    categorias: Array<{ chave: string; rotulo: string; ordem: number; usada: boolean }>
    colunas: string[]
    prazos: PrazoDaCategoria[]
    obras: ObraDoPcp[]
    avisos: string[]
    /** As obras com a produção finalizada (a aba Finalizados, 27/12/2026). Ausente na rota de antes: a aba fica vazia. */
    finalizadas?: ObraFinalizada[]
}

type Rascunho = Record<string, { diasCompra: number | null; diasRecebimento: number | null; diasPreparo: number | null; diasCotacao: number | null }>
/**
 * A ORDEM DAS COLUNAS (dono do produto, 24/12/2026): "A primeira coluna deve ser preparo, que é os dias antes da operação. Depois vai vir o
 * recebimento. E por último, a compra, que é dias antes da entrega. Então, porque fica uma linha construtiva, né?" — da entrega para trás:
 * preparo (o mais perto), recebimento, compra (o mais longe). Só a ordem mudou: os nomes dos campos, a gravação e as CHECKs
 * (compra ≥ recebimento ≥ preparo) são os mesmos.
 *
 * A COTAÇÃO (24/12/2026: "eu preciso de 5 dias para fazer um orçamento de vidro") entra depois da compra, seguindo a mesma leitura da entrega
 * para trás: ela é o passo mais distante (começa antes do limite de compra). É contada em dias ANTES DO LIMITE DE COMPRA, não da entrega.
 */
const CAMPOS = [
    { campo: 'diasPreparo', titulo: 'Preparo (dias antes do fim da produção, opcional)' },
    { campo: 'diasRecebimento', titulo: 'Recebimento (dias antes do fim da produção)' },
    { campo: 'diasCompra', titulo: 'Compra (dias antes do fim da produção)' },
    { campo: 'diasCotacao', titulo: 'Cotação (dias antes do limite de compra)' },
] as const

function Prazos({ dados, aoGravar }: { dados: DadosDoPcp; aoGravar: (prazos: PrazoDaCategoria[]) => Promise<string | null> }) {
    const inicial = useMemo<Rascunho>(() => {
        const r: Rascunho = {}
        for (const c of dados.categorias) {
            const p = dados.prazos.find((x) => x.categoria === c.chave)
            r[c.chave] = { diasCompra: p?.diasCompra ?? null, diasRecebimento: p?.diasRecebimento ?? null, diasPreparo: p?.diasPreparo ?? null, diasCotacao: p?.diasCotacao ?? null }
        }
        return r
    }, [dados])
    const [rascunho, setRascunho] = useState<Rascunho>(inicial)
    const [gravando, setGravando] = useState(false)
    const [erro, setErro] = useState<string | null>(null)
    const mudados = dados.categorias.filter((c) => CAMPOS.some(({ campo }) => rascunho[c.chave]?.[campo] !== inicial[c.chave]?.[campo]))
    const travado = !dados.podeEditar || !dados.estrutura.prazos
    const gravar = async () => {
        setGravando(true); setErro(null)
        const e = await aoGravar(mudados.map((c) => ({ categoria: c.chave, ...rascunho[c.chave] })))
        setGravando(false); setErro(e)
    }
    const colunas: ColumnsType<DadosDoPcp['categorias'][number]> = [
        {
            title: 'Categoria (coluna do calendário)', key: 'cat',
            render: (_: unknown, c) => <span>{c.rotulo} {c.usada && <Tag color="blue">usada pela empresa</Tag>}</span>,
        },
        ...CAMPOS.map(({ campo, titulo }) => ({
            title: titulo, key: campo, width: 200,
            render: (_: unknown, c: DadosDoPcp['categorias'][number]) => (
                <InputNumber
                    data-campo={`${c.chave}.${campo}`}
                    min={0} max={LIMITE_DE_DIAS} precision={0} disabled={travado || (campo === 'diasCotacao' && !dados.estrutura.cotacao)}
                    placeholder={FRASE_SEM_PRAZO}
                    value={rascunho[c.chave]?.[campo] ?? null}
                    onChange={(v) => setRascunho((r) => ({ ...r, [c.chave]: { ...r[c.chave], [campo]: v === null || v === undefined ? null : Number(v) } }))}
                    style={{ width: '100%' }}
                />
            ),
        })),
    ]
    return (
        <>
            <Alert
                type="info" showIcon style={{ marginBottom: 12 }}
                message="Quantos dias ANTES DO FIM DA PRODUÇÃO cada categoria tem de estar preparada, recebida e comprada — e quantos dias a cotação leva antes do limite de compra. A finalização da produção é a finalização da obra (a data do orçamento) menos os dias úteis de instalação do orçamento (sem eles, o padrão de 5 dias úteis); sábado e domingo não contam."
                description="Exemplo do vidro: preparo (encaixilhar) 5 dias antes, recebimento 10 dias antes, compra 25 dias antes, e 5 dias de cotação (começa 30 dias antes do fim da produção). Perfil de PVC: recebimento 30, compra 50. Vazio é prazo não configurado — não é zero."
            />
            {!dados.podeEditar && <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="Você pode ver os prazos, mas não editá-los (permissão do módulo Pedidos)." />}
            {erro && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={erro} data-erro-dos-prazos="" />}
            <Table rowKey="chave" dataSource={dados.categorias} columns={colunas} pagination={false} bordered size="small" scroll={{ x: 'max-content' }} />
            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
                <Tooltip title={travado ? (dados.estrutura.prazos ? 'Sem permissão de edição' : 'A estrutura ainda não foi aplicada') : undefined}>
                    <Button type="primary" disabled={travado || mudados.length === 0} loading={gravando} onClick={gravar} data-gravar-prazos="">
                        Salvar prazos
                    </Button>
                </Tooltip>
            </div>
        </>
    )
}

/**
 * As cores do dono do produto (24/12 e 26/12/2026): verde na empresa, azul comprado, amarelo época de comprar, vermelho prazo vencido, e o
 * transparente com a borda fina para o que ainda aguarda o prazo — pela MESMA função dos Pedidos (`estiloDoEstado`).
 */
export const COR_NO_PCP = COR_DO_ESTADO_NO_PCP
export const ROTULO_NO_PCP: Record<EstadoNoPcp, string> = {
    RECEBIDO: 'Na empresa', COMPRADO: 'Comprado', EPOCA_DE_COMPRAR: 'Época de comprar', VENCIDO: 'Prazo vencido', AGUARDANDO: 'Aguardando prazo',
}

/** O rótulo curto da categoria para caber na folha: até 6 letras fica; senão as 4 primeiras da primeira palavra e um ponto ("Persianas" → "Pers."). */
export function abreviarCategoria(rotulo: string): string {
    const r = rotulo.trim()
    if (r.length <= 6) return r
    return `${r.split(/\s+/)[0].slice(0, 4)}.`
}

/** O texto da célula: o que diz a data que importa naquele estado (compacto, para caber na folha). */
function textoDaCelula(c: PedidoDeCompra, e: EstadoNoPcp, hoje: string): string {
    const dd = (d: string | null) => (d ? dataBR(d).slice(0, 5) : '')
    if (e === 'RECEBIDO') return `✓ ${dd(c.recebidoEm)}`
    // "comprado · rec. dd/mm" não cabe no botão de 54 px ("comprado" sozinho quebra no meio): o azul já diz comprado; o texto, até quando receber
    if (e === 'COMPRADO') return `rec. até ${dd(limiteNoModo(c, 'RECEBIMENTO')) || '—'}`
    const compra = limiteNoModo(c, 'COMPRA')
    // vencido: a compra (se ainda não comprou e o limite passou) ou, senão, o recebimento
    if (e === 'VENCIDO') return c.status === 'ABERTO' && compra !== null && compra < hoje ? `comprar até ${dd(compra)}` : `receber até ${dd(limiteNoModo(c, 'RECEBIMENTO'))}`
    return compra ? `comprar até ${dd(compra)}` : 'sem prazo'
}

/**
 * A REGRA DE IMPRESSÃO (25/12/2026: "elas têm que caber numa folha A4 em paisagem"): só a folha do PCP aparece; sem menu e sem scroll; fonte e
 * colunas compactas; a categoria abreviada; as cores impressas como estão. Exportada para o teste conferir que existe.
 */
/**
 * 26/12/2026: "Imprimir" virou "Gerar PDF" — a impressão do navegador da própria tela ("Salvar como PDF"), com a MESMA configuração do display
 * (colunas, rótulos, ordem, centralização e as cores dos estados). Correção do dono do produto no mesmo dia: "No PDF, o fundo tem que ser BRANCO,
 * como se fosse uma folha A4, porque vai ser impresso numa folha A4" — a folha é branca, o texto escuro, as bordas cinza e a zebra um cinza bem
 * claro; só os chips de estado guardam a cor (`print-color-adjust: exact`). A tela continua escura.
 */
export const ROTULO_GERAR_PDF_DO_QUADRO = 'Gerar PDF'
/** A largura da última coluna, a da caixa de finalizar produção (27/12/2026: "essa última coluna é bem pequena"). Fora do A4: não sai no PDF. */
export const LARGURA_DA_CAIXA_DE_FINALIZAR = 30
export const REGRA_DE_IMPRESSAO = `
@media print {
  @page { size: A4 landscape; margin: 8mm; }
  body * { visibility: hidden !important; }
  .pcp-folha, .pcp-folha * { visibility: visible !important; }
  /* a folha parte do canto da página: nenhum ancestral posicionado a desloca (medido: 1.059 px de tabela em 1.062 px úteis, uma página) */
  body *:has(.pcp-folha) { position: static !important; transform: none !important; overflow: visible !important; }
  /* a FOLHA BRANCA (dono do produto, 26/12/2026): fundo branco, texto escuro, bordas cinza discretas */
  html, body { background: #fff !important; }
  .pcp-folha { position: absolute; left: 0; top: 0; width: 100%; }
  .ant-tabs-nav { display: none !important; }
  .pcp-folha .pcp-nao-imprime { display: none !important; }
  .pcp-folha .ant-table-content, .pcp-folha .ant-table-body, .pcp-folha .pcp-rolagem { overflow: visible !important; max-height: none !important; }
  .pcp-folha table { width: 100% !important; min-width: 0 !important; table-layout: fixed !important; font-size: 8px !important; }
  .pcp-folha th, .pcp-folha td { padding: 1px 2px !important; position: static !important; }
  .pcp-folha .ant-table-measure-row { display: none !important; }
  .pcp-folha [data-marca-manual], .pcp-folha [data-instalacao-padrao] { position: static !important; display: block; }
  .pcp-folha .pcp-rotulo-cheio { display: none !important; }
  .pcp-folha .pcp-rotulo-curto { display: inline !important; }
  .pcp-folha, .pcp-folha .pcp-rolagem, .pcp-folha table, .pcp-folha th, .pcp-folha td,
  .pcp-folha .ant-table, .pcp-folha .ant-table-thead > tr > th, .pcp-folha .ant-table-tbody > tr > td { background: #fff !important; color: #111827 !important; border-color: #d1d5db !important; }
  .pcp-folha .ant-table-thead > tr > th { background: #f3f4f6 !important; }
  .pcp-folha .ant-table-tbody > tr.pcp-linha-ofuscada > td { background: #f6f7f9 !important; }
  .pcp-folha [data-legenda], .pcp-folha [data-legenda-do-pcp], .pcp-folha [data-entrega-da-venda], .pcp-folha [data-venda-no-pcp], .pcp-folha [data-venda-no-pcp] *,
  .pcp-folha [data-entrega-da-venda] strong, .pcp-folha [data-entrega-da-venda] span:not([data-situacao-do-pedido]) { color: #111827 !important; }
  /* os chips de estado saem com a cor da tela (verde, azul, amarelo, vermelho); o "aguardando", com a borda */
  .pcp-folha [data-estado], .pcp-folha [data-estado] * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  .pcp-folha [data-estado="AGUARDANDO"] { color: #374151 !important; border-color: #374151 !important; }
  /* a altura é livre: várias páginas, com o cabeçalho das colunas repetido em cada uma, e nenhuma linha partida ao meio */
  .pcp-folha thead { display: table-header-group !important; }
  /* a coluna de finalizar não sai no papel (o botão "Gerar PDF" a tira antes de imprimir; aqui, o Ctrl+P) */
  .pcp-folha .pcp-coluna-finalizar { display: none !important; }
  .pcp-folha table:has(th.pcp-coluna-finalizar) colgroup col:last-child { width: 0 !important; }
  .pcp-folha tr { break-inside: avoid; }
  .pcp-folha [data-tarefa], .pcp-folha [data-marco], .pcp-folha [data-entrega-da-venda], .pcp-folha [data-mais] { font-size: 8px !important; }
  .pcp-folha [data-venda-no-pcp], .pcp-folha [data-venda-no-pcp] *, .pcp-folha [data-fim-da-producao], .pcp-folha [data-fim-da-producao] *,
  .pcp-folha [data-celula-do-pcp], .pcp-folha [data-celula-do-pcp] * { font-size: 8px !important; line-height: 10px !important; }
}
.pcp-folha .pcp-rotulo-curto { display: none; }
.pcp-folha .ant-table { font-size: 11px; }
/* os cabeçalhos (26/12/2026): nenhuma palavra quebra no meio — só entre palavras (cada palavra é um bloco sem quebra, \`PalavrasInteiras\`) */
.pcp-folha .ant-table-thead > tr > th { font-size: 10px; line-height: 12px; text-align: center !important; text-transform: none !important;
  letter-spacing: 0 !important; word-break: normal !important; overflow-wrap: normal !important; hyphens: none !important; }
@media print { .pcp-folha .ant-table-thead > tr > th, .pcp-folha .ant-table-thead > tr > th * { font-size: 8.5px !important; } }
/* na TELA, a coluna estreita (janela pequena) usa o rótulo curto: a palavra inteira mais longa ("Acessórios") pede 66 px a 10 px */
@media screen {
  /* o contêiner é um bloco dentro do th (a contenção de tamanho não vale em célula de tabela) */
  .pcp-folha .pcp-cabecalho { container-type: inline-size; }
  @container (max-width: 66px) { .pcp-folha .pcp-rotulo-cheio { display: none; } .pcp-folha .pcp-rotulo-curto { display: inline; } }
}
.pcp-folha .ant-table-tbody > tr > td { height: 48px; }
/* a CAIXA de finalizar (27/12/2026: "um quadradinho aberto"): quadrada, 16 px, borda clara bem visível no tema escuro (2 px: o Chrome arredonda 1,5 px para 1 px na tela); marcada, verde com o ✓ branco;
   local à coluna — o checkbox do resto do sistema não muda */
.pcp-folha .pcp-coluna-finalizar .ant-checkbox-inner { width: 16px !important; height: 16px !important; border-radius: 3px !important;
  border: 2px solid #cbd5e1 !important; background: transparent !important; }
.pcp-folha .pcp-coluna-finalizar .ant-checkbox-wrapper:hover .ant-checkbox-inner, .pcp-folha .pcp-coluna-finalizar .ant-checkbox:hover .ant-checkbox-inner { border-color: #22c55e !important; background: rgba(34, 197, 94, 0.15) !important; }
.pcp-folha .pcp-coluna-finalizar .ant-checkbox-checked .ant-checkbox-inner { background: #16a34a !important; border-color: #16a34a !important; }
.pcp-folha .pcp-coluna-finalizar .ant-checkbox-checked .ant-checkbox-inner::after { border-color: #fff !important; }
@media screen {
  /* a ZEBRA (26/12/2026: "uma linha permanece na mesma tonalidade e a outra fica um pouquinho mais ofuscada [...] para correr horizontalmente"):
     na tela, a cor do tema; no PDF (a folha branca), o cinza bem claro da regra de impressão */
  .pcp-folha .ant-table-tbody > tr.pcp-linha-ofuscada > td { background: var(--bg-page) !important; }
}
@media print {
  .pcp-folha .ant-table-tbody > tr > td { height: 34px !important; }
}
`

/** Ler os materiais de uma obra numa categoria (a rota dos materiais; no exemplo, a lista local). */
export type LerMateriais = (vendaId: string, categoria: string) => Promise<MateriaisDaObra | string>
/** Gravar o fim da produção manual de uma obra (nulo = voltar à calculada): devolve nulo quando gravou, ou a recusa nomeada. */
export type AoGravarFim = (vendaId: string, data: string | null) => Promise<string | null>

/**
 * As colunas fora das categorias (dono do produto, 26/12/2026: "Vamos trazer o nome, coluna nome, para a borda esquerda. Aí começa com os
 * perfis. Aí aparece finalização da produção e finalização da obra"): CLIENTE na borda esquerda; as duas datas na direita, nessa ordem.
 */
export const COLUNA_DA_ESQUERDA = 'Cliente'
// 26/12/2026 (dono do produto): "Vamos remover a coluna finalização de obra" — a última coluna é a Finalização da produção; a data da obra
// continua no pop-up da célula e na agenda do PCP
export const COLUNAS_DA_BORDA_DIREITA = ['Finalização da produção'] as const
/** Os rótulos curtos das duas datas (na folha impressa e na coluna estreita), inteiros: nada de palavra partida. */
export const ROTULOS_CURTOS_DA_DIREITA = ['Fim prod.'] as const

/**
 * AS LARGURAS (dono do produto, 26/12/2026: "todas as colunas de categoria com a mesma largura [...] todos os botões de estado com o mesmo
 * tamanho [...] a fonte um pouco menor [...] ao imprimir, a tabela inteira cabe numa folha A4 paisagem"). A largura útil do A4 paisagem é
 * 297 mm − 2 × 8 mm de margem = 281 mm ≈ 1.062 px (96 px por polegada). As três colunas da direita têm largura fixa; o resto se divide IGUAL
 * entre as categorias, quantas houver no catálogo (as que entrarem depois também cabem: a coluna estreita, não a folha).
 */
export const LARGURA_UTIL_DO_A4_PAISAGEM = 1062
export const LARGURA_DA_DIREITA = { fim: 64, cliente: 150 } as const
// o Cliente fica à esquerda; o nome do objeto segue o de antes (as três larguras fixas fora das categorias)
const SOMA_DA_DIREITA = LARGURA_DA_DIREITA.fim + LARGURA_DA_DIREITA.cliente
/** A largura de cada coluna de categoria: a sobra da folha dividida igual, arredondada para baixo (a soma nunca passa da folha). */
export function larguraDaCategoria(quantas: number): number {
    return Math.floor((LARGURA_UTIL_DO_A4_PAISAGEM - SOMA_DA_DIREITA) / Math.max(1, quantas))
}
/**
 * A ALTURA DA LINHA (26/12/2026: "que exista um espaçamento de linha confortável entre cada cliente. Eu não gosto das coisas agrupadas"): a
 * mesma para todas as linhas, com folga acima e abaixo do botão de estado. As datas das duas finalizações usam a mesma fonte e o mesmo peso.
 */
export const ALTURA_DA_LINHA_DO_QUADRO = 48
export const FONTE_DAS_DATAS: React.CSSProperties = { fontSize: 12, fontWeight: 700 }
/**
 * O rótulo da categoria NA TELA: a palavra de mais de 10 letras não cabe inteira na coluna de categoria (medido: "Acabamentos" pede 80 px numa
 * coluna de 69 px úteis) e vira as 6 primeiras e um ponto ("Acabam."); as outras ficam inteiras. O nome completo fica no `title`.
 */
export function rotuloDaTela(rotulo: string): string {
    return rotulo.trim().split(/\s+/).map((p) => (p.length > 10 ? `${p.slice(0, 6)}.` : p)).join(' ')
}
/** O texto de um cabeçalho com cada palavra inteira (sem quebra dentro dela): a linha só quebra entre palavras. */
export function PalavrasInteiras({ texto }: { texto: string }) {
    const palavras = texto.split(/\s+/).filter(Boolean)
    return <>{palavras.map((p, i) => <React.Fragment key={i}>{i > 0 && ' '}<span data-palavra-do-cabecalho="" style={{ whiteSpace: 'nowrap' }}>{p}</span></React.Fragment>)}</>
}
const CABECALHO_CENTRADO = () => ({ style: { padding: 3, textAlign: 'center' as const } })
/** O espaço interno da célula de categoria e a altura do botão de estado (duas linhas de 11 px). */
export const RESPIRO_DA_CELULA = 3
export const ALTURA_DO_ESTADO = 26
/** O botão de estado: o mesmo tamanho em toda célula (a largura da coluna menos o respiro), o texto centrado, em até duas linhas, com reticências. */
export function tamanhoDoEstado(quantas: number): React.CSSProperties {
    return {
        boxSizing: 'border-box', width: larguraDaCategoria(quantas) - 2 * RESPIRO_DA_CELULA, height: ALTURA_DO_ESTADO, margin: '0 auto',
        display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', textOverflow: 'ellipsis',
        textAlign: 'center', fontSize: 10, lineHeight: '11px', padding: '1px 2px', borderRadius: 3, wordBreak: 'break-word',
    }
}
/** O texto dentro do botão: em até duas linhas, com reticências quando não cabe. */
const TEXTO_DO_ESTADO: React.CSSProperties = { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden', textOverflow: 'ellipsis' }

/** O pop-up do fim da produção: a data manual (substitui a calculada) e a volta à calculada. */
function EditarFim({ venda, aoGravarFim, aoFechar }: { venda: PedidoDaVenda; aoGravarFim: AoGravarFim; aoFechar: () => void }) {
    const [data, setData] = useState(venda.fimProducao)
    const [erro, setErro] = useState<string | null>(null)
    const [gravando, setGravando] = useState(false)
    const gravar = async (d: string | null) => {
        setGravando(true); setErro(null)
        const e = await aoGravarFim(venda.vendaId, d)
        setGravando(false)
        if (e) setErro(e); else aoFechar()
    }
    return (
        <div data-editar-fim-da-obra={venda.vendaId} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span>Calculado: <strong>{dataBR(venda.fimProducaoCalculado)}</strong> (finalização da obra {dataBR(venda.entrega)} − {venda.diasDeInstalacao} dias úteis de instalação{venda.instalacaoPadrao ? ', o padrão: o orçamento não os informa' : ''})</span>
            <span>Agora vale: <strong>{dataBR(venda.fimProducao)}</strong> {venda.fimProducaoManual ? '(manual)' : '(calculado)'}. As compras desta obra contam do fim da produção.</span>
            <Input type="date" value={data} onChange={(e) => setData(e.target.value)} data-campo-fim="" style={{ width: 180 }} />
            {erro && <Alert type="error" showIcon message={erro} data-erro-do-fim="" />}
            <div style={{ display: 'flex', gap: 8 }}>
                <Button type="primary" loading={gravando} disabled={!data} onClick={() => gravar(data)} data-gravar-fim="">Gravar data manual</Button>
                {venda.fimProducaoManual && (
                    <Button loading={gravando} onClick={() => gravar(null)} data-voltar-calculada="">Voltar à calculada ({dataBR(venda.fimProducaoCalculado)})</Button>
                )}
            </div>
        </div>
    )
}

/** Gravar o item adicional de um pedido (a descrição e as datas): devolve nulo quando gravou, ou a recusa nomeada. */
/** Finalizar (true) ou reabrir (false) a produção de uma obra; devolve a recusa, ou nulo. */
export type AoFinalizar = (vendaId: string, finalizada: boolean, data?: string | null) => Promise<string | null>

/**
 * "EMITIR NF-e" NO PEDIDO (dono do produto, 29/12/2026: "a gente vai no pedido e clica em emitir nota fiscal; ele leva tudo para o display da
 * nota, onde é verificado, alterado, corrigido e efetivado"). Abre a confecção da nota daquela venda (Fiscal › Notas fiscais), a mesma do botão de
 * Vendas; quem não edita o Fiscal vê o botão desabilitado, com a explicação. Ausente (o modo exemplo), não há botão.
 */
export type EmissaoNoPedido = { podeEmitir: boolean; aoEmitir: (vendaId: string) => void }
export function BotaoDaNfe({ vendaId, emissao, onde, compacto }: { vendaId: string; emissao: EmissaoNoPedido; onde: 'pedido' | 'popup'; compacto?: boolean }) {
    const marca = { [`data-emitir-nfe-${onde}`]: vendaId } as Record<string, string>
    return (
        <Tooltip title={emissao.podeEmitir ? 'Abre a confecção da NF-e desta venda: itens, quantidades e valores, para conferir e emitir' : EXPLICACAO_SEM_FISCAL}>
            <span className="pcp-nao-imprime" data-explicacao={emissao.podeEmitir ? undefined : EXPLICACAO_SEM_FISCAL}>
                <Button {...marca} size="small" type={compacto ? 'link' : 'default'} disabled={!emissao.podeEmitir} onClick={() => emissao.aoEmitir(vendaId)}
                    style={compacto ? { padding: '0 3px', height: 'auto', fontSize: 11 } : undefined}>{compacto ? 'NF-e' : 'Emitir NF-e'}</Button>
            </span>
        </Tooltip>
    )
}
export type AoGravarAdicional = (vendaId: string, item: { descricao: string; limiteCompra: string; limiteRecebimento: string | null }) => Promise<string | null>

/**
 * O ITEM ADICIONAL (dono do produto, 26/12/2026: "é interessante para que eu consiga escrever alguma coisa importante que eu sei que aquele
 * pedido tem. E aí a gente consegue mensurar com a data"): o que comprar, a data limite de compra e a de recebimento (vazia = a de compra).
 */
function EditarAdicional({ vendaId, atual, aoGravar, aoFechar }: { vendaId: string; atual: { descricao: string; limiteCompra: string; limiteRecebimento: string | null } | null; aoGravar: AoGravarAdicional; aoFechar?: () => void }) {
    const [descricao, setDescricao] = useState(atual?.descricao ?? '')
    const [compra, setCompra] = useState(atual?.limiteCompra ?? '')
    const [recebimento, setRecebimento] = useState(atual?.limiteRecebimento ?? '')
    const [erro, setErro] = useState<string | null>(null)
    const [gravando, setGravando] = useState(false)
    const gravar = async () => {
        setGravando(true); setErro(null)
        const e = await aoGravar(vendaId, { descricao, limiteCompra: compra, limiteRecebimento: recebimento || null })
        setGravando(false)
        if (e) setErro(e); else aoFechar?.()
    }
    return (
        <div data-editar-adicional={vendaId} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ color: 'var(--color-text-secondary)' }}>O que comprar para este pedido, e até quando. Depois, ele segue como as outras categorias: comprado e recebido.</span>
            <Input.TextArea value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={TAMANHO_MAXIMO_DO_ADICIONAL} rows={2} data-campo-adicional="" placeholder="Ex.: fechadura eletrônica da porta da sala" />
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <label>Comprar até <Input type="date" value={compra} onChange={(e) => setCompra(e.target.value)} data-limite-compra="" style={{ width: 170 }} /></label>
                <label>Receber até (opcional) <Input type="date" value={recebimento} onChange={(e) => setRecebimento(e.target.value)} data-limite-recebimento="" style={{ width: 170 }} /></label>
            </div>
            {erro && <Alert type="error" showIcon message={erro} data-erro-do-adicional="" />}
            <div><Button type="primary" loading={gravando} onClick={gravar} data-gravar-adicional="">{atual ? 'Corrigir o item' : 'Gravar o item'}</Button></div>
        </div>
    )
}

/**
 * A CAIXA DE FINALIZAR PRODUÇÃO (dono do produto, 27/12/2026: "nós vamos adicionar mais uma coluna e essa última coluna é bem pequena [...] um
 * quadradinho aberto, e se a gente apertar no quadradinho, ele dá o check [...] abre um pop-up perguntando se finaliza [...] a produção da obra,
 * e aí vai para finalizados"). Marcar abre a confirmação, que diz o que ainda não está na empresa ("Faltam: Vidro, Ferragens.") e deixa
 * finalizar: confirmar grava (a caixa fica marcada e o pedido vai para Finalizados); cancelar, ou a recusa da rota, desmarca.
 */
type BaixaPrevista = { estrutura: boolean; aviso?: string; frase: string | null; itens: Array<{ itemId: string; codigo: string; quantidade: number; descricao: string | null; unidade: string | null }>; itensSemCalculo: string[] }
const hojeSP = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

/**
 * A DATA e a BAIXA DO ESTOQUE na confirmação (dono do produto, 28/12/2026): "O pop-up de finalizar ganha um campo de DATA (padrão hoje, editável
 * para o passado)" e "a confirmação lista 'N materiais sem cadastro: códigos…' e deixa finalizar". `real` falso (o modo exemplo): nada é lido.
 */
function CaixaDeFinalizar({ venda, faltam, aoFinalizar, real = true }: { venda: PedidoDaVenda; faltam: string[]; aoFinalizar: AoFinalizar; real?: boolean }) {
    const [marcada, setMarcada] = useState(false)
    const [confirmando, setConfirmando] = useState(false)
    const [gravando, setGravando] = useState(false)
    const [erro, setErro] = useState<string | null>(null)
    const [data, setData] = useState(hojeSP())
    const [baixa, setBaixa] = useState<BaixaPrevista | null>(null)
    const cancelar = () => { setConfirmando(false); setMarcada(false); setErro(null) }
    const abrir = () => {
        setMarcada(true); setConfirmando(true); setData(hojeSP()); setBaixa(null)
        if (!real || typeof fetch !== 'function') return
        fetch(`/api/producao/pcp/baixa-previa?vendaId=${venda.vendaId}`).then((r) => (r.ok ? r.json() : null)).then((j: BaixaPrevista | null) => setBaixa(j && Array.isArray(j.itens) && Array.isArray(j.itensSemCalculo) ? j : null)).catch(() => setBaixa(null))
    }
    const confirmar = async () => {
        if (data > hojeSP()) { setErro('A data da finalização não pode estar no futuro.'); return }
        setGravando(true)
        const r = await aoFinalizar(venda.vendaId, true, data)
        setGravando(false)
        if (r) { setErro(r); return }
        setErro(null)
        setConfirmando(false)
    }
    return (
        <>
            <Checkbox checked={marcada} aria-label={`${ROTULO_FINALIZAR}: ${venda.cliente ?? 'cliente não informado'}`} data-caixa-finalizar={venda.vendaId}
                onChange={(e) => { if (e.target.checked && !marcada) abrir() }} />
            <Modal open={confirmando} onCancel={cancelar} onOk={confirmar} okText="Finalizar" cancelText="Cancelar" confirmLoading={gravando} width={460} destroyOnClose
                okButtonProps={{ 'data-confirma-finalizar': venda.vendaId } as Record<string, string>} cancelButtonProps={{ 'data-cancela-finalizar': venda.vendaId } as Record<string, string>}
                title={perguntaDeFinalizar(venda.cliente)}>
                <div data-confirmar-finalizar={venda.vendaId}>
                    <span data-faltam="">{fraseDasQueFaltam(faltam)}</span>
                    <label style={{ display: 'block', marginTop: 10 }}>Data da finalização (a baixa do estoque){' '}
                        <Input type="date" value={data} max={hojeSP()} onChange={(e) => setData(e.target.value)} data-data-da-finalizacao="" style={{ width: 170 }} />
                    </label>
                    {baixa && !baixa.estrutura && baixa.aviso ? <span data-aviso-do-estoque="" style={{ display: 'block', marginTop: 6, color: '#faad14' }}>{baixa.aviso}</span> : null}
                    {baixa && baixa.estrutura ? (
                        <span data-baixa-prevista="" style={{ display: 'block', marginTop: 6 }}>
                            {baixa.itens.length ? `Baixa do estoque: ${baixa.itens.length} item(ns).` : 'Nenhum item do estoque ligado aos materiais desta obra.'}
                            {baixa.frase ? <span data-materiais-sem-cadastro="" style={{ display: 'block', marginTop: 4, color: '#faad14' }}>{baixa.frase}</span> : null}
                            {baixa.itensSemCalculo.length ? <span style={{ display: 'block', marginTop: 4 }}>Sem cálculo de materiais (não baixam): {baixa.itensSemCalculo.join(', ')}.</span> : null}
                        </span>
                    ) : null}
                    {erro && <span data-erro-de-finalizar="" style={{ display: 'block', marginTop: 6, color: '#f87171' }}>{erro}</span>}
                </div>
            </Modal>
        </>
    )
}

/** A ABA FINALIZADOS (27/12/2026): os pedidos com a produção finalizada, prontos — quando, quem, o cliente e o fim previsto — e o "Reabrir". */
function Finalizados({ dados, aoFinalizar, emissao }: { dados: DadosDoPcp; aoFinalizar: AoFinalizar; emissao?: EmissaoNoPedido }) {
    const [erro, setErro] = useState<string | null>(null)
    const finalizadas = dados.finalizadas ?? []
    const podeReabrir = dados.podeEditar && dados.estrutura.finalizacao !== false
    const quando = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) }
    return (
        <div data-finalizados="">
            {erro && <Alert type="error" showIcon message={erro} style={{ marginBottom: 8 }} data-erro-de-reabrir="" />}
            <Table<ObraFinalizada> rowKey="vendaId" dataSource={finalizadas} pagination={false} size="small" className="no-mobile-stack"
                locale={{ emptyText: 'Nenhum pedido com a produção finalizada.' }}
                onRow={(o) => ({ 'data-finalizado': o.vendaId } as React.HTMLAttributes<HTMLElement>)}
                columns={[
                    { title: 'Cliente', key: 'cliente', render: (_: unknown, o) => <span><strong>{o.cliente ?? 'cliente não informado'}</strong>{o.codigoDaVenda ? ` · ${o.codigoDaVenda}` : ''}</span> },
                    { title: 'Fim da produção previsto', key: 'fim', align: 'center', render: (_: unknown, o) => <span data-fim-previsto="">{dataBR(o.fimProducao)}{o.fimProducaoManual ? ' (manual)' : ''}</span> },
                    { title: 'Finalizada em', key: 'em', align: 'center', render: (_: unknown, o) => <span data-finalizada-em="">{quando(o.finalizada.em)}</span> },
                    { title: 'Por', key: 'por', render: (_: unknown, o) => <span data-finalizada-por="">{o.finalizada.por ?? 'não informado'}</span> },
                    ...(emissao ? [{ title: '', key: 'nfe', width: 120, align: 'center' as const, render: (_: unknown, o: ObraFinalizada) => <BotaoDaNfe vendaId={o.vendaId} emissao={emissao} onde="pedido" /> }] : []),
                    {
                        title: '', key: 'reabrir', width: 100, align: 'center',
                        render: (_: unknown, o) => podeReabrir ? (
                            <Button size="small" data-reabrir-producao={o.vendaId} onClick={async () => setErro(await aoFinalizar(o.vendaId, false))}>Reabrir</Button>
                        ) : null,
                    },
                ]} />
        </div>
    )
}

function QuadroDoPcp({ dados, lerMateriais, aoAgir, aoGravarFim, aoGravarAdicional, aoFinalizar, pdfReal, emissao }: { dados: DadosDoPcp; lerMateriais: LerMateriais; aoAgir: AoAgir; aoGravarFim: AoGravarFim; aoGravarAdicional: AoGravarAdicional; aoFinalizar: AoFinalizar; pdfReal: boolean; emissao?: EmissaoNoPedido }) {
    // 26/12/2026: clicar na célula de estado abre o pop-up: as ações (Comprado/Recebido) e as FAMÍLIAS da categoria naquela obra → o relatório
    const [aberta, setAberta] = useState<{ vendaId: string; categoria: string } | null>(null)
    const [fimDe, setFimDe] = useState<string | null>(null)
    const [adicionarEm, setAdicionarEm] = useState<string | null>(null)
    // o PDF (a impressão da tela): enquanto imprime, a tabela não vira os cartões do celular — a folha de impressão é mais estreita que o desktop
    // (medido no Chrome: a largura da mídia de impressão do A4 paisagem cai abaixo dos 1.024 px do empilhamento móvel de globals.scss)
    const [imprimindo, setImprimindo] = useState(false)
    const gerarPdf = () => {
        flushSync(() => setImprimindo(true))
        try { window.print() } finally { setImprimindo(false) }
    }
    const obraDe = useMemo(() => new Map(dados.obras.map((o) => [o.vendaId, o])), [dados.obras])
    const rotuloDe = useMemo(() => new Map(dados.categorias.map((c) => [c.chave, c.rotulo])), [dados.categorias])
    // a ordem das linhas: pelo FIM DA PRODUÇÃO (26/12/2026), o manual se houver; depois a entrega e o cliente
    const vendas = useMemo(() => [...pedidosPorVenda(dados.pedidos)].sort((a, b) => a.fimProducao.localeCompare(b.fimProducao) || a.entrega.localeCompare(b.entrega) || (a.cliente ?? '').localeCompare(b.cliente ?? '', 'pt-BR')), [dados.pedidos])
    // o pop-up relê a venda e a célula a cada leitura: depois de Comprado, o estado novo aparece sem fechar
    const vendaAberta = aberta ? vendas.find((v) => v.vendaId === aberta.vendaId) ?? null : null
    const celulaAberta = aberta && vendaAberta ? vendaAberta.celulas.find((c) => c.categoria === aberta.categoria) ?? null : null
    const vendaDoFim = fimDe ? vendas.find((v) => v.vendaId === fimDe) ?? null : null
    const podeMudarFim = dados.podeEditar && dados.estrutura.fimManual
    const podeFinalizar = dados.podeEditar && !!dados.estrutura.finalizacao
    const resumo = useMemo(() => resumoDasCompras(montarCalendario(dados.obras, dados.colunas, dados.prazos, dados.hoje)), [dados])
    const categorias = useMemo(() => {
        const vistas = [...dados.colunas]
        for (const p of dados.pedidos) if (!vistas.includes(p.categoria)) vistas.push(p.categoria)
        return vistas
    }, [dados.colunas, dados.pedidos])
    // 26/12/2026 (dono do produto): CLIENTE na borda esquerda, fixo; as categorias a partir do Perfil; FINALIZAÇÃO DA PRODUÇÃO e FINALIZAÇÃO DA
    // OBRA na borda direita, fixas. Os cabeçalhos centrados; as duas datas centradas, com a mesma fonte.
    const largura = larguraDaCategoria(categorias.length)
    const celulaDaCategoria = () => ({ style: { padding: RESPIRO_DA_CELULA } })
    const colunas: ColumnsType<PedidoDaVenda> = [
        {
            title: <PalavrasInteiras texto={COLUNA_DA_ESQUERDA} />, key: 'cliente', width: LARGURA_DA_DIREITA.cliente, fixed: 'left', onCell: celulaDaCategoria, onHeaderCell: CABECALHO_CENTRADO,
            render: (_: unknown, v) => (
                <div data-venda-no-pcp={v.vendaId} data-situacao-do-pedido={v.situacao} title={`${v.cliente ?? 'cliente não informado'}${v.codigoDaVenda ? ` · ${v.codigoDaVenda}` : ''}`}
                    style={{ fontSize: 11, lineHeight: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    <strong>{v.cliente ?? 'cliente não informado'}</strong>
                    {v.codigoDaVenda && <span style={{ color: 'var(--color-neutral-500)' }}> · {v.codigoDaVenda}</span>}
                    {/* na 2ª linha, que é curta, o botão da NF-e ao lado: o nome longo do cliente não o esconde */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <div data-progresso="" style={{ fontSize: 10, overflow: 'hidden', textOverflow: 'ellipsis', color: v.situacao === 'COMPLETO' ? COR_NO_PCP.RECEBIDO : 'var(--color-neutral-500)' }}>
                            {v.situacao === 'COMPLETO' ? 'Tudo na empresa' : `${v.recebidas} de ${v.total} na empresa`}
                        </div>
                        {emissao && !imprimindo && <BotaoDaNfe vendaId={v.vendaId} emissao={emissao} onde="pedido" compacto />}
                    </div>
                </div>
            ),
        },
        ...categorias.map((cat) => {
            const rotulo = rotuloDe.get(cat) ?? cat
            return {
                title: <span title={rotulo} className="pcp-cabecalho" style={{ display: 'block' }}><span className="pcp-rotulo-cheio"><PalavrasInteiras texto={rotuloDaTela(rotulo)} /></span><span className="pcp-rotulo-curto"><PalavrasInteiras texto={rotuloCurtoDaPorta(cat) ?? abreviarCategoria(rotulo)} /></span></span>,
                // a mesma largura para todas (`larguraDaCategoria`): com as 13 colunas (o catálogo, com a Porta em três), 60 px cada
                key: `cat-${cat}`, width: largura, align: 'center' as const, onCell: celulaDaCategoria, onHeaderCell: CABECALHO_CENTRADO,
                render: (_: unknown, v: PedidoDaVenda) => {
                    const c = v.celulas.find((x) => x.categoria === cat)
                    if (!c) return null
                    // a porta de família sem coluna: a recusa nomeada, não "—" (não se sabe se a obra tem desta coluna)
                    if (c.recusa) return <span data-celula-do-pcp={c.chave} data-recusa="" title={c.recusa} style={{ ...tamanhoDoEstado(categorias.length), color: 'var(--color-warning)', border: '1px dashed var(--color-warning)' }}><span style={TEXTO_DO_ESTADO}>{c.recusa}</span></span>
                    // a categoria que a obra não usa (lista de materiais conhecida, nenhum material dela): "—", sem cor, fora da conta
                    // o ADICIONAL sem item: "—" e o "+" discreto para escrever o que comprar
                    if (!c.seAplica && cat === CATEGORIA_ADICIONAL) {
                        return (
                            <span data-celula-do-pcp={c.chave} data-nao-se-aplica="" style={{ color: 'var(--color-text-tertiary)' }}>
                                —{dados.podeEditar && dados.estrutura.pedidos && (
                                    <Button className="pcp-nao-imprime" type="link" size="small" title="escrever um item adicional para este pedido" aria-label="escrever um item adicional"
                                        data-adicionar-adicional={v.vendaId} onClick={() => setAdicionarEm(v.vendaId)} style={{ padding: '0 3px', height: 'auto', fontSize: 12 }}>+</Button>
                                )}
                            </span>
                        )
                    }
                    if (!c.seAplica) return <span data-celula-do-pcp={c.chave} data-nao-se-aplica="" title="O pedido não tem esta categoria" style={{ color: 'var(--color-text-tertiary)' }}>—</span>
                    const e = estadoNoPcp(c, dados.hoje)
                    return (
                        <div data-celula-do-pcp={c.chave} data-estado={e} data-cor={COR_NO_PCP[e]} title={c.descricao ? `${c.descricao} — ${ROTULO_NO_PCP[e]}` : `${ROTULO_NO_PCP[e]} — clique para as ações e as famílias de ${rotulo}`}
                            role="button" tabIndex={0} onClick={() => setAberta({ vendaId: v.vendaId, categoria: cat })}
                            onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') setAberta({ vendaId: v.vendaId, categoria: cat }) }}
                            style={{ ...estiloDoEstado(e), ...tamanhoDoEstado(categorias.length), cursor: 'pointer' }}>
                            <span style={TEXTO_DO_ESTADO}>{textoDaCelula(c, e, dados.hoje)}</span>
                        </div>
                    )
                },
            }
        }),
        {
            title: <span title={COLUNAS_DA_BORDA_DIREITA[0]} className="pcp-cabecalho" style={{ display: 'block' }}><span className="pcp-rotulo-cheio"><PalavrasInteiras texto={COLUNAS_DA_BORDA_DIREITA[0]} /></span><span className="pcp-rotulo-curto"><PalavrasInteiras texto={ROTULOS_CURTOS_DA_DIREITA[0]} /></span></span>, key: 'fim', width: LARGURA_DA_DIREITA.fim, fixed: 'right', align: 'center',
            onCell: () => ({ style: { padding: RESPIRO_DA_CELULA, position: 'relative' as const } }), onHeaderCell: CABECALHO_CENTRADO,
            // a data no centro, só dia/mês; o ✎ e o "manual" ficam por cima, nos cantos, e não a tiram do centro
            render: (_: unknown, v) => (
                <div data-fim-da-producao={v.fimProducao} data-fim-manual={v.fimProducaoManual ? 'sim' : 'nao'} style={{ textAlign: 'center', whiteSpace: 'nowrap' }}
                    title={v.fimProducaoManual ? `Manual (o calculado é ${dataBR(v.fimProducaoCalculado)})` : `Calculada: a finalização da obra menos ${v.diasDeInstalacao} dias úteis de instalação${v.instalacaoPadrao ? ' (o padrão: o orçamento não os informa)' : ''}`}>
                    <span data-data-do-fim="" style={FONTE_DAS_DATAS}>{dataBR(v.fimProducao).slice(0, 5)}</span>
                    {podeMudarFim && (
                        <Button className="pcp-nao-imprime" type="link" size="small" style={{ position: 'absolute', top: 1, right: 1, padding: '0 2px', height: 'auto', fontSize: 11, lineHeight: '12px' }}
                            title="alterar o fim da produção" aria-label="alterar o fim da produção" data-editar-fim={v.vendaId} onClick={() => setFimDe(v.vendaId)}>✎</Button>
                    )}
                    {v.fimProducaoManual && <span data-marca-manual="" style={{ position: 'absolute', bottom: 2, left: 0, right: 0, textAlign: 'center', fontSize: 9, lineHeight: '10px', color: 'var(--color-warning)' }}>manual</span>}
                    {!v.fimProducaoManual && v.instalacaoPadrao && <span data-instalacao-padrao="" style={{ position: 'absolute', bottom: 2, left: 0, right: 0, textAlign: 'center', fontSize: 9, lineHeight: '10px', color: 'var(--color-text-tertiary)' }}>padrão {v.diasDeInstalacao} d</span>}
                </div>
            ),
        },
        // a ÚLTIMA COLUNA, bem estreita (27/12/2026): a caixa de FINALIZAR PRODUÇÃO; não sai no PDF (nem na impressão)
        ...(imprimindo ? [] : [{
            title: <Tooltip title={ROTULO_FINALIZAR}><span data-cabecalho-finalizar="" aria-label={ROTULO_FINALIZAR} style={{ fontSize: 11, color: '#16a34a' }}>✓</span></Tooltip>,
            key: 'finalizar', width: LARGURA_DA_CAIXA_DE_FINALIZAR, fixed: 'right' as const, align: 'center' as const, className: 'pcp-coluna-finalizar',
            onCell: () => ({ style: { padding: 0 } }),
            render: (_: unknown, v: PedidoDaVenda) => podeFinalizar ? <CaixaDeFinalizar venda={v} faltam={categoriasQueFaltam(v.celulas, (c) => rotuloDe.get(c) ?? c)} aoFinalizar={aoFinalizar} real={pdfReal} /> : null,
        }]),
    ]
    return (
        <div className="pcp-folha" data-folha-do-pcp="">
            <style>{REGRA_DE_IMPRESSAO}</style>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }} data-legenda-do-pcp="">
                <strong style={{ marginRight: 8 }}>Pedidos — {dataBR(dados.hoje)}</strong>
                {(['RECEBIDO', 'COMPRADO', 'EPOCA_DE_COMPRAR', 'VENCIDO', 'AGUARDANDO'] as const).map((e) => (
                    <span key={e} data-legenda-do-estado={e} data-estado={e} style={{ ...estiloDoEstado(e), borderRadius: 4, padding: '0 8px', fontSize: 12 }}>{ROTULO_NO_PCP[e]}</span>
                ))}
                <span data-resumo-do-pcp="" style={{ fontSize: 12, color: 'var(--color-neutral-500)' }}>
                    · compras vencidas {resumo.compra.VENCIDO}, hoje {resumo.compra.HOJE}, próximos 7 dias {resumo.compra.PROXIMO} · recebimentos vencidos {resumo.recebimento.VENCIDO}
                </span>
                <Button className="pcp-nao-imprime" size="small" style={{ marginLeft: 'auto' }} data-imprimir-pcp="" onClick={gerarPdf}>{ROTULO_GERAR_PDF_DO_QUADRO}</Button>
            </div>
            <Table<PedidoDaVenda>
                rowKey="vendaId"
                className={imprimindo ? 'no-mobile-stack' : undefined}
                dataSource={vendas}
                columns={colunas}
                pagination={false}
                bordered
                size="small"
                tableLayout="fixed"
                scroll={{ x: 'max-content' }}
                rowClassName={(_, i) => (i % 2 === 1 ? 'pcp-linha-ofuscada' : 'pcp-linha-clara')}
                onRow={(v) => ({ 'data-linha-completa': v.situacao === 'COMPLETO' ? 'sim' : 'nao', style: v.situacao === 'COMPLETO' ? { background: 'rgba(22, 163, 74, 0.15)' } : undefined } as React.HTMLAttributes<HTMLElement>)}
                locale={{ emptyText: 'Nenhuma venda efetivada com previsão de entrega ainda.' }}
            />
            <Modal open={!!(aberta && vendaAberta)} onCancel={() => setAberta(null)} footer={null} width={860} destroyOnClose
                title={aberta ? `${rotuloDe.get(aberta.categoria) ?? aberta.categoria} — ${vendaAberta?.cliente ?? 'cliente não informado'}` : ''}>
                {aberta && vendaAberta && (
                    <div data-popup-da-celula={`${aberta.vendaId}/${aberta.categoria}`} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {emissao && <div><BotaoDaNfe vendaId={aberta.vendaId} emissao={emissao} onde="popup" /></div>}
                        {celulaAberta && (
                            <PainelDaCategoria key={`${celulaAberta.chave}/${celulaAberta.status}`} pedido={celulaAberta} rotulo={rotuloDe.get(aberta.categoria) ?? aberta.categoria}
                                podeAgir={dados.podeEditar && dados.estrutura.pedidos} aoAgir={aoAgir} />
                        )}
                        {aberta.categoria === CATEGORIA_ADICIONAL && (
                            // o adicional é o item escrito, que se corrige aqui; não vem de precificação e não tem PDF (a recusa nomeada, abaixo)
                            <>
                                <strong data-item-adicional="">{celulaAberta?.descricao}</strong>
                                {dados.podeEditar && dados.estrutura.pedidos && (
                                    <EditarAdicional key={`${aberta.vendaId}/${celulaAberta?.descricao}`} vendaId={aberta.vendaId} atual={obraDe.get(aberta.vendaId)?.adicional ?? null} aoGravar={aoGravarAdicional} />
                                )}
                            </>
                        )}
                        {/* 26/12/2026: o pop-up ENXUTO — o estado, as datas e as ações; abaixo, os botões "Acessar PDF" (o arquivo dos Relatórios I.A.)
                            e o "Ver consolidado"; a tabela de materiais não abre mais direto */}
                        <PdfsDaCategoria key={`${aberta.vendaId}/${aberta.categoria}`} obra={vendaAberta} categoria={aberta.categoria}
                            rotuloDaCategoria={rotuloDe.get(aberta.categoria) ?? aberta.categoria} lerMateriais={lerMateriais} pdfReal={pdfReal} />
                    </div>
                )}
            </Modal>
            <Modal open={!!adicionarEm} onCancel={() => setAdicionarEm(null)} footer={null} width={560} destroyOnClose
                title={adicionarEm ? `Item adicional — ${vendas.find((x) => x.vendaId === adicionarEm)?.cliente ?? 'cliente não informado'}` : ''}>
                {adicionarEm && <EditarAdicional vendaId={adicionarEm} atual={null} aoGravar={aoGravarAdicional} aoFechar={() => setAdicionarEm(null)} />}
            </Modal>
            <Modal open={!!vendaDoFim} onCancel={() => setFimDe(null)} footer={null} width={520} destroyOnClose
                title={vendaDoFim ? `Fim da produção — ${vendaDoFim.cliente ?? 'cliente não informado'}` : ''}>
                {vendaDoFim && <EditarFim venda={vendaDoFim} aoGravarFim={aoGravarFim} aoFechar={() => setFimDe(null)} />}
            </Modal>
        </div>
    )
}

export function PainelDoPcp({ dados, aoGravarPrazos, lerMateriais, aoAgir, aoGravarFim, aoGravarAdicional, aoFinalizar = async () => 'Finalizar a produção não está disponível aqui.', pdfReal = true, emissao }: {
    dados: DadosDoPcp; aoGravarPrazos: (prazos: PrazoDaCategoria[]) => Promise<string | null>; lerMateriais: LerMateriais; aoAgir: AoAgir; aoGravarFim: AoGravarFim
    aoGravarAdicional: AoGravarAdicional
    /** Finalizar/reabrir a produção (27/12/2026). */
    aoFinalizar?: AoFinalizar
    /** Falso no modo de exemplo: os botões "Acessar PDF" aparecem desligados ("PDF disponível nos dados reais"). */
    pdfReal?: boolean
    /** "Emitir NF-e" no pedido (29/12/2026); ausente no modo exemplo. */
    emissao?: EmissaoNoPedido
}) {
    return (
        <>
            {dados.avisos.map((a) => <Alert key={a} type="warning" showIcon style={{ marginBottom: 12 }} message={a} data-aviso-do-pcp="" />)}
            <Tabs
                defaultActiveKey="pcp"
                items={[
                    { key: 'pcp', label: 'Quadro', children: <QuadroDoPcp dados={dados} lerMateriais={lerMateriais} aoAgir={aoAgir} aoGravarFim={aoGravarFim} aoGravarAdicional={aoGravarAdicional} aoFinalizar={aoFinalizar} pdfReal={pdfReal} emissao={emissao} /> },
                    // 27/12/2026: os pedidos com a produção finalizada, prontos
                    { key: 'finalizados', label: `Finalizados${dados.finalizadas?.length ? ` (${dados.finalizadas.length})` : ''}`, children: <Finalizados dados={dados} aoFinalizar={aoFinalizar} emissao={emissao} /> },
                    { key: 'prazos', label: 'Prazos por categoria', children: <Prazos key={JSON.stringify(dados.prazos)} dados={dados} aoGravar={aoGravarPrazos} /> },
                ]}
            />
        </>
    )
}
