/**
 * O dígito verificador do CPF e do CNPJ (o PVA confere os dois: Guia Prático 3.2.5, 0100 campos 03 e 05; 0150 campos 05 e 06). Só o CNPJ
 * numérico: o alfanumérico (NT 2026.001, campos CNPJ passam a tipo C) é recusado aqui até a regra do dígito dele ser conferida.
 */
const so = (v: string) => v.replace(/\D/g, '')

export function cpfValido(v: string | null | undefined): boolean {
    const d = so(v ?? '')
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
    const dv = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r }
    return dv(9) === Number(d[9]) && dv(10) === Number(d[10])
}

export function cnpjValido(v: string | null | undefined): boolean {
    const d = so(v ?? '')
    if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false
    const dv = (n: number) => {
        const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
        const s = pesos.reduce((t, p, i) => t + p * Number(d[i]), 0)
        const r = s % 11
        return r < 2 ? 0 : 11 - r
    }
    return dv(12) === Number(d[12]) && dv(13) === Number(d[13])
}
