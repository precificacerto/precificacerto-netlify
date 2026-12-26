/**
 * O PCP — Programa de Controle de Produção (dono do produto, 24/12/2026 e 25/12/2026). Duas abas: o PCP e os PRAZOS POR CATEGORIA.
 *
 * O PCP é UMA visão (25/12/2026: "Dentro do PCP, nós temos a seção aba, PCP e calendário. As duas têm que se unificar e elas têm que caber numa
 * folha A4 em paisagem [...] coluna esquerda a data, o cliente. Inclusive tem que ter a data, o dia da semana, o cliente e as colunas"). Uma linha
 * por venda, pela data de entrega: DATA | DIA DA SEMANA | CLIENTE | uma coluna por categoria, com as cores definidas ("verde recebido, azul
 * comprado, cinza não comprado, vermelho prazo vencido"). A célula lê o estado que os Pedidos gravam (`lerQuadroDoPcp`, o mesmo leitor); aqui não
 * há ação. O botão Imprimir usa a regra de impressão (A4 paisagem, sem menu, sem scroll, fonte compacta, categoria abreviada).
 *
 * Os prazos: "em outra aba nós teremos as informações específicas de cada coluna que virá posterior ao nome [...] instruir previsão de data de
 * compra que antecede o limite da previsão de entrega". Sem prazo, a coluna diz "prazo não configurado" — nunca 0 (`ausente-vs-falso.md`).
 */
import React, { useMemo, useState } from 'react'
import { Alert, Button, InputNumber, Modal, Table, Tabs, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
    FRASE_SEM_PRAZO, LIMITE_DE_DIAS, dataBR, montarCalendario, resumoDasCompras,
    type ObraDoPcp, type PrazoDaCategoria,
} from '@/utils/pcp/datas-do-pcp'
import { RelatorioDaCategoria } from './relatorio-da-categoria.component'
import type { MateriaisDaObra } from '@/page-parts/compras/pedidos-de-compra.component'
import { COR_DO_ESTADO_NO_PCP, estadoNoPcp, estiloDoEstado, limiteNoModo, pedidosPorVenda, type EstadoNoPcp, type PedidoDaVenda, type PedidoDeCompra } from '@/utils/pcp/pedidos-de-compra'

export type DadosDoPcp = {
    hoje: string
    estrutura: { previsao: boolean; prazos: boolean; cotacao: boolean; pedidos: boolean }
    podeEditar: boolean
    /** As células (venda × categoria) com o estado gravado pelos Pedidos — o mesmo leitor (`lerQuadroDoPcp`). */
    pedidos: PedidoDeCompra[]
    categorias: Array<{ chave: string; rotulo: string; ordem: number; usada: boolean }>
    colunas: string[]
    prazos: PrazoDaCategoria[]
    obras: ObraDoPcp[]
    avisos: string[]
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
                message="Quantos dias ANTES DO FIM DA PRODUÇÃO cada categoria tem de estar preparada, recebida e comprada — e quantos dias a cotação leva antes do limite de compra. O fim da produção é a entrega menos os dias de instalação do orçamento (sem eles, a própria entrega)."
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
    if (e === 'COMPRADO') return `comprado · rec. ${dd(limiteNoModo(c, 'RECEBIMENTO')) || '—'}`
    const compra = limiteNoModo(c, 'COMPRA')
    // vencido: a compra (se ainda não comprou e o limite passou) ou, senão, o recebimento
    if (e === 'VENCIDO') return c.status === 'ABERTO' && compra !== null && compra < hoje ? `comprar até ${dd(compra)}` : `receber até ${dd(limiteNoModo(c, 'RECEBIMENTO'))}`
    return compra ? `comprar até ${dd(compra)}` : 'sem prazo'
}

/**
 * A REGRA DE IMPRESSÃO (25/12/2026: "elas têm que caber numa folha A4 em paisagem"): só a folha do PCP aparece; sem menu e sem scroll; fonte e
 * colunas compactas; a categoria abreviada; as cores impressas como estão. Exportada para o teste conferir que existe.
 */
export const REGRA_DE_IMPRESSAO = `
@media print {
  @page { size: A4 landscape; margin: 8mm; }
  body * { visibility: hidden !important; }
  .pcp-folha, .pcp-folha * { visibility: visible !important; }
  .pcp-folha { position: absolute; left: 0; top: 0; width: 100%; }
  .ant-tabs-nav { display: none !important; }
  .pcp-folha .pcp-nao-imprime { display: none !important; }
  .pcp-folha .ant-table-content, .pcp-folha .ant-table-body, .pcp-folha .pcp-rolagem { overflow: visible !important; max-height: none !important; }
  .pcp-folha table { width: 100% !important; min-width: 0 !important; table-layout: fixed !important; font-size: 8px !important; }
  .pcp-folha th, .pcp-folha td { padding: 1px 2px !important; position: static !important; }
  .pcp-folha .ant-table-measure-row { display: none !important; }
  .pcp-folha .pcp-rotulo-cheio { display: none !important; }
  .pcp-folha .pcp-rotulo-curto { display: inline !important; }
  .pcp-folha * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  .pcp-folha, .pcp-folha .pcp-rolagem, .pcp-folha table, .pcp-folha th, .pcp-folha td,
  .pcp-folha .ant-table, .pcp-folha .ant-table-thead > tr > th, .pcp-folha .ant-table-tbody > tr > td { background: #fff !important; color: #111827 !important; }
  .pcp-folha [data-legenda], .pcp-folha [data-legenda-do-pcp], .pcp-folha [data-entrega-da-venda],
  .pcp-folha [data-entrega-da-venda] strong, .pcp-folha [data-entrega-da-venda] span:not([data-situacao-do-pedido]) { color: #111827 !important; }
  .pcp-folha [data-estado="AGUARDANDO"] { color: #374151 !important; border-color: #374151 !important; }
  .pcp-folha [data-tarefa], .pcp-folha [data-marco], .pcp-folha [data-entrega-da-venda], .pcp-folha [data-mais] { font-size: 8px !important; }
}
.pcp-folha .pcp-rotulo-curto { display: none; }
`

/** O quadro dos Pedidos — uma linha por venda, pela entrega: categorias … | DATA | CLIENTE (26/12/2026: data e cliente na borda direita). */
/** Ler os materiais de uma obra numa categoria (a rota dos materiais; no exemplo, a lista local). */
export type LerMateriais = (vendaId: string, categoria: string) => Promise<MateriaisDaObra | string>

function QuadroDoPcp({ dados, lerMateriais }: { dados: DadosDoPcp; lerMateriais: LerMateriais }) {
    // 26/12/2026: clicar na célula (cliente × categoria) abre o RELATÓRIO da categoria daquela obra, por família
    const [aberta, setAberta] = useState<{ venda: PedidoDaVenda; categoria: string } | null>(null)
    const rotuloDe = useMemo(() => new Map(dados.categorias.map((c) => [c.chave, c.rotulo])), [dados.categorias])
    const vendas = useMemo(() => [...pedidosPorVenda(dados.pedidos)].sort((a, b) => a.entrega.localeCompare(b.entrega) || (a.cliente ?? '').localeCompare(b.cliente ?? '', 'pt-BR')), [dados.pedidos])
    const resumo = useMemo(() => resumoDasCompras(montarCalendario(dados.obras, dados.colunas, dados.prazos, dados.hoje)), [dados])
    const categorias = useMemo(() => {
        const vistas = [...dados.colunas]
        for (const p of dados.pedidos) if (!vistas.includes(p.categoria)) vistas.push(p.categoria)
        return vistas
    }, [dados.colunas, dados.pedidos])
    // 26/12/2026 (dono do produto): "As colunas de data e cliente passarão para o final, a borda direita. O dia, coluna dia, pode ser removida."
    // As categorias primeiro; Data e Cliente no fim, fixas à direita quando houver rolagem. A ordem das linhas continua a da entrega.
    const colunas: ColumnsType<PedidoDaVenda> = [
        ...categorias.map((cat) => {
            const rotulo = rotuloDe.get(cat) ?? cat
            return {
                title: <span title={rotulo}><span className="pcp-rotulo-cheio">{rotulo}</span><span className="pcp-rotulo-curto">{abreviarCategoria(rotulo)}</span></span>,
                // as larguras somam ≈ 990 px com as 11 categorias do catálogo, a Data e o Cliente: cabem nos ≈ 1.062 px úteis do A4 paisagem (297 mm − 2 × 8 mm)
                key: `cat-${cat}`, width: 70, align: 'center' as const,
                render: (_: unknown, v: PedidoDaVenda) => {
                    const c = v.celulas.find((x) => x.categoria === cat)
                    if (!c) return null
                    // a categoria que a obra não usa (lista de materiais conhecida, nenhum material dela): "—", sem cor, fora da conta
                    if (!c.seAplica) return <span data-celula-do-pcp={c.chave} data-nao-se-aplica="" title="A obra não usa esta categoria" style={{ color: 'var(--color-text-tertiary)' }}>—</span>
                    const e = estadoNoPcp(c, dados.hoje)
                    return (
                        <div data-celula-do-pcp={c.chave} data-estado={e} data-cor={COR_NO_PCP[e]} title={`${ROTULO_NO_PCP[e]} — clique para o relatório de ${rotulo}`}
                            role="button" tabIndex={0} onClick={() => setAberta({ venda: v, categoria: cat })}
                            onKeyDown={(ev) => { if (ev.key === 'Enter') setAberta({ venda: v, categoria: cat }) }}
                            style={{ ...estiloDoEstado(e), borderRadius: 3, padding: '0 3px', fontSize: 11, lineHeight: 1.25, cursor: 'pointer' }}>
                            {textoDaCelula(c, e, dados.hoje)}
                        </div>
                    )
                },
            }
        }),
        { title: 'Data', key: 'data', width: 70, fixed: 'right', render: (_: unknown, v) => <strong data-entrega-da-venda={v.entrega} style={{ whiteSpace: 'nowrap' }}>{dataBR(v.entrega)}</strong> },
        {
            title: 'Cliente', key: 'cliente', width: 150, fixed: 'right',
            render: (_: unknown, v) => (
                <div data-venda-no-pcp={v.vendaId} data-situacao-do-pedido={v.situacao}>
                    <strong>{v.cliente ?? 'cliente não informado'}</strong>
                    {v.codigoDaVenda && <span style={{ color: 'var(--color-neutral-500)' }}> · {v.codigoDaVenda}</span>}
                    <div data-progresso="" style={{ fontSize: 11, color: v.situacao === 'COMPLETO' ? COR_NO_PCP.RECEBIDO : 'var(--color-neutral-500)' }}>
                        {v.situacao === 'COMPLETO' ? 'Tudo na empresa' : `${v.recebidas} de ${v.total} na empresa`}
                    </div>
                </div>
            ),
        },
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
                <Button className="pcp-nao-imprime" size="small" style={{ marginLeft: 'auto' }} data-imprimir-pcp="" onClick={() => window.print()}>Imprimir</Button>
            </div>
            <Table<PedidoDaVenda>
                rowKey="vendaId"
                dataSource={vendas}
                columns={colunas}
                pagination={false}
                bordered
                size="small"
                tableLayout="fixed"
                scroll={{ x: 'max-content' }}
                onRow={(v) => ({ 'data-linha-completa': v.situacao === 'COMPLETO' ? 'sim' : 'nao', style: v.situacao === 'COMPLETO' ? { background: 'rgba(22, 163, 74, 0.15)' } : undefined } as React.HTMLAttributes<HTMLElement>)}
                locale={{ emptyText: 'Nenhuma venda efetivada com previsão de entrega ainda.' }}
            />
            <Modal open={!!aberta} onCancel={() => setAberta(null)} footer={null} width={860} destroyOnClose
                title={aberta ? `${rotuloDe.get(aberta.categoria) ?? aberta.categoria} — relatório da obra` : ''}>
                {aberta && <RelatorioDaCategoria key={`${aberta.venda.vendaId}/${aberta.categoria}`} obra={aberta.venda} categoria={aberta.categoria}
                    rotuloDaCategoria={rotuloDe.get(aberta.categoria) ?? aberta.categoria} lerMateriais={lerMateriais} />}
            </Modal>
        </div>
    )
}

export function PainelDoPcp({ dados, aoGravarPrazos, lerMateriais }: { dados: DadosDoPcp; aoGravarPrazos: (prazos: PrazoDaCategoria[]) => Promise<string | null>; lerMateriais: LerMateriais }) {
    return (
        <>
            {dados.avisos.map((a) => <Alert key={a} type="warning" showIcon style={{ marginBottom: 12 }} message={a} data-aviso-do-pcp="" />)}
            <Tabs
                defaultActiveKey="pcp"
                items={[
                    { key: 'pcp', label: 'Quadro', children: <QuadroDoPcp dados={dados} lerMateriais={lerMateriais} /> },
                    { key: 'prazos', label: 'Prazos por categoria', children: <Prazos key={JSON.stringify(dados.prazos)} dados={dados} aoGravar={aoGravarPrazos} /> },
                ]}
            />
        </>
    )
}
