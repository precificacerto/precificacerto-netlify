/**
 * AS DIRETRIZES DE ATENDIMENTO EM UMA CAIXA SÓ (PO, 06/12/2026): na aba Agentes o super admin vê UM texto, dividido por etapas, em vez de um
 * contêiner por agente e por seção. Só muda a tela: cada etapa continua sendo uma seção do catálogo (mesma tabela, mesma rota, mesmo texto montado
 * para a conversa). Cada etapa começa numa linha de marca `=== Etapa N · Título ===`; a marca é o que liga o trecho à seção, e quem a apagar ou
 * duplicar recebe a recusa nomeada — nunca uma gravação pela metade.
 */
import type { SecaoDoAgente } from '@/utils/atendimentos-ia-agentes'

const MARCA = /^=== Etapa (\d+) · (.*) ===$/

const ordenadas = (secoes: readonly SecaoDoAgente[]) => [...secoes].sort((a, b) => a.ordem - b.ordem)

/** O texto da caixa: uma marca por etapa, o texto da seção logo abaixo, uma linha em branco entre etapas. */
export function montarCaixaUnica(secoes: readonly SecaoDoAgente[]): string {
    return ordenadas(secoes).map((s, i) => `=== Etapa ${i + 1} · ${s.titulo} ===\n${s.texto.trim()}`).join('\n\n')
}

export type SeparacaoDaCaixa =
    | { ok: true; mudadas: Array<{ id: string; texto: string }> }
    | { ok: false; recusa: string }

/** Devolve só as seções cujo texto mudou; recusa quando as marcas não batem com as etapas do catálogo. */
export function separarCaixaUnica(caixa: string, secoes: readonly SecaoDoAgente[]): SeparacaoDaCaixa {
    const lista = ordenadas(secoes)
    const blocos = new Map<number, string[]>()
    let atual: number | null = null
    for (const linha of caixa.replace(/\r\n/g, '\n').split('\n')) {
        const m = MARCA.exec(linha.trim())
        if (m) {
            const n = Number(m[1])
            if (blocos.has(n)) return { ok: false, recusa: `A marca da etapa ${n} aparece duas vezes.` }
            blocos.set(n, []); atual = n
        } else if (atual !== null) blocos.get(atual)!.push(linha)
        else if (linha.trim() !== '') return { ok: false, recusa: 'Há texto antes da marca da etapa 1. Todo texto fica dentro de uma etapa.' }
    }
    for (let n = 1; n <= lista.length; n++) if (!blocos.has(n)) return { ok: false, recusa: `Falta a marca da etapa ${n} ("=== Etapa ${n} · ${lista[n - 1].titulo} ===").` }
    for (const n of blocos.keys()) if (n < 1 || n > lista.length) return { ok: false, recusa: `A etapa ${n} não existe: o catálogo tem ${lista.length} etapas.` }
    const mudadas: Array<{ id: string; texto: string }> = []
    for (let i = 0; i < lista.length; i++) {
        const texto = blocos.get(i + 1)!.join('\n').trim()
        if (texto === '') return { ok: false, recusa: `A etapa ${i + 1} ficou sem texto: o agente ficaria sem texto e a conversa recusaria.` }
        if (texto !== lista[i].texto.trim()) mudadas.push({ id: lista[i].id, texto })
    }
    return { ok: true, mudadas }
}
