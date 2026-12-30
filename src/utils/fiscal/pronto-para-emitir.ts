/**
 * O PAINEL "PRONTO PARA EMITIR" (Fiscal › Configuração fiscal; dono do produto, 29/12/2026). Mede, com as MESMAS regras do rascunho da NF-e
 * (`faltasDoEmitente`, `faltasDoCliente`, `faltasFiscaisDoProduto`), o que falta para emitir: a empresa, os clientes e os produtos. Não há
 * segunda lista de "campos obrigatórios": o que o painel cobra é o que a nota cobra.
 *
 * O percentual é de itens COMPLETOS sobre o total; total zero é "—" na tela (nulo aqui), nunca 0% nem 100% (`ausente-vs-falso.md`).
 *
 * Pura.
 */
import { colocacaoVigente } from '@/utils/matriz-fiscal'
import { resolveSegmentoDaConstrucao } from '@/utils/despesas-do-segmento'
import type { TaxRegime } from '@/types/mrm'
import { crtDoEmitente, faltasDoCliente, faltasDoEmitente, type ClienteParaConferir, type EmitenteParaConferir, type FaltaFiscal } from './emitente-e-destinatario'
import { classificacaoEfetiva, faltasFiscaisDoProduto, type ClassificacaoEfetiva, type ValoresFiscais } from './classificacao-do-produto'

export type ClienteDoPainel = ClienteParaConferir & { id: string }
export type ProdutoDoPainel = { id: string; nome: string; codigo: string | null; tipo: string | null; categoria: { id: string; nome: string } | null; proprio: ValoresFiscais; daCategoria: ValoresFiscais | null }

export type Pendente<T> = T & { faltas: string[] }
export type Quadro<T> = { total: number; completos: number; percentual: number | null; pendentes: Array<Pendente<T>> }

export type PainelProntoParaEmitir = {
    empresa: { faltas: FaltaFiscal[]; completa: boolean }
    clientes: Quadro<{ id: string; nome: string | null }>
    produtos: Quadro<{ id: string; nome: string; codigo: string | null; categoria: string | null; classificacao: ClassificacaoEfetiva }>
    /** A empresa está completa e há ao menos um cliente e um produto completos: dá para emitir a primeira nota. */
    pronto: boolean
}

const pct = (completos: number, total: number) => (total === 0 ? null : Math.round((completos / total) * 1000) / 10)

export function montarPainel(a: { emitente: EmitenteParaConferir & { segmento?: string | null }; clientes: ClienteDoPainel[]; produtos: ProdutoDoPainel[]; limiteDaLista?: number }): PainelProntoParaEmitir {
    const limite = a.limiteDaLista ?? 50
    const faltasEmpresa = faltasDoEmitente(a.emitente)
    const crt = crtDoEmitente(a.emitente.regime, a.emitente.crtDoSimplesHibrido ?? null)
    const regime = a.emitente.regime as TaxRegime | null

    const clientesPendentes = a.clientes.map((c) => ({ id: c.id, nome: c.nome, faltas: faltasDoCliente(c).map((f) => f.oQue) })).filter((c) => c.faltas.length > 0)
    const produtosAvaliados = a.produtos.map((p) => {
        const classificacao = classificacaoEfetiva(p.proprio, p.daCategoria)
        // quais tributos EXISTEM vem da matriz regime × segmento, com o segmento da construção do produto (o mesmo critério do rascunho)
        const segmento = resolveSegmentoDaConstrucao({ isService: false, productType: p.tipo, tenantCalcType: a.emitente.segmento ?? null, isProduct: true })
        const existeIpi = regime ? colocacaoVigente(regime, segmento, 'IPI') !== 'INEXISTENTE' : false
        const existeIbsCbsPorFora = crt === 3 && !!regime && (colocacaoVigente(regime, segmento, 'IBS') === 'POR_FORA' || colocacaoVigente(regime, segmento, 'CBS') === 'POR_FORA')
        const faltas = [...(p.tipo === 'PRODUZIDO' || p.tipo === 'REVENDA' ? [] : ['tipo (produção própria ou revenda), de que o CFOP depende']), ...faltasFiscaisDoProduto(classificacao, { crt, existeIpi, existeIbsCbsPorFora })]
        return { id: p.id, nome: p.nome, codigo: p.codigo, categoria: p.categoria?.nome ?? null, classificacao, faltas }
    })
    const produtosPendentes = produtosAvaliados.filter((p) => p.faltas.length > 0)

    const clientesCompletos = a.clientes.length - clientesPendentes.length
    const produtosCompletos = a.produtos.length - produtosPendentes.length
    return {
        empresa: { faltas: faltasEmpresa, completa: faltasEmpresa.length === 0 },
        clientes: { total: a.clientes.length, completos: clientesCompletos, percentual: pct(clientesCompletos, a.clientes.length), pendentes: clientesPendentes.slice(0, limite) },
        produtos: { total: a.produtos.length, completos: produtosCompletos, percentual: pct(produtosCompletos, a.produtos.length), pendentes: produtosPendentes.slice(0, limite) },
        pronto: faltasEmpresa.length === 0 && clientesCompletos > 0 && produtosCompletos > 0,
    }
}
