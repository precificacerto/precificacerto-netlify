/**
 * A TERCEIRA MEDIDA DA FICHA É A PAREDE ABAIXO DA JANELA (dono do produto, 30/12/2026): "A terceira medida representa o tamanho da parede que
 * será embaixo da janela." Puro.
 *
 *   J1 | JANELA ALUMÍNIO E VIDRO CORRER | 1.60x0.90/1.20      → largura 1.600, altura 900, parede abaixo 1.200 mm
 *   J2 | JANELA ALUMÍNIO E VIDRO MAXIM-AR / FIXO | 0.60x1.70/0.40 → largura 600, altura 1.700, parede abaixo 400 mm
 *
 * O QUE ELA É, E O QUE NÃO É:
 *   - é a ALTURA DO PEITORIL no sentido de obra: a altura da parede (alvenaria) do piso até o vão da janela. É INFORMAÇÃO do item: fica gravada
 *     (`orcamentista_levantamento_item.parede_abaixo_mm`, migração 20261231000700), aparece no arquivo do levantamento e na OBS do item do
 *     orçamento, e não entra no preço;
 *   - NÃO é o peitoril de alumínio (o extra `peitoril` de `tipologia-padrao.ts`, a peça fixa embaixo da janela, como a BL65-JC230 "COM PEITORIL
 *     FIXO"): a terceira medida nunca liga esse extra, nunca muda a tipologia e nunca vira texto que o decisor lê;
 *   - NÃO vai a variável do motor: medido em 30/12/2026 (só leitura), o motor da VEZA tem `T`/`C`/`D` "TAMANHO DA PAREDE" (0–300 mm) só em portas
 *     de giro e pivotantes (L30-PG…, L42-PPVLB…, MINIMALISTAPIVO…), que é a ESPESSURA da parede para o marco — outra grandeza; e o `AF`/`P`
 *     "ALTURA DO PEITORIL" do motor da Wolff é a altura da peça de peitoril, que só existe na tipologia com peitoril. Nenhuma das duas recebe a
 *     parede abaixo da janela.
 *
 * A LEITURA: a linha do item é a que traz o par "L x A" igual à largura e à altura do item (em mm, ou os dois ×10 na ficha em centímetros —
 * a mesma ligação de `linhaDaEsquadria`), e a terceira medida é o número depois da barra que vem logo após o par ("1.60x0.90/1.20"). A unidade
 * se lê pela grandeza (`emMilimetros`: abaixo de 10, metros; de 10 a 99, centímetros; de 100 em diante, milímetros); na ficha em centímetros
 * (o par ligado pelo ×10), o número é centímetro. Sem a barra, sem linha que case, ou com duas linhas do mesmo item dizendo paredes diferentes:
 * NULO — ausente, nunca zero e nunca a de outra linha (`ausente-vs-falso.md`, `faltou-dado-recusa-nomeada.md`).
 */
import { emMilimetros, linhasNumeradas } from '@/lib/atendimentos-ia/tipologias-candidatas'
import { MEDIDA_MAXIMA_MM, MEDIDA_MINIMA_MM } from '@/lib/atendimentos-ia/pre-definicao'

/**
 * O par "L x A" seguido de "/ N": a terceira medida, a parede abaixo da janela. O "/ N" seguido de unidade de QUANTIDADE ("/ 2 unid", "/2 pçs",
 * "/ 2 folhas") ou de outro "x" não é parede: fica de fora, e a parede sai nula.
 */
const PAR_COM_A_PAREDE = /(\d+(?:[.,]\d+)?)\s*(?:mm|cm|m)?\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(?:mm|cm|m)?\s*\/\s*(\d+(?:[.,]\d+)?)(?!\d|[.,]\d)(?!\s*(?:un\w*|p[cç]\w*|pe[cç]\w*|fl\w*|fo\w*|[x×]))/gi

type MedidasDoItem = { largura_mm: number | null; altura_mm: number | null }

/** O número cru como a ficha o escreve ("1.20" → 1.2; "120" → 120; "1,20" → 1.2). */
const numeroCru = (t: string) => Number(t.replace(',', '.'))

/**
 * A parede abaixo da janela que UMA linha diz para o item (em mm), ou null. A linha que não traz o par do item, ou o traz sem a barra, não diz.
 */
export function paredeAbaixoDaLinha(linha: string, item: MedidasDoItem): number | null {
    if (item.largura_mm === null || item.altura_mm === null) return null
    for (const m of linha.matchAll(PAR_COM_A_PAREDE)) {
        const [l, a] = [emMilimetros(m[1]), emMilimetros(m[2])]
        if (l === item.largura_mm && a === item.altura_mm) return emMilimetros(m[3])
        // a ficha em centímetros: o par ligado pelo ×10 diz a parede em centímetros também
        if (numeroCru(m[1]) * 10 === item.largura_mm && numeroCru(m[2]) * 10 === item.altura_mm) {
            const mm = Math.round(numeroCru(m[3]) * 10)
            return Number.isFinite(mm) && mm >= MEDIDA_MINIMA_MM && mm <= MEDIDA_MAXIMA_MM ? mm : null
        }
    }
    return null
}

/**
 * A parede abaixo da janela do item, lida dos textos da mensagem (o texto, a ficha lida da foto ou do PDF): a das linhas que casam com o item.
 * Uma só parede dita → ela; nenhuma, ou duas linhas do item com paredes diferentes → null (nunca escolher uma).
 */
export function paredeAbaixoDoItem(textos: readonly string[], item: MedidasDoItem): number | null {
    const ditas = new Set(textos.flatMap((t) => t.split('\n').flatMap(linhasNumeradas))
        .map((l) => paredeAbaixoDaLinha(l, item)).filter((x): x is number => x !== null))
    return ditas.size === 1 ? [...ditas][0] : null
}

/** O rótulo da medida, o mesmo no arquivo do levantamento, no resumo e na OBS do orçamento (`copia-divergente.md`). */
export const ROTULO_DA_PAREDE_ABAIXO = 'PAREDE ABAIXO DA JANELA'
/** O texto da medida: "1.200 mm (altura do peitoril de alvenaria)". */
export const textoDaParedeAbaixo = (mm: number) => `${new Intl.NumberFormat('pt-BR').format(mm)} mm (altura do peitoril de alvenaria, do piso ao vão)`
/** A frase da OBS do orçamento e do resumo: "parede abaixo da janela: 1.200 mm (…)". */
export const fraseDaParedeAbaixo = (mm: number) => `parede abaixo da janela: ${textoDaParedeAbaixo(mm)}`
