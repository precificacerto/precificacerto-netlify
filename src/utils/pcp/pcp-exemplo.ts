/**
 * O MODO EXEMPLO do PCP e dos Pedidos (dono do produto, 25/12/2026: "eu preciso que você insira clientes fake, só para fazer o teste se está
 * funcionando"). O banco de produção é só leitura para o assistente, e o preview usa o MESMO banco: por isso NADA é gravado — o exemplo vive só na
 * tela, e só fora da produção (`exemploDisponivel`).
 *
 * A fixture é pura e relativa a HOJE (nunca envelhece) e passa pelas MESMAS funções do motor que os dados reais usam (`montarPedidos`, e daí o
 * cronograma, as bandeiras e as cores; `proximoEstado` para as ações): o exemplo prova o motor, não um desenho à parte.
 */
import { diasAntes, ehFimDeSemana, recusaDoFimManual, validarAdicional, type ItemAdicional, type ObraDoPcp, type PrazoDaCategoria, type ProducaoFinalizada } from './datas-do-pcp'
import { categoriasDeExibicao, categoriasDoCatalogo, colunaDeExibicao, parteDaColunaDePorta } from './colunas-de-portas'
import { CATEGORIA_ADICIONAL, RECUSA_DO_ADICIONAL_SEM_ITEM, montarPedidos, proximoEstado, separarFinalizadas, type AcaoValidada, type PedidoDeCompra, type RegistroDoPedido } from './pedidos-de-compra'

/**
 * O exemplo aparece fora da produção: no preview e no local. `NEXT_PUBLIC_VERCEL_ENV` é posto pelo `next.config.js` a partir do `VERCEL_ENV` da
 * Vercel ('production', 'preview' ou 'development'); vazio no `npm run dev` — que também mostra.
 */
export function exemploDisponivel(ambiente: string | undefined = process.env.NEXT_PUBLIC_VERCEL_ENV): boolean {
    return ambiente !== 'production'
}

export const FAIXA_DO_EXEMPLO = 'Dados de exemplo — nada é gravado. As ações mudam só o PCP e os Pedidos, nesta aba do navegador.'

/**
 * O catálogo inteiro, como em produção (26/12/2026: "todas as categorias que foram previamente inseridas devem estar presentes nessas colunas"),
 * com a PORTA nas três colunas de porta do quadro (`categoriasDeExibicao`), como a rota a entrega.
 */
export const CATEGORIAS_DO_EXEMPLO = categoriasDeExibicao([
    { chave: 'PERFIL', rotulo: 'Perfil', ordem: 1, usada: true },
    { chave: 'PERSIANAS', rotulo: 'Persianas', ordem: 2, usada: true },
    { chave: 'REFORCO', rotulo: 'Reforço metálico', ordem: 3, usada: true },
    { chave: 'FERRAGENS', rotulo: 'Ferragens', ordem: 4, usada: true },
    { chave: 'ACESSORIOS_VEDACAO', rotulo: 'Acessórios', ordem: 5, usada: true },
    { chave: 'VIDRO', rotulo: 'Vidro', ordem: 6, usada: true },
    { chave: 'INSTALACAO', rotulo: 'Acabamentos', ordem: 7, usada: true },
    { chave: 'VEDACAO', rotulo: 'Vedação', ordem: 8, usada: true },
    { chave: 'PORTA', rotulo: 'Porta', ordem: 9, usada: true },
    { chave: 'MARCO', rotulo: 'Marco', ordem: 10, usada: true },
    { chave: 'ADICIONAL', rotulo: 'Adicional', ordem: 11, usada: true },
])
const COLUNAS = CATEGORIAS_DO_EXEMPLO.map((c) => c.chave)

/**
 * Os prazos do exemplo, em dias ANTES DO FIM DA PRODUÇÃO (`cronogramaDaObra`). Perfil: compra 48, cotação 5 (recebimento 35, preparo 20) —
 * o caso do dono do produto (25/12/2026): "15/04 eu entrego o cliente Joãozinho. Em 15/02 vai estar mencionado que deve ser feito o orçamento
 * daquele material." Com 5 dias de instalação, a produção fecha em 09/04, e 48 + 5 = 53 dias antes dela é 15/02.
 * Vidro 25/10/5 e 5; Ferragens 30/20/10 e 3; Acessórios e Vedação 20/10/5 e 2.
 */
export const PRAZOS_DO_EXEMPLO: PrazoDaCategoria[] = [
    { categoria: 'PERFIL', diasCompra: 48, diasRecebimento: 35, diasPreparo: 20, diasCotacao: 5 },
    { categoria: 'VIDRO', diasCompra: 25, diasRecebimento: 10, diasPreparo: 5, diasCotacao: 5 },
    { categoria: 'FERRAGENS', diasCompra: 30, diasRecebimento: 20, diasPreparo: 10, diasCotacao: 3 },
    { categoria: 'ACESSORIOS_VEDACAO', diasCompra: 20, diasRecebimento: 10, diasPreparo: 5, diasCotacao: 2 },
    { categoria: 'VEDACAO', diasCompra: 20, diasRecebimento: 10, diasPreparo: 5, diasCotacao: 2 },
]

export const idDoExemplo = (n: number) => `e0000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const id = idDoExemplo
/**
 * As vendas fictícias, relativas a hoje: finalizações da obra de hoje+10 a hoje+120 (a de +70 cai em março quando hoje é o fim de dezembro),
 * cada uma com os seus dias úteis de instalação (3 a 15; a 6 sem eles: o padrão de 5).
 *  - a 10: a obra do JOÃOZINHO do dono do produto — finalização hoje + 111 (qui 15/04 quando hoje é 25/12), 5 dias úteis de instalação (09 e 12
 *    a 15/04), a produção finaliza em 08/04, e "Orçar Perfil · p/ 15/04" cai em 14/02;
 *  - a 8: o Perfil começa a cotação HOJE ("5 dias para negociar [o perfil], então vai de 25/12 até 30/12"): com 7 dias úteis de instalação e os
 *    prazos do Perfil (48 + 5), a finalização sai de `entregaDaObra8` — pelo mesmo motor, sem atalho;
 *  - a 5 e a 9 entregam no MESMO dia (hoje + 70): os materiais delas levam o código da obra.
 */
// a obra 6 sem os dias de instalação (o orçamento não os informou): vale o padrão de 5 dias úteis, e a tela diz "padrão 5 d" (26/12/2026)
const OBRAS: Array<{ n: number; dias: number; instalacao: number | null }> = [
    { n: 1, dias: 10, instalacao: 5 }, { n: 2, dias: 20, instalacao: 8 }, { n: 3, dias: 30, instalacao: 3 }, { n: 4, dias: 55, instalacao: 12 },
    { n: 5, dias: 70, instalacao: 10 }, { n: 6, dias: 95, instalacao: null }, { n: 7, dias: 120, instalacao: 15 }, { n: 8, dias: 61, instalacao: 7 },
    { n: 9, dias: 70, instalacao: 4 }, { n: 10, dias: 111, instalacao: 5 },
]
/**
 * A obra 8 começa a cotação do Perfil HOJE (48 + 5 = 53 dias corridos antes da finalização da produção) — ou no último dia útil antes, quando
 * hoje + 53 cai num sábado ou domingo (a produção só finaliza em dia útil). Com 7 dias úteis de instalação, a finalização da obra é o 7º dia útil
 * depois: a data varia com o dia da semana de hoje, pelo mesmo motor (`cronogramaDaObra`).
 */
export function entregaDaObra8(hoje: string): string {
    let fim = diasAntes(hoje, -53)
    while (ehFimDeSemana(fim)) fim = diasAntes(fim, 1)
    let d = fim
    for (let k = 0; k < 7;) { d = diasAntes(d, -1); if (!ehFimDeSemana(d)) k++ }
    return d
}
/** Os fins da produção manuais do exemplo (venda → data): a obra 7 começa com o fim 4 dias antes do calculado (hoje + 100 em vez de + 104). */
export type FinsDoExemplo = Record<string, string>
export function finsDoExemplo(hoje: string): FinsDoExemplo {
    return { [id(7)]: diasAntes(hoje, -100) }
}
/**
 * As categorias de cada obra do exemplo (26/12/2026: "quando aquele cliente não tiver aquela categoria [...] que fique um traço"): cada uma tem
 * só algumas, e as outras colunas ficam "—". A obra 10 tem a lista do relatório de materiais (PVC, alumínio e portas internas com o marco).
 */
const CATEGORIAS_DAS_OBRAS: Readonly<Record<number, readonly string[]>> = {
    1: ['PERFIL', 'REFORCO', 'FERRAGENS', 'VIDRO', 'VEDACAO'],
    2: ['PERFIL', 'FERRAGENS', 'ACESSORIOS_VEDACAO', 'VIDRO', 'VEDACAO'],
    3: ['PERFIL', 'PERSIANAS', 'FERRAGENS', 'VIDRO'],
    4: ['PERFIL', 'REFORCO', 'VIDRO'],
    5: ['PERFIL', 'FERRAGENS', 'VIDRO', 'VEDACAO'],
    6: ['PERFIL', 'VIDRO', 'INSTALACAO'],
    7: ['PERFIL', 'FERRAGENS', 'VIDRO', 'PORTA_INTERNA'],
    8: ['PERFIL', 'ACESSORIOS_VEDACAO', 'VIDRO'],
    9: ['PERFIL', 'PERSIANAS', 'VIDRO'],
}
/** Os itens adicionais do exemplo (venda → item): a obra 3 tem um, escrito à mão, com a compra em hoje + 3 e o recebimento em hoje + 10. */
export type AdicionaisDoExemplo = Record<string, ItemAdicional>
export function adicionaisDoExemplo(hoje: string): AdicionaisDoExemplo {
    return { [id(3)]: { descricao: 'Fechadura eletrônica da porta da sala', limiteCompra: diasAntes(hoje, -3), limiteRecebimento: diasAntes(hoje, -10) } }
}
export function obrasDoExemplo(hoje: string, fins: FinsDoExemplo = finsDoExemplo(hoje), adicionais: AdicionaisDoExemplo = adicionaisDoExemplo(hoje)): ObraDoPcp[] {
    return OBRAS.map(({ n, dias, instalacao }) => ({
        vendaId: id(n), codigoDaVenda: `EX-${n}`, cliente: `Cliente Exemplo ${n}`, entrega: n === 8 ? entregaDaObra8(hoje) : diasAntes(hoje, -dias), diasInstalacao: instalacao,
        itens: [] as ObraDoPcp['itens'],
        categoriasComMaterial: n === 10 ? colunasDaObra10() : [...CATEGORIAS_DAS_OBRAS[n]],
        portasSemTipo: [] as string[],
        fimProducaoManual: fins[id(n)] ?? null,
        adicional: adicionais[id(n)] ?? null,
    }))
}

/**
 * OS MATERIAIS DE EXEMPLO da obra 10 (26/12/2026: "uma obra pode conter PVC e alumínio ao mesmo tempo [...] abre as opções Perfis de PVC, Perfis
 * de alumínio"), na forma do relatório de materiais da precificação I.A. (`lerMateriaisDaObra`): dois orçamentos, um PVC e um de alumínio.
 */
type MaterialDeExemplo = {
    referencia: string | null; codigo: string; descricao: string; unidade: 'm' | 'un' | 'm²'; quantidade: number
    custo_bruto: number | null; custo_liquido: number | null; familia: string; origem: string; produto: string
    /** Nas colunas de porta, a parte ("Porta" ou "Marco"), posta na leitura (`materiaisDoExemplo`). */
    parte?: string | null
}
// sem custo no exemplo: nulo é "não informado" (o relatório da tela não mostra custo)
// três precificações no mesmo pedido (26/12/2026: "o pedido é o agrupamento de vários levantamentos e precificações"): duas de PVC e uma de alumínio
const PVC = (referencia: string | null, codigo: string, descricao: string, unidade: MaterialDeExemplo['unidade'], quantidade: number): MaterialDeExemplo =>
    ({ referencia, codigo, descricao, unidade, quantidade, custo_bruto: null, custo_liquido: null, familia: 'PVC', origem: 'IA-901', produto: '41-PVC — sala e quartos' })
const ALU = (referencia: string | null, codigo: string, descricao: string, unidade: MaterialDeExemplo['unidade'], quantidade: number): MaterialDeExemplo =>
    ({ referencia, codigo, descricao, unidade, quantidade, custo_bruto: null, custo_liquido: null, familia: 'ALUMINIO', origem: 'IA-902', produto: '43-ALU — fachada' })
const PORTA = (referencia: string | null, codigo: string, descricao: string, unidade: MaterialDeExemplo['unidade'], quantidade: number): MaterialDeExemplo =>
    ({ referencia, codigo, descricao, unidade, quantidade, custo_bruto: null, custo_liquido: null, familia: 'PORTA_INTERNA_MJ', origem: 'IA-904', produto: '45-PORTA — portas internas' })
const PVC2 = (referencia: string | null, codigo: string, descricao: string, unidade: MaterialDeExemplo['unidade'], quantidade: number): MaterialDeExemplo =>
    ({ referencia, codigo, descricao, unidade, quantidade, custo_bruto: null, custo_liquido: null, familia: 'PVC', origem: 'IA-903', produto: '44-PVC — cozinha' })
export const MATERIAIS_DA_OBRA_10: Readonly<Record<string, MaterialDeExemplo[]>> = {
    PERFIL: [
        PVC('SF92', 'SF92/WOLFF', 'Marco de correr 3 trilhos — branco', 'm', 24.6), PVC('SF93', 'SF93/WOLFF', 'Folha de correr — branco', 'm', 31.2),
        ALU('VZ101', 'VZ101/VEZA', 'Batente de alumínio — preto', 'm', 18.4), ALU('VZ205', 'VZ205/VEZA', 'Montante de alumínio — preto', 'm', 9.6),
        // a cozinha repete o marco da sala (o mesmo código: soma na compra) e usa o marco de 2 trilhos (outro código: não se junta)
        PVC2('SF92', 'SF92/WOLFF', 'Marco de correr 3 trilhos — branco', 'm', 12.3), PVC2('SF90', 'SF90/WOLFF', 'Marco de correr 2 trilhos — branco', 'm', 8.4),
    ],
    PERSIANAS: [PVC('PR40', 'PR40/WOLFF', 'Lâmina de persiana 40 mm — branco', 'm²', 6.2)],
    REFORCO: [PVC('RF20', 'RF20/WOLFF', 'Reforço galvanizado 20 mm', 'm', 22.0)],
    FERRAGENS: [PVC('FC10', 'FC10/WOLFF', 'Fecho de correr', 'un', 4), ALU('DB30', 'DB30/VEZA', 'Dobradiça de alumínio', 'un', 6)],
    // o vidro nas três: o laminado 8 mm na sala (PVC), na fachada (alumínio) e na cozinha (PVC) soma 7,8 + 2,4 + 1,6 = 11,8 m² para a compra
    VIDRO: [
        PVC(null, 'VD-LAM8', 'Vidro laminado 8 mm', 'm²', 7.8), ALU(null, 'VD-TEMP10', 'Vidro temperado 10 mm', 'm²', 5.1), ALU(null, 'VD-LAM8', 'Vidro laminado 8 mm', 'm²', 2.4),
        PVC2(null, 'VD-LAM8', 'Vidro laminado 8 mm', 'm²', 1.6),
    ],
    VEDACAO: [PVC('ES12', 'ES12/WOLFF', 'Escova de vedação', 'm', 40.0), ALU('BR07', 'BR07/VEZA', 'Borracha EPDM', 'm', 26.5)],
    // 26/12/2026: a obra tem PORTAS INTERNAS (a quarta precificação, de família PORTA_INTERNA_MJ): no quadro, a coluna "Portas internas"
    PORTA: [PORTA('PI-80', 'PI-80/MJ', 'Folha de porta interna 80 × 210 — branca', 'un', 3), PORTA('BT-80', 'BT-80/MJ', 'Batente de porta interna 80 — branco', 'un', 3)],
    // o MARCO das portas internas (26/12/2026: "Marco entra na mesma categoria das portas internas")
    MARCO: [PORTA('MC-80', 'MC-80/MJ', 'Marco de porta interna 80 — branco', 'un', 3)],
}
/** As colunas do quadro em que a obra 10 tem material: a PORTA vai para a coluna da família (`colunaDeExibicao`). */
function colunasDaObra10(): string[] {
    const c = new Set<string>()
    for (const [categoria, materiais] of Object.entries(MATERIAIS_DA_OBRA_10)) {
        for (const m of materiais) { const e = colunaDeExibicao(categoria, m.familia); if (e.coluna) c.add(e.coluna) }
    }
    return [...c].sort()
}
/** Os rótulos das famílias do exemplo (os do catálogo de famílias em produção). */
export const FAMILIAS_DO_EXEMPLO = [{ chave: 'PVC', rotulo: 'PVC Wolff' }, { chave: 'ALUMINIO', rotulo: 'Alumínio VEZA' }, { chave: 'PORTA_INTERNA_MJ', rotulo: 'Porta Interna MJ' }]
/** Os materiais de uma obra do exemplo numa categoria: a obra 10 tem a lista; as outras, não (sem precificação I.A.). */
export function materiaisDoExemplo(vendaId: string, categoria: string) {
    if (vendaId !== idDoExemplo(10)) {
        return { materiais: [] as MaterialDeExemplo[], itensSemCalculo: ['as vendas de exemplo, fora a EX-10, não têm precificação I.A.: sem lista de materiais'], semCategoria: [] as string[], familias: FAMILIAS_DO_EXEMPLO, precificacoes: [] as PrecificacaoDoExemplo[] }
    }
    // o pedido também tem um item manual (não é precificação I.A.): nomeado à parte, sem materiais
    // a coluna de porta lê a PORTA, só da família daquela coluna (o mesmo filtro do servidor)
    const materiais = categoriasDoCatalogo(categoria).flatMap((cat) => (MATERIAIS_DA_OBRA_10[cat] ?? [])
        .filter((m) => colunaDeExibicao(cat, m.familia).coluna === categoria).map((m) => ({ ...m, parte: parteDaColunaDePorta(categoria, cat) })))
    // as precificações com material nesta coluna, pelo número (o servidor as lê do orçamento I.A.); no exemplo o id não é de orçamento nenhum, e o
    // botão do PDF fica desligado ("PDF disponível nos dados reais")
    const origens = [...new Set(materiais.map((m) => m.origem))].sort((a, b) => Number(a.slice(3)) - Number(b.slice(3)))
    const precificacoes: PrecificacaoDoExemplo[] = origens.map((origem) => {
        const familia = materiais.find((m) => m.origem === origem)?.familia ?? null
        return { orcamentoId: `exemplo-${origem}`, origem, numero: origem.slice(3), cliente: 'Cliente Exemplo 10', familia }
    })
    return { materiais: [...materiais], itensSemCalculo: ['Instalação e arremates (produto manual)'], semCategoria: [] as string[], familias: FAMILIAS_DO_EXEMPLO, precificacoes }
}
type PrecificacaoDoExemplo = { orcamentoId: string; origem: string; numero: string; cliente: string | null; familia: string | null }

/**
 * Os estados iniciais (relativos a hoje): a venda 1 toda recebida; na 2 o perfil comprado com o recebimento vencido; na 3 o perfil com a compra
 * vencida e não comprado; comprados e recebidos espalhados; o resto não comprado.
 */
export function registrosDoExemplo(hoje: string): RegistroDoPedido[] {
    const antes = (d: number) => diasAntes(hoje, d)
    const rec = (n: number, categoria: string, compra: number, receb: number): RegistroDoPedido =>
        ({ vendaId: id(n), categoria, status: 'RECEBIDO', compradoEm: antes(compra), recebidoEm: antes(receb) })
    const comp = (n: number, categoria: string, compra: number): RegistroDoPedido =>
        ({ vendaId: id(n), categoria, status: 'COMPRADO', compradoEm: antes(compra), recebidoEm: null })
    return [
        ...CATEGORIAS_DAS_OBRAS[1].map((c) => rec(1, c, 60, 40)),
        comp(2, 'PERFIL', 50), rec(2, 'VIDRO', 15, 5), comp(2, 'FERRAGENS', 8),
        rec(3, 'FERRAGENS', 12, 2),
        comp(4, 'PERFIL', 3), comp(4, 'VIDRO', 1),
    ]
}

/** As células (venda × categoria) do exemplo, pelo MESMO montador dos dados reais. */
export function pedidosDoExemplo(
    hoje: string, registros: readonly RegistroDoPedido[] = registrosDoExemplo(hoje), fins: FinsDoExemplo = finsDoExemplo(hoje), adicionais: AdicionaisDoExemplo = adicionaisDoExemplo(hoje),
): PedidoDeCompra[] {
    return montarPedidos(obrasDoExemplo(hoje, fins, adicionais), COLUNAS, PRAZOS_DO_EXEMPLO, registros, hoje)
}

/** O quadro do exemplo, na forma que as duas telas recebem da rota (o mesmo de `lerQuadroDoPcp`). */
/**
 * A OBRA FINALIZADA do exemplo (27/12/2026): a 11, pronta, que começa na aba Finalizados — fora das dez do quadro. Reaberta, ela entra no quadro
 * como qualquer outra (sem compra marcada).
 */
export const N_DA_OBRA_FINALIZADA = 11
function obraFinalizadaDoExemplo(hoje: string): ObraDoPcp {
    const n = N_DA_OBRA_FINALIZADA
    return { vendaId: id(n), codigoDaVenda: `EX-${n}`, cliente: `Cliente Exemplo ${n}`, entrega: diasAntes(hoje, -6), diasInstalacao: 3, itens: [], categoriasComMaterial: ['PERFIL', 'VIDRO'], portasSemTipo: [], fimProducaoManual: null, adicional: null }
}
/** As produções finalizadas do exemplo (venda → quando e quem): a obra 11, finalizada ontem às 17h. */
export type FinalizadasDoExemplo = Record<string, ProducaoFinalizada>
export function finalizadasDoExemplo(hoje: string): FinalizadasDoExemplo {
    return { [id(N_DA_OBRA_FINALIZADA)]: { em: `${diasAntes(hoje, 1)}T20:00:00.000Z`, por: 'Usuário do exemplo' } }
}
/** Finalizar ou reabrir no exemplo: só o mapa local (a obra tem de ser do exemplo). */
export function finalizarNoExemplo(finalizadas: FinalizadasDoExemplo, vendaId: string, finalizada: boolean, agora: Date = new Date()):
    { ok: true; finalizadas: FinalizadasDoExemplo; erro?: undefined } | { ok: false; erro: string; finalizadas?: undefined } {
    if (![...OBRAS.map(({ n }) => n), N_DA_OBRA_FINALIZADA].some((n) => id(n) === vendaId)) return { ok: false, erro: 'A venda não é uma obra do exemplo.' }
    const resto = { ...finalizadas }
    delete resto[vendaId]
    return { ok: true, finalizadas: finalizada ? { ...resto, [vendaId]: { em: agora.toISOString(), por: 'Você (exemplo)' } } : resto }
}

export function quadroDoExemplo(
    hoje: string, registros: readonly RegistroDoPedido[] = registrosDoExemplo(hoje), fins: FinsDoExemplo = finsDoExemplo(hoje), adicionais: AdicionaisDoExemplo = adicionaisDoExemplo(hoje),
    finalizadas: FinalizadasDoExemplo = finalizadasDoExemplo(hoje),
) {
    // as finalizadas saem do quadro (e do PCP) e vão para a aba Finalizados, pelo MESMO separador do servidor
    const todas = [...obrasDoExemplo(hoje, fins, adicionais), obraFinalizadaDoExemplo(hoje)].map((o) => ({ ...o, producaoFinalizada: finalizadas[o.vendaId] ?? null }))
    const separadas = separarFinalizadas(todas)
    return {
        hoje,
        categorias: CATEGORIAS_DO_EXEMPLO,
        colunas: COLUNAS,
        prazos: PRAZOS_DO_EXEMPLO,
        obras: separadas.noQuadro,
        pedidos: montarPedidos(separadas.noQuadro, COLUNAS, PRAZOS_DO_EXEMPLO, registros, hoje),
        finalizadas: separadas.finalizadas,
        estrutura: { previsao: true, prazos: true, cotacao: true, pedidos: true, instalacao: true, fimManual: true, finalizacao: true },
        avisos: [] as string[],
        podeEditar: true,
    }
}

/** A ação no exemplo: a MESMA transição da rota (`proximoEstado`), aplicada só à lista local. */
export function agirNoExemplo(registros: readonly RegistroDoPedido[], acao: AcaoValidada, adicionais: AdicionaisDoExemplo): { ok: true; registros: RegistroDoPedido[]; erro?: undefined } | { ok: false; erro: string; registros?: undefined } {
    // o ADICIONAL sem item escrito: a MESMA recusa da rota
    if (acao.categoria === CATEGORIA_ADICIONAL && !adicionais[acao.vendaId]) return { ok: false, erro: RECUSA_DO_ADICIONAL_SEM_ITEM }
    const atual = registros.find((r) => r.vendaId === acao.vendaId && r.categoria === acao.categoria)
    const t = proximoEstado(atual ? { status: atual.status, compradoEm: atual.compradoEm, recebidoEm: atual.recebidoEm } : { status: 'ABERTO', compradoEm: null, recebidoEm: null }, acao)
    if (!t.ok) return { ok: false, erro: t.erro }
    const novo: RegistroDoPedido = { vendaId: acao.vendaId, categoria: acao.categoria, ...t.estado }
    return { ok: true, registros: [...registros.filter((r) => r !== atual), novo] }
}

/** O fim manual no exemplo: a MESMA recusa da rota (`recusaDoFimManual`), aplicada só ao mapa local; nulo volta à calculada. */
export function fimManualNoExemplo(hoje: string, fins: FinsDoExemplo, vendaId: string, data: string | null): { ok: true; fins: FinsDoExemplo; erro?: undefined } | { ok: false; erro: string; fins?: undefined } {
    const obra = obrasDoExemplo(hoje, fins).find((o) => o.vendaId === vendaId)
    if (!obra) return { ok: false, erro: 'A venda não é uma obra do exemplo.' }
    if (data === null) {
        const resto = { ...fins }
        delete resto[vendaId]
        return { ok: true, fins: resto }
    }
    const recusa = recusaDoFimManual(data, obra.entrega)
    return recusa ? { ok: false, erro: recusa } : { ok: true, fins: { ...fins, [vendaId]: data } }
}

/** O item adicional no exemplo: a MESMA validação da rota (`validarAdicional`), gravada só no mapa local. */
export function adicionalNoExemplo(adicionais: AdicionaisDoExemplo, corpo: unknown): { ok: true; adicionais: AdicionaisDoExemplo; erro?: undefined } | { ok: false; erro: string; adicionais?: undefined } {
    const v = validarAdicional(corpo)
    if (!v.ok) return { ok: false, erro: v.erro }
    if (!OBRAS.some(({ n }) => id(n) === v.vendaId)) return { ok: false, erro: 'A venda não é uma obra do exemplo.' }
    return { ok: true, adicionais: { ...adicionais, [v.vendaId]: v.item } }
}
