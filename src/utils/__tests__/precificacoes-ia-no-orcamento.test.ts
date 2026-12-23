import { clienteDasPrecificacoes, ehPrecificacaoIA, precificacoesDisponiveis, secoesComAsTabelas, tabelasQueOUsuarioVe } from '@/utils/precificacoes-ia-no-orcamento'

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

    it('lista as do vendedor, da mais nova à mais antiga, sem as que já estão nos itens nem os produtos comuns', () => {
        const produtos = [P('a', 'IA-9', 'T1'), P('b', 'IA-24', 'T1'), P('c', 'IA-14', 'T2'), P('d', 'X-1', 'T1'), P('e', 'IA-30', 'T1')]
        const r = precificacoesDisponiveis(produtos, ['T1', 'T2'], ['e', null])
        expect(r.disponiveis.map((d) => d.id)).toEqual(['b', 'c', 'a'])
        expect(r.disponiveis[0]).toEqual({ id: 'b', rotulo: 'prod b', valor: 100, tabelaId: 'T1' })
        expect(r.foraDasTabelas).toBe(0)
    })

    it('conta, sem listar, as que estão em tabela de outro vendedor ou sem tabela', () => {
        const r = precificacoesDisponiveis([P('a', 'IA-1', 'T1'), P('b', 'IA-2', 'OUTRA'), P('c', 'IA-3', null)], ['T1'], [])
        expect(r.disponiveis.map((d) => d.id)).toEqual(['a'])
        expect(r.foraDasTabelas).toBe(2)
    })

    it('preço ausente fica ausente, nunca zero', () => {
        const r = precificacoesDisponiveis([P('a', 'IA-1', 'T1', null), { ...P('b', 'IA-2', 'T1'), sale_price: '' }], ['T1'], [])
        expect(r.disponiveis.map((d) => d.valor)).toEqual([null, null])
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
    it('a lista sai das tabelas do vendedor do orçamento, filtradas pelo usuário — TODAS, nos itens ou não', () => {
        const lista = fonte.slice(fonte.indexOf('const todasAsPrecificacoes = '), fonte.indexOf('const todasAsPrecificacoes = ') + 600)
        expect(lista).toContain('tabelasQueOUsuarioVe(empProductTables')
        expect(lista).toContain('selectedEmployeeId')
        expect(lista).toContain('vendedorId: currentUser?.employee_id')
        expect(lista).toContain('[],\n    ).disponiveis')
    })
    it('o seletor mora DENTRO da seção da tabela de produtos, e a seleção é o conjunto de linhas', () => {
        expect(fonte).toContain('opcoes={precificacoesDaTabela(section.tableId!)}')
        expect(fonte).toContain('selecionadas={precificacoesNaSecao(section.tableId!)}')
        expect(fonte).toContain('onTrocar={(ids) => trocarPrecificacoes(section.tableId!, ids)}')
        expect(fonte.match(/<SeletorDePrecificacoes/g)).toHaveLength(1)
        const t = corpo('trocarPrecificacoes')
        // as que entram viram linhas pelo caminho de sempre; as que saem tiram as linhas DELAS, só nesta tabela
        expect(t).toContain('if (entram.length) void handleAddPrecificacoes(entram)')
        expect(t).toContain('!(i.commission_table_id === tableId && i.product_id && saem.includes(i.product_id))')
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
