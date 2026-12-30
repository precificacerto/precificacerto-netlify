/**
 * As chamadas da tela às rotas do Fiscal, e a busca de CEP e CNPJ pela rota do servidor (o navegador nunca fala com o provedor). Usadas pela
 * Configuração fiscal, pela ficha do cliente e pelo cadastro rápido do orçamento.
 */
import type { EnderecoDaBusca, EmpresaDaBusca } from '@/utils/fiscal/consulta-publica'

export async function chamarApi<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; dado: T | null; erro: string | null }> {
    try {
        const r = await fetch(url, init)
        const j = await r.json().catch(() => ({}))
        return r.ok ? { ok: true, dado: j as T, erro: null } : { ok: false, dado: null, erro: (j as { error?: string }).error ?? `Falha (${r.status})` }
    } catch { return { ok: false, dado: null, erro: 'Sem conexão com o servidor.' } }
}
export const json = (method: string, corpo: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })

/** Busca o endereço pelo CEP (rota do servidor). Falha → a frase, e o preenchimento continua à mão. */
export async function buscarEnderecoPeloCep(cep: string): Promise<{ endereco: EnderecoDaBusca | null; erro: string | null }> {
    const r = await chamarApi<{ endereco: EnderecoDaBusca }>(`/api/fiscal/consulta/cep?cep=${encodeURIComponent(cep.replace(/\D/g, ''))}`)
    return { endereco: r.dado?.endereco ?? null, erro: r.erro }
}
export async function buscarEmpresaPeloCnpj(cnpj: string): Promise<{ empresa: EmpresaDaBusca | null; aviso: string | null; erro: string | null }> {
    const r = await chamarApi<{ empresa: EmpresaDaBusca; aviso: string | null }>(`/api/fiscal/consulta/cnpj?cnpj=${encodeURIComponent(cnpj.replace(/\D/g, ''))}`)
    return { empresa: r.dado?.empresa ?? null, aviso: r.dado?.aviso ?? null, erro: r.erro }
}

