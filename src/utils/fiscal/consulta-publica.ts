/**
 * A BUSCA DE CEP E DE CNPJ em provedor público (cadastro fiscal para emitir, 29/12/2026). Aqui só a LEITURA da resposta, pura; quem chama o
 * provedor é o servidor (`src/lib/fiscal/consulta-publica-servidor.ts`), com timeout, cache e limite por usuário.
 *
 * Os provedores e o que se lê de cada um:
 *  - CEP → ViaCEP, `GET https://viacep.com.br/ws/{cep}/json/`: `logradouro`, `bairro`, `localidade`, `uf`, `ibge` (o código do município, 7
 *    dígitos) e `complemento`; CEP inexistente volta `{"erro": true}` (ou `"true"`).
 *  - CNPJ → BrasilAPI, `GET https://brasilapi.com.br/api/cnpj/v1/{cnpj}` (dados públicos da Receita): `razao_social`, `nome_fantasia`,
 *    `cep`, `descricao_tipo_de_logradouro` + `logradouro`, `numero`, `complemento`, `bairro`, `municipio`, `uf`, `cnae_fiscal` e
 *    `codigo_municipio_ibge`. A IE não é dado da Receita: a busca não a traz.
 * Só o CEP ou o CNPJ vão ao provedor (nenhum outro dado do cliente ou da empresa).
 *
 * A resposta é dado de terceiro: cada campo é conferido na forma (o IBGE com 7 dígitos e da UF; o CEP com 8) e o que não confere fica
 * AUSENTE — quem preenche é a pessoa, à vista do que veio.
 */
import { ibgeDaUf, CODIGO_DA_UF } from './emitente-e-destinatario'

export type EnderecoDaBusca = { cep: string | null; logradouro: string | null; complemento: string | null; bairro: string | null; municipio: string | null; uf: string | null; codigoMunicipio: string | null }
export type EmpresaDaBusca = EnderecoDaBusca & { razaoSocial: string | null; fantasia: string | null; numero: string | null; cnae: string | null }

const texto = (v: unknown, max = 100) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : typeof v === 'number' ? String(v) : null)
const so = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\D/g, '') : '')
const ufDe = (v: unknown) => { const u = (texto(v, 2) ?? '').toUpperCase(); return CODIGO_DA_UF[u] ? u : null }
const cepDe = (v: unknown) => { const d = so(v); return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : null }
const ibgeDe = (v: unknown, uf: string | null) => { const d = so(v); return d.length === 7 && !ibgeDaUf(d, uf, '') ? d : null }

/** A resposta do ViaCEP → o endereço; `null` quando o CEP não existe. */
export function lerRespostaDoViaCep(json: unknown): EnderecoDaBusca | null {
    if (!json || typeof json !== 'object') return null
    const o = json as Record<string, unknown>
    if (o.erro === true || o.erro === 'true') return null
    const uf = ufDe(o.uf)
    return { cep: cepDe(o.cep), logradouro: texto(o.logradouro, 60), complemento: texto(o.complemento, 60), bairro: texto(o.bairro, 60), municipio: texto(o.localidade, 60), uf, codigoMunicipio: ibgeDe(o.ibge, uf) }
}

/** A resposta da BrasilAPI (CNPJ) → a empresa; `null` quando a resposta não tem a forma esperada. */
export function lerRespostaDaBrasilApi(json: unknown): EmpresaDaBusca | null {
    if (!json || typeof json !== 'object') return null
    const o = json as Record<string, unknown>
    const razaoSocial = texto(o.razao_social, 100)
    if (!razaoSocial) return null
    const uf = ufDe(o.uf)
    const tipo = texto(o.descricao_tipo_de_logradouro, 20)
    const logr = texto(o.logradouro, 60)
    const cnae = so(o.cnae_fiscal)
    return {
        razaoSocial, fantasia: texto(o.nome_fantasia, 60), cep: cepDe(o.cep),
        logradouro: logr ? (tipo && !logr.toUpperCase().startsWith(tipo.toUpperCase()) ? `${tipo} ${logr}`.slice(0, 60) : logr) : null,
        numero: texto(o.numero, 60), complemento: texto(o.complemento, 60), bairro: texto(o.bairro, 60), municipio: texto(o.municipio, 60), uf,
        codigoMunicipio: ibgeDe(o.codigo_municipio_ibge, uf), cnae: cnae.length === 7 ? cnae : null,
    }
}
