/**
 * A FOLHA A4 NA TELA (dono do produto, 22/11/2026): "todos os relatórios que nós temos ali em abas, quando ele clicar no relatório, ele já pode
 * abrir em formato de folha A4, já automaticamente no display". A folha mostrada é o PRÓPRIO PDF, a mesma função de sempre — a mesma paginação,
 * as mesmas quebras, sem uma segunda montagem que possa divergir (`copia-divergente`).
 *
 * SÓ A FOLHA (dono do produto, 02/12/2026, pedido 0111): o seletor "Folha A4 | Tabela" saiu, e com ele a vista Tabela. O relatório abre direto
 * na folha, sem rótulo, na largura toda da seção. O visor é o do navegador (o PDF embutido): ele mesmo traz baixar e imprimir, e por isso o botão
 * "Baixar PDF" também saiu. Só onde o visor NÃO aparece (o navegador que não embute PDF, ou a folha que não montou) fica UM botão,
 * "Imprimir / salvar PDF" — a folha nunca deixa o usuário sem caminho para o arquivo.
 */
import React, { useEffect, useState } from 'react'
import { Alert, Button, Spin } from 'antd'

export const FRASE_SEM_VISOR = 'Este navegador não mostra a folha A4 aqui.'
export const FRASE_DA_FOLHA_QUE_FALHOU = 'Não foi possível montar a folha A4.'
export const ROTULO_DO_BOTAO_DO_PDF = 'Imprimir / salvar PDF'

/** A folha A4: o PDF de `gerar` num visor embutido, na largura da seção. `gerar` muda só quando o relatório muda. `baixar` entra só na falha do visor. */
export function FolhaA4({ gerar, titulo, baixar }: { gerar: () => Promise<Uint8Array>; titulo: string; baixar?: () => void | Promise<void> }) {
    const [estado, setEstado] = useState<{ tipo: 'gerando' } | { tipo: 'pronta'; url: string } | { tipo: 'falhou'; frase: string }>({ tipo: 'gerando' })
    useEffect(() => {
        let vivo = true
        let url: string | null = null
        if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
            setEstado({ tipo: 'falhou', frase: FRASE_SEM_VISOR })
            return
        }
        setEstado({ tipo: 'gerando' })
        void gerar().then((bytes) => {
            if (!vivo) return
            url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }))
            setEstado({ tipo: 'pronta', url })
        }).catch(() => { if (vivo) setEstado({ tipo: 'falhou', frase: FRASE_DA_FOLHA_QUE_FALHOU }) })
        return () => { vivo = false; if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url) }
    }, [gerar])
    if (estado.tipo === 'gerando') return <div style={{ padding: 24, textAlign: 'center' }} data-folha-a4="gerando"><Spin /></div>
    if (estado.tipo === 'falhou') {
        return (
            <Alert type="info" showIcon message={estado.frase} data-folha-a4="falhou"
                action={baixar ? <Button size="small" data-imprimir-pdf="" onClick={() => { void baixar() }}>{ROTULO_DO_BOTAO_DO_PDF}</Button> : undefined} />
        )
    }
    return (
        <div data-folha-a4="pronta" style={{ width: '100%' }}>
            <iframe title={titulo} src={`${estado.url}#view=FitH`} style={{ display: 'block', width: '100%', height: '85vh', minHeight: 640, border: '1px solid #d9d9d9', background: '#fff' }} />
        </div>
    )
}
