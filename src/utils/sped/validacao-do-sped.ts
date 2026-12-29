/**
 * A VALIDAÇÃO DOS CORPOS das rotas do SPED (`seguranca-da-arquitetura.md`, A01 e A03): tipo, tamanho e forma; CAMPO A MAIS É RECUSADO; o tenant
 * nunca vem do corpo. Campo vazio vira NULO (não informado), nunca um padrão. Pura.
 */
import { cnpjValido, cpfValido } from './documentos'
import { CLASSIFICACAO_DO_IPI, MOTIVOS_DO_INVENTARIO, LEIAUTES_DO_BLOCO_K, PERGUNTAS_DO_1010, TIPOS_DE_ITEM } from './leiaute'
import { validarArquivos, type ArquivoEnviado } from '@/utils/estoque/validacao'
import { ehClasseDaSaida, type ClasseDaSaida } from '@/utils/estoque/saida-da-nfe'

type Resultado<T> = { ok: true; valor: T } | { ok: false; erro: string }
const objeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function foraDaLista(o: Record<string, unknown>, aceitos: readonly string[]): string | null {
    const fora = Object.keys(o).filter((k) => !aceitos.includes(k))
    return fora.length ? `campo não aceito: ${fora.join(', ')}.` : null
}

/** Valor em reais, não negativo, até 2 casas, com vírgula ou ponto decimal (sem milhar): "1234,56", "0". */
function dinheiroNaoNegativo(v: string): string | null {
    const t = v.replace(',', '.')
    return /^\d{1,13}(\.\d{1,2})?$/.test(t) ? t : null
}

/** Os campos da configuração: o nome no corpo, a coluna e a regra. Vazio ou nulo = não informado (grava nulo). */
const REGRAS: Record<string, { coluna: string; rotulo: string; confere: (v: string) => string | null; numero?: true }> = {
    perfil: { coluna: 'perfil', rotulo: 'Perfil', confere: (v) => (['A', 'B', 'C'].includes(v) ? v : null) },
    leiauteBlocoK: { coluna: 'leiaute_bloco_k', rotulo: 'Leiaute do Bloco K', confere: (v) => (LEIAUTES_DO_BLOCO_K[v] ? v : null) },
    indAtiv: { coluna: 'ind_ativ', rotulo: 'Indicador de atividade', confere: (v) => (['0', '1'].includes(v) ? v : null) },
    clasEstabInd: { coluna: 'clas_estab_ind', rotulo: 'Classificação do estabelecimento industrial', confere: (v) => (CLASSIFICACAO_DO_IPI[v] ? v : null) },
    codMun: { coluna: 'cod_mun', rotulo: 'Código do município (IBGE)', confere: (v) => (/^\d{7}$/.test(v) ? v : null) },
    fantasia: { coluna: 'fantasia', rotulo: 'Nome fantasia', confere: (v) => (v.length <= 60 ? v : null) },
    inscricaoMunicipal: { coluna: 'inscricao_municipal', rotulo: 'Inscrição municipal', confere: (v) => (v.length <= 30 ? v : null) },
    contadorNome: { coluna: 'contador_nome', rotulo: 'Nome do contador', confere: (v) => (v.length <= 100 ? v : null) },
    contadorCpf: { coluna: 'contador_cpf', rotulo: 'CPF do contador', confere: (v) => { const d = v.replace(/\D/g, ''); return cpfValido(d) ? d : null } },
    contadorCrc: { coluna: 'contador_crc', rotulo: 'CRC do contador', confere: (v) => (v.length <= 15 ? v : null) },
    contadorCnpj: { coluna: 'contador_cnpj', rotulo: 'CNPJ do escritório', confere: (v) => { const d = v.replace(/\D/g, ''); return cnpjValido(d) ? d : null } },
    contadorCep: { coluna: 'contador_cep', rotulo: 'CEP do contador', confere: (v) => { const d = v.replace(/\D/g, ''); return d.length === 8 ? d : null } },
    contadorEndereco: { coluna: 'contador_end', rotulo: 'Endereço do contador', confere: (v) => (v.length <= 60 ? v : null) },
    contadorNumero: { coluna: 'contador_num', rotulo: 'Número do endereço do contador', confere: (v) => (v.length <= 10 ? v : null) },
    contadorComplemento: { coluna: 'contador_compl', rotulo: 'Complemento do contador', confere: (v) => (v.length <= 60 ? v : null) },
    contadorBairro: { coluna: 'contador_bairro', rotulo: 'Bairro do contador', confere: (v) => (v.length <= 60 ? v : null) },
    contadorFone: { coluna: 'contador_fone', rotulo: 'Telefone do contador', confere: (v) => { const d = v.replace(/\D/g, ''); return d.length === 10 || d.length === 11 ? d : null } },
    contadorEmail: { coluna: 'contador_email', rotulo: 'E-mail do contador', confere: (v) => (v.length <= 120 && /^[^@| ]+@[^@| ]+\.[^@| ]+$/.test(v) ? v : null) },
    contadorCodMun: { coluna: 'contador_cod_mun', rotulo: 'Município do contador (IBGE)', confere: (v) => (/^\d{7}$/.test(v) ? v : null) },
    inventarioMes: { coluna: 'inventario_mes', rotulo: 'Mês de entrega do inventário', confere: (v) => (['12', '1', '2'].includes(v) ? v : null), numero: true },
    inventarioMotivo: { coluna: 'inventario_motivo', rotulo: 'Motivo do inventário', confere: (v) => (MOTIVOS_DO_INVENTARIO[v] ? v : null) },
    contaContabilEstoque: { coluna: 'conta_contabil_estoque', rotulo: 'Conta contábil do estoque', confere: (v) => (v.length <= 60 ? v : null) },
    // o 1010: S ou N, sem padrão
    ...Object.fromEntries(PERGUNTAS_DO_1010.map((p) => [p.chave, { coluna: p.coluna, rotulo: `1010, ${p.campo}`, confere: (v: string) => (v === 'S' || v === 'N' ? v : null) }])),
    // o saldo credor transportado para o primeiro mês apurado pelo sistema (zero só se digitado)
    saldoInicialCompetencia: { coluna: 'saldo_inicial_competencia', rotulo: 'Primeiro mês apurado pelo sistema', confere: (v) => (COMPETENCIA.test(v) ? `${v}-01` : null) },
    icmsSaldoCredorInicial: { coluna: 'icms_saldo_credor_inicial', rotulo: 'Saldo credor de ICMS transportado', confere: dinheiroNaoNegativo, numero: true },
    ipiSaldoCredorInicial: { coluna: 'ipi_saldo_credor_inicial', rotulo: 'Saldo credor de IPI transportado', confere: dinheiroNaoNegativo, numero: true },
    icmsCodReceita: { coluna: 'icms_cod_receita', rotulo: 'Código de receita do ICMS', confere: (v) => (/^[0-9A-Za-z.-]{1,20}$/.test(v) ? v : null) },
    icmsDiaVencimento: { coluna: 'icms_dia_vencimento', rotulo: 'Dia do vencimento do ICMS', confere: (v) => (/^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 31 ? v : null), numero: true },
}
export const CAMPOS_DA_CONFIGURACAO = Object.keys(REGRAS)

export type ConfiguracaoEnviada = { colunas: Record<string, string | number | null>; inscricaoEstadual: string | null | undefined }

export function validarConfiguracao(v: unknown): Resultado<ConfiguracaoEnviada> {
    if (!objeto(v)) return { ok: false, erro: 'Corpo inválido.' }
    const e = foraDaLista(v, [...CAMPOS_DA_CONFIGURACAO, 'inscricaoEstadual']); if (e) return { ok: false, erro: e }
    const colunas: Record<string, string | number | null> = {}
    for (const [campo, regra] of Object.entries(REGRAS)) {
        if (!(campo in v)) continue
        const bruto = v[campo]
        if (bruto === null || (typeof bruto === 'string' && !bruto.trim())) { colunas[regra.coluna] = null; continue }
        if (typeof bruto !== 'string' && typeof bruto !== 'number') return { ok: false, erro: `${regra.rotulo}: valor inválido.` }
        const t = String(bruto).trim()
        // eslint-disable-next-line no-control-regex -- os caracteres de controle (0 a 31) são justamente o que o Guia proíbe no campo
        if (/[|\u0000-\u001F]/.test(t)) return { ok: false, erro: `${regra.rotulo}: não use o caractere | nem quebras de linha.` }
        const ok = regra.confere(t)
        if (ok === null) return { ok: false, erro: `${regra.rotulo}: "${t}" não está na forma esperada.` }
        colunas[regra.coluna] = regra.numero ? Number(ok) : ok
    }
    let inscricaoEstadual: string | null | undefined
    if ('inscricaoEstadual' in v) {
        const ie = v.inscricaoEstadual
        if (ie === null || (typeof ie === 'string' && !ie.trim())) inscricaoEstadual = null
        else if (typeof ie !== 'string' || !/^[0-9A-Za-z.\-/ ]{2,20}$/.test(ie.trim())) return { ok: false, erro: 'Inscrição estadual: use só números e letras (até 14, sem contar a pontuação).' }
        else if (ie.replace(/[^0-9A-Za-z]/g, '').length > 14) return { ok: false, erro: 'Inscrição estadual: até 14 caracteres sem a pontuação.' }
        else inscricaoEstadual = ie.trim()
    }
    return { ok: true, valor: { colunas, inscricaoEstadual } }
}

export function validarCompetencia(v: unknown): Resultado<string> {
    return typeof v === 'string' && COMPETENCIA.test(v) ? { ok: true, valor: v } : { ok: false, erro: 'Competência inválida: use AAAA-MM.' }
}

export function validarFechamento(v: unknown): Resultado<{ competencia: string }> {
    if (!objeto(v)) return { ok: false, erro: 'Corpo inválido.' }
    const e = foraDaLista(v, ['competencia']); if (e) return { ok: false, erro: e }
    const c = validarCompetencia(v.competencia)
    return 'erro' in c ? { ok: false, erro: c.erro } : { ok: true, valor: { competencia: c.valor } }
}

export function validarReabertura(v: unknown): Resultado<{ competencia: string; motivo: string }> {
    if (!objeto(v)) return { ok: false, erro: 'Corpo inválido.' }
    const e = foraDaLista(v, ['competencia', 'motivo']); if (e) return { ok: false, erro: e }
    const c = validarCompetencia(v.competencia); if ('erro' in c) return { ok: false, erro: c.erro }
    if (typeof v.motivo !== 'string' || v.motivo.trim().length < 5 || v.motivo.trim().length > 500) return { ok: false, erro: 'Informe o motivo da reabertura (de 5 a 500 caracteres).' }
    return { ok: true, valor: { competencia: c.valor, motivo: v.motivo.trim() } }
}

export function validarGeracao(v: unknown): Resultado<{ competencia: string; finalidade: '0' | '1' }> {
    if (!objeto(v)) return { ok: false, erro: 'Corpo inválido.' }
    const e = foraDaLista(v, ['competencia', 'finalidade']); if (e) return { ok: false, erro: e }
    const c = validarCompetencia(v.competencia); if ('erro' in c) return { ok: false, erro: c.erro }
    if (v.finalidade !== '0' && v.finalidade !== '1') return { ok: false, erro: 'Finalidade: 0 (original) ou 1 (substituto).' }
    return { ok: true, valor: { competencia: c.valor, finalidade: v.finalidade } }
}

export function validarItemFiscal(v: unknown): Resultado<{ itemId: string; tipo?: string; ncm?: string | null }> {
    if (!objeto(v)) return { ok: false, erro: 'Corpo inválido.' }
    const e = foraDaLista(v, ['itemId', 'tipo', 'ncm']); if (e) return { ok: false, erro: e }
    if (typeof v.itemId !== 'string' || !UUID.test(v.itemId)) return { ok: false, erro: 'Item inválido.' }
    const saida: { itemId: string; tipo?: string; ncm?: string | null } = { itemId: v.itemId }
    if ('tipo' in v) {
        if (typeof v.tipo !== 'string' || !TIPOS_DE_ITEM[v.tipo]) return { ok: false, erro: 'Tipo do item fora da lista do Guia (00 a 10 e 99).' }
        saida.tipo = v.tipo
    }
    if ('ncm' in v) {
        if (v.ncm === null || v.ncm === '') saida.ncm = null
        else if (typeof v.ncm !== 'string' || !/^\d{8}$/.test(v.ncm.replace(/\D/g, '')) || v.ncm.replace(/[\d.]/g, '') !== '') return { ok: false, erro: 'NCM: 8 dígitos.' }
        else saida.ncm = v.ncm.replace(/\D/g, '')
    }
    if (saida.tipo === undefined && saida.ncm === undefined) return { ok: false, erro: 'Nada a gravar: envie o tipo ou o NCM.' }
    return { ok: true, valor: saida }
}

/** A importação dos XMLs de saída: `{ arquivos: [{ nome, texto }] }`, até 50 por envio (as regras do estoque: só .xml, sem pasta). */
export function validarImportacaoDeSaidas(v: unknown): Resultado<{ arquivos: ArquivoEnviado[] }> {
    if (!objeto(v)) return { ok: false, erro: 'Corpo inválido.' }
    const e = foraDaLista(v, ['arquivos']); if (e) return { ok: false, erro: e }
    const a = validarArquivos(v.arquivos)
    return 'erro' in a ? { ok: false, erro: a.erro } : { ok: true, valor: { arquivos: a.valor } }
}

/** A declaração "Não houve saídas neste mês": `{ competencia, declarar }` (declarar false = desfazer). */
export function validarDeclaracaoSemSaidas(v: unknown): Resultado<{ competencia: string; declarar: boolean }> {
    if (!objeto(v)) return { ok: false, erro: 'Corpo inválido.' }
    const e = foraDaLista(v, ['competencia', 'declarar']); if (e) return { ok: false, erro: e }
    const c = validarCompetencia(v.competencia); if ('erro' in c) return { ok: false, erro: c.erro }
    if (typeof v.declarar !== 'boolean') return { ok: false, erro: 'Declarar: true (não houve saídas) ou false (desfazer).' }
    return { ok: true, valor: { competencia: c.valor, declarar: v.declarar } }
}

/**
 * As SAÍDAS NO ESTOQUE (31/12/2026): `classificar` um código da NF-e de saída (o cProd como está na nota, sem normalizar; a classe; o item do
 * estoque só na classe ESTOQUE) ou `aplicar` de novo os pendentes do mês. Campo a mais é recusado.
 */
export type AcaoDaSaidaNoEstoque =
    | { acao: 'classificar'; codigo: string; classe: ClasseDaSaida; itemId: string | null; descricao: string | null }
    | { acao: 'aplicar'; competencia: string }
export function validarSaidaNoEstoque(corpo: unknown): Resultado<AcaoDaSaidaNoEstoque> {
    if (!objeto(corpo)) return { ok: false, erro: 'Corpo inválido.' }
    if (corpo.acao === 'aplicar') {
        const fora = foraDaLista(corpo, ['acao', 'competencia'])
        if (fora) return { ok: false, erro: fora }
        if (typeof corpo.competencia !== 'string' || !COMPETENCIA.test(corpo.competencia)) return { ok: false, erro: 'Competência inválida (AAAA-MM).' }
        return { ok: true, valor: { acao: 'aplicar', competencia: corpo.competencia } }
    }
    if (corpo.acao !== 'classificar') return { ok: false, erro: 'A ação é "classificar" ou "aplicar".' }
    const fora = foraDaLista(corpo, ['acao', 'codigo', 'classe', 'itemId', 'descricao'])
    if (fora) return { ok: false, erro: fora }
    if (typeof corpo.codigo !== 'string' || corpo.codigo.length < 1 || corpo.codigo.length > 60) return { ok: false, erro: 'O código do produto da nota (cProd) tem de 1 a 60 caracteres.' }
    if (!ehClasseDaSaida(corpo.classe)) return { ok: false, erro: 'A classe é ESTOQUE, OBRA ou SEM_ESTOQUE.' }
    const itemId = corpo.itemId === undefined || corpo.itemId === null ? null : corpo.itemId
    if (itemId !== null && (typeof itemId !== 'string' || !UUID.test(itemId))) return { ok: false, erro: 'O item do estoque é inválido.' }
    if ((corpo.classe === 'ESTOQUE') !== (itemId !== null)) return { ok: false, erro: corpo.classe === 'ESTOQUE' ? 'Escolha o item do estoque que esta mercadoria baixa.' : 'Só a mercadoria do estoque recebe item.' }
    const descricao = corpo.descricao === undefined || corpo.descricao === null ? null : corpo.descricao
    if (descricao !== null && (typeof descricao !== 'string' || descricao.length > 300)) return { ok: false, erro: 'A descrição tem até 300 caracteres.' }
    return { ok: true, valor: { acao: 'classificar', codigo: corpo.codigo, classe: corpo.classe, itemId: itemId as string | null, descricao: (descricao as string | null) || null } }
}
