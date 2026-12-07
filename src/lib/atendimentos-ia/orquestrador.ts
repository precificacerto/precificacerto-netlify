/**
 * O ORQUESTRADOR DOS SETORES — a parte pura: decide QUAL setor responde a uma mensagem, sem responder nada.
 * Especificação: `docs/prd/ORQUESTRADOR-AGENTES-POR-SETOR.md`, seções 3.1 (a ordem) e 4.2 (os gatilhos).
 *
 * ETAPA 3, MODO SOMBRA (seção 11): a decisão é só REGISTRADA (`orquestrador_roteamento`, sem o texto); quem responde continua
 * sendo o orçamentista de hoje (`conduzirMensagem`). Nada aqui muda o que o vendedor recebe.
 *
 * A ORDEM (cada passo só roda se o anterior não decidiu):
 *   R0 SEM_PERMISSAO — a pessoa não tem setor nenhum (não acontece hoje: quem passa o portão tem o COMERCIAL).
 *   UNICO           — a pessoa tem um setor só: tudo vai a ele, R1 a R6 são pulados. Hoje é o caso de todo vendedor.
 *   R1 PERGUNTA_ABERTA — há pergunta pendente de um setor e a mensagem é curta ("sim", "não", uma palavra) ou só mídia.
 *   R2 REFERENCIA   — a mensagem cita um objeto de um setor ("levantamento 31", "pedido 12 ... medição", "nota", "NF", "SPED").
 *   R3 GATILHO      — um gatilho do setor, sem acento e sem maiúscula, por palavra inteira.
 *   R4 SETOR_ATIVO  — houve troca com um setor há menos de 24 h e nada acima apontou outro.
 *   R5/R6           — o classificador (modelo pequeno) e a desambiguação. NÃO entram nesta etapa: só rodariam para quem tem dois
 *                     setores ou mais, e nenhum setor além do COMERCIAL está implantado. Sem regra que decida, a decisão é NENHUM.
 *
 * Um setor sem permissão nunca é escolhido: se SÓ ele casa (R2 ou R3), a decisão é SEM_PERMISSAO com o setor pretendido.
 */

export const SETORES = ['COMERCIAL', 'PRODUCAO', 'FISCAL', 'FINANCEIRO'] as const
export type Setor = (typeof SETORES)[number]

export type Regra = 'UNICO' | 'PERGUNTA_ABERTA' | 'REFERENCIA' | 'GATILHO' | 'SETOR_ATIVO' | 'SEM_PERMISSAO' | 'NENHUM'

export type Decisao = {
    setor: Setor | null
    regra: Regra
    /** Só com SEM_PERMISSAO: o setor que a mensagem pedia e a pessoa não pode acionar. */
    setorPretendido: Setor | null
}

export type EntradaDoOrquestrador = {
    /** O texto da entrada como foi gravado (com o marcador da mídia, quando houver). */
    texto: string
    /** A entrada é só mídia, sem legenda. */
    soMidia: boolean
    /** Os setores que esta pessoa pode acionar, já filtrados (atribuição ∩ habilitado ∩ implantado). */
    permitidos: readonly Setor[]
    /** Os gatilhos de cada setor (a cópia da empresa ou o padrão). Setor sem entrada não tem gatilho. */
    gatilhos: Partial<Record<Setor, readonly string[]>>
    /** O setor da pergunta em aberto desta pessoa, se houver. */
    perguntaAberta: Setor | null
    /** O setor da última troca desta conversa nas últimas 24 h, se houver. */
    setorAtivo: Setor | null
}

/** Sem acento, sem maiúscula, e só letras, números e espaço simples. */
export function normalizar(texto: string): string {
    return texto
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
}

/** Distância de edição limitada (para "levantametno" e "orçlamento"); devolve limite + 1 quando passa. */
export function distancia(a: string, b: string, limite: number): number {
    if (Math.abs(a.length - b.length) > limite) return limite + 1
    let anterior = Array.from({ length: b.length + 1 }, (_, j) => j)
    for (let i = 1; i <= a.length; i++) {
        const atual = [i]
        let menor = i
        for (let j = 1; j <= b.length; j++) {
            atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
            menor = Math.min(menor, atual[j])
        }
        if (menor > limite) return limite + 1
        anterior = atual
    }
    return anterior[b.length]
}

/** A palavra é `alvo` ou difere dele em até 2 letras (só para palavras longas, onde o erro de digitação não vira outra palavra). */
const pareceCom = (palavra: string, alvo: string) => palavra === alvo || (alvo.length >= 8 && distancia(palavra, alvo, 2) <= 2)

const RESPOSTA_CURTA = /^(sim|s|nao|n|ok|isso|esse|essa|pode|confirmo|certo|correto|exato|beleza|blz)$/

/** Mensagem que só responde ao que foi perguntado: uma ou duas palavras, ou só mídia. */
export function respostaCurta(texto: string, soMidia: boolean): boolean {
    if (soMidia) return true
    const palavras = normalizar(texto).split(' ').filter(Boolean)
    if (palavras.length === 0) return true
    return palavras.length <= 2 && (palavras.length === 1 || RESPOSTA_CURTA.test(palavras[0]))
}

/**
 * R2 — os setores citados por referência explícita. "orçamento 31" e "levantamento 31" são o COMERCIAL (o número vale nas duas
 * tabelas); "pedido N" com medição ou compra é a PRODUCAO; "nota", "NF", "NF-e" ou "SPED" é o FISCAL.
 */
export function setoresPorReferencia(texto: string): Setor[] {
    const palavras = normalizar(texto).split(' ').filter(Boolean)
    const achados = new Set<Setor>()
    for (let i = 0; i < palavras.length; i++) {
        const p = palavras[i]
        const seguinteEhNumero = /^\d+$/.test(palavras[i + 1] ?? '')
        if (seguinteEhNumero && (pareceCom(p, 'levantamento') || pareceCom(p, 'orcamento'))) achados.add('COMERCIAL')
        if (p === 'nota' || p === 'nf' || p === 'nfe' || p === 'sped' || p === 'danfe') achados.add('FISCAL')
    }
    const pedidoComNumero = palavras.some((p, i) => p === 'pedido' && /^\d+$/.test(palavras[i + 1] ?? ''))
    if (pedidoComNumero && palavras.some((p) => p.startsWith('medic') || p === 'compra' || p === 'comprar')) achados.add('PRODUCAO')
    return SETORES.filter((s) => achados.has(s))
}

/** R3 — os setores com algum gatilho na mensagem, por palavra inteira (o gatilho de várias palavras casa como sequência). */
export function setoresPorGatilho(texto: string, gatilhos: EntradaDoOrquestrador['gatilhos']): Setor[] {
    const corpo = ` ${normalizar(texto)} `
    return SETORES.filter((s) =>
        (gatilhos[s] ?? []).some((g) => {
            const alvo = normalizar(g)
            return alvo.length > 0 && corpo.includes(` ${alvo} `)
        }),
    )
}

/** Entre os setores que casaram, decide: um permitido decide; só não permitidos viram SEM_PERMISSAO; dois permitidos não decidem aqui. */
function escolher(casados: Setor[], permitidos: readonly Setor[], regra: Regra): Decisao | null {
    if (casados.length === 0) return null
    const ok = casados.filter((s) => permitidos.includes(s))
    if (ok.length === 1) return { setor: ok[0], regra, setorPretendido: null }
    if (ok.length === 0) return { setor: null, regra: 'SEM_PERMISSAO', setorPretendido: casados[0] }
    return null
}

export function decidirSetor(e: EntradaDoOrquestrador): Decisao {
    const permitidos = SETORES.filter((s) => e.permitidos.includes(s))
    if (permitidos.length === 0) return { setor: null, regra: 'SEM_PERMISSAO', setorPretendido: null }
    // Pessoa de um setor só: o orquestrador não muda nada para ela (seção 3.1, "Restrições").
    if (permitidos.length === 1) return { setor: permitidos[0], regra: 'UNICO', setorPretendido: null }

    if (e.perguntaAberta && permitidos.includes(e.perguntaAberta) && respostaCurta(e.texto, e.soMidia)) {
        return { setor: e.perguntaAberta, regra: 'PERGUNTA_ABERTA', setorPretendido: null }
    }
    const porReferencia = escolher(setoresPorReferencia(e.texto), permitidos, 'REFERENCIA')
    if (porReferencia) return porReferencia
    const porGatilho = escolher(setoresPorGatilho(e.texto, e.gatilhos), permitidos, 'GATILHO')
    if (porGatilho) return porGatilho
    if (e.setorAtivo && permitidos.includes(e.setorAtivo)) return { setor: e.setorAtivo, regra: 'SETOR_ATIVO', setorPretendido: null }
    return { setor: null, regra: 'NENHUM', setorPretendido: null }
}
