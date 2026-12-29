/**
 * Fiscal › SPED (dono do produto, 29/12/2026): o fechamento do mês do estoque e o arquivo EFD ICMS/IPI para a contabilidade (substitui a
 * demonstração de 03/12/2026). Módulo `fiscal`: ver para ler, editar para fechar, configurar e gerar; reabrir, só o administrador. As regras
 * moram no servidor (`/api/sped/*`); esta página só chama as rotas e baixa o arquivo.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { DatePicker, message } from 'antd'
import dayjs from 'dayjs'
import { Layout } from '@/components/layout/layout.component'
import { usePermissions, MODULES } from '@/hooks/use-permissions.hook'
import { TelaDoSped, type EstadoDoSped, type ImportacaoNaTela, type SaidasNoEstoqueNaTela } from '@/page-parts/fiscal/sped.component'
import type { ResultadoDaAplicacao } from '@/lib/estoque/saidas-no-estoque'
import type { ClasseDaSaida } from '@/utils/estoque/saida-da-nfe'
import { dividirEmEnvios, lerArquivosDoLote } from '@/utils/estoque/arquivos-do-lote'
import { CARACTERES_POR_REQUISICAO } from '@/utils/estoque/validacao'

const mesAnterior = () => dayjs().subtract(1, 'month').format('YYYY-MM')

export default function FiscalSped() {
    const { canView, canEdit } = usePermissions()
    const [competencia, setCompetencia] = useState(mesAnterior())
    const [estado, setEstado] = useState<EstadoDoSped | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const [ocupado, setOcupado] = useState(false)
    const [importacao, setImportacao] = useState<ImportacaoNaTela | null>(null)
    const [noEstoque, setNoEstoque] = useState<SaidasNoEstoqueNaTela | null>(null)
    const [resultadoDoEstoque, setResultadoDoEstoque] = useState<ResultadoDaAplicacao[] | null>(null)

    const ler = useCallback(async () => {
        const r = await fetch(`/api/sped/estado?competencia=${competencia}`)
        const j = await r.json().catch(() => ({}))
        if (!r.ok) { setErro(j.error ?? 'O SPED não foi lido.'); setEstado(null); return }
        setErro(null); setEstado(j)
        const s = await fetch(`/api/sped/saidas-no-estoque?competencia=${competencia}`)
        const k = await s.json().catch(() => ({}))
        setNoEstoque(s.ok ? k : { erro: k.error ?? 'Os itens das saídas no estoque não foram lidos.' })
    }, [competencia])

    // classificar um código da NF-e de saída (ou aplicar de novo os pendentes): o servidor aplica e devolve o que fez com cada item
    const noEstoquePost = async (corpo: Record<string, unknown>) => {
        setOcupado(true)
        try {
            const r = await fetch('/api/sped/saidas-no-estoque', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
            const j = await r.json().catch(() => ({}))
            if (!r.ok) { setErro(j.error ?? 'Não foi possível classificar.'); return }
            setErro(null); setResultadoDoEstoque(j.resultado ?? [])
            message.success('Classificação aplicada.')
            await ler()
        } finally { setOcupado(false) }
    }
    useEffect(() => { void ler() }, [ler])

    const postar = async (rota: string, corpo: unknown, ok: string) => {
        setOcupado(true)
        try {
            const r = await fetch(`/api/sped/${rota}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
            const j = await r.json().catch(() => ({}))
            if (!r.ok) { setErro(j.error ?? 'Não foi possível concluir.'); return }
            setErro(null); message.success(ok)
            await ler()
        } finally { setOcupado(false) }
    }

    const gerar = async (finalidade: '0' | '1') => {
        setOcupado(true)
        try {
            const r = await fetch('/api/sped/gerar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ competencia, finalidade }) })
            if (!r.ok) {
                const j = await r.json().catch(() => ({}))
                const lista = [...(j.faltas ?? []).map((f: { registro: string; campo: string; oQue: string }) => `${f.registro} ${f.campo}: ${f.oQue}`), ...(j.errosDoValidador ?? []).map((x: { linha: number; mensagem: string }) => `linha ${x.linha}: ${x.mensagem}`)]
                setErro([j.error ?? 'O arquivo não foi gerado.', ...lista].join(' · '))
                return
            }
            const nome = /filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') ?? '')?.[1] ?? `EFD-${competencia}.txt`
            const url = URL.createObjectURL(await r.blob())
            const a = document.createElement('a'); a.href = url; a.download = nome; a.click(); URL.revokeObjectURL(url)
            message.success(`Arquivo gerado (${r.headers.get('X-Sped-Linhas')} linhas).`)
            await ler()
        } finally { setOcupado(false) }
    }

    // "Importar XML de saída": o ZIP é aberto aqui (o mesmo leitor do estoque, com os limites), e o lote vai em envios que cabem na requisição
    const importarSaidas = async (arquivos: File[]) => {
        setOcupado(true); setImportacao(null)
        try {
            const lidos = await lerArquivosDoLote(await Promise.all(arquivos.map(async (f) => ({ nome: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))))
            if (lidos.recusaDoEnvio) { setErro(lidos.recusaDoEnvio); return }
            const resultado: ImportacaoNaTela = lidos.recusados.map((r) => ({ nome: r.nome, status: 'RECUSADA', motivo: r.motivo }))
            const aplicados: ResultadoDaAplicacao[] = []
            for (const envio of dividirEmEnvios(lidos.xmls, CARACTERES_POR_REQUISICAO)) {
                const r = await fetch('/api/sped/saidas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ arquivos: envio }) })
                const j = await r.json().catch(() => ({}))
                if (!r.ok) { setErro(j.error ?? 'As saídas não foram importadas.'); break }
                resultado.push(...(j.resultado as ImportacaoNaTela))
                if (j.estoque?.resultado) aplicados.push(...(j.estoque.resultado as ResultadoDaAplicacao[]))
                else if (j.estoque?.aviso) setErro(j.estoque.aviso)
            }
            setImportacao(resultado)
            setResultadoDoEstoque(aplicados)
            const n = resultado.filter((x) => x.status === 'IMPORTADA').length
            if (n) message.success(`${n} NF-e de saída importada(s).`)
            await ler()
        } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
    }

    if (!canView(MODULES.FISCAL)) return <Layout title="SPED e arquivos"><div style={{ padding: 40, textAlign: 'center' }}>Você não tem acesso a este módulo.</div></Layout>
    return (
        <Layout title="SPED e arquivos" subtitle="Fechamento do mês do estoque e o arquivo EFD ICMS/IPI para a contabilidade">
            <TelaDoSped estado={estado} erro={erro} podeEditar={canEdit(MODULES.FISCAL)} ocupado={ocupado} competencia={competencia} onCompetencia={setCompetencia}
                seletorDeMes={<DatePicker picker="month" format="MM/YYYY" allowClear={false} value={dayjs(`${competencia}-01`)} onChange={(d) => { if (d) setCompetencia(d.format('YYYY-MM')) }} />}
                onGerar={(f) => void gerar(f)}
                onFechar={() => void postar('fechar', { competencia }, 'Mês fechado.')}
                onReabrir={(motivo) => void postar('reabrir', { competencia, motivo }, 'Mês reaberto.')}
                onSalvarConfiguracao={(corpo) => void postar('configuracao', corpo, 'Configuração salva.')}
                onItem={(itemId, mudanca) => void postar('item', { itemId, ...mudanca }, 'Item atualizado.')}
                importacao={importacao} onImportarSaidas={(a) => void importarSaidas(a)}
                saidasNoEstoque={noEstoque} resultadoDoEstoque={resultadoDoEstoque}
                onClassificarSaida={(c: { codigo: string; classe: ClasseDaSaida; itemId: string | null; descricao: string | null }) => void noEstoquePost({ acao: 'classificar', ...c })}
                onAplicarSaidas={() => void noEstoquePost({ acao: 'aplicar', competencia })}
                onDeclararSemSaidas={(declarar) => void postar('sem-saidas', { competencia, declarar }, declarar ? 'Declarado: não houve saídas neste mês.' : 'Declaração desfeita.')} />
        </Layout>
    )
}
