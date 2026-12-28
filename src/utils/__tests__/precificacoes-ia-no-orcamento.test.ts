import {
    clienteDasPrecificacoes, ehPrecificacaoIA, FRASE_ATUALIZANDO, FRASE_TABELA_DE_OUTRO_VENDEDOR, opcoesDasPrecificacoes, precificacoesSemProdutoEmDia, secoesComAsTabelas, tabelasQueOUsuarioVe,
} from '@/utils/precificacoes-ia-no-orcamento'

const P = (id: string, code: string | null, tabela: string | null, preco: number | null = 100, name = `prod ${id}`) =>
    ({ id, code, name, sale_price: preco, commission_table_id: tabela })

describe('as precificações I.A. no Novo Orçamento', () => {
    it('só o código IA-<número> é precificação I.A.', () => {
        expect(ehPrecificacaoIA({ code: 'IA-24' })).toBe(true)
        expect(ehPrecificacaoIA({ code: ' IA-7 ' })).toBe(true)
        expect(ehPrecificacaoIA({ code: 'IA-' })).toBe(false)
        expect(ehPrecificacaoIA({ code: 'IA-24X' })).toBe(false)
        expect(ehPrecificacaoIA({ code: 'PIA-24' })).toBe(false)
        expect(ehPrecificacaoIA({ code: null })).toBe(false)
    })

    // 23/12/2026, o dono do produto: "Essa parte que não virou produto, que não está disponível para seleção, não pode existir." Sem produto, ou com
    // ele desatualizado, a opção NÃO é bloqueada: o servidor grava o produto. Bloqueia só a recusa do gravador (com a frase dela), o lote em curso,
    // e o produto em dia numa tabela que o orçamento não mostra.
    const LISTA = [
        { orcamentoId: 'o24', codigo: 'IA-24', numeroExibido: '43-ALU', cliente: 'Anderson', valorVenda: 41102.04 },
        { orcamentoId: 'o23', codigo: 'IA-23', numeroExibido: '43-POR', cliente: 'Anderson', valorVenda: 17471.43 },
        { orcamentoId: 'o22', codigo: 'IA-22', numeroExibido: '43-PVC', cliente: 'Anderson', valorVenda: 48491.01 },
        { orcamentoId: 'o14', codigo: 'IA-14', numeroExibido: '30-PVC', cliente: 'Marcelo', valorVenda: 103832.95 },
        { orcamentoId: 'o9', codigo: 'IA-9', numeroExibido: '9', cliente: 'Evandro', valorVenda: 100 },
        { orcamentoId: 'o8', codigo: 'IA-8', numeroExibido: '8', cliente: 'Cristiano', valorVenda: 100 },
    ]
    const PRODUTOS = [
        P('p24', 'IA-24', 'T1', 41102.04), P('p22', 'IA-22', 'T1', 48491.01 + 0.005), P('p14', 'IA-14', 'T1', 98543.35),
        P('p9', 'IA-9', 'OUTRA', 100), P('p8', 'IA-8', 'T1', null), P('x', 'X-1', 'T1', 1),
    ]
    it('TODAS as precificações viram opção; a sem produto e a desatualizada NÃO são bloqueadas: escolhidas, o servidor grava o produto', () => {
        const o = opcoesDasPrecificacoes(LISTA, PRODUTOS, ['T1'])
        expect(o.map((x) => x.orcamentoId)).toEqual(['o24', 'o23', 'o22', 'o14', 'o9', 'o8'])
        expect(o[0]).toEqual({ ...LISTA[0], rotulo: '43-ALU — Anderson', produtoId: 'p24', tabelaId: 'T1', bloqueio: null, gerar: false })
        // sem produto: escolhível, e escolhê-la GERA
        expect([o[1].bloqueio, o[1].gerar, o[1].produtoId]).toEqual([null, true, null])
        // meio centavo de diferença é arredondamento: em dia
        expect([o[2].bloqueio, o[2].gerar]).toEqual([null, false])
        // com outro preço, ou sem preço: desatualizado — escolhível, e escolhê-la GERA (o servidor atualiza o mesmo produto)
        expect([o[3].bloqueio, o[3].gerar, o[3].produtoId]).toEqual([null, true, 'p14'])
        expect([o[5].bloqueio, o[5].gerar]).toEqual([null, true])
        // em dia, mas na tabela de outro vendedor: bloqueada com o porquê
        expect([o[4].bloqueio, o[4].gerar]).toEqual([FRASE_TABELA_DE_OUTRO_VENDEDOR, false])
        // nenhuma diz "ainda não virou produto"
        expect(o.some((x) => /virou produto/.test(x.bloqueio ?? ''))).toBe(false)
    })
    it('só a RECUSA do gravador bloqueia (com a frase dela); e, enquanto o lote grava, as que ele grava dizem que está atualizando', () => {
        const recusas = new Map([['o23', 'o preço não se forma: falta a carga horária da equipe produtiva']])
        const o = opcoesDasPrecificacoes(LISTA, PRODUTOS, ['T1'], { recusas })
        expect([o[1].bloqueio, o[1].gerar]).toEqual(['o preço não se forma: falta a carga horária da equipe produtiva', false])
        // a recusa de uma precificação cujo produto já está em dia não a bloqueia (o produto é o que entra)
        expect(opcoesDasPrecificacoes(LISTA, PRODUTOS, ['T1'], { recusas: new Map([['o24', 'x']]) })[0].bloqueio).toBeNull()
        const a = opcoesDasPrecificacoes(LISTA, PRODUTOS, ['T1'], { atualizando: true })
        expect([a[1].bloqueio, a[3].bloqueio, a[5].bloqueio]).toEqual([FRASE_ATUALIZANDO, FRASE_ATUALIZANDO, FRASE_ATUALIZANDO])
        expect([a[0].bloqueio, a[2].bloqueio]).toEqual([null, null])
    })
    it('o lote leva as sem produto e as desatualizadas (sem preço, ou mais de um centavo de diferença) — e só elas', () => {
        expect(precificacoesSemProdutoEmDia(LISTA, PRODUTOS)).toEqual(['o23', 'o14', 'o8'])
        expect(precificacoesSemProdutoEmDia(LISTA, [])).toEqual(LISTA.map((p) => p.orcamentoId))
        expect(precificacoesSemProdutoEmDia([{ ...LISTA[0], valorVenda: 41102.06 }], PRODUTOS)).toEqual(['o24'])
        expect(precificacoesSemProdutoEmDia([{ ...LISTA[0], valorVenda: 41102.05 }], PRODUTOS)).toEqual([])
    })

    it('23/12/2026 — o NOME também conta: o produto com o nome antigo está desatualizado (vai ao lote, e escolhê-lo grava de novo)', () => {
        const comNome = [{ ...LISTA[0], nomeDoProduto: '43-ALU — Anderson' }]
        const antigo = [{ ...P('p24', 'IA-24', 'T1', 41102.04), name: 'Orçamento I.A. Nº 24 — Anderson' }]
        expect(precificacoesSemProdutoEmDia(comNome, antigo)).toEqual(['o24'])
        expect(opcoesDasPrecificacoes(comNome, antigo, ['T1'])[0]).toEqual(expect.objectContaining({ bloqueio: null, gerar: true }))
        const novo = [{ ...antigo[0], name: ' 43-ALU — Anderson ' }]
        expect(precificacoesSemProdutoEmDia(comNome, novo)).toEqual([])
        expect(opcoesDasPrecificacoes(comNome, novo, ['T1'])[0]).toEqual(expect.objectContaining({ bloqueio: null, gerar: false, produtoId: 'p24' }))
    })
    it('o produto em dia sem tabela é de outro vendedor; sem tabela visível, nenhuma entra', () => {
        const lista = [{ orcamentoId: 'o1', codigo: 'IA-1', numeroExibido: '1', cliente: 'A', valorVenda: 10 }]
        expect(opcoesDasPrecificacoes(lista, [P('p1', 'IA-1', null, 10)], ['T1'])[0].bloqueio).toBe(FRASE_TABELA_DE_OUTRO_VENDEDOR)
        expect(opcoesDasPrecificacoes(lista, [P('p1', 'IA-1', 'T1', 10)], [])[0].bloqueio).toBe(FRASE_TABELA_DE_OUTRO_VENDEDOR)
        expect(opcoesDasPrecificacoes(lista, [{ ...P('p1', 'IA-1', 'T1'), sale_price: '' }], ['T1'])[0]).toEqual(expect.objectContaining({ bloqueio: null, gerar: true }))
    })

    it('a tabela nova ocupa a seção vazia, depois ganha seção no fim; a que já tem seção fica', () => {
        const s = secoesComAsTabelas([{ key: 'ts-0', tableId: 'T1' }, { key: 'ts-1', tableId: null }], ['T1', 'T2', 'T3'], (i) => `n${i}`)
        expect(s).toEqual([{ key: 'ts-0', tableId: 'T1' }, { key: 'ts-1', tableId: 'T2' }, { key: 'n0', tableId: 'T3' }])
    })

    it('não altera as seções recebidas', () => {
        const antes = [{ key: 'ts-0', tableId: null as string | null }]
        secoesComAsTabelas(antes, ['T1'], () => 'x')
        expect(antes[0].tableId).toBeNull()
    })
})

describe('o vendedor só vê as precificações dele', () => {
    it('administrador vê as do vendedor escolhido no orçamento', () => {
        expect(tabelasQueOUsuarioVe(['T1'], 'E2', { administrador: true, vendedorId: 'E1' })).toEqual(['T1'])
        expect(tabelasQueOUsuarioVe(['T1'], 'E2', { administrador: true, vendedorId: null })).toEqual(['T1'])
    })
    it('vendedor vê as dele quando o orçamento é dele', () => {
        expect(tabelasQueOUsuarioVe(['T1', 'T2'], 'E1', { administrador: false, vendedorId: 'E1' })).toEqual(['T1', 'T2'])
    })
    it('vendedor não vê as de outro vendedor, nem sem vendedor próprio', () => {
        expect(tabelasQueOUsuarioVe(['T1'], 'E2', { administrador: false, vendedorId: 'E1' })).toEqual([])
        expect(tabelasQueOUsuarioVe(['T1'], undefined, { administrador: false, vendedorId: undefined })).toEqual([])
        expect(tabelasQueOUsuarioVe(['T1'], null, { administrador: false, vendedorId: null })).toEqual([])
    })
})

// A FIAÇÃO NA PÁGINA, pela leitura do fonte: `pages/orcamentos/index.tsx` não monta no jsdom (o PDF derruba o canvas — ver
// `o-novo-orcamento-vem-com-o-cliente.test.tsx`). O que se confere é que a regra acima é a que a página usa, e por UM caminho de item.
describe('a fiação no Novo Orçamento', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fonte: string = require('fs').readFileSync(require('path').join(process.cwd(), 'src/pages/orcamentos/index.tsx'), 'utf8')
    const corpo = (nome: string) => {
        const i = fonte.indexOf(`const ${nome} = `)
        expect(i).toBeGreaterThan(-1)
        return fonte.slice(i, fonte.indexOf('\n    }\n', i))
    }
    it('o "Adicionar Produto" e as precificações I.A. preenchem o item pela MESMA função', () => {
        expect(corpo('handleProductSelect')).toContain('itemComProduto(item, productId)')
        expect(corpo('handleAddPrecificacoes')).toContain('itemComProduto(')
        expect(corpo('handleAddPrecificacoes')).toContain('secoesComAsTabelas(')
        expect(corpo('handleAddPrecificacoes')).toContain('quantity: 1')
    })
    it('as opções são TODAS as precificações da conta, pelo produto numa tabela que o usuário vê, com o estado da gravação dos produtos', () => {
        const o = fonte.slice(fonte.indexOf('const tabelasVistasPeloUsuario = '), fonte.indexOf('const opcoesDePrecificacao = ') + 300)
        expect(o).toContain('opcoesDasPrecificacoes(precificacoesDaConta, products as unknown as ProdutoParaOOrcamento[], tabelasVistasPeloUsuario, gravacaoDosProdutos)')
        expect(o).toContain('tabelasQueOUsuarioVe(empProductTables')
        expect(o).toContain('vendedorId: currentUser?.employee_id')
        // a lista é lida da rota quando o vendedor é escolhido
        expect(fonte).toContain("fetch('/api/orcamentos/precificacoes-ia').then(")
        expect(fonte).toContain('setPrecificacoesDaConta(corpo.precificacoes)')
        // 23/12/2026: ao receber a lista, o LOTE grava os produtos que faltam, e os produtos são relidos
        expect(fonte).toContain('void atualizarProdutosDasPrecificacoes(corpo.precificacoes)')
        const lote = fonte.slice(fonte.indexOf('async function atualizarProdutosDasPrecificacoes'), fonte.indexOf('const trocarPrecificacoes'))
        expect(lote).toContain('precificacoesSemProdutoEmDia(lista, atuais)')
        expect(lote).toContain("fetch('/api/orcamentos/precificacoes-ia/produtos'")
        // TODAS vão ao lote (o servidor decide "em dia" por todos os campos); só as visivelmente desatualizadas esperam
        expect(lote).toContain('const todas = lista.map((p) => p.orcamentoId)')
        expect(lote).toContain('todas.slice(i, i + 50)')
        expect(lote).toContain('atualizando: pendentes.length > 0')
        expect(lote).toContain('await recarregarProdutos()')
        expect(lote).toContain('setGravacaoDosProdutos({ atualizando: false, recusas })')
    })
    it('o seletor aparece UMA vez, na primeira tabela de produtos, e a seleção é o conjunto de linhas', () => {
        expect(fonte.match(/<SeletorDePrecificacoes/g)).toHaveLength(1)
        expect(fonte).toContain('opcoes={opcoesDePrecificacao}')
        expect(fonte).toContain('selecionadas={precificacoesNasLinhas}')
        expect(fonte).toContain("?.type === 'PRODUCT')?.key === section.key")
        expect(fonte).toContain('atualizando={gravacaoDosProdutos.atualizando}')
        const t = corpo('trocarPrecificacoes')
        // só a escolhível entra (bloqueada nunca), pelo caminho de sempre; a que sai tira a linha dela
        expect(t).toContain('o.bloqueio === null && !o.gerar && o.produtoId && ids.includes(o.produtoId)')
        expect(t).toContain('void handleAddPrecificacoes(entram.map(')
        expect(t).toContain('!(i.product_id && saem.includes(i.product_id))')
        // a escolhida sem produto em dia: a rota grava, os produtos são relidos, e a linha entra com o produto RELIDO; a recusa fica na opção
        expect(t).toContain("fetch('/api/orcamentos/precificacoes-ia/produto'")
        expect(t).toContain('const relidos = (await recarregarProdutos()) ?? products')
        expect(t).toContain('void handleAddPrecificacoes(naTabela.map(')
        expect(t).toContain(', relidos)')
        expect(t).toContain('recusas.set(o.orcamentoId, corpo.error')
    })
    it('a ordem do formulário: vendedor → produtos e precificações → … → cliente logo acima do pagamento (23/12/2026)', () => {
        const i = fonte.indexOf("title={editingBudgetId ? 'Editar Orçamento' : 'Novo Orçamento'}")
        const pos = (t: string) => { const k = fonte.indexOf(t, i); expect(k).toBeGreaterThan(i); return k }
        const vendedor = pos('label="Vendedor"')
        const produtos = pos('Produtos e Serviços</Divider>')
        const cliente = pos('<Form.Item label="Cliente"')
        const pagamento = pos('name="payment_method" label="Formato de pagamento"') // 24/12/2026: o "método" virou o FORMATO, e o parcelamento vem dentro dele
        expect(vendedor).toBeLessThan(produtos)
        expect(produtos).toBeLessThan(cliente)
        expect(cliente).toBeLessThan(pagamento)
        // nada de outro Form.Item entre o cliente (e os campos dele) e o pagamento além dos do próprio cliente
        expect(fonte.slice(cliente, pagamento)).not.toContain('Divider')
        // 23/12/2026: o respiro entre a decupagem (os blocos da decomposição, logo acima) e o Cliente — desde 24/12/2026 na LINHA do cliente
        // (a origem e o nome lado a lado), que abre logo antes do rótulo
        const linha = fonte.lastIndexOf('<Row', cliente)
        expect(linha).toBeGreaterThan(produtos)
        expect(fonte.slice(linha, cliente)).toContain('data-linha-do-cliente="" style={{ marginTop: 32 }}')
        expect(fonte.slice(linha, cliente)).not.toContain('</Row>')
        expect(fonte.lastIndexOf('<ConsolidatedDREBlock', cliente)).toBeGreaterThan(produtos)
    })
    it('23/12/2026 — o aviso da decupagem: a MESMA montagem com o desconto em zero, só para os produtos de precificação, e o Alert acima do bloco', () => {
        expect(fonte).toContain('const params = buildBudgetDecompositionInput(argumentosDaDecupagem)')
        expect(fonte).toContain("buildBudgetDecompositionInput({ ...argumentosDaDecupagem, discountPct: 0 })")
        expect(fonte).toContain('ehPrecificacao: !!prod && ehPrecificacaoIA(prod), lucroPrecificado: lucroPrecificadoDoProduto(prod, Number(item.quantity) || 0)')
        expect(fonte).toContain('data-aviso-da-decupagem=""')
    })
    it('o vendedor começa pela tabela que tem precificação I.A.', () => {
        expect(fonte).toContain('const firstTable = comPrecificacaoIA || productTables[0] || serviceTables[0]')
        expect(fonte).toContain('ehPrecificacaoIA(p) && p.commission_table_id === t.id')
    })
    it('depois de acrescentar, lê a rota, renomeia o item com o número exibido e carrega o cliente pela regra', () => {
        const c = corpo('handleAddPrecificacoes')
        expect(c).toContain('/api/orcamentos/precificacoes-ia?codigos=')
        expect(c).toContain('product_name: `${lida.numeroExibido} — ${lida.cliente.nome.trim()}`')
        expect(c).toContain('clienteDasPrecificacoes(')
        expect(c).toContain("form.setFieldsValue({ customer_id: decisao.customerId })")
        expect(c).toContain("setCustomerMode('manual')")
    })
})

describe('o cliente que o orçamento carrega das precificações', () => {
    const cad = [{ id: 'c1', name: 'Anderson Mateus Fuhr' }, { id: 'c2', name: 'Maria Souza' }, { id: 'c3', name: 'Maria  Souza' }]
    it('um cadastro com o mesmo nome (sem caixa nem acento): ele', () => {
        expect(clienteDasPrecificacoes([{ nome: 'ANDERSON  mateus fuhr', telefone: null }, { nome: 'Anderson Mateus Fuhr', telefone: null }], cad, false))
            .toEqual({ tipo: 'cadastrado', customerId: 'c1' })
        expect(clienteDasPrecificacoes([{ nome: 'Ánderson Mateus Fuhr', telefone: null }], [{ id: 'c9', name: 'Anderson Mateus Fuhr' }], false))
            .toEqual({ tipo: 'cadastrado', customerId: 'c9' })
    })
    it('nenhum cadastro: cliente novo com o nome e o telefone do levantamento', () => {
        expect(clienteDasPrecificacoes([{ nome: ' Geronimo Silva ', telefone: null }, { nome: 'Geronimo Silva', telefone: '51999990000' }], cad, false))
            .toEqual({ tipo: 'novo', nome: 'Geronimo Silva', telefone: '51999990000' })
        expect(clienteDasPrecificacoes([{ nome: 'Geronimo Silva', telefone: null }], cad, false)).toEqual({ tipo: 'novo', nome: 'Geronimo Silva', telefone: null })
    })
    it('dois cadastros com o nome: nada, e o aviso diz quantos', () => {
        const d = clienteDasPrecificacoes([{ nome: 'Maria Souza', telefone: null }], cad, false)
        expect(d.tipo).toBe('nada')
        expect(d).toEqual({ tipo: 'nada', aviso: 'Há 2 clientes cadastrados com o nome "Maria Souza": escolha o do orçamento.' })
    })
    it('clientes diferentes: nada, e o aviso nomeia os dois', () => {
        const d = clienteDasPrecificacoes([{ nome: 'Ana', telefone: null }, { nome: 'Bia', telefone: null }], cad, false)
        expect(d).toEqual({ tipo: 'nada', aviso: 'As precificações são de clientes diferentes (Ana e Bia): escolha o cliente do orçamento.' })
        const tres = clienteDasPrecificacoes([{ nome: 'Ana', telefone: null }, { nome: 'Bia', telefone: null }, { nome: 'Cid', telefone: null }], cad, false)
        expect(tres.tipo === 'nada' && tres.aviso).toContain('(Ana e Bia e outros)')
    })
    it('orçamento que já tem cliente, ou nenhuma precificação: não mexe', () => {
        expect(clienteDasPrecificacoes([{ nome: 'Anderson Mateus Fuhr', telefone: null }], cad, true)).toEqual({ tipo: 'nada', aviso: null })
        expect(clienteDasPrecificacoes([], cad, false)).toEqual({ tipo: 'nada', aviso: null })
        expect(clienteDasPrecificacoes([{ nome: '  ', telefone: null }], cad, false)).toEqual({ tipo: 'nada', aviso: null })
    })
})
