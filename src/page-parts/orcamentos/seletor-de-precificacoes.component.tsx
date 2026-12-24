/**
 * O SELETOR DAS PRECIFICAÇÕES do Novo Orçamento (dono do produto, 23/12/2026): TODAS as precificações da conta, cada uma com o número exibido
 * (43-ALU), o cliente e o valor; cada escolhida é UMA LINHA do orçamento, e tirar da seleção tira a linha. A lista abre para baixo e ocupa quase
 * a tela inteira ("o máximo de opções possível"). A precificação sem produto (ou com ele desatualizado) NÃO é bloqueada (23/12/2026, "não precisa de
 * nenhuma liberação"): o valor dela é `gerar:<orcamentoId>`, e a página manda o servidor gravar o produto ao escolhê-la. Bloqueada só a que o gravador
 * recusou (com a frase da recusa e o atalho para a precificação) e, enquanto o lote grava os produtos, todas as que ele ainda está gravando.
 * NÃO HÁ "selecionar todas", de propósito: "tem que ser selecionado manualmente [...] somente o que vai ser considerado".
 */
import { Select } from '@/components/ui/app-select.component'
import { formatBRL } from '@/utils/formatters'
import type { OpcaoDePrecificacao } from '@/utils/precificacoes-ia-no-orcamento'

export const TEXTO_DO_SELETOR = 'Precificações — escolha as que entram no orçamento (busque, ex.: 43-ALU)'
export const TEXTO_ATUALIZANDO = 'Atualizando as precificações na tabela do vendedor…'
/** O valor da opção que ainda não tem produto em dia: escolhê-la grava o produto (`orcamentoDoValor` devolve o orçamento). */
export const valorParaGerar = (orcamentoId: string) => `gerar:${orcamentoId}`
export const orcamentoDoValor = (valor: string): string | null => (valor.startsWith('gerar:') ? valor.slice('gerar:'.length) : null)
/**
 * SEMPRE ABAIXO (dono do produto, 23/12/2026: "o drop-down deve abrir abaixo da linha que foi selecionada para pesquisar"): o antd vira a lista para
 * cima quando falta espaço embaixo (`overflow.adjustY` do alinhamento). Aqui a virada é desligada — a lista fica abaixo do campo, e a página rola.
 */
export const ALINHAMENTO_ABAIXO = { points: ['tl', 'bl'], offset: [0, 4], overflow: { adjustX: true, adjustY: false, shiftY: false } }
/** A altura da lista: o que sobra da tela abaixo do campo, nunca menos que 320 px. */
export const alturaDaLista = (alturaDaJanela: number) => Math.max(320, alturaDaJanela - 220)

export function SeletorDePrecificacoes({ opcoes, selecionadas, onTrocar, urlDaPrecificacao, open, atualizando = false }: {
    opcoes: readonly OpcaoDePrecificacao[]
    /** Os ids de PRODUTO já nas linhas do orçamento. */
    selecionadas: readonly string[]
    onTrocar: (produtoIds: string[]) => void
    urlDaPrecificacao: (orcamentoId: string) => string
    /** Só para teste: abre a lista. */
    open?: boolean
    /** O lote do servidor está gravando os produtos das precificações: o campo diz isso. */
    atualizando?: boolean
}) {
    if (opcoes.length === 0) return null
    const altura = typeof window === 'undefined' ? 480 : alturaDaLista(window.innerHeight)
    return (
        <div data-precificacoes-ia data-atualizando={atualizando ? '' : undefined} style={{ marginBottom: 8 }}>
            {atualizando ? <div data-atualizando-precificacoes style={{ fontSize: 12, color: '#94a3b8', marginBottom: 4 }}>{TEXTO_ATUALIZANDO}</div> : null}
            <Select
                mode="multiple"
                allowClear
                showSearch
                optionFilterProp="label"
                style={{ width: '100%' }}
                placeholder={atualizando ? TEXTO_ATUALIZANDO : TEXTO_DO_SELETOR}
                loading={atualizando}
                value={[...selecionadas]}
                onChange={(ids) => onTrocar(ids as string[])}
                open={open}
                placement="bottomLeft"
                dropdownAlign={ALINHAMENTO_ABAIXO}
                listHeight={altura}
                options={opcoes.map((o) => ({
                    value: o.gerar || !o.produtoId ? valorParaGerar(o.orcamentoId) : o.produtoId,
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
