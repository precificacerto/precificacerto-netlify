/**
 * A BUSCA DE CEP E CNPJ NO SERVIDOR (cadastro fiscal para emitir, 29/12/2026). O navegador não fala com o provedor: chama a rota autenticada
 * (`/api/fiscal/consulta/{cep,cnpj}`), e a rota chama daqui. Para o provedor vai só o CEP ou o CNPJ.
 *
 *  - TIMEOUT de 5 s por chamada (o provedor lento não prende a tela: a pessoa preenche à mão);
 *  - CACHE em memória por 24 h (até 500 chaves), também para "não encontrado" — o mesmo CEP não vai duas vezes ao provedor;
 *  - LIMITE simples por usuário: 30 buscas por minuto (o excesso é 429 com a frase).
 * O cache e o limite são por instância da função (a Vercel pode ter várias): reduzem o tráfego, não são cota exata.
 *
 * Falha do provedor (fora do ar, timeout, resposta torta) → `{ falha }` com a frase, e a tela segue com o preenchimento manual.
 */
import { lerRespostaDaBrasilApi, lerRespostaDoViaCep, type EmpresaDaBusca, type EnderecoDaBusca } from '@/utils/fiscal/consulta-publica'

export const URL_DO_VIACEP = (cep: string) => `https://viacep.com.br/ws/${cep}/json/`
export const URL_DA_BRASILAPI_CNPJ = (cnpj: string) => `https://brasilapi.com.br/api/cnpj/v1/${cnpj}`
export const TEMPO_LIMITE_MS = 5000
const VALIDADE_MS = 24 * 3600 * 1000
const MAXIMO_NO_CACHE = 500
export const BUSCAS_POR_MINUTO = 30

export type Consulta<T> = { achado: T } | { naoEncontrado: true } | { falha: string }

const cache = new Map<string, { ate: number; valor: Consulta<unknown> }>()
const usos = new Map<string, number[]>()

/** Para os testes: começa do zero. */
export function limparConsultaPublica() { cache.clear(); usos.clear() }

/** O usuário pode buscar agora? Registra o uso. */
export function dentroDoLimite(userId: string, agora = Date.now()): boolean {
    const janela = (usos.get(userId) ?? []).filter((t) => agora - t < 60_000)
    if (janela.length >= BUSCAS_POR_MINUTO) { usos.set(userId, janela); return false }
    janela.push(agora); usos.set(userId, janela)
    return true
}

async function buscar<T>(chave: string, url: string, ler: (json: unknown) => T | null, nome: string): Promise<Consulta<T>> {
    const agora = Date.now()
    const c = cache.get(chave)
    if (c && c.ate > agora) return c.valor as Consulta<T>
    const controle = new AbortController()
    const relogio = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS)
    let r: Consulta<T>
    try {
        const resp = await fetch(url, { signal: controle.signal, headers: { Accept: 'application/json' } })
        if (resp.status === 404) r = { naoEncontrado: true }
        else if (!resp.ok) r = { falha: `${nome} respondeu ${resp.status}: preencha à mão` }
        else {
            const lido = ler(await resp.json())
            r = lido ? { achado: lido } : { naoEncontrado: true }
        }
    } catch (e) {
        r = { falha: (e as { name?: string })?.name === 'AbortError' ? `${nome} não respondeu em ${TEMPO_LIMITE_MS / 1000} s: preencha à mão` : `${nome} fora do ar: preencha à mão` }
    } finally { clearTimeout(relogio) }
    // a falha não fica no cache (o provedor pode voltar); o achado e o não encontrado ficam
    if (!('falha' in r)) {
        if (cache.size >= MAXIMO_NO_CACHE) cache.delete(cache.keys().next().value as string)
        cache.set(chave, { ate: agora + VALIDADE_MS, valor: r })
    }
    return r
}

export const buscarCep = (cep: string): Promise<Consulta<EnderecoDaBusca>> => buscar(`cep:${cep}`, URL_DO_VIACEP(cep), lerRespostaDoViaCep, 'O serviço de CEP (ViaCEP)')
export const buscarCnpj = (cnpj: string): Promise<Consulta<EmpresaDaBusca>> => buscar(`cnpj:${cnpj}`, URL_DA_BRASILAPI_CNPJ(cnpj), lerRespostaDaBrasilApi, 'O serviço de CNPJ (BrasilAPI)')
