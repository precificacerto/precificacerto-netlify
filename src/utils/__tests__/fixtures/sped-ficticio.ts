/**
 * Os DADOS FICTÍCIOS do arquivo EFD de teste (nada de cliente real): uma indústria de esquadrias no Lucro Real, em São Paulo, com dois
 * materiais (perfil em barras e vidro em m²), o produto de uma precificação, o fechamento de novembro/2026 e uma obra finalizada em 20/11.
 * CNPJ 11.222.333/0001-81 e CPF 529.982.247-25 são números de exemplo com dígito válido.
 * O cliente das saídas (CNPJ 11.444.777/0001-61, IE de SP 222333440003) e o 1010 respondido "N" em tudo, com o saldo credor inicial de
 * novembro/2026 digitado zero e o ICMS com o código de receita 046-2 e o vencimento no dia 20 (fictícios).
 * O fornecedor (CNPJ 22.333.444/0001-81, IE de SP 123456785016) também tem dígitos válidos: o PVA 6.2.1 recusa a IE com dígito errado no
 * 0150 ("Inscrição Estadual inválida"), e o CNPJ anterior, 33.000.167/0001-01, é de uma empresa real.
 */
import type { DadosDoSped } from '@/utils/sped/gerador'
import type { ItemDaEntrada } from '@/utils/sped/bloco-c'
import type { ItemDaSaida, NotaDeSaida } from '@/utils/sped/nfe-de-saida'
import { PERGUNTAS_DO_1010 } from '@/utils/sped/leiaute'
import { chaveDaNota } from './nfe-para-sped'

export const PERFIL = '0b0b0b0b-0000-4000-8000-000000000001'
export const VIDRO = '0b0b0b0b-0000-4000-8000-000000000002'
export const PRODUTO = '0c0c0c0c-0000-4000-8000-000000000001'

export function dadosFicticios(): DadosDoSped {
    return {
        competencia: '2026-11', finalidade: '0', regime: 'LUCRO_REAL', segmento: 'INDUSTRIALIZACAO', entradas: [],
        empresa: { nome: 'Esquadrias Ficticias Ltda', cnpj: '11.222.333/0001-81', uf: 'SP', ie: '110.042.490.114', cep: '01310-100', logradouro: 'Avenida Exemplo', numero: '1000',
            complemento: 'Sala 1', bairro: 'Centro', fone: '(11) 3333-4444', email: 'fiscal@exemplo.com.br' },
        config: {
            perfil: 'A', leiauteBlocoK: '1', indAtiv: '0', clasEstabInd: '00', codMun: '3550308', fantasia: 'Esquadrias Ficticias', inscricaoMunicipal: null,
            contador: { nome: 'Contadora Ficticia', cpf: '529.982.247-25', crc: 'SP123456O8', cnpj: null, cep: '01310100', endereco: 'Rua da Contabilidade', numero: '10',
                complemento: null, bairro: 'Centro', fone: '1155556666', email: 'contadora@exemplo.com.br', codMun: '3550308' },
            inventarioMes: 2, inventarioMotivo: '01', contaContabilEstoque: '1.1.3.01',
            bloco1: Object.fromEntries(PERGUNTAS_DO_1010.map((p) => [p.chave, 'N' as const])),
            saldoInicial: { competencia: '2026-11', icms: 0, ipi: 0 },
            obrigacaoIcms: { codReceita: '046-2', diaVencimento: 20 },
        },
        itens: [
            { codigo: PERFIL, descricao: 'PERFIL FICTICIO SUCUPIRA 6M', unidade: 'BR', tipo: '01', ncm: '76042910', cest: null, ean: null, onde: 'Fiscal › SPED › Pendências' },
            { codigo: VIDRO, descricao: 'VIDRO FICTICIO INCOLOR 6MM', unidade: 'M2', tipo: '01', ncm: '70052900', cest: null, ean: null, onde: 'Fiscal › SPED › Pendências' },
            { codigo: PRODUTO, descricao: 'JANELA DE CORRER FICTICIA 1200x1000', unidade: 'UN', tipo: '04', ncm: '76101000', cest: null, ean: null, onde: 'Cadastros › Produtos' },
        ],
        conversoes: [{ codigo: PERFIL, unidade: 'PC', fator: 6 }, { codigo: VIDRO, unidade: 'M2', fator: 1 }],
        fechamentoDoMes: { competencia: '2026-11', saldos: [{ codigo: PERFIL, quantidade: 14, valor: 1540 }, { codigo: VIDRO, quantidade: 7.5, valor: 937.5 }] },
        fechamentoDoInventario: null,
        producoes: [{ op: 'VD-0001', data: '2026-11-20', produtos: [{ codigo: PRODUTO, quantidade: 2 }],
            consumos: [{ codigo: PERFIL, data: '2026-11-20', quantidade: 6 }, { codigo: VIDRO, data: '2026-11-20', quantidade: 2.4 }] }],
        impedimentos: [],
        saidas: [], semSaidas: { por: 'Admin Ficticio', em: '2026-12-02T10:00:00Z' }, apuracaoAnterior: null,
    }
}

/** Os mesmos dados com uma NF-e de entrada (perfil e vidro, ICMS e IPI com crédito): o arquivo de exemplo de `docs/sped/`. */
export function dadosFicticiosComEntrada(): DadosDoSped {
    const d = dadosFicticios()
    const base: Pick<ItemDaEntrada, 'desconto' | 'frete' | 'seguro' | 'outras' | 'origem' | 'cst' | 'csosn' | 'vSt' | 'cfop'> = { desconto: null, frete: null, seguro: null, outras: null, origem: '0', cst: '00', csosn: null, vSt: null, cfop: '5101' }
    d.entradas = [{
        rotulo: 'NF 123-1 de PERFIS FICTICIOS LTDA', chave: '35261122333444000181550010000001231000001234', numero: '123', serie: '1', emitidaEm: '2026-11-05', dataEntrada: '2026-11-05',
        valorTotal: 1550, indPgto: '1', modFrete: '0',
        participante: { cnpj: '22333444000181', nome: 'PERFIS FICTICIOS LTDA', ie: '123456785016', codMun: '3550308', logradouro: 'Rua Ficticia', numero: '100', complemento: null, bairro: 'Distrito Industrial' },
        itens: [
            { ...base, numero: 1, codigoItem: PERFIL, tipoDoItem: '01', unidadeDoItem: 'BR', descricao: 'PERFIL FICTICIO 6M', quantidade: 10, unidade: 'BR', valorProduto: 1000, bcIcms: 1000, aliqIcms: 18, vIcms: 180, cstIpi: '50', bcIpi: 1000, vIpi: 50, creditoIcms: 180, creditoIpi: 50 },
            { ...base, numero: 2, codigoItem: VIDRO, tipoDoItem: '01', unidadeDoItem: 'M2', descricao: 'VIDRO FICTICIO 6MM', quantidade: 4, unidade: 'M2', valorProduto: 500, bcIcms: 500, aliqIcms: 18, vIcms: 90, cstIpi: null, bcIpi: null, vIpi: null, creditoIcms: 90, creditoIpi: 0 },
        ],
    }]
    return d
}

export const CHAVE_SAIDA_1 = chaveDaNota('11222333000181', 501)
export const CHAVE_SAIDA_2 = chaveDaNota('11222333000181', 502)
const itemDeSaida = (o: Partial<ItemDaSaida> & Pick<ItemDaSaida, 'numero' | 'descricao' | 'cfop' | 'valorProduto'>): ItemDaSaida => ({
    desconto: null, frete: null, seguro: null, outras: null, origem: '0', cst: '00', csosn: null, bcIcms: null, aliqIcms: null, vIcms: null,
    vBcSt: null, vSt: null, vFcp: null, vFcpSt: null, cstIpi: '50', bcIpi: null, vIpi: null, ...o,
})
/** As duas NF-e de saída de novembro/2026: 2 janelas para um cliente de SP (5101, 18%, IPI 5%) e 1 para o fornecedor do PR (6101, 12%, IPI 5%). */
export function saidasFicticias(): NotaDeSaida[] {
    return [
        { chave: CHAVE_SAIDA_1, numero: '501', serie: '1', emitidaEm: '2026-11-21', saidaEm: '2026-11-21', finalidade: '1', valorTotal: 3150, valorProdutos: 3000, descontoTotal: null,
          freteTotal: null, seguroTotal: null, outrasTotal: null, difal: 0, indPgto: '1', modFrete: '0',
          destinatario: { cnpj: '11444777000161', cpf: null, estrangeiro: false, nome: 'CLIENTE FICTICIO LTDA', ie: '222333440003', indIEDest: '1', logradouro: 'Rua do Cliente', numero: '50',
              complemento: null, bairro: 'Centro', codMun: '3550308', uf: 'SP', codPais: '1058' },
          itens: [itemDeSaida({ numero: 1, descricao: 'JANELA DE CORRER FICTICIA 1200x1000', cfop: '5101', valorProduto: 3000, bcIcms: 3000, aliqIcms: 18, vIcms: 540, bcIpi: 3000, vIpi: 150 })] },
        { chave: CHAVE_SAIDA_2, numero: '502', serie: '1', emitidaEm: '2026-11-25', saidaEm: '2026-12-01', finalidade: '1', valorTotal: 1050, valorProdutos: 1000, descontoTotal: null,
          freteTotal: null, seguroTotal: null, outrasTotal: null, difal: 0, indPgto: '0', modFrete: '1',
          destinatario: { cnpj: '44455566600024', cpf: null, estrangeiro: false, nome: 'VIDROS FICTICIOS SA', ie: '9012345663', indIEDest: '1', logradouro: 'Rua Ficticia', numero: '100',
              complemento: null, bairro: 'Distrito Industrial', codMun: '4106902', uf: 'PR', codPais: '1058' },
          itens: [itemDeSaida({ numero: 1, descricao: 'JANELA DE CORRER FICTICIA 1200x1000', cfop: '6101', valorProduto: 1000, bcIcms: 1000, aliqIcms: 12, vIcms: 120, bcIpi: 1000, vIpi: 50 })] },
    ]
}
/** Novembro/2026 com a entrada do exemplo E as duas saídas (sem a declaração "sem saídas"): o arquivo completo, com a apuração. */
export function dadosFicticiosComEntradaESaida(): DadosDoSped {
    const d = dadosFicticiosComEntrada()
    d.saidas = saidasFicticias()
    d.semSaidas = null
    return d
}
