/**
 * /atendimentos-ia/orcamentos-ia/[id] — um ORÇAMENTO I.A., ALTERADO MANUALMENTE (dono do produto, 09/11/2026).
 *
 * Edita-se o cabeçalho (o nome do cliente e a observação) e os itens (tipologia, medidas, quantidade, cor do perfil, vidro, observação), e
 * acrescentam-se itens. NÃO se exclui item nem orçamento, e não há preço nesta entrega. Salvar grava a MARCA da edição manual: daí em diante o
 * agente não sobrescreve o orçamento calado — quando o levantamento mudar, ele avisa e pergunta (a regra fica com quem escrever esse caminho).
 *
 * O 1b (09/11/2026): "Calcular" passa as esquadrias pelo caminho completo e grava o custo no orçamento. O estado do cálculo gravado aparece aqui:
 * "cálculo incompleto — recalcule" quando algum item aponta um cálculo e o orçamento está sem os totais.
 *
 * UMA PÁGINA SÓ (pedidos 0051 e 0052, 27/11/2026, regra inviolável do dono do produto), de cima para baixo: 1) os ITENS COM CUSTO — por item o custo bruto,
 * o líquido, o tempo e o valor da mão de obra e o total —, com o Calcular; 2) a PRECIFICAÇÃO pela margem de contribuição, o mesmo bloco da tela de Produtos
 * no modo orçamento, com os tributos das credenciais editáveis à mão (0044); 3) os ITENS PRECIFICADOS, uma linha por item com o valor de venda; 4) no
 * rodapé, só o LINK "Abrir proposta (PDF)" (o PDF é regerado a cada cálculo e a cada salvamento; a visualização embutida da 0051 saiu).
 * A página `/precificacao` segue como atalho do mesmo bloco.
 */
import { ROTULO_DA_ORIGEM_DO_PERCENTUAL, type ClienteDoLevantamento, type PercentualComZero, type PercentualNaTela } from '@/lib/atendimentos-ia/travessia-do-levantamento-plano'
import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { Alert, Button, Card, Input, InputNumber, Space, Spin, Table, Tag, Typography, message } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { ArrowLeftOutlined, CalculatorOutlined, PlusOutlined, SaveOutlined } from '@ant-design/icons'

import { Layout } from '@/components/layout/layout.component'
import { EXPLICACAO_DO_MODO, PELA_BARRA_INTEIRA, PELO_CONSUMO, modoDoOrcamento } from '@/lib/atendimentos-ia/modo-do-custo'
import { PAGE_TITLES } from '@/constants/page-titles'
import { ROUTES } from '@/constants/routes'
import { ItemManualDoOrcamento, type ItemManual } from '@/page-parts/atendimentos-ia/item-manual-do-orcamento.component'
import { PrecificacaoDoOrcamento } from '@/page-parts/atendimentos-ia/precificacao-do-orcamento.component'
import { estadoDoCalculo, FRASE_DO_ESTADO, type EstadoDoCalculo, type OrcamentoNaPrecificacao } from '@/lib/atendimentos-ia/precificacao-do-orcamento'

type Item = {
    chave: string
    id: string | null
    ordem: number | null
    tipologia: string | null
    largura_mm: number | null
    altura_mm: number | null
    quantidade: number | null
    cor_perfil: string | null
    vidro: string | null
    obs: string | null
    /** Só no item manual NOVO (07/12/2026): as variáveis escolhidas no pop-up e a família da tipologia. */
    escolhas?: Record<string, number>
    familia?: string
}
type Orcamento = {
    id: string
    numero: number
    numero_exibido?: string
    origem: 'agente' | 'manual'
    levantamento_id: string | null
    nome: string
    obs: string | null
    editado_manualmente_em: string | null
    atualizado_em?: string | null
    criado_em: string
    /** 0106: 'pedido_total' = barra inteira; o resto = aproveitamento */
    aproveitamento_origem?: string | null
    itens: Array<Omit<Item, 'chave'>>
}
type Separado = { ordem: number; tipologia: string | null; orcamento_id: string; numero_exibido: string }
type PerfilNaBarra = { codigo: string; perfil?: string; descricao: string | null; barras: number; sobra_mm: number }
/** O MODO de custo do perfil (0107): só os dois nomes, e o padrão é PELO CONSUMO. */
export const rotuloDoModo = modoDoOrcamento
/** A frase do sucesso de cada botão de cálculo. */
export function fraseDoCalculo(pedido: 'consumo' | 'pedido_total' | null): string {
    return pedido === 'pedido_total' ? `Orçamento calculado pela barra inteira. ${EXPLICACAO_DO_MODO[PELA_BARRA_INTEIRA]}`
        : pedido === 'consumo' ? `Orçamento calculado pelo consumo. ${EXPLICACAO_DO_MODO[PELO_CONSUMO]}` : 'Orçamento recalculado no modo que ele já tem.'
}
type Estado =
    | { tipo: 'carregando' }
    | { tipo: 'desligada' }
    | { tipo: 'sem-permissao' }
    | { tipo: 'nao-encontrado' }
    | { tipo: 'sem-migracao'; mensagem: string }
    | { tipo: 'erro'; mensagem: string }
    | { tipo: 'pronto'; orcamento: Orcamento }

type CustoDoItem = Pick<OrcamentoNaPrecificacao['itens'][number], 'custo_bruto_materiais' | 'custo_liquido_materiais' | 'tempo_fabricacao_min' | 'valor_minuto' | 'custo_fabricacao' | 'custo_liquido_total'>
/** O valor ausente é "—", nunca R$ 0,00 (`ausente-vs-falso.md`). */
export const dinheiroOuTraco = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const quando = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—')
let sequencia = 0
const comChave = (i: Omit<Item, 'chave'>): Item => ({ ...i, chave: i.id ?? `novo-${++sequencia}` })

export const ROTULO_DO_PERCENTUAL: Readonly<Record<PercentualComZero, string>> = {
    comissao_percentual: 'Comissão', reserva_tecnica_percentual: 'Reserva técnica', lucro_projetado_percentual: 'Lucro projetado',
}

/** As linhas do cartão do cliente: só o que o levantamento tem (o vazio não aparece — `ausente-vs-falso.md`). */
export function linhasDoCliente(c: ClienteDoLevantamento): Array<[string, string]> {
    const linhas: Array<[string, string | null]> = [
        ['Cliente', c.nome], ['Telefone', c.telefone], ['E-mail', c.email], ['Endereço', c.endereco], ['Edificação', c.edificacao],
        ['Obs. da obra', c.obs_obra], ['Data de entrega', c.data_entrega ? c.data_entrega.split('-').reverse().join('/') : null], ['Vendedor', c.vendedor_nome],
    ]
    return linhas.filter((l): l is [string, string] => typeof l[1] === 'string' && l[1].trim() !== '')
}

/** O corpo do PATCH: o cabeçalho e TODOS os itens da tela — os gravados com `id`, os novos sem. Nenhum item some do corpo. */
export function corpoDaAlteracao(nome: string, obs: string | null, itens: readonly Item[]) {
    return {
        nome,
        obs,
        itens: itens.map(({ id, tipologia, largura_mm, altura_mm, quantidade, cor_perfil, vidro, obs: o, escolhas, familia }) => ({
            ...(id ? { id } : {}), tipologia, largura_mm, altura_mm, quantidade, cor_perfil, vidro, obs: o,
            // as variáveis e a família só vão no item NOVO: o que já está gravado não é tocado por aqui
            ...(!id && escolhas ? { escolhas } : {}), ...(!id && familia ? { familia } : {}),
        })),
    }
}

function OrcamentoIA() {
    const router = useRouter()
    const id = typeof router.query.id === 'string' ? router.query.id : null
    const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' })
    const [nome, setNome] = useState('')
    const [obs, setObs] = useState<string | null>(null)
    const [itens, setItens] = useState<Item[]>([])
    const [salvando, setSalvando] = useState(false)
    const [erros, setErros] = useState<string[]>([])
    const [estadoDoCalculoGravado, setEstadoDoCalculoGravado] = useState<EstadoDoCalculo | null>(null)
    // o custo gravado de cada item (0052): lido pela rota da precificação, que traz os valores do cálculo; ausente = ainda não calculado
    const [custos, setCustos] = useState<Record<string, CustoDoItem>>({})
    const [calculando, setCalculando] = useState(false)
    const [recusasDoCalculo, setRecusasDoCalculo] = useState<string[]>([])
    // o cliente e o vendedor do orçamento do agente: LIDOS do levantamento de origem (nunca copiados); e as faltas do que ele congelou
    const [cliente, setCliente] = useState<ClienteDoLevantamento | null>(null)
    const [faltas, setFaltas] = useState<string[]>([])
    // os três percentuais com a origem (regra do zero, 11/11/2026): o zero por ausência é DESTACADO, nunca silencioso
    const [percentuais, setPercentuais] = useState<PercentualNaTela[]>([])
    // os avisos do último cálculo: a tabela congelada no levantamento que não é a vigente usada (não bloqueia)
    const [avisosDaTabela, setAvisosDaTabela] = useState<string[]>([])
    // `sinal` muda a cada cálculo e a cada salvamento: a precificação relê o gravado e o arquivo PDF é lido de novo (0051)
    const [sinal, setSinal] = useState(0)
    const [recusasDoArquivo, setRecusasDoArquivo] = useState<string[]>([])
    // 0106: os itens que saíram para um orçamento próprio, o resultado da última separação e os perfis por barra inteira
    const [separados, setSeparados] = useState<Separado[]>([])
    const [separacao, setSeparacao] = useState<{ frase: string; novo: { id: string; numero_exibido: string } } | null>(null)
    const [erroDaSeparacao, setErroDaSeparacao] = useState<string | null>(null)
    const [separando, setSeparando] = useState<string | null>(null)
    const [perfisPorBarra, setPerfisPorBarra] = useState<PerfilNaBarra[] | null>(null)

    /** O estado do cálculo gravado, lido pela rota da precificação (ela traz os valores do cálculo). Sem ela, nada é dito. */
    const lerEstadoDoCalculo = useCallback(async () => {
        if (!id) return
        try {
            const r = await fetch(`/api/atendimentos-ia/orcamentos/${id}/precificacao`)
            if (!r.ok) { setEstadoDoCalculoGravado(null); setCustos({}); return }
            const { orcamento } = (await r.json()) as { orcamento: OrcamentoNaPrecificacao }
            setEstadoDoCalculoGravado(estadoDoCalculo(orcamento))
            setCustos(Object.fromEntries(orcamento.itens.map((i) => [i.id, i])))
        } catch { setEstadoDoCalculoGravado(null); setCustos({}) }
    }, [id])
    useEffect(() => { void lerEstadoDoCalculo() }, [lerEstadoDoCalculo])

    // O PEDIDO TOTAL (pedido 0034-B): o responsável escolhe aqui, e o servidor grava quem escolheu; o padrão é o consumo de cada item
    async function calcular(aproveitamento: 'consumo' | 'pedido_total' | null = null) {
        if (!id) return
        setCalculando(true)
        try {
            const r = await fetch(`/api/atendimentos-ia/orcamentos/${id}/calcular`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(aproveitamento ? { aproveitamento } : {}),
            })
            const corpo = (await r.json().catch(() => ({}))) as { error?: string; recusas?: string[]; avisos?: string[] }
            setAvisosDaTabela(r.ok ? corpo.avisos ?? [] : [])
            if (!r.ok) { setRecusasDoCalculo([corpo.error ?? 'Não foi possível calcular o orçamento.', ...(corpo.recusas ?? [])]); return }
            setRecusasDoCalculo([])
            message.success(fraseDoCalculo(aproveitamento))
            // o arquivo PDF é regerado a cada cálculo (0051): o preço se forma como o do "sim" da conversa, e o que faltar vem nomeado
            const a = await fetch(`/api/atendimentos-ia/orcamentos/${id}/arquivo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modo: 'precificar' }) })
            const ac = (await a.json().catch(() => ({}))) as { error?: string; recusas?: string[] }
            setRecusasDoArquivo(a.ok ? [] : [ac.error ?? 'O arquivo não foi regerado.', ...(ac.recusas ?? [])])
        } finally {
            setCalculando(false)
            void lerEstadoDoCalculo()
            void carregar()
            setSinal((n) => n + 1)
        }
    }

    // SEPARAR UM ITEM (0106): o item sai deste orçamento e vira um orçamento próprio, por barra inteira; os dois recalculam
    async function separar(item: Item) {
        if (!id || !item.id) return
        if (typeof window !== 'undefined' && !window.confirm(`O item ${item.ordem ?? ''} sai deste orçamento e vira um orçamento próprio, calculado pela barra inteira. Os dois serão recalculados.`)) return
        setSeparando(item.id)
        setErroDaSeparacao(null)
        try {
            const r = await fetch(`/api/atendimentos-ia/orcamentos/${id}/separar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item_id: item.id }) })
            const corpo = (await r.json().catch(() => ({}))) as { error?: string; frase?: string; novo?: { id: string; numero_exibido: string } }
            if (!r.ok || !corpo.novo) { setErroDaSeparacao(corpo.error ?? 'O item não foi separado.'); return }
            setSeparacao({ frase: corpo.frase ?? '', novo: corpo.novo })
        } finally {
            setSeparando(null)
            void carregar()
            void lerEstadoDoCalculo()
            setSinal((n) => n + 1)
        }
    }

    const [popupAberto, setPopupAberto] = useState(false)
    const aplicar = (o: Orcamento) => {
        setEstado({ tipo: 'pronto', orcamento: o })
        setNome(o.nome)
        setObs(o.obs)
        setItens(o.itens.map(comChave))
    }

    const carregar = useCallback(async () => {
        if (!id) return
        try {
            const r = await fetch(`/api/atendimentos-ia/orcamentos/${id}`)
            const corpo = (await r.json().catch(() => ({}))) as Record<string, unknown>
            if (r.status === 404 && String(corpo.error ?? '').startsWith('Orçamento')) return setEstado({ tipo: 'nao-encontrado' })
            if (r.status === 404) return setEstado({ tipo: 'desligada' })
            if (r.status === 403) return setEstado({ tipo: 'sem-permissao' })
            if (r.status === 503) return setEstado({ tipo: 'sem-migracao', mensagem: String(corpo.error ?? '') })
            if (!r.ok) return setEstado({ tipo: 'erro', mensagem: String(corpo.error ?? 'Não foi possível ler o orçamento.') })
            aplicar(corpo.orcamento as Orcamento)
            setCliente((corpo.cliente ?? null) as ClienteDoLevantamento | null)
            setFaltas(Array.isArray(corpo.faltas) ? (corpo.faltas as string[]) : [])
            setPercentuais(Array.isArray(corpo.percentuais) ? (corpo.percentuais as PercentualNaTela[]) : [])
            setSeparados(Array.isArray(corpo.separados) ? (corpo.separados as Separado[]) : [])
        } catch {
            setEstado({ tipo: 'erro', mensagem: 'Não foi possível ler o orçamento.' })
        }
    }, [id])
    useEffect(() => { void carregar() }, [carregar])
    // NO MODO BARRA INTEIRA (0106): por perfil, as barras e a sobra, do mesmo encaixe do relatório Barras do pedido
    const modo = estado.tipo === 'pronto' ? estado.orcamento.aproveitamento_origem ?? null : null
    useEffect(() => {
        if (!id || modo !== 'pedido_total') { setPerfisPorBarra(null); return }
        let vivo = true
        void (async () => {
            try {
                const r = await fetch(`/api/atendimentos-ia/orcamentos/${id}/barras-do-pedido`)
                const corpo = (await r.json().catch(() => ({}))) as { relatorio?: { perfis?: Array<Record<string, unknown>> } }
                const perfis = r.ok ? corpo.relatorio?.perfis ?? [] : []
                // `n_barras` e `sobra_mm` do plano de cada perfil (a sobra inclui a serra e o refilo, como o relatório mostra)
                if (vivo) setPerfisPorBarra(perfis.map((p) => ({
                    codigo: String(p.codigo), descricao: (p.descricao as string | null) ?? null, barras: Number(p.n_barras), sobra_mm: Number(p.sobra_mm),
                })))
            } catch { if (vivo) setPerfisPorBarra([]) }
        })()
        return () => { vivo = false }
    }, [id, modo, sinal])

    const mudar = (chave: string, campo: keyof Item, valor: unknown) =>
        setItens((xs) => xs.map((x) => (x.chave === chave ? { ...x, [campo]: valor === '' ? null : valor } : x)))

    async function salvar() {
        if (!id) return
        setSalvando(true)
        setErros([])
        try {
            const r = await fetch(`/api/atendimentos-ia/orcamentos/${id}`, {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpoDaAlteracao(nome, obs, itens)),
            })
            const corpo = (await r.json().catch(() => ({}))) as { orcamento?: Orcamento; error?: string; erros?: string[] }
            if (!r.ok || !corpo.orcamento) { setErros(corpo.erros ?? [corpo.error ?? 'Não foi possível salvar o orçamento.']); return }
            aplicar(corpo.orcamento)
            message.success('Orçamento salvo.')
            void lerEstadoDoCalculo()
        } finally {
            setSalvando(false)
        }
    }

    const texto = (campo: 'tipologia' | 'cor_perfil' | 'vidro' | 'obs', rotulo: string) => function CelulaDeTexto(_: unknown, i: Item) {
        return <Input size="small" value={i[campo] ?? ''} aria-label={rotulo} maxLength={campo === 'obs' ? 1000 : 120} onChange={(e) => mudar(i.chave, campo, e.target.value)} />
    }
    const numero = (campo: 'largura_mm' | 'altura_mm' | 'quantidade', rotulo: string) => function CelulaDeNumero(_: unknown, i: Item) {
        return <InputNumber size="small" min={1} precision={0} value={i[campo] ?? undefined} aria-label={rotulo} onChange={(v) => mudar(i.chave, campo, v ?? null)} style={{ width: '100%' }} />
    }
    const colunas: ColumnsType<Item> = [
        { title: 'Nº', key: 'ordem', width: 56, render: (_: unknown, i: Item, k: number) => i.ordem ?? k + 1 },
        { title: 'Tipologia', key: 'tipologia', width: 140, render: texto('tipologia', 'Tipologia') },
        { title: 'Largura (mm)', key: 'largura', width: 120, render: numero('largura_mm', 'Largura (mm)') },
        { title: 'Altura (mm)', key: 'altura', width: 120, render: numero('altura_mm', 'Altura (mm)') },
        { title: 'Quantidade', key: 'quantidade', width: 110, render: numero('quantidade', 'Quantidade') },
        { title: 'Cor do perfil', key: 'cor', width: 140, render: texto('cor_perfil', 'Cor do perfil') },
        { title: 'Vidro', key: 'vidro', width: 160, render: texto('vidro', 'Vidro') },
        { title: 'Observação', key: 'obs', width: 200, render: texto('obs', 'Observação') },
        // O CUSTO DE CADA ITEM (0052): o bruto e o líquido dos materiais, o tempo e o valor da mão de obra, e o total — só leitura, do cálculo gravado
        { title: 'Custo bruto', key: 'custo-bruto', width: 120, align: 'right', render: (_: unknown, i: Item) => dinheiroOuTraco(i.id ? custos[i.id]?.custo_bruto_materiais : null) },
        { title: 'Custo líquido', key: 'custo-liquido', width: 120, align: 'right', render: (_: unknown, i: Item) => dinheiroOuTraco(i.id ? custos[i.id]?.custo_liquido_materiais : null) },
        { title: 'Tempo (min)', key: 'tempo', width: 100, align: 'right', render: (_: unknown, i: Item) => { const t = i.id ? custos[i.id]?.tempo_fabricacao_min : null; return t == null ? '—' : t.toLocaleString('pt-BR') } },
        { title: 'Valor do minuto', key: 'valor-minuto', width: 120, align: 'right', render: (_: unknown, i: Item) => dinheiroOuTraco(i.id ? custos[i.id]?.valor_minuto : null) },
        { title: 'Mão de obra', key: 'mao-de-obra', width: 120, align: 'right', render: (_: unknown, i: Item) => dinheiroOuTraco(i.id ? custos[i.id]?.custo_fabricacao : null) },
        { title: 'Total', key: 'custo-total', width: 120, align: 'right', render: (_: unknown, i: Item) => dinheiroOuTraco(i.id ? custos[i.id]?.custo_liquido_total : null) },
        // 0106: o item diferente sai para um orçamento próprio, por barra inteira (só o item gravado, e com mais de um no orçamento)
        { title: '', key: 'separar', width: 100, render: (_: unknown, i: Item) => (i.id && itens.filter((x) => x.id).length > 1
            ? <Button size="small" loading={separando === i.id} onClick={() => { void separar(i) }} data-separar={i.id}>Separar</Button> : null) },
    ]

    const voltar = <Link href={ROUTES.ATENDIMENTOS_IA_ORCAMENTOS}><ArrowLeftOutlined /> Orçamentos I.A.</Link>
    return (
        <Layout title={PAGE_TITLES.ORCAMENTOS_IA} subtitle="Agentes I.A.">
            <div data-pagina-do-orcamento-ia="" data-estado={estado.tipo}>
                <div style={{ marginBottom: 12 }}>{voltar}</div>
                {estado.tipo === 'carregando' && <div style={{ padding: 32, textAlign: 'center' }}><Spin /></div>}
                {estado.tipo === 'desligada' && <Alert type="info" showIcon message="O Atendimentos I.A. não está ligado nesta conta." />}
                {estado.tipo === 'sem-permissao' && <Alert type="warning" showIcon message="Você não tem permissão para ver os Orçamentos I.A." />}
                {estado.tipo === 'nao-encontrado' && <Alert type="warning" showIcon message="Orçamento não encontrado." />}
                {estado.tipo === 'sem-migracao' && <Alert type="warning" showIcon message={estado.mensagem} />}
                {estado.tipo === 'erro' && <Alert type="error" showIcon message={estado.mensagem} />}
                {estado.tipo === 'pronto' && (
                    <Space direction="vertical" size={16} style={{ width: '100%' }}>
                        <Card size="small" title={`Orçamento ${estado.orcamento.numero_exibido ?? estado.orcamento.numero}`}
                            extra={<Space size={4}>
                                <Tag color={estado.orcamento.aproveitamento_origem === 'pedido_total' ? 'purple' : 'green'} data-modo={rotuloDoModo(estado.orcamento.aproveitamento_origem)}>
                                    {rotuloDoModo(estado.orcamento.aproveitamento_origem)}
                                </Tag>
                                <Tag color={estado.orcamento.origem === 'agente' ? 'blue' : 'default'} data-origem={estado.orcamento.origem}>
                                    {estado.orcamento.origem === 'agente' ? 'Agente I.A.' : 'Manual'}
                                </Tag>
                            </Space>}>
                            <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }} data-explicacao-do-modo="">
                                Custo do perfil: <strong>{rotuloDoModo(estado.orcamento.aproveitamento_origem)}</strong>. {EXPLICACAO_DO_MODO[rotuloDoModo(estado.orcamento.aproveitamento_origem)]}
                            </Typography.Paragraph>
                            <Space direction="vertical" style={{ width: '100%' }}>
                                <Input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} addonBefore="Cliente" aria-label="Nome do cliente" />
                                <Input.TextArea value={obs ?? ''} onChange={(e) => setObs(e.target.value === '' ? null : e.target.value)} maxLength={1000} rows={2} placeholder="Observação" aria-label="Observação" />
                                <Typography.Text type="secondary" data-marca={estado.orcamento.editado_manualmente_em ? 'sim' : 'nao'}>
                                    Criado em {quando(estado.orcamento.criado_em)}
                                    {estado.orcamento.atualizado_em ? ` · editado em ${quando(estado.orcamento.atualizado_em)}` : ''}
                                    {estado.orcamento.editado_manualmente_em
                                        ? ` · editado à mão em ${quando(estado.orcamento.editado_manualmente_em)}: o agente não sobrescreve sem perguntar`
                                        : ''}
                                </Typography.Text>
                            </Space>
                        </Card>
                        {cliente && (
                            <Card size="small" title={`Cliente e vendedor (do levantamento ${cliente.levantamento_numero})`} data-cliente-do-levantamento="">
                                <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>Lidos do levantamento de origem; o que o cliente recebe fica registrado no arquivo do orçamento.</Typography.Paragraph>
                                {linhasDoCliente(cliente).map(([rotulo, valor]) => (
                                    <div key={rotulo} style={{ display: 'flex', gap: 8 }}><Typography.Text type="secondary" style={{ minWidth: 130 }}>{rotulo}</Typography.Text><Typography.Text>{valor}</Typography.Text></div>
                                ))}
                            </Card>
                        )}
                        {percentuais.length > 0 && (
                            <Card size="small" title="Comissão, reserva técnica e lucro (congelados na travessia)" data-percentuais-do-orcamento="">
                                {percentuais.map((p) => (
                                    <div key={p.campo} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }} data-percentual={p.campo} data-origem={p.origem ?? ''}>
                                        <Typography.Text type="secondary" style={{ minWidth: 130 }}>{ROTULO_DO_PERCENTUAL[p.campo]}</Typography.Text>
                                        <Typography.Text strong>{p.valor === null ? '—' : `${p.valor.toLocaleString('pt-BR')}%`}</Typography.Text>
                                        {p.origem && <Tag color={p.origem === 'zero_por_ausencia' ? 'gold' : undefined}>{ROTULO_DA_ORIGEM_DO_PERCENTUAL[p.origem]}</Tag>}
                                    </div>
                                ))}
                            </Card>
                        )}
                        {faltas.length > 0 && (
                            <Alert type="warning" showIcon data-faltas-do-congelado="" message="O levantamento não tinha tudo o que muda o preço:"
                                description={<ul style={{ margin: 0, paddingLeft: 18 }}>{faltas.map((f) => <li key={f}>{f}</li>)}</ul>} />
                        )}
                        {id && <ItemManualDoOrcamento orcamentoId={id} aberto={popupAberto} aoCancelar={() => setPopupAberto(false)}
                            aoAdicionar={(m: ItemManual) => { setItens((xs) => [...xs, comChave({ id: null, ordem: null, ...m })]); setPopupAberto(false) }} />}
                        <Card size="small" title="Itens com custo" extra={<Button size="small" icon={<PlusOutlined />} onClick={() => setPopupAberto(true)} data-adicionar-item="">Adicionar item</Button>}>
                            <Table rowKey="chave" columns={colunas} dataSource={itens} pagination={false} scroll={{ x: 1700 }}
                                locale={{ emptyText: <Typography.Text type="secondary">Nenhum item ainda.</Typography.Text> }} />
                        </Card>
                        {separacao && (
                            <Alert type="success" showIcon data-separacao="" message={separacao.frase}
                                description={<Link href={`/atendimentos-ia/orcamentos-ia/${separacao.novo.id}`}>Abrir o orçamento {separacao.novo.numero_exibido}</Link>} />
                        )}
                        {erroDaSeparacao && <Alert type="error" showIcon data-erro-da-separacao="" message={erroDaSeparacao} />}
                        {separados.length > 0 && (
                            <Card size="small" title="Itens separados" data-itens-separados="">
                                {separados.map((x) => (
                                    <div key={`${x.ordem}-${x.orcamento_id}`}>
                                        Item {x.ordem}{x.tipologia ? ` (${x.tipologia})` : ''}: separado no <Link href={`/atendimentos-ia/orcamentos-ia/${x.orcamento_id}`}>orçamento {x.numero_exibido}</Link>, calculado pela barra inteira
                                    </div>
                                ))}
                            </Card>
                        )}
                        {modo === 'pedido_total' && (
                            <Card size="small" title="Perfis pela barra inteira" data-perfis-por-barra="">
                                {perfisPorBarra === null ? <Spin size="small" /> : perfisPorBarra.length === 0
                                    ? <Typography.Text type="secondary">Calcule o orçamento para ver as barras de cada perfil.</Typography.Text>
                                    : <Table size="small" rowKey="codigo" pagination={false} dataSource={perfisPorBarra} columns={[
                                        { title: 'Perfil', key: 'codigo', dataIndex: 'codigo' },
                                        { title: 'Descrição', key: 'descricao', render: (_: unknown, p: PerfilNaBarra) => p.descricao ?? '—' },
                                        { title: 'Barras', key: 'barras', align: 'right', dataIndex: 'barras' },
                                        { title: 'Sobra (mm)', key: 'sobra', align: 'right', render: (_: unknown, p: PerfilNaBarra) => Math.round(p.sobra_mm).toLocaleString('pt-BR') },
                                    ]} />}
                            </Card>
                        )}
                        {estadoDoCalculoGravado !== null && estadoDoCalculoGravado !== 'completo' && (
                            <Alert type="warning" showIcon data-estado-do-calculo={estadoDoCalculoGravado} message={FRASE_DO_ESTADO[estadoDoCalculoGravado]} />
                        )}
                        {avisosDaTabela.length > 0 && (
                            <Alert type="info" showIcon data-avisos-da-tabela="" message="A tabela de preço mudou desde o levantamento (o cálculo usou a vigente):"
                                description={<ul style={{ margin: 0, paddingLeft: 18 }}>{avisosDaTabela.map((a) => <li key={a}>{a}</li>)}</ul>} />
                        )}
                        {recusasDoCalculo.length > 0 && <Alert type="error" showIcon data-recusas-do-calculo="" message={recusasDoCalculo[0]} description={recusasDoCalculo.length > 1 ? <ul style={{ margin: 0, paddingLeft: 18 }}>{recusasDoCalculo.slice(1).map((e) => <li key={e}>{e}</li>)}</ul> : undefined} />}
                        {erros.length > 0 && <Alert type="error" showIcon message="O orçamento não foi salvo." description={<ul style={{ margin: 0, paddingLeft: 18 }}>{erros.map((e) => <li key={e}>{e}</li>)}</ul>} />}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
                            <Button icon={<CalculatorOutlined />} loading={calculando} onClick={() => { void calcular(null) }} data-calcular="manter"
                                title="Recalcula no modo que o orçamento já tem">Calcular</Button>
                            <Button loading={calculando} onClick={() => { void calcular('consumo') }} data-calcular="consumo"
                                title={EXPLICACAO_DO_MODO[PELO_CONSUMO]}>Calcular pelo consumo</Button>
                            <Button loading={calculando} onClick={() => { void calcular('pedido_total') }} data-calcular="pedido_total"
                                title={EXPLICACAO_DO_MODO[PELA_BARRA_INTEIRA]}>Calcular pela barra inteira</Button>
                            <Button type="primary" icon={<SaveOutlined />} loading={salvando} disabled={nome.trim() === ''} onClick={salvar}>Salvar</Button>
                        </div>
                        {/* 2) A PRECIFICAÇÃO pela margem de contribuição, 3) os itens precificados e 4) o link do PDF — tudo do bloco, nessa ordem (0051/0052); só existe depois de um cálculo completo */}
                        {estadoDoCalculoGravado === 'completo'
                            ? <div data-bloco-da-precificacao=""><PrecificacaoDoOrcamento id={id} sinal={sinal} naPaginaDoOrcamento /></div>
                            : <Alert type="info" showIcon data-sem-precificacao="" message="A precificação aparece aqui depois do cálculo: use Calcular." />}
                        {recusasDoArquivo.length > 0 && (
                            <Alert type="warning" showIcon data-recusas-do-arquivo-novo="" message="O arquivo PDF não foi regerado:"
                                description={<ul style={{ margin: 0, paddingLeft: 18 }}>{recusasDoArquivo.map((f) => <li key={f}>{f}</li>)}</ul>} />
                        )}
                    </Space>
                )}
            </div>
        </Layout>
    )
}

export default OrcamentoIA
