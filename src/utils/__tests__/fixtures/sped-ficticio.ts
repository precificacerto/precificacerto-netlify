/**
 * Os DADOS FICTÍCIOS do arquivo EFD de teste (nada de cliente real): uma indústria de esquadrias no Lucro Real, em São Paulo, com dois
 * materiais (perfil em barras e vidro em m²), o produto de uma precificação, o fechamento de novembro/2026 e uma obra finalizada em 20/11.
 * CNPJ 11.222.333/0001-81 e CPF 529.982.247-25 são números de exemplo com dígito válido.
 */
import type { DadosDoSped } from '@/utils/sped/gerador'

export const PERFIL = '0b0b0b0b-0000-4000-8000-000000000001'
export const VIDRO = '0b0b0b0b-0000-4000-8000-000000000002'
export const PRODUTO = '0c0c0c0c-0000-4000-8000-000000000001'

export function dadosFicticios(): DadosDoSped {
    return {
        competencia: '2026-11', finalidade: '0', regime: 'LUCRO_REAL',
        empresa: { nome: 'Esquadrias Ficticias Ltda', cnpj: '11.222.333/0001-81', uf: 'SP', ie: '110.042.490.114', cep: '01310-100', logradouro: 'Avenida Exemplo', numero: '1000',
            complemento: 'Sala 1', bairro: 'Centro', fone: '(11) 3333-4444', email: 'fiscal@exemplo.com.br' },
        config: {
            perfil: 'A', leiauteBlocoK: '1', indAtiv: '0', clasEstabInd: '00', codMun: '3550308', fantasia: 'Esquadrias Ficticias', inscricaoMunicipal: null,
            contador: { nome: 'Contadora Ficticia', cpf: '529.982.247-25', crc: 'SP123456O8', cnpj: null, cep: '01310100', endereco: 'Rua da Contabilidade', numero: '10',
                complemento: null, bairro: 'Centro', fone: '1155556666', email: 'contadora@exemplo.com.br', codMun: '3550308' },
            inventarioMes: 2, inventarioMotivo: '01', contaContabilEstoque: '1.1.3.01',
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
    }
}
