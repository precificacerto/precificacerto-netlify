/**
 * A ROLDANA PELO PESO DA FOLHA (dono do produto, 14/12/2026): "a densidade do vidro é medida pela espessura e a área quadrada, encontrando o seu
 * peso. E por isso que existe a variável das roldanas. Quando é pouco peso, ela se torna leve. Assim como se for demasiado peso, ela estabelece
 * outro código. [...] Essa informação não deve constar no levantamento, assim como também não no orçamento, mas no relatório de materiais, sim."
 * E: "cada folha possui um par de roldana [...] a estimativa do peso é pelo par" e "você deve utilizar das informações que estão dentro do WVetro".
 *
 * O QUE O WVETRO DIZ (lido em 14/12/2026, abas Validações e Variáveis): a roldana é a variável R, com uma opção por capacidade ("ROLDANA 200 KG
 * POR FOLHA", "ROLDANA DUPLA (80 KG POR FOLHA)"); a validação é "peso da folha (vidro + perfis) ≤ capacidade por folha; peso do vidro = área (m²) ×
 * espessura (mm) × 2,5". O desenho aprovado pelo dono do produto no mesmo dia:
 *   - o PESO DA FOLHA = (peso dos vidros + peso dos perfis da esquadria) ÷ número de folhas. Conta também o marco: dá um pouco acima do real e
 *     escolhe a roldana para o lado seguro;
 *   - o NÚMERO DE FOLHAS = roldanas ÷ 2 (um par por folha — conferido no motor: ROL-20089 4 = 2 folhas, 16 = 8 folhas), pelo código de roldana
 *     com mais unidades: dois códigos na mesma esquadria não somam (o lado seguro: menos folhas, mais peso por folha);
 *   - a ESCOLHA: a variável de roldana cujas opções dizem TODAS os kg é decidida pelo peso — a opção mais leve que aguenta. A que o vendedor disse
 *     fica, e só é conferida. Sem variável, a capacidade sai da descrição da roldana ("ATÉ 200 KG POR FOLHA") e é só conferida;
 *   - acima da maior capacidade: FALTA NOMEADA (o orçamento sai parcial), nunca uma roldana que não aguenta, calada;
 *   - roldana sem capacidade escrita ("DUPLA COM REGULAGEM"): nada muda — o WVetro não diz quantos kg ela aguenta.
 * Faltou dado (o peso por metro de um perfil, a espessura do vidro): falta nomeada, nunca estimado (`faltou-dado-recusa-nomeada`).
 *
 * Puro: não lê banco. Quem chama traz os itens da tabela (com o peso por metro) e o resultado do avaliador.
 */
import type { InsumoAvaliado, Tipologia, VidroAvaliado } from './avaliador-de-formulas'

/** O peso do vidro por m² e por mm de espessura (WVetro, aba Premissas: "2,5 kg/m² por mm de espessura"). */
export const KG_POR_M2_POR_MM_DE_VIDRO = 2.5

/** A capacidade, em kg por folha, escrita no texto ("200 KG", "80KG P/FOLHA"); null quando o texto não diz. */
export function kgDoTexto(texto: string | null | undefined): number | null {
    const m = /(\d+(?:[.,]\d+)?)\s*KG\b/i.exec(texto ?? '')
    return m ? Number(m[1].replace(',', '.')) : null
}

/** Uma variável de roldana decidida pelo peso: o nome e, por valor da opção, a capacidade por folha. */
export type VariavelDaRoldana = { variavel: string; opcoes: Array<{ valor: number; kg: number; rotulo: string }> }

/**
 * A variável de ROLDANA cujas opções dizem TODAS a capacidade em kg. Uma opção sem kg ("DUPLA COM REGULAGEM") e a variável não é decidida pelo
 * peso: não se sabe o que ela aguenta.
 */
export function variavelDaRoldana(t: Pick<Tipologia, 'variaveis'>): VariavelDaRoldana | null {
    for (const v of t.variaveis) {
        if (!/ROLDANA/i.test(v.descricao ?? '') || !v.opcoes) continue
        const opcoes = v.opcoes.split(';').map((o) => o.trim()).filter((o) => o !== '').map((o) => {
            const m = /^(\d+)\s*=\s*(.+?)\s*(?:\[[^\]]*\])?$/.exec(o)
            return m ? { valor: Number(m[1]), rotulo: m[2].trim(), kg: kgDoTexto(m[2]) } : null
        })
        if (opcoes.length === 0 || opcoes.some((o) => o === null || o.kg === null)) continue
        return { variavel: v.variavel, opcoes: (opcoes as Array<{ valor: number; kg: number; rotulo: string }>).sort((a, b) => a.kg - b.kg || a.valor - b.valor) }
    }
    return null
}

/** As roldanas que entraram na esquadria: os insumos cuja descrição diz ROLDANA (o rolete da pivotante, "FECHADURA ROLETE", não é roldana). */
export const roldanasDaEsquadria = (insumos: readonly InsumoAvaliado[]) => insumos.filter((i) => /\bROLDANA\b/i.test(i.descricao ?? ''))

/** O código do perfil como a tabela o tem por referência: sem o sufixo do fornecedor ("RO-322/VEZA" → "RO-322"). */
const semSufixo = (codigo: string) => codigo.replace(/\/[A-Z]+$/i, '')

export type PesoDaFolha =
    | { ok: true; kg_por_folha: number; folhas: number; kg_vidro: number; kg_perfis: number }
    | { ok: false; motivo: 'SEM_ROLDANA' } // nada a decidir: a esquadria não tem roldana
    | { ok: false; motivo: 'PESO_DO_PERFIL_AUSENTE'; codigos: string[] }
    | { ok: false; motivo: 'ESPESSURA_DO_VIDRO_AUSENTE' }

/**
 * O peso por folha da esquadria (uma unidade dela): vidros (área × espessura × 2,5) + perfis (comprimento × kg/m), ÷ folhas (roldanas ÷ 2).
 * O peso por metro sai do item da tabela pela referência do perfil, ou pelo próprio código; o de qualquer cor serve (o peso não muda com a cor).
 */
export function pesoDaFolha(
    r: { pecas: ReadonlyArray<{ codigo: string; comprimento_mm: number; quantidade: number }>; vidros: readonly VidroAvaliado[]; insumos: readonly InsumoAvaliado[] },
    espessura_vidro_mm: number | null | undefined,
    itens: ReadonlyArray<{ codigo: string; referencia_perfil?: string | null; peso?: number | null }>,
): PesoDaFolha {
    // as folhas pelo CÓDIGO de roldana com mais unidades (a soma das linhas do mesmo código: a folha de tela tem a sua linha). Dois códigos na
    // mesma esquadria (a dupla de 80 kg e a simples de 40 kg da Belíssima) não somam: somar dobraria as folhas e cortaria o peso pela metade
    const porCodigo = new Map<string, number>()
    for (const i of roldanasDaEsquadria(r.insumos)) porCodigo.set(i.codigo, (porCodigo.get(i.codigo) ?? 0) + i.quantidade)
    const roldanas = Math.max(0, ...porCodigo.values())
    if (roldanas <= 0) return { ok: false, motivo: 'SEM_ROLDANA' }
    const folhas = roldanas / 2
    const kgPorMetro = (codigo: string): number | null => {
        const ref = semSufixo(codigo)
        const achado = itens.find((i) => (i.referencia_perfil === ref || i.codigo === codigo || i.codigo === ref) && typeof i.peso === 'number' && i.peso > 0)
        return achado ? Number(achado.peso) : null
    }
    const semPeso = [...new Set(r.pecas.filter((p) => kgPorMetro(p.codigo) === null).map((p) => p.codigo))]
    if (semPeso.length) return { ok: false, motivo: 'PESO_DO_PERFIL_AUSENTE', codigos: semPeso.sort() }
    const area = r.vidros.reduce((s, v) => s + (v.largura_mm / 1000) * (v.altura_mm / 1000) * v.quantidade, 0)
    if (area > 0 && !(typeof espessura_vidro_mm === 'number' && espessura_vidro_mm > 0)) return { ok: false, motivo: 'ESPESSURA_DO_VIDRO_AUSENTE' }
    const kg_vidro = area > 0 ? area * Number(espessura_vidro_mm) * KG_POR_M2_POR_MM_DE_VIDRO : 0
    const kg_perfis = r.pecas.reduce((s, p) => s + (p.comprimento_mm / 1000) * p.quantidade * (kgPorMetro(p.codigo) as number), 0)
    return { ok: true, kg_por_folha: (kg_vidro + kg_perfis) / folhas, folhas, kg_vidro, kg_perfis }
}

/** A opção mais leve que aguenta o peso; null quando nenhuma aguenta. */
export function opcaoPeloPeso(v: VariavelDaRoldana, kg_por_folha: number): { valor: number; kg: number; rotulo: string } | null {
    return v.opcoes.find((o) => o.kg >= kg_por_folha) ?? null
}

const kg = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const fraseDoPesoAcimaDaRoldana = (kg_por_folha: number, maior: number, roldana: string) =>
    `a folha pesa ${kg(kg_por_folha)} kg (vidro + perfis, por folha) e a maior roldana desta tipologia aguenta ${kg(maior)} kg (${roldana}): confira a medida, o vidro ou a tipologia`
export const fraseDoPesoSemOPerfil = (codigos: readonly string[]) =>
    `o peso da folha não sai, e a roldana não é conferida: falta o peso por metro do${codigos.length > 1 ? 's perfis' : ' perfil'} ${codigos.join(', ')} na tabela`
export const FRASE_DO_PESO_SEM_ESPESSURA = 'o peso da folha não sai, e a roldana não é conferida: falta a espessura do vidro'
