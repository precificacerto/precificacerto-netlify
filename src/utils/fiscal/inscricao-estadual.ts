/**
 * A INSCRIÇÃO ESTADUAL pelo dígito verificador de cada UF (cadastro fiscal para emitir, dono do produto, 29/12/2026: "se está faltando alguma
 * coisa, faça e deixe pronto"). Fonte: as rotinas de conferência publicadas pelo SINTEGRA ("Conferência de Inscrições Estaduais", uma página por
 * UF, com o exemplo de cada uma). Os exemplos do SINTEGRA são os casos do teste (`cadastro-fiscal-documentos.test.ts`): a rotina e o exemplo
 * são duas fontes, e a rotina só passa se as duas concordam.
 *
 * Pura. Devolve a recusa NOMEADA (o que não fecha, e em qual UF), nunca um booleano mudo: quem lê sabe o que corrigir.
 * "ISENTO" não é inscrição: o cliente isento é o indIEDest 2, e a NF-e não leva a IE dele (MOC, E16a).
 */

export type ResultadoDaIe = { ok: true; digitos: string } | { ok: false; motivo: string }

const so = (v: string) => v.replace(/\D/g, '')
const soma = (d: string, pesos: readonly number[], inicio = 0) => pesos.reduce((t, p, i) => t + p * Number(d[inicio + i]), 0)
/** 9..2 para n posições: [n+1, n, ..., 2]. */
const decrescente = (n: number) => Array.from({ length: n }, (_, i) => n + 1 - i)
/** O resto de 11 com a regra mais comum: resto 0 ou 1 → 0; senão 11 − resto. */
const mod11 = (s: number) => { const r = s % 11; return r < 2 ? 0 : 11 - r }
/** 11 − resto, e 10 ou 11 → 0. */
const onzeMenos = (s: number) => { const d = 11 - (s % 11); return d >= 10 ? 0 : d }

type Rotina = (d: string) => string | null // devolve o motivo, ou null quando confere

const tamanho = (d: string, ...t: number[]) => (t.includes(d.length) ? null : `tem ${d.length} dígitos, e a IE da UF tem ${t.join(' ou ')}`)
const comeca = (d: string, ...p: string[]) => (p.some((x) => d.startsWith(x)) ? null : `começa por ${d.slice(0, 2)}, e a IE da UF começa por ${p.join(' ou ')}`)
const confere = (calculado: number, d: string, pos: number, rotulo = 'o dígito verificador') =>
    Number(d[pos]) === calculado ? null : `${rotulo} não confere (calculado ${calculado}, informado ${d[pos]})`

const ROTINAS: Readonly<Record<string, Rotina>> = {
    AC: (d) => tamanho(d, 13) ?? comeca(d, '01') ?? confere(onzeMenos(soma(d, [4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])), d, 11, 'o 1º dígito verificador')
        ?? confere(onzeMenos(soma(d, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])), d, 12, 'o 2º dígito verificador'),
    AL: (d) => tamanho(d, 9) ?? comeca(d, '24') ?? confere(((soma(d, decrescente(8)) * 10) % 11) % 10, d, 8),
    AP: (d) => {
        const e = tamanho(d, 9) ?? comeca(d, '03'); if (e) return e
        const n = Number(d.slice(0, 8))
        const [p, dd] = n <= 3017000 ? [5, 0] : n <= 3019022 ? [9, 1] : [0, 0]
        const r = 11 - ((p + soma(d, decrescente(8))) % 11)
        return confere(r === 10 ? 0 : r === 11 ? dd : r, d, 8)
    },
    AM: (d) => { const e = tamanho(d, 9); if (e) return e; const s = soma(d, decrescente(8)); return confere(s < 11 ? 11 - s : mod11(s), d, 8) },
    BA: (d) => {
        const e = tamanho(d, 8, 9); if (e) return e
        const n = d.length - 2 // os dígitos antes dos dois verificadores
        const chave = d.length === 8 ? d[0] : d[1]
        const modulo10 = ['0', '1', '2', '3', '4', '5', '8'].includes(chave)
        const calc = (s: number) => (modulo10 ? (s % 10 === 0 ? 0 : 10 - (s % 10)) : mod11(s))
        // o 2º verificador primeiro (sobre os n dígitos), depois o 1º (sobre os n dígitos e o 2º)
        const dv2 = calc(soma(d, decrescente(n)))
        const base1 = d.slice(0, n) + String(dv2)
        const dv1 = calc(soma(base1, decrescente(n + 1)))
        return confere(dv1, d, n, 'o 1º dígito verificador') ?? confere(dv2, d, n + 1, 'o 2º dígito verificador')
    },
    CE: (d) => tamanho(d, 9) ?? confere(onzeMenos(soma(d, decrescente(8))), d, 8),
    DF: (d) => tamanho(d, 13) ?? comeca(d, '07') ?? confere(onzeMenos(soma(d, [4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])), d, 11, 'o 1º dígito verificador')
        ?? confere(onzeMenos(soma(d, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])), d, 12, 'o 2º dígito verificador'),
    ES: (d) => tamanho(d, 9) ?? confere(mod11(soma(d, decrescente(8))), d, 8),
    GO: (d) => {
        const e = tamanho(d, 9) ?? comeca(d, '10', '11', '15', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29'); if (e) return e
        if (d.slice(0, 8) === '11094402') return d[8] === '0' || d[8] === '1' ? null : 'o dígito verificador da inscrição 11094402 é 0 ou 1'
        const r = soma(d, decrescente(8)) % 11
        const n = Number(d.slice(0, 8))
        return confere(r === 0 ? 0 : r === 1 ? (n >= 10103105 && n <= 10119997 ? 1 : 0) : 11 - r, d, 8)
    },
    MA: (d) => tamanho(d, 9) ?? comeca(d, '12') ?? confere(mod11(soma(d, decrescente(8))), d, 8),
    MT: (d) => { const p = d.padStart(11, '0'); return tamanho(p, 11) ?? confere(mod11(soma(p, [3, 2, 9, 8, 7, 6, 5, 4, 3, 2])), p, 10) },
    MS: (d) => { const e = tamanho(d, 9) ?? comeca(d, '28', '50'); if (e) return e; const r = soma(d, decrescente(8)) % 11; const t = r === 0 ? 0 : 11 - r; return confere(t > 9 ? 0 : t, d, 8) },
    MG: (d) => {
        const e = tamanho(d, 13); if (e) return e
        // 1º: o "0" entra depois do código do município (3 dígitos); pesos 1 e 2 alternados; somam-se os ALGARISMOS dos produtos
        const doze = d.slice(0, 3) + '0' + d.slice(3, 11)
        const s1 = [...doze].reduce((t, c, i) => { const p = Number(c) * (i % 2 === 0 ? 1 : 2); return t + Math.floor(p / 10) + (p % 10) }, 0)
        const dv1 = (10 - (s1 % 10)) % 10
        const e1 = confere(dv1, d, 11, 'o 1º dígito verificador'); if (e1) return e1
        return confere(mod11(soma(d, [3, 2, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2])), d, 12, 'o 2º dígito verificador')
    },
    PA: (d) => tamanho(d, 9) ?? comeca(d, '15', '75', '76', '77', '78', '79') ?? confere(mod11(soma(d, decrescente(8))), d, 8),
    PB: (d) => tamanho(d, 9) ?? confere(onzeMenos(soma(d, decrescente(8))), d, 8),
    PR: (d) => tamanho(d, 10) ?? confere(mod11(soma(d, [3, 2, 7, 6, 5, 4, 3, 2])), d, 8, 'o 1º dígito verificador')
        ?? confere(mod11(soma(d, [4, 3, 2, 7, 6, 5, 4, 3, 2])), d, 9, 'o 2º dígito verificador'),
    PE: (d) => {
        const e = tamanho(d, 9, 14); if (e) return e
        if (d.length === 9) return confere(mod11(soma(d, decrescente(7))), d, 7, 'o 1º dígito verificador') ?? confere(mod11(soma(d, decrescente(8))), d, 8, 'o 2º dígito verificador')
        // o formato antigo (CACEPE, 14 dígitos)
        const r = 11 - (soma(d, [5, 4, 3, 2, 1, 9, 8, 7, 6, 5, 4, 3, 2]) % 11)
        return confere(r > 9 ? r - 10 : r, d, 13)
    },
    PI: (d) => tamanho(d, 9) ?? comeca(d, '19') ?? confere(onzeMenos(soma(d, decrescente(8))), d, 8),
    RJ: (d) => tamanho(d, 8) ?? confere(mod11(soma(d, [2, 7, 6, 5, 4, 3, 2])), d, 7),
    RN: (d) => { const e = tamanho(d, 9, 10) ?? comeca(d, '20'); if (e) return e; const n = d.length - 1; return confere(((soma(d, decrescente(n)) * 10) % 11) % 10, d, n) },
    RS: (d) => tamanho(d, 10) ?? confere(onzeMenos(soma(d, [2, 9, 8, 7, 6, 5, 4, 3, 2])), d, 9),
    RO: (d) => {
        const e = tamanho(d, 9, 14); if (e) return e
        const r = d.length === 14 ? 11 - (soma(d, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) % 11) : 11 - (soma(d, [6, 5, 4, 3, 2], 3) % 11)
        return confere(r >= 10 ? r - 10 : r, d, d.length - 1)
    },
    RR: (d) => tamanho(d, 9) ?? comeca(d, '24') ?? confere(soma(d, [1, 2, 3, 4, 5, 6, 7, 8]) % 9, d, 8),
    SC: (d) => tamanho(d, 9) ?? confere(mod11(soma(d, decrescente(8))), d, 8),
    SP: (d) => tamanho(d, 12) ?? confere((soma(d, [1, 3, 4, 5, 6, 7, 8, 10]) % 11) % 10, d, 8, 'o 1º dígito verificador')
        ?? confere((soma(d, [3, 2, 10, 9, 8, 7, 6, 5, 4, 3, 2]) % 11) % 10, d, 11, 'o 2º dígito verificador'),
    SE: (d) => tamanho(d, 9) ?? confere(onzeMenos(soma(d, decrescente(8))), d, 8),
    TO: (d) => {
        const e = tamanho(d, 9, 11); if (e) return e
        if (d.length === 11) {
            if (!['01', '02', '03', '99'].includes(d.slice(2, 4))) return `o 3º e o 4º dígitos (${d.slice(2, 4)}) não são 01, 02, 03 nem 99`
            const nove = d.slice(0, 2) + d.slice(4)
            return confere(mod11(soma(nove, decrescente(8))), nove, 8)
        }
        return confere(mod11(soma(d, decrescente(8))), d, 8)
    },
}

export const UFS_DA_IE = Object.keys(ROTINAS)

/**
 * Confere a IE pela UF. O produtor rural de SP ("P" + 12 dígitos) é conferido pelo 1º verificador (o 9º caractere). Vazio é recusa ("não
 * informada"): quem decide se a IE é obrigatória é o chamador (contribuinte, indIEDest 1).
 */
export function validarInscricaoEstadual(ie: string | null | undefined, uf: string | null | undefined): ResultadoDaIe {
    const u = (uf ?? '').trim().toUpperCase()
    const bruto = (ie ?? '').trim().toUpperCase()
    if (!bruto) return { ok: false, motivo: 'inscrição estadual não informada' }
    if (bruto === 'ISENTO') return { ok: false, motivo: '"ISENTO" não é inscrição: o cliente isento é o indicador 2, e a nota não leva a IE dele' }
    const rotina = ROTINAS[u]
    if (!rotina) return { ok: false, motivo: u ? `UF desconhecida (${u})` : 'falta a UF para conferir a inscrição estadual' }
    if (u === 'SP' && bruto.startsWith('P')) {
        const d = so(bruto)
        if (d.length !== 12) return { ok: false, motivo: `a IE de produtor rural de SP tem P e 12 dígitos (veio com ${d.length})` }
        const m = confere((soma(d, [1, 3, 4, 5, 6, 7, 8, 10]) % 11) % 10, d, 8)
        return m ? { ok: false, motivo: `IE de SP: ${m}` } : { ok: true, digitos: `P${d}` }
    }
    if (/[^0-9./\-\s]/.test(bruto)) return { ok: false, motivo: 'a inscrição estadual tem caractere que não é número' }
    const d = so(bruto)
    const motivo = rotina(d)
    return motivo ? { ok: false, motivo: `IE de ${u}: ${motivo}` } : { ok: true, digitos: d }
}
