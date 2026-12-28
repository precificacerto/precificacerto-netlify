/**
 * A VALIDADE SOME dos documentos sem `expiration_date` (dono do produto, 24/12/2026: "sumir"). O PDF é gerado de verdade e lido em texto; a
 * mensagem do WhatsApp é conferida no ponto em que é montada.
 */
import fs from 'fs'
import path from 'path'
import { createBudgetPdf } from '@/lib/create-budget-pdf'
import { validadeParaExibir } from '@/utils/validade-do-orcamento'

const textoDoPdf = (expiration_date: string | null) =>
    Buffer.from(createBudgetPdf({ id: 'abcd1234-0000', customer: { name: 'Ana' }, expiration_date, items: [] } as Parameters<typeof createBudgetPdf>[0])).toString('latin1')

describe('a validade nos documentos', () => {
    it('validadeParaExibir: nula, vazia ou inválida não exibe nada; a data gravada sai em pt-BR', () => {
        expect(validadeParaExibir(null)).toBeNull()
        expect(validadeParaExibir(undefined)).toBeNull()
        expect(validadeParaExibir('')).toBeNull()
        expect(validadeParaExibir('não é data')).toBeNull()
        expect(validadeParaExibir('2027-01-15T12:00:00')).toBe('15/01/2027')
    })
    it('o PDF sem validade não tem a linha; com validade, tem', () => {
        const sem = textoDoPdf(null)
        expect(sem).toContain('Cliente: Ana')
        expect(sem).not.toContain('Validade')
        expect(textoDoPdf('2027-01-15T12:00:00')).toContain('Validade: 15/01/2027')
    })
    it('o WhatsApp monta a linha só com a validade, e "Não informada" não existe mais', () => {
        const fonte = fs.readFileSync(path.resolve(__dirname, '../../pages/api/orcamentos/[id]/send-whatsapp.ts'), 'utf8')
        expect(fonte).toContain('const validity = validadeParaExibir(budget.expiration_date)')
        expect(fonte).toContain('msgPadrao += validity ? `⏰ *Validade:* ${validity}\\n\\n` : `\\n`')
        expect(fonte).not.toContain("'Não informada'")
    })
})
