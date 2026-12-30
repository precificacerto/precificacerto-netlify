/**
 * O CADASTRO FISCAL PARA EMITIR (dono do produto, 29/12/2026: "se está faltando alguma coisa, faça e deixe pronto, para depois só integrar a
 * API do emissor"). As regras puras: a IE pelo dígito de cada UF (os exemplos do SINTEGRA — duas fontes que têm de concordar), o CNPJ pelo
 * dígito, o emitente e o cliente completos (a MESMA regra do rascunho e do painel), o indIEDest sem resposta como falta (nunca 9 por padrão),
 * a classificação do produto herdada da categoria e sobrescrita, e o CFOP pela tabela de regras.
 */
import { validarInscricaoEstadual } from '@/utils/fiscal/inscricao-estadual'
import { crtDoEmitente, faltasDoCliente, faltasDoEmitente, type ClienteParaConferir, type EmitenteParaConferir } from '@/utils/fiscal/emitente-e-destinatario'
import { classificacaoEfetiva, faltasFiscaisDoProduto, normalizarCampoFiscal, validarValoresFiscais, CAMPOS_FISCAIS_DO_PRODUTO_NA_TELA_FISCAL } from '@/utils/fiscal/classificacao-do-produto'
import { cfopPorRegra, validarCfopEscolhido, REGRAS_DE_CFOP } from '@/utils/fiscal/cfop'
import { montarPainel, type ProdutoDoPainel } from '@/utils/fiscal/pronto-para-emitir'
import { montarRascunho } from '@/utils/nfe/rascunho-da-nfe'
import { validarEscolhas } from '@/utils/nfe/validacao-da-nfe'
import { dados, ITEM_ESQUADRIA } from './fixtures/nfe-rascunho-ficticio'

/** Os exemplos das páginas de conferência do SINTEGRA, uma por UF (AM e MS ficam fora: o exemplo não foi conferido na fonte). */
const EXEMPLOS_DO_SINTEGRA: Array<[string, string]> = [
    ['AC', '01.004.823/001-12'], ['AL', '240000048'], ['AP', '030123459'], ['BA', '123456-63'], ['BA', '1000003-06'], ['CE', '06000001-5'],
    ['DF', '07.300001.001-09'], ['ES', '99999999-0'], ['GO', '10.987.654-7'], ['MA', '12000038-5'], ['MT', '0013000001-9'], ['MG', '062.307.904/0081'],
    ['PA', '15-999999-5'], ['PB', '06000001-5'], ['PR', '123.45678-50'], ['PE', '0321418-40'], ['PE', '18.1.001.0000004-9'], ['PI', '19.301.656-7'],
    ['RJ', '99.999.99-3'], ['RN', '20.040.040-1'], ['RN', '20.0.040.040-0'], ['RS', '224/3658792'], ['RO', '0000000062521-3'], ['RO', '101.62521-3'],
    ['RR', '24006628-1'], ['SC', '251.040.852'], ['SP', '110.042.490.114'], ['SP', 'P-01100424.3/002'], ['SE', '27123456-3'], ['TO', '29.01.022783-6'],
]

/** Troca o último dígito (um verificador) por outro: a inscrição deixa de conferir. O produtor rural de SP tem o verificador no 9º dígito. */
const comOutroDigito = (ie: string) => {
    if (ie.startsWith('P')) return ie.replace('.3/', '.4/')
    const i = ie.search(/\d(?=\D*$)/); return ie.slice(0, i) + String((Number(ie[i]) + 1) % 10) + ie.slice(i + 1) }

describe('a inscrição estadual pelo dígito de cada UF', () => {
    it.each(EXEMPLOS_DO_SINTEGRA)('%s %s (exemplo do SINTEGRA) confere', (uf, ie) => {
        expect(validarInscricaoEstadual(ie, uf)).toEqual({ ok: true, digitos: expect.any(String) })
    })
    it.each(EXEMPLOS_DO_SINTEGRA)('%s %s com o dígito trocado é recusada, com a UF no motivo', (uf, ie) => {
        const r = validarInscricaoEstadual(comOutroDigito(ie), uf)
        expect(r.ok).toBe(false)
        expect('motivo' in r && r.motivo).toMatch(new RegExp(`^IE de ${uf}: `))
    })
    it('a IE de uma UF não passa por outra (a de SP no RS é recusada pelo tamanho)', () => {
        expect(validarInscricaoEstadual('110.042.490.114', 'RS')).toEqual({ ok: false, motivo: 'IE de RS: tem 12 dígitos, e a IE da UF tem 10' })
    })
    it('vazio, ISENTO, letra e UF desconhecida são recusas nomeadas', () => {
        expect(validarInscricaoEstadual('', 'SP')).toEqual({ ok: false, motivo: 'inscrição estadual não informada' })
        expect(validarInscricaoEstadual('isento', 'SP')).toMatchObject({ ok: false, motivo: expect.stringMatching(/indicador 2/) })
        expect(validarInscricaoEstadual('11004249011X', 'SP')).toMatchObject({ ok: false, motivo: expect.stringMatching(/não é número/) })
        expect(validarInscricaoEstadual('110042490114', 'XX')).toEqual({ ok: false, motivo: 'UF desconhecida (XX)' })
    })
})

const EMITENTE_COMPLETO: EmitenteParaConferir = {
    razaoSocial: 'Esquadrias Ficticias Ltda', cnpj: '11.222.333/0001-81', ie: '224/3658792', regime: 'LUCRO_REAL', logradouro: 'Rua Um', numero: '10',
    bairro: 'Centro', municipio: 'Porto Alegre', codigoMunicipio: '4314902', uf: 'RS', cep: '90010-000',
}
const CLIENTE_COMPLETO: ClienteParaConferir = {
    nome: 'Construtora Ficticia S.A.', documento: '11.444.777/0001-61', ehPj: true, ie: '110042490114', indIEDest: 1, email: 'fiscal@exemplo.com.br',
    logradouro: 'Avenida Paulista', numero: '1000', bairro: 'Bela Vista', municipio: 'São Paulo', codigoMunicipio: '3550308', uf: 'SP', cep: '01310-100',
}
const campos = (f: Array<{ campo: string }>) => f.map((x) => x.campo)

describe('o emitente completo — a mesma regra do rascunho e do painel', () => {
    it('completo: nenhuma falta', () => expect(faltasDoEmitente(EMITENTE_COMPLETO)).toEqual([]))
    it('CNPJ com o dígito errado é recusado', () => {
        expect(faltasDoEmitente({ ...EMITENTE_COMPLETO, cnpj: '11.222.333/0001-82' })).toEqual([{ campo: 'CNPJ', oQue: 'o CNPJ 11.222.333/0001-82 não confere pelos dígitos verificadores' }])
    })
    it('IE inválida para a UF é recusada; IBGE de outra UF também', () => {
        expect(campos(faltasDoEmitente({ ...EMITENTE_COMPLETO, ie: '224/3658793' }))).toEqual(['IE'])
        expect(faltasDoEmitente({ ...EMITENTE_COMPLETO, codigoMunicipio: '3550308' })).toEqual([{ campo: 'cMun', oQue: 'o código IBGE 3550308 não é de município de RS (começaria por 43)' }])
    })
    it('o CRT: Simples 1, MEI 4, Real e Presumido 3; o híbrido só com a resposta explícita (1 ou 2), sem padrão', () => {
        expect(['SIMPLES_NACIONAL', 'MEI', 'LUCRO_REAL', 'LUCRO_PRESUMIDO', 'LUCRO_PRESUMIDO_RET'].map((r) => crtDoEmitente(r))).toEqual([1, 4, 3, 3, 3])
        expect([crtDoEmitente('SIMPLES_HIBRIDO'), crtDoEmitente('SIMPLES_HIBRIDO', 2), crtDoEmitente('SIMPLES_HIBRIDO', 1), crtDoEmitente('SIMPLES_HIBRIDO', 3)]).toEqual([null, 2, 1, null])
        expect(faltasDoEmitente({ ...EMITENTE_COMPLETO, regime: 'SIMPLES_HIBRIDO' })).toEqual([{ campo: 'CRT', oQue: expect.stringMatching(/responda se é 1 .* ou 2/) }])
        expect(faltasDoEmitente({ ...EMITENTE_COMPLETO, regime: 'SIMPLES_HIBRIDO', crtDoSimplesHibrido: 2 })).toEqual([])
    })
})

describe('o cliente como destinatário', () => {
    it('completo: nenhuma falta', () => expect(faltasDoCliente(CLIENTE_COMPLETO)).toEqual([]))
    it('o indIEDest sem resposta é falta — não vira 9 por padrão', () => {
        expect(faltasDoCliente({ ...CLIENTE_COMPLETO, indIEDest: null })).toEqual([{ campo: 'indIEDest', oQue: 'falta o indicador de IE do cliente: contribuinte (1), isento (2) ou não contribuinte (9)' }])
    })
    it('CNPJ e CPF pelos dígitos; a IE do cliente pela UF dele', () => {
        expect(campos(faltasDoCliente({ ...CLIENTE_COMPLETO, documento: '11.444.777/0001-62' }))).toEqual(['CNPJ'])
        expect(campos(faltasDoCliente({ ...CLIENTE_COMPLETO, documento: '529.982.247-26', ehPj: false, ie: null, indIEDest: 9 }))).toEqual(['CPF'])
        expect(faltasDoCliente({ ...CLIENTE_COMPLETO, ie: '110042490115' })).toEqual([{ campo: 'IE', oQue: 'a inscrição estadual 110042490115 não confere: IE de SP: o 2º dígito verificador não confere (calculado 4, informado 5)' }])
    })
    it('contribuinte sem IE, endereço sem IBGE e e-mail torto são faltas nomeadas', () => {
        expect(campos(faltasDoCliente({ ...CLIENTE_COMPLETO, ie: null, codigoMunicipio: null, email: 'fiscal@' }))).toEqual(['IE', 'cMun', 'email'])
    })
})

describe('a classificação do produto, herdada da categoria', () => {
    const CATEGORIA = { ncm_code: '39252000', origem_mercadoria: 0, unidade_fiscal: 'UN', cst_icms: '00', cst_pis_cofins: '01', cst_ipi: '50', ipi_enquadramento: '999', cst_ibs_cbs_code: '000', cclass_trib: '000001' }
    it('o produto sem valor herda da categoria, e diz de onde veio', () => {
        const e = classificacaoEfetiva({}, CATEGORIA)
        expect([e.ncm_code, e.cst_icms, e.cest]).toEqual([{ valor: '39252000', origem: 'CATEGORIA' }, { valor: '00', origem: 'CATEGORIA' }, { valor: null, origem: null }])
    })
    it('o valor do produto sobrescreve o da categoria, campo a campo', () => {
        const e = classificacaoEfetiva({ ncm_code: '76101000', cst_icms: '' }, CATEGORIA)
        expect([e.ncm_code, e.cst_icms]).toEqual([{ valor: '76101000', origem: 'PRODUTO' }, { valor: '00', origem: 'CATEGORIA' }])
    })
    it('sem categoria e sem valor, é falta (as categorias começam vazias; nada é preenchido por padrão)', () => {
        expect(faltasFiscaisDoProduto(classificacaoEfetiva({}, null), { crt: 3, existeIpi: true, existeIbsCbsPorFora: true }))
            .toEqual(['NCM', 'origem da mercadoria', 'unidade tributável', 'CST do ICMS', 'CST do PIS/COFINS', 'CST do IPI', 'enquadramento do IPI', 'CST do IBS/CBS', 'cClassTrib'])
        expect(faltasFiscaisDoProduto(classificacaoEfetiva({}, CATEGORIA), { crt: 3, existeIpi: true, existeIbsCbsPorFora: true })).toEqual([])
    })
    it('o CST do regime normal num emitente do Simples é falta, e o NCM com pontos do cadastro antigo vale pelos 8 dígitos', () => {
        expect(faltasFiscaisDoProduto(classificacaoEfetiva({ ncm_code: '3925.20.00' }, CATEGORIA), { crt: 1, existeIpi: false, existeIbsCbsPorFora: false }))
            .toEqual(['CSOSN do ICMS (00 é CST do regime normal; o emitente é do Simples)'])
        expect(faltasFiscaisDoProduto(classificacaoEfetiva({ ncm_code: '3925.20' }, CATEGORIA), { crt: 3, existeIpi: false, existeIbsCbsPorFora: false })).toEqual(['NCM (3925.20 não tem 8 dígitos)'])
    })
    it('a forma de cada campo é a do leiaute; o par do IBS/CBS anda junto; a tela fiscal não grava o par no produto', () => {
        expect(normalizarCampoFiscal('ncm_code', '3925.20.00')).toEqual({ valor: '39252000' })
        expect(normalizarCampoFiscal('ncm_code', '3925200')).toEqual({ erro: 'NCM: o NCM da nota tem 8 dígitos (recebido 7: "3925200")' })
        expect(normalizarCampoFiscal('origem_mercadoria', '9')).toEqual({ erro: 'Origem da mercadoria: de 0 a 8 (recebido "9")' })
        expect(normalizarCampoFiscal('cst_icms', '102')).toEqual({ valor: '102' })
        expect(normalizarCampoFiscal('cst_pis_cofins', '50')).toMatchObject({ erro: expect.stringMatching(/não é CST de saída/) })
        expect(normalizarCampoFiscal('cest', '')).toEqual({ valor: null })
        expect(validarValoresFiscais({ cst_ibs_cbs_code: '000' })).toEqual({ erros: ['o CST do IBS/CBS e o cClassTrib andam juntos: informe os dois, ou nenhum'] })
        expect(validarValoresFiscais({ cclass_trib: '000001', cst_ibs_cbs_code: '000' }, CAMPOS_FISCAIS_DO_PRODUTO_NA_TELA_FISCAL)).toMatchObject({ erros: expect.arrayContaining(['campo desconhecido ou não editável aqui: cclass_trib']) })
        expect(validarValoresFiscais({ tenant_id: 'x' })).toEqual({ erros: ['campo desconhecido ou não editável aqui: tenant_id'] })
    })
})

describe('o CFOP pela tabela de regras', () => {
    const r = (tipoProduto: string | null, ufDestino: string | null, indIEDest: 1 | 2 | 9 | null) => cfopPorRegra({ tipoProduto, ufEmitente: 'RS', ufDestino, indIEDest }).cfop
    it('interna: 5101 produção própria, 5102 revenda — para qualquer destinatário', () => {
        expect([r('PRODUZIDO', 'RS', 1), r('REVENDA', 'RS', 1), r('PRODUZIDO', 'rs', 9), r('REVENDA', 'RS', null)]).toEqual(['5101', '5102', '5101', '5102'])
    })
    it('interestadual a contribuinte: 6101 e 6102; a não contribuinte (consumidor final): 6107 e 6108', () => {
        expect([r('PRODUZIDO', 'SP', 1), r('REVENDA', 'SP', 1), r('PRODUZIDO', 'SP', 9), r('REVENDA', 'SP', 9)]).toEqual(['6101', '6102', '6107', '6108'])
    })
    it('interestadual ao isento ou sem o indicador: sem regra, com o motivo (escolha na nota)', () => {
        expect(cfopPorRegra({ tipoProduto: 'PRODUZIDO', ufEmitente: 'RS', ufDestino: 'SP', indIEDest: 2 })).toEqual({ cfop: null, motivo: expect.stringMatching(/isento de inscrição em outra UF/) })
        expect(cfopPorRegra({ tipoProduto: 'PRODUZIDO', ufEmitente: 'RS', ufDestino: 'SP', indIEDest: null })).toEqual({ cfop: null, motivo: expect.stringMatching(/falta o indicador de IE/) })
        expect(cfopPorRegra({ tipoProduto: null, ufEmitente: 'RS', ufDestino: 'RS', indIEDest: 1 })).toEqual({ cfop: null, motivo: 'falta o tipo do produto (produção própria ou revenda)' })
    })
    it('a tabela tem uma regra por combinação, e o CFOP escolhido na nota é de saída', () => {
        expect(REGRAS_DE_CFOP.map((x) => x.cfop)).toEqual(['5101', '5102', '6101', '6102', '6107', '6108'])
        expect(validarCfopEscolhido('6.108')).toEqual({ cfop: '6108' })
        expect(validarCfopEscolhido('1101')).toMatchObject({ erro: expect.stringMatching(/começa por 5/) })
    })
})

describe('as bordas que as mutações acharam sem caso', () => {
    it('BA com o 1º dígito 6 confere pelo módulo 11 (612345-57, calculado à mão pela regra do SINTEGRA; pelo módulo 10 seria 612345-18)', () => {
        expect(validarInscricaoEstadual('612345-57', 'BA')).toEqual({ ok: true, digitos: '61234557' })
        expect(validarInscricaoEstadual('612345-18', 'BA').ok).toBe(false)
    })
    it('RS: o resto 1 dá o dígito 0 (0000000060: 6 × 2 = 12, resto 1), e o resto 8 dá 3 (0010000003: 1 × 8 = 8)', () => {
        expect(validarInscricaoEstadual('0000000060', 'RS')).toEqual({ ok: true, digitos: '0000000060' })
        expect(validarInscricaoEstadual('0010000003', 'RS')).toEqual({ ok: true, digitos: '0010000003' })
        expect(validarInscricaoEstadual('0010000004', 'RS').ok).toBe(false)
    })
})


describe('o painel, pela regra', () => {
    const emitente = { ...EMITENTE_COMPLETO, segmento: 'INDUSTRIALIZACAO' }
    const produto: ProdutoDoPainel = { id: 'p', nome: 'Janela', codigo: null, tipo: 'PRODUZIDO', categoria: null, daCategoria: null,
        proprio: { ncm_code: '39252000', origem_mercadoria: 0, unidade_fiscal: 'UN', cst_icms: '00', cst_pis_cofins: '01', cst_ipi: '50', ipi_enquadramento: '999', cst_ibs_cbs_code: '000', cclass_trib: '000001' } }
    it('sem clientes nem produtos, o percentual é ausente (—), não 0% nem 100%', () => {
        const p = montarPainel({ emitente, clientes: [], produtos: [] })
        expect([p.clientes.percentual, p.produtos.percentual, p.pronto]).toEqual([null, null, false])
    })
    it('pronto exige a empresa completa, além de um cliente e um produto completos', () => {
        const cliente = { ...CLIENTE_COMPLETO, id: 'c' }
        expect(montarPainel({ emitente, clientes: [cliente], produtos: [produto] }).pronto).toBe(true)
        expect(montarPainel({ emitente: { ...emitente, ie: null }, clientes: [cliente], produtos: [produto] }).pronto).toBe(false)
    })
})

describe('a nota, nas bordas do cadastro', () => {
    it('a inscrição municipal com mais de 15 caracteres é pendência (o leiaute aceita 15)', () => {
        const r = montarRascunho(dados({ emitente: { inscricaoMunicipal: '1234567890123456' } }), { indPres: 9 }, '2026-12-29')
        expect(r.pendencias.map((x) => x.campo)).toEqual(['IM'])
    })
    it('o CST do IBS/CBS que pede redução (gRed: 011, 200, 515) é pendência', () => {
        const item = { ...ITEM_ESQUADRIA, produto: { ...ITEM_ESQUADRIA.produto!, cstIbsCbs: '200', cclassTrib: '200001' } }
        const r = montarRascunho(dados({ venda: { itens: [item, dados().venda.itens[1]] } }), { indPres: 9 }, '2026-12-29')
        expect(r.pendencias.map((x) => x.oQue)).toContain('o CST 200 do IBS/CBS pede o grupo de redução (gRed), que o rascunho não monta')
    })
    it('o CFOP escolhido na nota é conferido na entrada (só de saída)', () => {
        expect(validarEscolhas({ cfopPorItem: { 'si-1': '1101' } })).toEqual({ erro: 'cfopPorItem.si-1: CFOP de saída tem 4 dígitos e começa por 5 (interna) ou 6 (interestadual): "1101"' })
        expect(validarEscolhas({ cfopPorItem: { 'si-1': '6.107' } })).toMatchObject({ valor: { cfopPorItem: { 'si-1': '6107' } } })
    })
})
