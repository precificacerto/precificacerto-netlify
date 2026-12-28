/**
 * O LEITOR DE XML DO ESTOQUE (dono do produto, 28/12/2026: "o sistema lê, no SERVIDOR, com parser seguro: sem entidades externas/XXE, limite de
 * tamanho"). Puro, sem dependência: a NF-e é XML simples (elementos, atributos e texto), e um leitor pequeno que RECUSA o que a nota não usa é mais
 * seguro que um leitor completo configurado para não fazer o que ele sabe fazer.
 *
 * O que ele recusa, com o motivo nomeado (nunca "lê o que der"):
 *  - arquivo acima de `TAMANHO_MAXIMO_DO_XML`;
 *  - qualquer DOCTYPE ou ENTITY (é por eles que entra o XXE e a "bomba de entidades"): a NF-e não usa nenhum;
 *  - referência a entidade que não é uma das cinco do XML (`&amp;` `&lt;` `&gt;` `&quot;` `&apos;`) nem numérica;
 *  - marcação quebrada (tag sem fechar, fechamento trocado, texto fora da raiz);
 *  - profundidade acima de `PROFUNDIDADE_MAXIMA` e mais de `ELEMENTOS_MAXIMOS` elementos.
 *
 * O nome do elemento perde o prefixo do espaço de nomes (`nfe:det` → `det`): a NF-e vem com e sem prefixo, e o nome local é o da especificação.
 */

export const TAMANHO_MAXIMO_DO_XML = 1_000_000
export const PROFUNDIDADE_MAXIMA = 64
export const ELEMENTOS_MAXIMOS = 200_000

export type ElementoXml = { nome: string; atributos: Record<string, string>; filhos: ElementoXml[]; texto: string }

export class XmlRecusado extends Error {
    constructor(motivo: string) { super(motivo); this.name = 'XmlRecusado' }
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function decodificar(texto: string): string {
    if (!texto.includes('&')) return texto
    let saida = ''
    let i = 0
    while (i < texto.length) {
        const amp = texto.indexOf('&', i)
        if (amp === -1) { saida += texto.slice(i); break }
        saida += texto.slice(i, amp)
        const m = /^&([A-Za-z0-9#]{1,12});/.exec(texto.slice(amp, amp + 15))
        if (!m) throw new XmlRecusado('"&" solto no texto (não é uma entidade)')
        const nome = m[1]
        let valor: string | null = Object.prototype.hasOwnProperty.call(ENTIDADES, nome) ? ENTIDADES[nome] : null
        const num = /^#x([0-9a-f]{1,6})$/i.exec(nome) ?? /^#([0-9]{1,7})$/.exec(nome)
        if (valor === null && num) {
            const cp = /^#x/i.test(nome) ? parseInt(num[1], 16) : parseInt(num[1], 10)
            if (cp > 0 && cp <= 0x10ffff) valor = String.fromCodePoint(cp)
        }
        if (valor === null) throw new XmlRecusado(`entidade não permitida: ${m[0]}`)
        saida += valor
        i = amp + m[0].length
    }
    return saida
}

const semPrefixo = (nome: string) => nome.slice(nome.indexOf(':') + 1)

function lerAtributos(trecho: string): Record<string, string> {
    const atributos: Record<string, string> = {}
    const re = /([A-Za-z_][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/g
    let resto = trecho
    let m: RegExpExecArray | null
    while ((m = re.exec(trecho)) !== null) {
        atributos[semPrefixo(m[1])] = decodificar(m[3] ?? m[4] ?? '')
        resto = resto.replace(m[0], '')
    }
    if (resto.trim() !== '') throw new XmlRecusado(`atributo malformado: ${resto.trim().slice(0, 40)}`)
    return atributos
}

/** Lê o XML e devolve a raiz. Recusa (lança `XmlRecusado`) tudo o que está no cabeçalho deste módulo. */
export function lerXml(xml: string): ElementoXml {
    if (typeof xml !== 'string' || xml.length === 0) throw new XmlRecusado('arquivo vazio')
    if (xml.length > TAMANHO_MAXIMO_DO_XML) throw new XmlRecusado(`arquivo com ${xml.length} caracteres, acima do limite de ${TAMANHO_MAXIMO_DO_XML}`)
    if (/<!DOCTYPE/i.test(xml) || /<!ENTITY/i.test(xml)) throw new XmlRecusado('o XML declara DOCTYPE ou ENTITY (entidade externa): recusado')
    const texto = xml.replace(/^\uFEFF/, '')
    const pilha: ElementoXml[] = []
    let raiz: ElementoXml | null = null
    let elementos = 0
    let i = 0
    while (i < texto.length) {
        const lt = texto.indexOf('<', i)
        const trechoDeTexto = lt === -1 ? texto.slice(i) : texto.slice(i, lt)
        if (trechoDeTexto.length) {
            if (pilha.length) pilha[pilha.length - 1].texto += decodificar(trechoDeTexto)
            else if (trechoDeTexto.trim() !== '') throw new XmlRecusado('texto fora do elemento raiz')
        }
        if (lt === -1) break
        if (texto.startsWith('<?', lt)) {
            const fim = texto.indexOf('?>', lt)
            if (fim === -1) throw new XmlRecusado('instrução de processamento sem fim')
            i = fim + 2; continue
        }
        if (texto.startsWith('<!--', lt)) {
            const fim = texto.indexOf('-->', lt)
            if (fim === -1) throw new XmlRecusado('comentário sem fim')
            i = fim + 3; continue
        }
        if (texto.startsWith('<![CDATA[', lt)) {
            const fim = texto.indexOf(']]>', lt)
            if (fim === -1 || !pilha.length) throw new XmlRecusado('CDATA malformado')
            pilha[pilha.length - 1].texto += texto.slice(lt + 9, fim)
            i = fim + 3; continue
        }
        if (texto.startsWith('<!', lt)) throw new XmlRecusado('declaração "<!" não permitida')
        const gt = texto.indexOf('>', lt)
        if (gt === -1) throw new XmlRecusado('tag sem ">"')
        const dentro = texto.slice(lt + 1, gt)
        i = gt + 1
        if (dentro.startsWith('/')) {
            const nome = semPrefixo(dentro.slice(1).trim())
            const aberto = pilha.pop()
            if (!aberto || aberto.nome !== nome) throw new XmlRecusado(`fechamento </${nome}> sem a abertura correspondente`)
            continue
        }
        const autoFechada = dentro.endsWith('/')
        const corpo = autoFechada ? dentro.slice(0, -1) : dentro
        const m = /^([A-Za-z_][\w.:-]*)([\s\S]*)$/.exec(corpo)
        if (!m) throw new XmlRecusado(`nome de elemento inválido: <${corpo.slice(0, 30)}>`)
        const el: ElementoXml = { nome: semPrefixo(m[1]), atributos: lerAtributos(m[2]), filhos: [], texto: '' }
        elementos += 1
        if (elementos > ELEMENTOS_MAXIMOS) throw new XmlRecusado(`mais de ${ELEMENTOS_MAXIMOS} elementos`)
        if (pilha.length) pilha[pilha.length - 1].filhos.push(el)
        else if (raiz) throw new XmlRecusado('mais de um elemento raiz')
        else raiz = el
        if (!autoFechada) {
            pilha.push(el)
            if (pilha.length > PROFUNDIDADE_MAXIMA) throw new XmlRecusado(`profundidade acima de ${PROFUNDIDADE_MAXIMA}`)
        }
    }
    if (pilha.length) throw new XmlRecusado(`<${pilha[pilha.length - 1].nome}> sem fechamento`)
    if (!raiz) throw new XmlRecusado('nenhum elemento no arquivo')
    return raiz
}

/** O primeiro filho com o nome (nome local). */
export const filho = (el: ElementoXml | null | undefined, nome: string): ElementoXml | null => el?.filhos.find((f) => f.nome === nome) ?? null
export const filhos = (el: ElementoXml | null | undefined, nome: string): ElementoXml[] => el?.filhos.filter((f) => f.nome === nome) ?? []
/** O texto do caminho (`a/b/c`), aparado; nulo quando algum degrau falta ou o texto é vazio. */
export function textoEm(el: ElementoXml | null | undefined, caminho: string): string | null {
    let atual: ElementoXml | null = el ?? null
    for (const parte of caminho.split('/')) atual = filho(atual, parte)
    const t = atual?.texto.trim() ?? ''
    return t === '' ? null : t
}
