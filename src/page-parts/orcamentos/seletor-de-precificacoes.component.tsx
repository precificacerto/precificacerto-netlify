/**
 * O SELETOR DAS PRECIFICAÇÕES do Novo Orçamento (dono do produto, 23/12/2026): TODAS as precificações da conta, cada uma com o número exibido
 * (43-ALU), o cliente e o valor; cada escolhida é UMA LINHA do orçamento, e tirar da seleção tira a linha. A lista abre para baixo e ocupa quase
 * a tela inteira ("o máximo de opções possível"). A precificação que ainda não pode entrar aparece BLOQUEADA, com o porquê e o atalho para ela.
 * NÃO HÁ "selecionar todas", de propósito: "tem que ser selecionado manualmente [...] somente o que vai ser considerado".
 */
import { Select } from '@/components/ui/app-select.component'
import { formatBRL } from '@/utils/formatters'
import type { OpcaoDePrecificacao } from '@/utils/precificacoes-ia-no-orcamento'

export const TEXTO_DO_SELETOR = 'Precificações — escolha as que entram no orçamento (busque, ex.: 43-ALU)'
/** A altura da lista: o que sobra da tela abaixo do campo, nunca menos que 320 px. */
export const alturaDaLista = (alturaDaJanela: number) => Math.max(320, alturaDaJanela - 220)

export function SeletorDePrecificacoes({ opcoes, selecionadas, onTrocar, urlDaPrecificacao, open }: {
    opcoes: readonly OpcaoDePrecificacao[]
    /** Os ids de PRODUTO já nas linhas do orçamento. */
    selecionadas: readonly string[]
    onTrocar: (produtoIds: string[]) => void
    urlDaPrecificacao: (orcamentoId: string) => string
    /** Só para teste: abre a lista. */
    open?: boolean
}) {
    if (opcoes.length === 0) return null
    const altura = typeof window === 'undefined' ? 480 : alturaDaLista(window.innerHeight)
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
                placement="bottomLeft"
                listHeight={altura}
                options={opcoes.map((o) => ({
                    value: o.produtoId ?? `sem-produto:${o.orcamentoId}`,
                    label: `${o.rotulo} · ${formatBRL(o.valorVenda)}`,
                    disabled: o.bloqueio !== null,
                    bloqueio: o.bloqueio,
                    orcamentoId: o.orcamentoId,
                }))}
                optionRender={(opt) => {
                    const d = opt.data as { label: string; bloqueio: string | null; orcamentoId: string }
                    return (
                        <div data-opcao-precificacao style={{ display: 'flex', flexDirection: 'column' }}>
                            <span>{d.label}</span>
                            {d.bloqueio ? (
                                <span style={{ fontSize: 12, color: '#f59e0b' }}>
                                    Não pode entrar: {d.bloqueio}.{' '}
                                    <a href={urlDaPrecificacao(d.orcamentoId)} target="_blank" rel="noreferrer" onMouseDown={(e) => e.stopPropagation()}>Abrir a precificação</a>
                                </span>
                            ) : null}
                        </div>
                    )
                }}
            />
        </div>
    )
}
