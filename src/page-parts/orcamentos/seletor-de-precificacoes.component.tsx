/**
 * O SELETOR DAS PRECIFICAÇÕES I.A. de uma seção de produtos do Novo Orçamento (dono do produto, 23/12/2026): busca pelo rótulo (43-ALU, o
 * cliente) com a lista aberta, e cada precificação escolhida é UMA LINHA do orçamento; tirar da seleção tira a linha.
 * NÃO HÁ "selecionar todas", de propósito (dono do produto, 23/12/2026): "ali está sendo apresentado tudo que foi precificado. Tem que ser
 * selecionado manualmente [...] somente o que vai ser considerado" — o agrupamento é escolha, e o agente escolherá do mesmo jeito.
 */
import { Select } from '@/components/ui/app-select.component'
import { formatBRL } from '@/utils/formatters'
import type { PrecificacaoDisponivel } from '@/utils/precificacoes-ia-no-orcamento'

export const TEXTO_DO_SELETOR = 'Precificações I.A. — escolha as que entram no orçamento (busque, ex.: 43-ALU)'

export function SeletorDePrecificacoes({ opcoes, selecionadas, onTrocar, open }: {
    opcoes: readonly PrecificacaoDisponivel[]
    selecionadas: readonly string[]
    onTrocar: (ids: string[]) => void
    /** Só para teste: abre a lista. */
    open?: boolean
}) {
    if (opcoes.length === 0) return null
    return (
        <div data-precificacoes-ia style={{ marginBottom: 8 }}>
            <Select
                mode="multiple"
                allowClear
                showSearch
                optionFilterProp="label"
                style={{ width: '100%' }}
                placeholder={TEXTO_DO_SELETOR}
                value={[...selecionadas]}
                onChange={(ids) => onTrocar(ids as string[])}
                open={open}
                options={opcoes.map((d) => ({ value: d.id, label: `${d.rotulo} · ${d.valor === null ? 'sem valor de venda' : formatBRL(d.valor)}` }))}
            />
        </div>
    )
}
