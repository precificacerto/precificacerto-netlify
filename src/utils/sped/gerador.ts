/**
 * O GERADOR DO ARQUIVO EFD ICMS/IPI de uma empresa num mês (dono do produto, 29/12/2026). Puro: recebe o que o servidor leu (a empresa, a
 * configuração, os itens, o fechamento do mês, o do inventário e a produção) e devolve o arquivo ou a RECUSA com a lista do que falta e onde
 * preencher — nunca um campo com padrão (`faltou-dado-recusa-nomeada.md`, `ausente-vs-falso.md`).
 *
 * O QUE O ARQUIVO TRAZ (o leiaute e as fontes estão em `leiaute.ts`):
 *  - Bloco 0: 0000, 0001, 0002 (se industrial), 0005, 0100 (perfil A e B; no C, se o contador foi informado), 0150 (os fornecedores das notas de
 *    entrada), 0190, 0200, 0220, 0990;
 *  - Bloco C: as NF-e de ENTRADA do mês (C100, C170, C190), lidas do XML guardado (`bloco-c.ts`, migração 20261229000002), e as de SAÍDA
 *    emitidas pela empresa e importadas em Fiscal › SPED (C100 e C190, `bloco-c-saidas.ts`, migração 20261230000100);
 *  - Bloco H: o inventário (H005/H010) no mês configurado (dezembro, janeiro ou fevereiro), com o saldo do fechamento de 31/12;
 *  - Bloco K: K010 (o leiaute escolhido), K100, K200 (o saldo do fechamento do mês), K230 e K235 (a produção: a baixa por obra);
 *  - Bloco E: a apuração do ICMS (E100, E110, E116) e, do contribuinte do IPI, a do IPI (E500, E510, E520), dos C190 do próprio arquivo
 *    (`apuracao.ts`);
 *  - Bloco 1: o 1010 com as declarações S/N da configuração;
 *  - Blocos B, D e G: abertura e encerramento SEM DADOS;
 *  - Bloco 9: 9001, 9900 (a contagem real de cada registro), 9990, 9999.
 *
 * AS SAÍDAS (dono do produto, 30/12/2026): a apuração só é verdadeira com elas. O mês sem nenhuma NF-e de saída importada e sem a declaração
 * "Não houve saídas neste mês" é recusado ("faltam as notas de saída de MM/AAAA"). A nota de entrada sem o XML guardado (a manual, ou a
 * importada antes da guarda e ainda não anexada) é recusada com o nome — nunca um C001 "sem dados" num mês que tem nota.
 */
import { CODIGO_IBGE_DA_UF, DESCRICAO_DA_UNIDADE, ORDEM_DOS_BLOCOS, REGISTROS, TIPOS_DE_ITEM, TIPOS_DO_K200, TIPOS_DO_K235, TIPOS_SEM_NCM, blocoDe, codigoDaVersao } from './leiaute'
import { FIM_DE_LINHA, data, digitos, dinheiro, linha, numero, texto } from './formato'
import { cnpjValido, cpfValido } from './documentos'
import { montarBlocoC, type NotaDeEntrada } from './bloco-c'
import { montarSaidas } from './bloco-c-saidas'
import type { NotaDeSaida } from './nfe-de-saida'
import { montarApuracao, registro1010, saldoCredorAnterior, type ApuracaoGravada, type ObrigacaoDoIcms, type RespostasDo1010, type SaldoInicial } from './apuracao'

export type Falta = { registro: string; campo: string; oQue: string; onde: string }

export type EmpresaDoSped = {
    nome: string | null; cnpj: string | null; uf: string | null; ie: string | null
    cep: string | null; logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null; fone: string | null; email: string | null
}
export type ContadorDoSped = {
    nome: string | null; cpf: string | null; crc: string | null; cnpj: string | null; cep: string | null; endereco: string | null; numero: string | null
    complemento: string | null; bairro: string | null; fone: string | null; email: string | null; codMun: string | null
}
export type ConfiguracaoDoSped = {
    perfil: 'A' | 'B' | 'C' | null
    leiauteBlocoK: '0' | '1' | '2' | 'SEM_BLOCO_K' | null
    indAtiv: '0' | '1' | null
    clasEstabInd: string | null
    codMun: string | null
    fantasia: string | null
    inscricaoMunicipal: string | null
    contador: ContadorDoSped
    inventarioMes: number | null
    inventarioMotivo: string | null
    contaContabilEstoque: string | null
    /** As respostas S/N do 1010, pela `chave` de PERGUNTAS_DO_1010; nula = não respondida. */
    bloco1: RespostasDo1010
    /** O primeiro mês apurado pelo sistema e os saldos credores de ICMS e de IPI transportados para ele (nulos = não informados). */
    saldoInicial: SaldoInicial
    /** O código de receita do ICMS na UF e o dia do vencimento no mês seguinte (o E116). */
    obrigacaoIcms: ObrigacaoDoIcms
}
export type ItemDoSped = {
    /** O COD_ITEM: o id do item do estoque ou do produto (estável, nunca reaproveitado). */
    codigo: string
    descricao: string
    unidade: string
    tipo: string | null
    ncm: string | null
    cest: string | null
    ean: string | null
    /** Onde o usuário corrige este item (vai na mensagem da falta). */
    onde: string
}
export type SaldoCongelado = { codigo: string; quantidade: number; valor: number }
export type FechamentoDoSped = { competencia: string; saldos: SaldoCongelado[] }
export type ProducaoDoMes = {
    /** COD_DOC_OP: o código da venda (obra). */
    op: string
    /** A data da finalização da obra (DT_INI_OP = DT_FIN_OP: a OP iniciada e concluída na baixa). */
    data: string
    produtos: Array<{ codigo: string; quantidade: number }>
    consumos: Array<{ codigo: string; data: string; quantidade: number }>
}
export type DadosDoSped = {
    /** AAAA-MM */
    competencia: string
    /** '0' original, '1' substituto. */
    finalidade: '0' | '1'
    regime: string | null
    /** O segmento (calc_type): a destinação do item comprado no CFOP de entrada (industrialização ou revenda). */
    segmento: string | null
    empresa: EmpresaDoSped
    config: ConfiguracaoDoSped
    itens: ItemDoSped[]
    conversoes: Array<{ codigo: string; unidade: string; fator: number }>
    fechamentoDoMes: FechamentoDoSped | null
    fechamentoDoInventario: FechamentoDoSped | null
    producoes: ProducaoDoMes[]
    /** As NF-e de entrada do mês com o XML guardado (o Bloco C e o 0150). */
    entradas: NotaDeEntrada[]
    /** As NF-e de saída da empresa emitidas no mês, importadas com o XML (o C100/C190 de saída e o 0150 do destinatário). */
    saidas: NotaDeSaida[]
    /** A declaração "Não houve saídas neste mês" (quem e quando), ou nula. */
    semSaidas: { por: string | null; em: string } | null
    /** A apuração gravada na última geração do MÊS ANTERIOR (o saldo credor a transportar), ou nula. */
    apuracaoAnterior: ApuracaoGravada | null
    /** O que a coleta já achou e impede o arquivo (nota de entrada sem o Bloco C, estorno de produção de mês anterior, item de venda sem produto). */
    impedimentos: Falta[]
}
export type ArquivoEfd = { ok: true; texto: string; linhas: string[]; contagem: Record<string, number>; codVer: string; avisos: string[]; apuracao: { icmsTransportar: number; ipiTransportar: number | null } }
export type RecusaEfd = { ok: false; faltas: Falta[]; avisos: string[] }

const REGIMES_DO_SIMPLES = ['SIMPLES_NACIONAL', 'SIMPLES_HIBRIDO', 'MEI']
const CONFIG = 'Fiscal › SPED › Configuração do arquivo'
const EMPRESA = 'Configurações › Empresa'
const FISCAL = 'Configurações › Fiscal'

export function ultimoDia(competencia: string): string {
    const [a, m] = competencia.split('-').map(Number)
    const d = new Date(Date.UTC(a, m, 0)).getUTCDate()
    return `${competencia}-${String(d).padStart(2, '0')}`
}

/** O 31/12 do inventário que entra no arquivo do mês, quando é o mês configurado (dezembro do mesmo ano; janeiro e fevereiro, do anterior). */
export function dataDoInventario(competencia: string, inventarioMes: number | null): string | null {
    const [a, m] = competencia.split('-').map(Number)
    if (inventarioMes === null || m !== inventarioMes) return null
    return m === 12 ? `${a}-12-31` : `${a - 1}-12-31`
}

type Contexto = { faltas: Falta[]; avisos: string[] }
/** A mesma falta (registro + campo + o quê) apontada pela conferência e pelo texto do campo aparece uma vez só. */
const semRepetir = (f: Falta[]) => f.filter((x, i) => f.findIndex((y) => y.registro === x.registro && y.campo === x.campo && (y.oQue === x.oQue || y.oQue.startsWith('não informad') || x.oQue.startsWith('não informad'))) === i)
const falta = (c: Contexto, registro: string, campo: string, oQue: string, onde: string) => c.faltas.push({ registro, campo, oQue, onde })

/** O texto limpo do campo; fora do Latin-1 é falta nomeada (o arquivo é ISO-8859-1). */
function campoTexto(c: Contexto, registro: string, campo: string, v: string | null, tamanho: number, onde: string, obrigatorio: boolean): string {
    if (v === null || !v.trim()) {
        if (obrigatorio) falta(c, registro, campo, 'não informado', onde)
        return ''
    }
    const t = texto(v, tamanho)
    if (t.foraDoLatin1.length) falta(c, registro, campo, `tem caracteres fora do ISO-8859-1 (${t.foraDoLatin1.join(' ')}): "${v}"`, onde)
    return t.valor
}

function conferirEmpresa(d: DadosDoSped, c: Contexto) {
    const e = d.empresa
    const cfg = d.config
    const cnpj = digitos(e.cnpj)
    if (cnpj.length !== 14 || !cnpjValido(cnpj)) falta(c, '0000', 'CNPJ', e.cnpj ? `CNPJ inválido (${e.cnpj})` : 'não informado', EMPRESA)
    const uf = (e.uf ?? '').trim().toUpperCase()
    if (!CODIGO_IBGE_DA_UF[uf]) falta(c, '0000', 'UF', e.uf ? `UF desconhecida (${e.uf})` : 'não informada', EMPRESA)
    if (!(e.ie ?? '').replace(/[^0-9A-Za-z]/g, '')) falta(c, '0000', 'IE', 'inscrição estadual não informada', FISCAL)
    if (!cfg.codMun) falta(c, '0000', 'COD_MUN', 'código do município (IBGE, 7 dígitos) não informado', CONFIG)
    else if (CODIGO_IBGE_DA_UF[uf] && cfg.codMun.slice(0, 2) !== CODIGO_IBGE_DA_UF[uf]) {
        falta(c, '0000', 'COD_MUN', `o município ${cfg.codMun} não é da UF ${uf} (os dois primeiros dígitos deveriam ser ${CODIGO_IBGE_DA_UF[uf]})`, CONFIG)
    }
    if (!cfg.perfil) falta(c, '0000', 'IND_PERFIL', 'perfil do arquivo (A, B ou C, o que a SEFAZ da UF definiu) não informado', CONFIG)
    const simples = REGIMES_DO_SIMPLES.includes((d.regime ?? '').toUpperCase())
    if (!cfg.indAtiv) falta(c, '0000', 'IND_ATIV', 'indicador de atividade (0 industrial ou equiparado; 1 outros) não informado', CONFIG)
    else if (cfg.indAtiv === '0' && simples) falta(c, '0000', 'IND_ATIV', 'o optante pelo Simples Nacional informa 1 – Outros (Guia Prático 3.2.5, 0000 campo 15; art. 179 do Decreto 7.212/2010)', CONFIG)
    if (cfg.indAtiv === '0' && !cfg.clasEstabInd) falta(c, '0002', 'CLAS_ESTAB_IND', 'classificação do estabelecimento industrial (Tabela 4.5.5) não informada', CONFIG)
    if (!(e.nome ?? '').trim()) falta(c, '0000', 'NOME', 'razão social não informada', EMPRESA)
    if (!(cfg.fantasia ?? '').trim()) falta(c, '0005', 'FANTASIA', 'nome fantasia não informado (sem fantasia, o Guia manda usar parte da razão social: escreva-a)', CONFIG)
    if (!(e.logradouro ?? '').trim()) falta(c, '0005', 'END', 'endereço (logradouro) não informado', EMPRESA)
    if (!(e.bairro ?? '').trim()) falta(c, '0005', 'BAIRRO', 'bairro não informado', EMPRESA)
    if (!digitos(e.cep) || digitos(e.cep).length !== 8) falta(c, '0005', 'CEP', e.cep ? `CEP inválido (${e.cep})` : 'não informado', EMPRESA)
    const fone = digitos(e.fone)
    if (fone && (fone.length < 10 || fone.length > 11)) falta(c, '0005', 'FONE', `telefone com DDD deve ter 10 ou 11 dígitos (${e.fone})`, EMPRESA)
    // o contador: obrigatório nos perfis A e B (NT, tabela 2.6.1.1: "O (se perfil A ou B)")
    const k = cfg.contador
    const exigeContador = cfg.perfil === 'A' || cfg.perfil === 'B'
    if (exigeContador || k.nome) {
        if (!k.nome) falta(c, '0100', 'NOME', 'nome do contador não informado', CONFIG)
        if (!k.cpf || !cpfValido(k.cpf)) falta(c, '0100', 'CPF', k.cpf ? `CPF do contador inválido (${k.cpf})` : 'CPF do contador não informado', CONFIG)
        if (!k.crc) falta(c, '0100', 'CRC', 'CRC do contador não informado', CONFIG)
        if (k.cnpj && !cnpjValido(k.cnpj)) falta(c, '0100', 'CNPJ', `CNPJ do escritório inválido (${k.cnpj})`, CONFIG)
        if (!k.email) falta(c, '0100', 'EMAIL', 'e-mail do contador não informado', CONFIG)
        if (!k.codMun) falta(c, '0100', 'COD_MUN', 'município do contador (IBGE, 7 dígitos) não informado', CONFIG)
    }
}

function blocoZero(d: DadosDoSped, c: Contexto, inicio: string, fim: string, codVer: string, itens: ItemDoSped[], conversoes: DadosDoSped['conversoes'], participantes: string[][]): string[][] {
    const e = d.empresa
    const cfg = d.config
    const r: string[][] = []
    r.push(['0000', codVer, d.finalidade, data(inicio), data(fim), campoTexto(c, '0000', 'NOME', e.nome, 100, EMPRESA, true), digitos(e.cnpj), '',
        (e.uf ?? '').trim().toUpperCase(), (e.ie ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 14), cfg.codMun ?? '',
        campoTexto(c, '0000', 'IM', cfg.inscricaoMunicipal, 255, CONFIG, false), '', cfg.perfil ?? '', cfg.indAtiv ?? ''])
    r.push(['0001', '0'])
    if (cfg.indAtiv === '0') r.push(['0002', cfg.clasEstabInd ?? ''])
    r.push(['0005', campoTexto(c, '0005', 'FANTASIA', cfg.fantasia, 60, CONFIG, true), digitos(e.cep), campoTexto(c, '0005', 'END', e.logradouro, 60, EMPRESA, true),
        campoTexto(c, '0005', 'NUM', e.numero, 10, EMPRESA, false), campoTexto(c, '0005', 'COMPL', e.complemento, 60, EMPRESA, false),
        campoTexto(c, '0005', 'BAIRRO', e.bairro, 60, EMPRESA, true), digitos(e.fone), '', campoTexto(c, '0005', 'EMAIL', e.email, 255, EMPRESA, false)])
    const k = cfg.contador
    if (cfg.perfil === 'A' || cfg.perfil === 'B' || k.nome) {
        r.push(['0100', campoTexto(c, '0100', 'NOME', k.nome, 100, CONFIG, true), digitos(k.cpf), campoTexto(c, '0100', 'CRC', k.crc, 15, CONFIG, true), digitos(k.cnpj),
            digitos(k.cep), campoTexto(c, '0100', 'END', k.endereco, 60, CONFIG, false), campoTexto(c, '0100', 'NUM', k.numero, 10, CONFIG, false),
            campoTexto(c, '0100', 'COMPL', k.complemento, 60, CONFIG, false), campoTexto(c, '0100', 'BAIRRO', k.bairro, 60, CONFIG, false), digitos(k.fone), '',
            campoTexto(c, '0100', 'EMAIL', k.email, 255, CONFIG, true), k.codMun ?? ''])
    }
    r.push(...participantes)
    // 0190: as unidades usadas (a de estoque de cada item e as comerciais do 0220), sem repetir
    const unidades = [...new Set([...itens.map((i) => i.unidade), ...conversoes.map((x) => x.unidade)])].sort()
    for (const u of unidades) r.push(['0190', u, campoTexto(c, '0190', 'DESCR', DESCRICAO_DA_UNIDADE[u] ?? u, 255, CONFIG, true)])
    for (const i of itens) {
        r.push(['0200', i.codigo, campoTexto(c, '0200', 'DESCR_ITEM', i.descricao, 255, i.onde, true), i.ean ?? '', '', i.unidade, i.tipo ?? '', i.ncm ?? '', '', '', '', '', i.cest ?? ''])
        for (const x of conversoes.filter((y) => y.codigo === i.codigo)) r.push(['0220', x.unidade, numero(x.fator, 6), ''])
    }
    return r
}

/** Os itens que o arquivo referencia, conferidos: tipo, NCM (industrial), unidade. */
function conferirItens(d: DadosDoSped, c: Contexto, codigos: Set<string>): ItemDoSped[] {
    const porCodigo = new Map(d.itens.map((i) => [i.codigo, i]))
    const saida: ItemDoSped[] = []
    for (const codigo of [...codigos].sort()) {
        const i = porCodigo.get(codigo)
        if (!i) { falta(c, '0200', 'COD_ITEM', `o item ${codigo} do fechamento ou da produção não foi achado no cadastro`, 'Produção › Movimentações'); continue }
        const nome = `"${i.descricao}"`
        if (!i.tipo) falta(c, '0200', 'TIPO_ITEM', `o item ${nome} não tem o tipo (matéria-prima, revenda, produto acabado…)`, i.onde)
        else if (!TIPOS_DE_ITEM[i.tipo]) falta(c, '0200', 'TIPO_ITEM', `o tipo ${i.tipo} do item ${nome} não está na lista do Guia`, i.onde)
        if (d.config.indAtiv === '0' && i.tipo && !TIPOS_SEM_NCM.includes(i.tipo) && !/^\d{8}$/.test(i.ncm ?? '')) {
            falta(c, '0200', 'COD_NCM', `o item ${nome} não tem NCM (obrigatório para o industrial, Guia 3.2.5, 0200 campo 08)`, i.onde)
        }
        if (!i.unidade || i.unidade.length > 6) falta(c, '0200', 'UNID_INV', `a unidade de ${nome} está vazia ou tem mais de 6 caracteres`, i.onde)
        saida.push(i)
    }
    return saida
}

/** As conversões dos itens do arquivo (0220): unidade comercial diferente da de estoque; o mesmo par com dois fatores é recusa (Guia, 0220 campo 03). */
function conversoesDosItens(d: DadosDoSped, c: Contexto, itens: ItemDoSped[]) {
    // pelo COD_ITEM (o id do item do estoque ou do produto), num mapa: não é resolução de item de tabela de preço
    const unidadeDe = new Map(itens.map((i) => [i.codigo, i.unidade]))
    const descricaoDe = new Map(itens.map((i) => [i.codigo, i.descricao]))
    const vistos = new Map<string, number>()
    const saida: DadosDoSped['conversoes'] = []
    for (const x of d.conversoes) {
        const u = unidadeDe.get(x.codigo)
        if (u === undefined || x.unidade === u) continue
        const chave = `${x.codigo}|${x.unidade}`
        const antes = vistos.get(chave)
        if (antes !== undefined) {
            if (Math.abs(antes - x.fator) > 1e-9) {
                const nome = descricaoDe.get(x.codigo) ?? x.codigo
                falta(c, '0220', 'FAT_CONV', `o item "${nome}" tem a unidade ${x.unidade} com dois fatores (${antes} e ${x.fator}); o Guia não admite dois fatores para a mesma unidade`, 'Produção › Movimentações › Ligações do fornecedor')
            }
            continue
        }
        if (x.unidade.length > 6) { falta(c, '0220', 'UNID_CONV', `a unidade comercial ${x.unidade} tem mais de 6 caracteres`, 'Produção › Movimentações'); continue }
        vistos.set(chave, x.fator)
        saida.push(x)
    }
    return saida
}

export function gerarEfd(d: DadosDoSped): ArquivoEfd | RecusaEfd {
    const c: Contexto = { faltas: [...d.impedimentos], avisos: [] }
    const inicio = `${d.competencia}-01`
    const fim = ultimoDia(d.competencia)
    const versao = codigoDaVersao(fim)
    if ('motivo' in versao) falta(c, '0000', 'COD_VER', versao.motivo, 'o período escolhido')
    conferirEmpresa(d, c)
    const cfg = d.config
    const simples = REGIMES_DO_SIMPLES.includes((d.regime ?? '').toUpperCase())

    // ── Bloco K: o leiaute ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
    let leiauteK: '0' | '1' | '2' | null = null
    if (simples) c.avisos.push('Bloco K sem dados: o optante pelo Simples Nacional é dispensado do Bloco K (Resolução CGSN 94/2011; Guia Prático 3.2.5, Bloco K).')
    else if (!cfg.leiauteBlocoK) falta(c, 'K010', 'IND_TP_LEIAUTE', 'leiaute do Bloco K (simplificado, completo, restrito aos saldos, ou sem Bloco K) não escolhido', CONFIG)
    else if (cfg.leiauteBlocoK === 'SEM_BLOCO_K') c.avisos.push('Bloco K sem dados: a configuração diz que o estabelecimento é dispensado do Bloco K.')
    else leiauteK = cfg.leiauteBlocoK
    if (leiauteK && !d.fechamentoDoMes) falta(c, 'K200', 'QTD', `o mês ${d.competencia.split('-').reverse().join('/')} não está fechado: o K200 é o saldo congelado no fechamento`, 'Fiscal › SPED › Fechar o mês')

    // ── Bloco H: o inventário ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
    if (cfg.inventarioMes === null) falta(c, 'H005', 'DT_INV', 'mês de entrega do inventário de 31/12 (dezembro, janeiro ou fevereiro) não informado', CONFIG)
    else if (![12, 1, 2].includes(cfg.inventarioMes)) falta(c, 'H005', 'DT_INV', `o inventário de 31/12 entra até o 2º mês seguinte (dezembro, janeiro ou fevereiro), não no mês ${cfg.inventarioMes}`, CONFIG)
    const dtInv = cfg.inventarioMes !== null && [12, 1, 2].includes(cfg.inventarioMes) ? dataDoInventario(d.competencia, cfg.inventarioMes) : null
    if (dtInv) {
        if (!cfg.inventarioMotivo) falta(c, 'H005', 'MOT_INV', 'motivo do inventário não informado', CONFIG)
        else if (cfg.inventarioMotivo !== '01') falta(c, 'H005', 'MOT_INV', `o motivo ${cfg.inventarioMotivo} pede o H020 ou o H030 (CST e base por item), que o sistema não tem; só o 01 (final do período) é gerado`, CONFIG)
        if (!d.fechamentoDoInventario) falta(c, 'H010', 'QTD', `dezembro/${dtInv.slice(0, 4)} não está fechado: o inventário de 31/12 é o saldo congelado no fechamento`, 'Fiscal › SPED › Fechar o mês')
        if ((cfg.perfil === 'A' || cfg.perfil === 'B') && !cfg.contaContabilEstoque) falta(c, 'H010', 'COD_CTA', 'conta contábil do estoque não informada (obrigatória nos perfis A e B)', CONFIG)
    }
    const [anoC, mesC] = d.competencia.split('-').map(Number)
    if (mesC === 2 && !dtInv && cfg.inventarioMes !== null) c.avisos.push(`Fevereiro sem inventário: o PVA adverte quando a EFD de fevereiro não traz o H005 de 31/12/${anoC - 1} (Guia, H001).`)

    // ── os saldos e a produção ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
    const porCodigo = new Map(d.itens.map((i) => [i.codigo, i]))
    const nomeDe = (codigo: string) => `"${porCodigo.get(codigo)?.descricao ?? codigo}"`
    const k200 = leiauteK && d.fechamentoDoMes ? d.fechamentoDoMes.saldos.filter((s) => Math.abs(s.quantidade) > 0.0005) : []
    for (const s of k200) if (s.quantidade < 0) falta(c, 'K200', 'QTD', `o item ${nomeDe(s.codigo)} fecha o mês com saldo negativo (${s.quantidade}); lance a entrada ou o ajuste que falta`, 'Produção › Movimentações')
    const k200Validos = k200.filter((s) => { const t = porCodigo.get(s.codigo)?.tipo; return !t || TIPOS_DO_K200.includes(t) })
    const h010 = dtInv && d.fechamentoDoInventario ? d.fechamentoDoInventario.saldos.filter((s) => Math.abs(s.quantidade) > 0.0005) : []
    for (const s of h010) if (s.quantidade < 0) falta(c, 'H010', 'QTD', `o item ${nomeDe(s.codigo)} tem saldo negativo em ${dtInv?.split('-').reverse().join('/')} (${s.quantidade})`, 'Produção › Movimentações')
    const producoes = leiauteK === '0' || leiauteK === '1' ? d.producoes : []
    for (const p of producoes) {
        if (!p.op || p.op.length > 30) falta(c, 'K230', 'COD_DOC_OP', `a obra "${p.op}" não tem um código de até 30 caracteres`, 'Comercial › Vendas')
        if (!p.produtos.length) falta(c, 'K230', 'COD_ITEM', `a obra ${p.op} baixou material e não tem produto da precificação na venda`, 'Comercial › Vendas')
        if (leiauteK === '1' && p.produtos.length > 1) {
            falta(c, 'K235', 'COD_ITEM', `a obra ${p.op} tem ${p.produtos.length} produtos e a baixa é da obra inteira: o leiaute completo pede o consumo por produto (K235); escolha o simplificado ou separe as obras`, CONFIG)
        }
        if (leiauteK === '1') for (const x of p.consumos) {
            const t = porCodigo.get(x.codigo)?.tipo
            if (t && !TIPOS_DO_K235.includes(t)) falta(c, 'K235', 'COD_ITEM', `o insumo ${nomeDe(x.codigo)} é do tipo ${t} (${TIPOS_DE_ITEM[t]}), que não entra no K235`, porCodigo.get(x.codigo)?.onde ?? 'Produção › Movimentações')
        }
    }

    // ── o Bloco C das entradas (e o 0150) ──────────────────────────────────────────────────────────────────────────────────────────────────
    const contribuinteIpi = cfg.indAtiv === '0'
    const blocoC = montarBlocoC(d.entradas, d.segmento, contribuinteIpi, c.faltas)
    const codigoDoFornecedor = new Map(blocoC.participantes.map((p) => [p.documento, p.linha[1]]))
    const saidas = montarSaidas(d.saidas, contribuinteIpi, c.faltas, (doc) => codigoDoFornecedor.get(doc) ?? null)
    const mes = d.competencia.split('-').reverse().join('/')
    if (!d.saidas.length && !d.semSaidas) falta(c, 'C100', 'IND_OPER', `faltam as notas de saída de ${mes}: importe os XMLs das NF-e emitidas no mês, ou declare "Não houve saídas neste mês"`, 'Fiscal › SPED › Saídas do mês')
    if (d.saidas.length && d.semSaidas) falta(c, 'C100', 'IND_OPER', `${mes} está declarado sem saídas e tem ${d.saidas.length} NF-e de saída importada(s): desfaça a declaração`, 'Fiscal › SPED › Saídas do mês')
    for (const u of blocoC.unidades) {
        if (!d.conversoes.some((x) => x.codigo === u.codigo && x.unidade === u.unidade)) falta(c, '0220', 'UNID_CONV', `o item ${nomeDe(u.codigo)} entra em ${u.unidade} e não tem o fator para a unidade do estoque`, 'Produção › Movimentações › Ligações do fornecedor')
    }

    // ── os itens referenciados (0200) ──────────────────────────────────────────────────────────────────────────────────────────────────────
    const codigos = new Set<string>([...k200Validos.map((s) => s.codigo), ...h010.map((s) => s.codigo), ...blocoC.itens])
    for (const p of producoes) { for (const x of p.produtos) codigos.add(x.codigo); if (leiauteK === '1') for (const x of p.consumos) codigos.add(x.codigo) }
    const itens = conferirItens(d, c, codigos)
    const conversoes = conversoesDosItens(d, c, itens)

    c.avisos.push(`Bloco C: ${d.entradas.length} NF-e de entrada (C100, C170, C190) e ${d.saidas.length} NF-e de saída de emissão própria (C100 e C190; o Guia dispensa o C170)${d.semSaidas ? `; o mês está declarado sem saídas${d.semSaidas.por ? ` por ${d.semSaidas.por}` : ''} em ${d.semSaidas.em.slice(0, 10).split('-').reverse().join('/')}` : ''}. PIS e COFINS ficam vazios (EFD-Contribuições).`)
    c.avisos.push('Bloco E: a apuração das operações próprias sai dos C190 deste arquivo, sem ajustes (E111), sem ICMS-ST (E200) e sem DIFAL (E300); ajuste que a UF exija é da contabilidade.')
    const codVer = 'codVer' in versao ? versao.codVer : ''
    const saldo = saldoCredorAnterior(d.competencia, contribuinteIpi, cfg.saldoInicial, d.apuracaoAnterior, c.faltas)
    const linha1010 = registro1010(cfg.bloco1, c.faltas)
    const registrosDoC = [...blocoC.c, ...saidas.c]
    const apuracao = montarApuracao({ competencia: d.competencia, inicio, fim, contribuinteIpi, registrosDoC, ipi: [...blocoC.ipi, ...saidas.ipi],
        saldo: saldo ?? { icms: 0, ipi: contribuinteIpi ? 0 : null }, obrigacao: cfg.obrigacaoIcms, faltas: saldo ? c.faltas : [] })

    // ── a montagem ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
    const registros: string[][] = []
    const participantes = [...blocoC.participantes, ...saidas.participantes].map((p) => p.linha).sort((a, b) => (a[1] < b[1] ? -1 : 1))
    registros.push(...blocoZero(d, c, inicio, fim, codVer, itens, conversoes, participantes))
    registros.push(['0990', '?'])
    registros.push(['B001', '1'], ['B990', '?'])
    if (registrosDoC.length) registros.push(['C001', '0'], ...registrosDoC, ['C990', '?']); else registros.push(['C001', '1'], ['C990', '?'])
    registros.push(['D001', '1'], ['D990', '?'])
    registros.push(['E001', '0'], ...apuracao.registros, ['E990', '?'])
    registros.push(['G001', '1'], ['G990', '?'])
    // H
    if (dtInv) {
        const vlInv = h010.reduce((s, x) => s + Math.round(x.valor * 100) / 100, 0)
        registros.push(['H001', '0'], ['H005', data(dtInv), dinheiro(vlInv), '01'])
        if (Math.round(vlInv * 100) !== 0) for (const s of [...h010].sort((a, b) => (a.codigo < b.codigo ? -1 : 1))) {
            registros.push(['H010', s.codigo, porCodigo.get(s.codigo)?.unidade ?? '', numero(s.quantidade, 3), numero(s.valor / s.quantidade, 6), dinheiro(s.valor), '0', '', '',
                campoTexto(c, 'H010', 'COD_CTA', cfg.contaContabilEstoque, 255, CONFIG, cfg.perfil !== 'C'), ''])
        }
    } else registros.push(['H001', '1'])
    registros.push(['H990', '?'])
    // K
    if (leiauteK) {
        registros.push(['K001', '0'], ['K010', leiauteK], ['K100', data(inicio), data(fim)])
        for (const s of [...k200Validos].sort((a, b) => (a.codigo < b.codigo ? -1 : 1))) registros.push(['K200', data(fim), s.codigo, numero(s.quantidade, 3), '0', ''])
        for (const p of [...producoes].sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : a.op < b.op ? -1 : 1))) {
            for (const x of p.produtos) {
                registros.push(['K230', data(p.data), data(p.data), p.op, x.codigo, numero(x.quantidade, 6)])
                if (leiauteK === '1') {
                    const somas = new Map<string, { data: string; quantidade: number }>()
                    for (const y of p.consumos) {
                        const chave = `${y.data}|${y.codigo}`
                        const v = somas.get(chave) ?? { data: y.data, quantidade: 0 }
                        v.quantidade += y.quantidade
                        somas.set(chave, v)
                    }
                    for (const [chave, v] of [...somas.entries()].sort()) if (v.quantidade > 0.0000005) registros.push(['K235', data(v.data), chave.split('|')[1], numero(v.quantidade, 6), ''])
                }
            }
        }
    } else registros.push(['K001', '1'])
    registros.push(['K990', '?'])
    registros.push(['1001', '0'], linha1010, ['1990', '?'])
    // todas as faltas de uma vez (as da conferência e as dos textos de cada campo): a lista inteira do que preencher
    if (c.faltas.length) return { ok: false, faltas: semRepetir(c.faltas), avisos: c.avisos }
    const linhas = fecharArquivo(registros)
    const contagem: Record<string, number> = {}
    for (const l of linhas) { const r = l.split('|')[1]; contagem[r] = (contagem[r] ?? 0) + 1 }
    return { ok: true, texto: linhas.join(FIM_DE_LINHA) + FIM_DE_LINHA, linhas, contagem, codVer, avisos: c.avisos, apuracao: { icmsTransportar: apuracao.icmsTransportar, ipiTransportar: apuracao.ipiTransportar } }
}

/** Os totalizadores: o X990 de cada bloco (as linhas do bloco, com a abertura e o próprio encerramento) e o Bloco 9 inteiro. */
export function fecharArquivo(registros: string[][]): string[] {
    const porBloco = new Map<string, number>()
    for (const r of registros) porBloco.set(blocoDe(r[0]), (porBloco.get(blocoDe(r[0])) ?? 0) + 1)
    const corpo = registros.map((r) => (r[0].endsWith('990') && r[1] === '?' ? [r[0], String(porBloco.get(blocoDe(r[0])))] : r))
    for (const r of corpo) {
        const def = REGISTROS[r[0]]
        if (!def) throw new Error(`registro fora do leiaute: ${r[0]}`)
        if (def.campos.length !== r.length) throw new Error(`o ${r[0]} tem ${r.length} campos e o leiaute pede ${def.campos.length}`)
    }
    const contagem = new Map<string, number>()
    for (const r of corpo) contagem.set(r[0], (contagem.get(r[0]) ?? 0) + 1)
    const regsDo9 = ['9001', '9900', '9990', '9999']
    const todos = [...new Set([...contagem.keys(), ...regsDo9])].sort((a, b) => {
        const ba = ORDEM_DOS_BLOCOS.indexOf(blocoDe(a) as typeof ORDEM_DOS_BLOCOS[number]); const bb = ORDEM_DOS_BLOCOS.indexOf(blocoDe(b) as typeof ORDEM_DOS_BLOCOS[number])
        return ba - bb || (a < b ? -1 : 1)
    })
    const n9900 = todos.length
    const qtdDo = (reg: string) => (reg === '9001' || reg === '9990' || reg === '9999' ? 1 : reg === '9900' ? n9900 : (contagem.get(reg) as number))
    const bloco9 = [['9001', '0'], ...todos.map((reg) => ['9900', reg, String(qtdDo(reg))])]
    bloco9.push(['9990', String(bloco9.length + 2)])
    const total = corpo.length + bloco9.length + 1
    return [...corpo, ...bloco9, ['9999', String(total)]].map(linha)
}
