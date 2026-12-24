/**
 * A VALIDADE do orçamento nos documentos (dono do produto, 24/12/2026): o "Orçamento válido até" saiu da tela, e a pergunta sobre a linha
 * "Validade: Não informada" no PDF e na mensagem do WhatsApp foi respondida com "sumir". Logo: com `expiration_date` gravada (os orçamentos de
 * antes), a linha sai com a data; sem ela, a linha não existe (`ausente-vs-falso.md`: a omissão não afirma nada; "Não informada" afirmava que
 * alguém deixou de informar um campo que nem existe mais).
 */
export function validadeParaExibir(expiracao: string | null | undefined): string | null {
    if (!expiracao) return null
    const d = new Date(expiracao)
    if (Number.isNaN(d.getTime())) return null
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}
