/**
 * O CADASTRO FISCAL NA TELA (dono do produto, 29/12/2026). A rede é fingida (o `fetch` global responde pelas rotas do servidor):
 *  - o bloco fiscal do cliente (ficha e cadastro rápido do orçamento): a busca do CEP preenche o código IBGE; a IE que não confere pela UF
 *    é recusada; o contribuinte sem IE é recusado; o indicador de IE não tem padrão;
 *  - o mapeamento único dos dados fiscais do cliente para as colunas (o da ficha e o do orçamento);
 *  - a categoria mostra a SUGESTÃO do NCM rotulada e não a aplica sozinha;
 *  - o painel "Pronto para emitir" mostra o percentual e o link para corrigir o cliente;
 *  - a nota mostra de onde veio o CFOP e aceita o escolhido.
 * Dados fictícios.
 */
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { Form } from 'antd'
import { BlocoFiscalDoCliente } from '@/page-parts/clientes/bloco-fiscal-do-cliente.component'
import { CategoriasFiscais, ProntoParaEmitir } from '@/page-parts/fiscal/configuracao-fiscal.component'
import { colunasFiscaisDoCliente, errosDoClienteFiscal } from '@/utils/fiscal/cliente-para-gravar'
import { montarRascunho } from '@/utils/nfe/rascunho-da-nfe'
import { dados, CLIENTE_RS_PESSOA } from './fixtures/nfe-rascunho-ficticio'

Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({ matches: /min-width/.test(query), media: query, onchange: null as unknown, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }),
})
jest.mock('next/link', () => ({ __esModule: true, default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }))

const respostas: Record<string, unknown> = {}
const pedidos: string[] = []
beforeEach(() => {
    pedidos.length = 0
    global.fetch = jest.fn(async (url: string) => {
        pedidos.push(url)
        const chave = Object.keys(respostas).find((k) => url.startsWith(k))
        return { ok: !!chave, status: chave ? 200 : 404, json: async () => (chave ? respostas[chave] : { error: 'não encontrado' }) }
    }) as unknown as typeof fetch
})

async function montar(no: React.ReactElement) {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- createRoot puro: o act aplica a renderização
    await act(async () => { root.render(no) })
    return { host, texto: () => (host.textContent || '').replace(/\u00a0/g, ' '), desmontar: () => { act(() => { root.unmount() }); host.remove() } }
}
const clicar = async (el: Element | null | undefined) => { if (!el) throw new Error('elemento ausente'); await act(async () => { (el as HTMLElement).click() }) }
const botao = (host: HTMLElement, texto: string) => [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes(texto))

function ComOForm({ aoPronto }: { aoPronto: (f: ReturnType<typeof Form.useForm>[0]) => void }) {
    const [form] = Form.useForm()
    aoPronto(form)
    return <Form form={form}><BlocoFiscalDoCliente tipoDoCliente="PJ" /></Form>
}

describe('o bloco fiscal do cliente', () => {
    it('a busca do CEP preenche o endereço e o código IBGE (pela rota do servidor, com só o CEP)', async () => {
        respostas['/api/fiscal/consulta/cep'] = { endereco: { cep: '01310-100', logradouro: 'Avenida Paulista', complemento: null, bairro: 'Bela Vista', municipio: 'São Paulo', uf: 'SP', codigoMunicipio: '3550308' } }
        let form!: ReturnType<typeof Form.useForm>[0]
        const t = await montar(<ComOForm aoPronto={(f) => { form = f }} />)
        await act(async () => { form.setFieldsValue({ cep: '01310-100' }) })
        await clicar(t.host.querySelector('button[aria-label="Buscar o CEP"]'))
        expect(pedidos).toEqual(['/api/fiscal/consulta/cep?cep=01310100'])
        expect(form.getFieldsValue(['street', 'neighborhood', 'city', 'state_code', 'codigo_municipio_ibge'])).toEqual({ street: 'Avenida Paulista', neighborhood: 'Bela Vista', city: 'São Paulo', state_code: 'SP', codigo_municipio_ibge: '3550308' })
        t.desmontar()
    })
    it('a IE que não confere pela UF é recusada; o contribuinte sem IE também; o indicador de IE começa sem resposta', async () => {
        let form!: ReturnType<typeof Form.useForm>[0]
        const t = await montar(<ComOForm aoPronto={(f) => { form = f }} />)
        expect(form.getFieldValue('ind_ie_dest')).toBeUndefined()
        await act(async () => { form.setFieldsValue({ state_code: 'SP', ie: '110042490115' }) })
        let erro: { errorFields?: Array<{ errors: string[] }> } = {}
        await act(async () => { await form.validateFields().catch((e) => { erro = e }) })
        expect(erro.errorFields?.[0].errors).toEqual(['IE de SP: o 2º dígito verificador não confere (calculado 4, informado 5)'])
        await act(async () => { form.setFieldsValue({ ie: '', ind_ie_dest: 1 }) })
        erro = {}
        await act(async () => { await form.validateFields().catch((e) => { erro = e }) })
        expect(erro.errorFields?.[0].errors).toEqual(['O contribuinte (indicador 1) precisa da IE'])
        await act(async () => { form.setFieldsValue({ ie: '110.042.490.114' }) })
        await act(async () => { await form.validateFields() })
        t.desmontar()
    })
})

describe('os dados fiscais do cliente — um mapeamento para a ficha e para o cadastro rápido do orçamento', () => {
    it('grava as colunas da NF-e; o indicador não respondido fica nulo; o endereço antigo é composto do estruturado', () => {
        expect(colunasFiscaisDoCliente({ customer_type: 'PJ', document: '11.444.777/0001-61', ind_ie_dest: undefined as unknown as null, ie: ' 110042490114 ', cep: '01310100', street: 'Avenida Paulista', number: '1000', neighborhood: 'Bela Vista', state_code: 'sp', codigo_municipio_ibge: '3550308' }))
            .toEqual({ customer_type: 'PJ', is_pj: true, document: '11.444.777/0001-61', ind_ie_dest: null, ie: '110042490114', cep: '01310-100', street: 'Avenida Paulista', number: '1000', neighborhood: 'Bela Vista', state_code: 'SP', codigo_municipio_ibge: '3550308', address: 'Avenida Paulista, 1000 - Bela Vista' })
    })
    it('recusa o CNPJ e a IE que não conferem, e o IBGE de outra UF', () => {
        expect(errosDoClienteFiscal({ customer_type: 'PJ', document: '11.444.777/0001-62', state_code: 'SP', ie: '110042490115', codigo_municipio_ibge: '4314902' })).toEqual([
            'CNPJ inválido (os dígitos verificadores não conferem)', 'inscrição estadual: IE de SP: o 2º dígito verificador não confere (calculado 4, informado 5)', 'o código IBGE 4314902 não é de município de SP (começaria por 35)',
        ])
        expect(errosDoClienteFiscal({ customer_type: 'PF', document: '529.982.247-25', ind_ie_dest: 9 })).toEqual([])
    })
})

describe('a categoria', () => {
    it('mostra a sugestão do NCM rotulada como sugestão, e não a aplica sozinha', async () => {
        respostas['/api/fiscal/cadastro/categorias'] = { categorias: [{ id: 'c1', nome: 'Janelas PVC', valores: {}, produtos: 3 }] }
        const t = await montar(<CategoriasFiscais podeEditar />)
        expect(t.texto()).toContain('vazio')
        await clicar(botao(t.host, 'Classificar'))
        const corpo = (document.body.textContent ?? '').replace(/\u00a0/g, ' ')
        expect(corpo).toContain('Sugestão (não aplicada): NCM 3925.20.00')
        const ncm = document.body.querySelector('.ant-drawer input') as HTMLInputElement
        expect(ncm.value).toBe('')
        await clicar(botao(document.body, 'Usar a sugestão'))
        expect((document.body.querySelector('.ant-drawer input') as HTMLInputElement).value).toBe('39252000')
        t.desmontar()
    })
})

describe('o painel "Pronto para emitir"', () => {
    it('mostra os percentuais e o link para corrigir o cliente', async () => {
        respostas['/api/fiscal/cadastro/painel'] = {
            empresa: { completa: false, faltas: [{ campo: 'cMun', oQue: 'falta o código IBGE do município da empresa (7 dígitos)' }] },
            clientes: { total: 4, completos: 1, percentual: 25, pendentes: [{ id: 'cli-9', nome: 'Maria Ficticia', faltas: ['falta o indicador de IE do cliente: contribuinte (1), isento (2) ou não contribuinte (9)'] }] },
            produtos: { total: 0, completos: 0, percentual: null, pendentes: [] }, pronto: false, categoriaAusente: false,
        }
        const t = await montar(<ProntoParaEmitir irPara={() => {}} />)
        expect(t.texto()).toContain('Ainda falta cadastro para emitir a primeira nota.')
        expect(t.texto()).toContain('cMun: falta o código IBGE do município da empresa (7 dígitos)')
        expect(t.texto()).toContain('25%')
        expect(t.texto()).toContain('1 de 4 completos')
        expect(t.texto()).toContain('0 de 0 completos')
        expect(t.host.querySelector('a[href="/clientes/cli-9?aba=dados&editar=1"]')).not.toBeNull()
        t.desmontar()
    })
})

describe('o CFOP na nota', () => {
    it('vem da regra com a descrição, e o escolhido na nota vence (e diz o que a regra daria)', () => {
        const venda = { ...dados().venda, itens: [dados().venda.itens[0]] }
        const pf = montarRascunho({ ...dados(), destinatario: { ...CLIENTE_RS_PESSOA, uf: 'SC', codigoMunicipio: '4205407', municipio: 'Florianópolis' }, venda }, { indPres: 9, destinatario: { indIEDest: 9 } }, '2026-12-29')
        expect([pf.rascunho.itens[0].cfop, pf.rascunho.itens[0].cfopOrigem]).toEqual(['6107', { tipo: 'REGRA', descricao: 'Venda de produção do estabelecimento, destinada a não contribuinte' }])
        const escolhido = montarRascunho({ ...dados(), venda }, { indPres: 9, cfopPorItem: { 'si-1': '6116' } }, '2026-12-29')
        expect([escolhido.rascunho.itens[0].cfop, escolhido.rascunho.itens[0].cfopOrigem]).toEqual(['6116', { tipo: 'ESCOLHA', regra: '6101' }])
        const torto = montarRascunho({ ...dados(), venda }, { indPres: 9, cfopPorItem: { 'si-1': '5101' } }, '2026-12-29')
        expect(torto.pendencias.find((p) => p.campo === 'Item 1 · CFOP')?.oQue).toBe('o CFOP escolhido 5101 é de operação interna, e a nota é interestadual')
    })
})
