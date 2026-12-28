/**
 * O AVISO DE POSSÍVEL DUPLICIDADE ao salvar uma despesa manual (dono do produto, 28/12/2026: "não pode ocorrer duplicidade desses
 * lançamentos"; "se ela criar um lançamento todo novo por causa de uma nota que já foi inserida 2, 3 meses atrás, não pode"). Puro.
 *
 * O critério é o mesmo do vínculo das parcelas da nota ao passado (`sugerirVinculos`, `condicao-de-pagamento.ts`): valor igual (± R$ 0,05) e
 * vencimento ou pagamento a até 5 dias; o fornecedor e o número na descrição ordenam. Aqui os candidatos incluem as PARCELAS DE NOTA (a conta
 * que nasceu do XML) e as contas com documento: a nota e o documento entram no texto comparado, e o mesmo CNPJ do emitente pesa como o
 * fornecedor. Não bloqueia: a tela mostra "Possível duplicidade com …" e a pessoa escolhe vincular, lançar mesmo assim ou cancelar.
 */
import { sugerirVinculos, type LancamentoCandidato } from '@/utils/estoque/condicao-de-pagamento'

/**
 * A nota ou o documento do candidato. `numero` e `cnpj` são nulos no comprovante que não é nota (fatura, boleto, cupom, recibo) quando não os tem;
 * `rotulo` é o tipo do documento por extenso ("Boleto"), para a frase.
 */
export type ReferenciaDoCandidato = { tipo: 'NOTA_DE_MATERIAL' | 'DOCUMENTO'; rotulo?: string; numero: string | null; serie: string | null; emitente: string | null; cnpj: string | null }
export type CandidatoDeDuplicidade = LancamentoCandidato & { referencia: ReferenciaDoCandidato | null }
export type PossivelDuplicidade = CandidatoDeDuplicidade & { pontos: number; motivos: string[]; parcela: number }

export function possiveisDuplicidades(
    parcelas: ReadonlyArray<{ valor: number; data: string }>,
    candidatos: readonly CandidatoDeDuplicidade[],
    ident: { fornecedor: string | null; numero: string | null; cnpj: string | null },
): PossivelDuplicidade[] {
    const porId = new Map(candidatos.map((c) => [c.id, c]))
    // a referência (a nota ou o documento) entra no texto comparado, para que o fornecedor e o número dela contem como os da descrição
    const comTexto = candidatos.map((c) => ({
        ...c,
        descricao: [c.descricao, c.referencia && [c.referencia.numero !== null && `NF ${c.referencia.numero}${c.referencia.serie ? `-${c.referencia.serie}` : ''}`, c.referencia.emitente]
            .filter(Boolean).join(' ')].filter(Boolean).join(' · '),
    }))
    const sugestoes = sugerirVinculos(parcelas.map((p) => ({ vencimento: p.data, valor: p.valor })), comTexto, { numero: ident.numero ?? '', fornecedor: ident.fornecedor ?? '' })
    const saida = new Map<string, PossivelDuplicidade>()
    sugestoes.forEach((lista, i) => {
        for (const s of lista) {
            const c = porId.get(s.id) as CandidatoDeDuplicidade
            const motivos = [...s.motivos]
            let pontos = s.pontos
            if (ident.cnpj && c.referencia?.cnpj === ident.cnpj) { motivos.push('o mesmo CNPJ do emitente'); pontos += 10 }
            const atual = saida.get(s.id)
            if (!atual || atual.pontos < pontos) saida.set(s.id, { ...c, pontos, motivos, parcela: i + 1 })
        }
    })
    return [...saida.values()].sort((a, b) => b.pontos - a.pontos || a.id.localeCompare(b.id))
}

/** A frase do aviso: "Possível duplicidade com …" (a descrição, o valor, a data e o porquê). */
export function fraseDaDuplicidade(d: PossivelDuplicidade): string {
    const data = d.pagoEm ?? d.vencimento
    const brl = `R$ ${d.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    const quando = data ? ` em ${data.split('-').reverse().join('/')}` : ''
    const qual = d.referencia ? (d.referencia.tipo === 'NOTA_DE_MATERIAL' ? 'parcela da NF' : d.referencia.rotulo ?? 'documento') : ''
    const ref = d.referencia ? ` (${[qual, d.referencia.numero].filter(Boolean).join(' ')}${d.referencia.emitente ? ` · ${d.referencia.emitente}` : ''})` : ''
    return `Possível duplicidade com "${d.descricao ?? 'lançamento sem descrição'}"${ref}, ${brl}${quando}${d.motivos.length ? ` — ${d.motivos.join('; ')}` : ''}.`
}
