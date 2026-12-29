/**
 * O VALIDADOR ESTRUTURAL do arquivo EFD ICMS/IPI (dono do produto, 29/12/2026). Não há PVA aqui: este confere o que dá para conferir sem as
 * tabelas externas, pelas regras do Guia Prático 3.2.5 e da NT 2025.001 (item 2.1.1):
 *  - cada linha começa e termina com o pipe e acaba em CR LF; o texto é ISO-8859-1 (nenhum caractere acima de U+00FF);
 *  - o registro existe no leiaute e tem EXATAMENTE os campos dele;
 *  - a hierarquia: o 0000 primeiro e o 9999 por último; os blocos na ordem (0, B, C, D, E, G, H, K, 1, 9), cada um aberto pelo X001 e fechado
 *    pelo X990; cada registro de nível ≥ 2 vem depois do pai (o do nível acima);
 *  - os totalizadores: X990 = linhas do bloco; 9900 = a contagem real de cada registro, e todos os registros presentes listados; 9990 = linhas
 *    do Bloco 9 mais o 9999; 9999 = linhas do arquivo;
 *  - o indicador de movimento: X001 = 1 só com a abertura e o encerramento; = 0 com pelo menos um registro de dados;
 *  - as datas: ddmmaaaa válidas; K100, K200, K230, K235 e C100 (DT_E_S) dentro do período do 0000; K200 na data final do K100; H005 e DT_DOC
 *    até a data final;
 *  - os números: sem ponto de milhar, vírgula decimal;
 *  - os totais: H005 = Σ H010; e, no Bloco C, cada C190 = Σ C170 da mesma combinação CST + CFOP + alíquota (base, ICMS, base ST, ICMS ST, IPI)
 *    e o C100 = Σ C190 (VL_BC_ICMS, VL_ICMS, VL_BC_ICMS_ST, VL_ICMS_ST, VL_IPI);
 *  - as referências: COD_ITEM do K200, K230, K235, H010 e C170 existe no 0200; a UNID do 0200 e do 0220 existe no 0190; COD_PART do C100 no 0150;
 *  - a APURAÇÃO (Guia 3.2.5, E001, E110, E116, E520 e 1001): o E001 com E100 e E110; o E500 quando o 0000 diz industrial (IND_ATIV 0); o 1001
 *    com o 1010; o E100 e o E500 cobrindo o período do 0000; E110 VL_TOT_DEBITOS = Σ VL_ICMS dos C190 das saídas e VL_TOT_CREDITOS = Σ dos C190
 *    das entradas; o saldo (campos 11, 13 e 14) pela expressão do Guia; Σ VL_OR do E116 = VL_ICMS_RECOLHER + DEB_ESP; E520 VL_DEB_IPI e
 *    VL_CRED_IPI = Σ VL_IPI dos E510 pelo primeiro dígito do CFOP, e o saldo; Σ VL_IPI dos E510 = Σ VL_IPI dos C190.
 * Puro. Devolve os erros (cada um com a linha) e os avisos (o que o PVA exigiria além da estrutura).
 */
import { ORDEM_DOS_BLOCOS, REGISTROS, blocoDe } from './leiaute'

export type ErroDoArquivo = { linha: number; registro: string; mensagem: string }
export type Validacao = { ok: boolean; erros: ErroDoArquivo[]; avisos: string[]; contagem: Record<string, number> }

const CAMPOS_DE_DATA = new Set(['DT_INI', 'DT_FIN', 'DT_DOC', 'DT_E_S', 'DT_INV', 'DT_EST', 'DT_INI_OP', 'DT_FIN_OP', 'DT_SAIDA', 'DT_VCTO'])
const CAMPOS_NUMERICOS = new Set(['VL_DOC', 'VL_DESC', 'VL_ABAT_NT', 'VL_MERC', 'VL_FRT', 'VL_SEG', 'VL_OUT_DA', 'VL_BC_ICMS', 'VL_ICMS', 'VL_BC_ICMS_ST', 'VL_ICMS_ST',
    'VL_IPI', 'VL_PIS', 'VL_COFINS', 'VL_PIS_ST', 'VL_COFINS_ST', 'QTD', 'VL_ITEM', 'ALIQ_ICMS', 'ALIQ_ST', 'VL_BC_IPI', 'ALIQ_IPI', 'VL_OPR', 'VL_RED_BC',
    'VL_INV', 'VL_UNIT', 'VL_ITEM_IR', 'QTD_ENC', 'FAT_CONV', 'QTD_REG_BLC', 'QTD_LIN',
    'VL_TOT_DEBITOS', 'VL_AJ_DEBITOS', 'VL_TOT_AJ_DEBITOS', 'VL_ESTORNOS_CRED', 'VL_TOT_CREDITOS', 'VL_AJ_CREDITOS', 'VL_TOT_AJ_CREDITOS', 'VL_ESTORNOS_DEB',
    'VL_SLD_CREDOR_ANT', 'VL_SLD_APURADO', 'VL_TOT_DED', 'VL_ICMS_RECOLHER', 'VL_SLD_CREDOR_TRANSPORTAR', 'DEB_ESP', 'VL_OR', 'VL_CONT_IPI',
    'VL_SD_ANT_IPI', 'VL_DEB_IPI', 'VL_CRED_IPI', 'VL_OD_IPI', 'VL_OC_IPI', 'VL_SC_IPI', 'VL_SD_IPI'])

function dataValida(v: string): string | null {
    const m = /^(\d{2})(\d{2})(\d{4})$/.exec(v)
    if (!m) return null
    const iso = `${m[3]}-${m[2]}-${m[1]}`
    const d = new Date(`${iso}T00:00:00Z`)
    return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? null : iso
}
const valor = (v: string) => (v === '' ? 0 : Number(v.replace(',', '.')))
const centavos = (v: number) => Math.round(v * 100)

export function validarEfd(arquivo: string): Validacao {
    const erros: ErroDoArquivo[] = []
    const avisos: string[] = []
    const erro = (linha: number, registro: string, mensagem: string) => erros.push({ linha, registro, mensagem })
    for (let i = 0; i < arquivo.length; i++) if (arquivo.charCodeAt(i) > 0xff) { erro(0, '-', `caractere fora do ISO-8859-1 na posição ${i}: ${arquivo[i]}`); break }
    if (!arquivo.endsWith('\r\n')) erro(0, '-', 'o arquivo não termina em CR LF')
    const brutas = arquivo.split('\r\n')
    if (brutas[brutas.length - 1] === '') brutas.pop()
    const linhas: Array<{ n: number; reg: string; campos: string[]; nomes: readonly string[] }> = []
    brutas.forEach((l, i) => {
        const n = i + 1
        if (l.includes('\n') || l.includes('\r')) erro(n, '-', 'fim de linha que não é CR LF')
        if (!l.startsWith('|') || !l.endsWith('|')) { erro(n, '-', 'a linha não começa e termina com o pipe'); return }
        const campos = l.slice(1, -1).split('|')
        const reg = campos[0]
        const def = REGISTROS[reg]
        if (!def) { erro(n, reg, 'registro fora do leiaute'); return }
        if (campos.length !== def.campos.length) erro(n, reg, `${campos.length} campos; o leiaute pede ${def.campos.length}`)
        linhas.push({ n, reg, campos, nomes: def.campos })
    })
    const contagem: Record<string, number> = {}
    for (const l of linhas) contagem[l.reg] = (contagem[l.reg] ?? 0) + 1
    if (!linhas.length) return { ok: false, erros: [{ linha: 0, registro: '-', mensagem: 'arquivo vazio' }], avisos, contagem }

    // o período do 0000
    const r0 = linhas[0]
    if (r0.reg !== '0000') erro(r0.n, r0.reg, 'o primeiro registro não é o 0000')
    const ini = r0.reg === '0000' ? dataValida(r0.campos[3]) : null
    const fim = r0.reg === '0000' ? dataValida(r0.campos[4]) : null
    if (r0.reg === '0000' && (!ini || !fim || ini > fim)) erro(r0.n, '0000', 'DT_INI/DT_FIN inválidas')
    const ultima = linhas[linhas.length - 1]
    if (ultima.reg !== '9999') erro(ultima.n, ultima.reg, 'o último registro não é o 9999')
    else if (Number(ultima.campos[1]) !== brutas.length) erro(ultima.n, '9999', `QTD_LIN ${ultima.campos[1]}; o arquivo tem ${brutas.length} linhas`)

    // a ordem dos blocos, a abertura e o encerramento, e a hierarquia
    const corpo = linhas.slice(1, ultima.reg === '9999' ? -1 : undefined)
    let blocoAtual = -1
    let aberto: string | null = null
    let dadosNoBloco = 0
    let indicador = ''
    const pilha: string[] = []
    // o 0000 conta no Bloco 0 (o 0990 soma do 0000 ao próprio 0990)
    const linhasDoBloco = new Map<string, number>(r0.reg === '0000' ? [['0', 1]] : [])
    for (const l of corpo) {
        const b = blocoDe(l.reg)
        const ib = ORDEM_DOS_BLOCOS.indexOf(b as typeof ORDEM_DOS_BLOCOS[number])
        linhasDoBloco.set(b, (linhasDoBloco.get(b) ?? 0) + 1)
        const def = REGISTROS[l.reg]
        if (l.reg.endsWith('001')) {
            if (ib <= blocoAtual) erro(l.n, l.reg, `o bloco ${b} está fora da ordem (${ORDEM_DOS_BLOCOS.join(', ')})`)
            if (aberto) erro(l.n, l.reg, `o bloco ${aberto} não foi encerrado`)
            blocoAtual = ib; aberto = b; dadosNoBloco = 0; indicador = l.campos[1]; pilha.length = 0; pilha.push(l.reg)
            continue
        }
        if (aberto !== b) { erro(l.n, l.reg, `registro do bloco ${b} fora do bloco aberto (${aberto ?? 'nenhum'})`); continue }
        if (l.reg.endsWith('990')) {
            if (indicador === '1' && dadosNoBloco > 0) erro(l.n, l.reg, `o ${b}001 diz "sem dados" e o bloco tem ${dadosNoBloco} registro(s) de dados`)
            if (indicador === '0' && dadosNoBloco === 0) erro(l.n, l.reg, `o ${b}001 diz "com dados" e o bloco não tem registro de dados`)
            if (Number(l.campos[1]) !== linhasDoBloco.get(b) && b !== '9') erro(l.n, l.reg, `${l.campos[1]} linhas declaradas; o bloco tem ${linhasDoBloco.get(b)}`)
            if (b === '9' && Number(l.campos[1]) !== (linhasDoBloco.get(b) ?? 0) + 1) erro(l.n, l.reg, `${l.campos[1]} linhas declaradas; o Bloco 9 tem ${(linhasDoBloco.get(b) ?? 0) + 1} com o 9999`)
            aberto = null
            continue
        }
        dadosNoBloco++
        while (pilha.length > def.nivel - 1) pilha.pop()
        if (pilha[pilha.length - 1] !== def.pai) erro(l.n, l.reg, `o ${l.reg} (nível ${def.nivel}) vem sem o pai ${def.pai} logo acima`)
        pilha.push(l.reg)
    }
    if (aberto) erro(ultima.n, '-', `o bloco ${aberto} não foi encerrado`)
    for (const b of ORDEM_DOS_BLOCOS) if (!linhasDoBloco.has(b)) erro(0, `${b}001`, `falta o bloco ${b}`)

    // o 9900: a contagem real e todos os registros listados
    const listados = new Map<string, number>()
    for (const l of linhas.filter((x) => x.reg === '9900')) {
        if (listados.has(l.campos[1])) erro(l.n, '9900', `o ${l.campos[1]} está listado duas vezes`)
        listados.set(l.campos[1], Number(l.campos[2]))
        if ((contagem[l.campos[1]] ?? 0) !== Number(l.campos[2])) erro(l.n, '9900', `${l.campos[1]}: ${l.campos[2]} declarados; o arquivo tem ${contagem[l.campos[1]] ?? 0}`)
    }
    for (const reg of Object.keys(contagem)) if (!listados.has(reg)) erro(0, '9900', `o ${reg} (${contagem[reg]}) não está no 9900`)

    // os campos: datas, números
    const k100: Array<{ ini: string; fim: string }> = []
    let k230Aberto: { ini: string | null; fim: string | null } | null = null
    for (const l of linhas) {
        l.nomes.forEach((nome, i) => {
            const v = l.campos[i]
            if (v === undefined || v === '') return
            if (CAMPOS_DE_DATA.has(nome)) {
                const iso = dataValida(v)
                if (!iso) { erro(l.n, l.reg, `${nome} "${v}" não é uma data ddmmaaaa`); return }
                if (ini && fim && l.reg !== '0000' && nome !== 'DT_VCTO') {
                    const dentro = iso >= ini && iso <= fim
                    if (['K100', 'K200', 'K235'].includes(l.reg) || (l.reg === 'K230' && nome === 'DT_FIN_OP') || (l.reg === 'C100' && nome === 'DT_E_S')) {
                        if (!dentro) erro(l.n, l.reg, `${nome} ${v} fora do período do arquivo`)
                    } else if (iso > fim) erro(l.n, l.reg, `${nome} ${v} depois do fim do período`)
                }
            }
            if (CAMPOS_NUMERICOS.has(nome) && !/^-?\d+(,\d+)?$/.test(v)) erro(l.n, l.reg, `${nome} "${v}" não é número no formato da EFD (sem milhar, vírgula decimal)`)
        })
        if (l.reg === 'K100') k100.push({ ini: dataValida(l.campos[1]) ?? '', fim: dataValida(l.campos[2]) ?? '' })
        if (l.reg === 'K200' && k100.length && dataValida(l.campos[1]) !== k100[k100.length - 1].fim) erro(l.n, 'K200', 'DT_EST diferente da data final do K100')
        if (l.reg === 'K230') k230Aberto = { ini: dataValida(l.campos[1]), fim: dataValida(l.campos[2]) }
        if (l.reg === 'K235' && k230Aberto?.ini && k230Aberto.fim) {
            const s = dataValida(l.campos[1])
            if (s && (s < k230Aberto.ini || s > k230Aberto.fim)) erro(l.n, 'K235', 'DT_SAIDA fora do período da ordem de produção (K230)')
        }
    }

    // as referências
    const itens = new Set(linhas.filter((l) => l.reg === '0200').map((l) => l.campos[1]))
    const unidades = new Set(linhas.filter((l) => l.reg === '0190').map((l) => l.campos[1]))
    const participantes = new Set(linhas.filter((l) => l.reg === '0150').map((l) => l.campos[1]))
    for (const l of linhas) {
        if (['K200', 'K230', 'H010', 'C170'].includes(l.reg) || l.reg === 'K235') {
            const cod = l.reg === 'K200' ? l.campos[2] : l.reg === 'K230' ? l.campos[4] : l.reg === 'K235' ? l.campos[2] : l.reg === 'H010' ? l.campos[1] : l.campos[2]
            if (!itens.has(cod)) erro(l.n, l.reg, `COD_ITEM ${cod} não está no 0200`)
        }
        if (l.reg === '0200' && !unidades.has(l.campos[5])) erro(l.n, '0200', `UNID_INV ${l.campos[5]} não está no 0190`)
        if (l.reg === '0220' && !unidades.has(l.campos[1])) erro(l.n, '0220', `UNID_CONV ${l.campos[1]} não está no 0190`)
        if (l.reg === 'C100' && l.campos[3] && !participantes.has(l.campos[3])) erro(l.n, 'C100', `COD_PART ${l.campos[3]} não está no 0150`)
    }

    // os totais: H005 = Σ H010; C190 = Σ C170 (por CST + CFOP + alíquota); C100 = Σ C190
    for (let i = 0; i < linhas.length; i++) {
        const l = linhas[i]
        if (l.reg === 'H005') {
            let soma = 0
            for (let j = i + 1; j < linhas.length && linhas[j].reg === 'H010'; j++) soma += centavos(valor(linhas[j].campos[5]))
            if (soma !== centavos(valor(l.campos[2]))) erro(l.n, 'H005', `VL_INV ${l.campos[2]}; a soma dos H010 é ${(soma / 100).toFixed(2).replace('.', ',')}`)
        }
        if (l.reg === 'C100') {
            const filhos: typeof linhas = []
            for (let j = i + 1; j < linhas.length && ['C170', 'C190'].includes(linhas[j].reg); j++) filhos.push(linhas[j])
            const c170 = filhos.filter((x) => x.reg === 'C170')
            const c190 = filhos.filter((x) => x.reg === 'C190')
            // C170: VL_BC_ICMS 12, VL_ICMS 14, VL_BC_ICMS_ST 15, VL_ICMS_ST 17, VL_IPI 23; C190: 5, 6, 7, 8, 10
            const pares: Array<[number, number, string]> = [[12, 5, 'VL_BC_ICMS'], [14, 6, 'VL_ICMS'], [15, 7, 'VL_BC_ICMS_ST'], [17, 8, 'VL_ICMS_ST'], [23, 10, 'VL_IPI']]
            if (c170.length) for (const g of c190) {
                const dosItens = c170.filter((x) => x.campos[9] === g.campos[1] && x.campos[10] === g.campos[2] && valor(x.campos[13]) === valor(g.campos[3]))
                if (!dosItens.length) erro(g.n, 'C190', `a combinação CST ${g.campos[1]}, CFOP ${g.campos[2]}, alíquota ${g.campos[3]} não existe nos C170`)
                for (const [ci, gi, nome] of pares) {
                    const soma = dosItens.reduce((s, x) => s + centavos(valor(x.campos[ci])), 0)
                    if (soma !== centavos(valor(g.campos[gi]))) erro(g.n, 'C190', `${nome} ${g.campos[gi]}; a soma dos C170 da combinação é ${(soma / 100).toFixed(2).replace('.', ',')}`)
                }
            }
            // C100: VL_BC_ICMS 20, VL_ICMS 21, VL_BC_ICMS_ST 22, VL_ICMS_ST 23, VL_IPI 24
            for (const [ci, gi, nome] of [[20, 5, 'VL_BC_ICMS'], [21, 6, 'VL_ICMS'], [22, 7, 'VL_BC_ICMS_ST'], [23, 8, 'VL_ICMS_ST'], [24, 10, 'VL_IPI']] as Array<[number, number, string]>) {
                const soma = c190.reduce((s, x) => s + centavos(valor(x.campos[gi])), 0)
                if (soma !== centavos(valor(l.campos[ci]))) erro(l.n, 'C100', `${nome} ${l.campos[ci]}; a soma dos C190 é ${(soma / 100).toFixed(2).replace('.', ',')}`)
            }
            if (!c190.length) erro(l.n, 'C100', 'C100 sem C190')
        }
    }

    conferirApuracao(linhas, r0.reg === '0000' ? r0.campos : null, erro)
    return { ok: erros.length === 0, erros, avisos, contagem }
}

type LinhaLida = { n: number; reg: string; campos: string[] }
const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',')

/** O Bloco E e o 1010 conferidos contra o próprio arquivo (Guia 3.2.5: E001, E110 campos 02, 06, 11, 13 e 14, E116, E510, E520 e 1001). */
function conferirApuracao(linhas: readonly LinhaLida[], r0: string[] | null, erro: (linha: number, registro: string, mensagem: string) => void) {
    const de = (reg: string) => linhas.filter((l) => l.reg === reg)
    const e001 = de('E001')[0]
    if (e001 && (!de('E100').length || !de('E110').length)) erro(e001.n, 'E001', 'o Bloco E não traz o E100 e o E110 (apuração do ICMS), que o Guia exige sempre')
    if (r0 && r0[14] === '0' && !de('E500').length) erro(e001?.n ?? 0, 'E500', 'o 0000 diz industrial (IND_ATIV 0) e falta o E500 (apuração do IPI)')
    const r1001 = de('1001')[0]
    if (r1001 && !de('1010').length) erro(r1001.n, '1001', 'o Bloco 1 não traz o 1010, que o Guia exige sempre')
    for (const p of [...de('E100'), ...de('E500')]) {
        const [i, f] = p.reg === 'E100' ? [p.campos[1], p.campos[2]] : [p.campos[2], p.campos[3]]
        if (r0 && (i !== r0[3] || f !== r0[4])) erro(p.n, p.reg, `o período ${i} a ${f} não cobre o do 0000 (${r0[3]} a ${r0[4]})`)
    }
    // os C190 por operação, e o IPI total
    let operacao = ''
    let debitos = 0, creditos = 0, ipiDosC190 = 0
    for (const l of linhas) {
        if (l.reg === 'C100') operacao = l.campos[1]
        if (l.reg === 'C190') {
            if (operacao === '1') debitos += centavos(valor(l.campos[6])); else if (operacao === '0') creditos += centavos(valor(l.campos[6]))
            ipiDosC190 += centavos(valor(l.campos[10]))
        }
    }
    for (const e of de('E110')) {
        const v = (i: number) => centavos(valor(e.campos[i]))
        if (v(1) !== debitos) erro(e.n, 'E110', `VL_TOT_DEBITOS ${e.campos[1]}; a soma do VL_ICMS dos C190 das saídas é ${reais(debitos)}`)
        if (v(5) !== creditos) erro(e.n, 'E110', `VL_TOT_CREDITOS ${e.campos[5]}; a soma do VL_ICMS dos C190 das entradas é ${reais(creditos)}`)
        const expressao = v(1) + v(2) + v(3) + v(4) - (v(5) + v(6) + v(7) + v(8) + v(9))
        const apurado = Math.max(0, expressao)
        if (v(10) !== apurado) erro(e.n, 'E110', `VL_SLD_APURADO ${e.campos[10]}; pela expressão do Guia é ${reais(apurado)}`)
        const recolher = Math.max(0, v(10) - v(11))
        if (v(12) !== recolher) erro(e.n, 'E110', `VL_ICMS_RECOLHER ${e.campos[12]}; VL_SLD_APURADO − VL_TOT_DED é ${reais(recolher)}`)
        const transportar = Math.max(0, -(expressao - v(11)))
        if (v(13) !== transportar) erro(e.n, 'E110', `VL_SLD_CREDOR_TRANSPORTAR ${e.campos[13]}; pela expressão do Guia é ${reais(transportar)}`)
        const e116 = de('E116').reduce((s, x) => s + centavos(valor(x.campos[2])), 0)
        if (e116 !== v(12) + v(14)) erro(e.n, 'E110', `a soma do VL_OR dos E116 é ${reais(e116)}; VL_ICMS_RECOLHER + DEB_ESP é ${reais(v(12) + v(14))}`)
    }
    const e510 = de('E510')
    for (const e of de('E520')) {
        const v = (i: number) => centavos(valor(e.campos[i]))
        const soma = (f: (cfop: string) => boolean) => e510.filter((x) => f(x.campos[1])).reduce((s, x) => s + centavos(valor(x.campos[5])), 0)
        const deb = soma((cfop) => '567'.includes(cfop[0])), cred = soma((cfop) => '123'.includes(cfop[0]))
        if (v(2) !== deb) erro(e.n, 'E520', `VL_DEB_IPI ${e.campos[2]}; a soma do VL_IPI dos E510 de saída é ${reais(deb)}`)
        if (v(3) !== cred) erro(e.n, 'E520', `VL_CRED_IPI ${e.campos[3]}; a soma do VL_IPI dos E510 de entrada é ${reais(cred)}`)
        const exp = v(2) + v(4) - (v(1) + v(3) + v(5))
        if (v(6) !== Math.max(0, -exp) || v(7) !== Math.max(0, exp)) erro(e.n, 'E520', `VL_SC_IPI ${e.campos[6]} e VL_SD_IPI ${e.campos[7]} não fecham com a expressão do Guia (${reais(exp)})`)
    }
    if (e510.length || de('E520').length) {
        const total = e510.reduce((s, x) => s + centavos(valor(x.campos[5])), 0)
        if (total !== ipiDosC190) erro(e510[0]?.n ?? 0, 'E510', `a soma do VL_IPI dos E510 é ${reais(total)}; a dos C190 é ${reais(ipiDosC190)}`)
    }
}
