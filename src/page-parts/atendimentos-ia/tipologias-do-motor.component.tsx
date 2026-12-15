/**
 * AS TIPOLOGIAS DO MOTOR, na tela (dono do produto, 15/12/2026), organizadas como ele as descreveu: "o fornecedor, ele é uma pasta. Dentro dessa
 * pasta, nós vamos ter as pastas das linhas. E dentro da pasta da linha, nós teremos as tabelas. Tabela que seria a série 40, a série 65 e a série
 * 80. Nessa série, que é a tabela, teremos abas, que serão as tipologias."
 *
 *   - o caminho no topo: Fornecedor / Linha / Série / Tipologia;
 *   - as LINHAS (pastas), cada uma com quantas tipologias tem; dentro, as SÉRIES (tabelas); a linha sem série vai direto às tipologias;
 *   - as TIPOLOGIAS são as ABAS da série; cada aba mostra a descrição, os limites e as abas do arquivo: Perfis (código, quantidade, medida,
 *     condição, cor fixa…), Insumos, Vidros, Variáveis e Fórmulas, na ordem do arquivo, com o texto das fórmulas como está no banco.
 *
 * Só leitura: editar um perfil é o passo seguinte, ainda não feito. A tela não calcula nada: a árvore vem da rota (`arvore-do-motor.ts`), e o
 * que o arquivo não traz aparece vazio ou "sem limite no arquivo", nunca zero (`ausente-vs-falso.md`).
 */
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Breadcrumb, Button, Card, Descriptions, Empty, Space, Table, Tabs, Tag, Typography } from 'antd'
import type { LinhaDaArvore } from '@/lib/atendimentos-ia/arvore-do-motor'
import type { AbaDaTipologia, LinhaDaAba } from '@/lib/atendimentos-ia/repositorio'
import { ROTAS_DO_CATALOGO } from '@/utils/atendimentos-ia-catalogo'
import { chamarRota } from '@/page-parts/atendimentos-ia/api'

type Motor = { id: string; nome: string | null; arquivado: boolean; fornecedor: string | null }
export interface RespostaDaArvore { motor: Motor; total: number; linhas: LinhaDaArvore[] }
export interface RespostaDaTipologia {
    motor: Motor
    tipologia: string
    linha: string
    serie: string | null
    linha_do_arquivo: string | null
    detalhe: { descricao: string | null; tipo: string | null; larg_min_mm: number | null; larg_max_mm: number | null; alt_min_mm: number | null; alt_max_mm: number | null } | null
    abas: Record<AbaDaTipologia, LinhaDaAba[]>
}

/** As abas da tipologia, na ordem e com os nomes do arquivo do motor; as colunas com o cabeçalho do arquivo. */
export const ABAS_DA_TIPOLOGIA: ReadonlyArray<{ chave: AbaDaTipologia; titulo: string; colunas: ReadonlyArray<[string, string]> }> = [
    { chave: 'perfis', titulo: 'Perfis', colunas: [['perfil', 'Perfil'], ['descricao', 'Descrição'], ['qtd', 'Qtd'], ['medida', 'Medida'], ['corte', 'Corte'], ['posicao', 'Posição'], ['condicao', 'Condição'], ['cor_fixa', 'Cor fixa'], ['esp_vidro', 'Esp. vidro'], ['obs', 'Obs.']] },
    { chave: 'insumos', titulo: 'Insumos', colunas: [['insumo', 'Insumo'], ['descricao', 'Descrição'], ['qtd', 'Qtd (fórmula)'], ['condicao', 'Condição'], ['esp_vidro', 'Esp. vidro'], ['obs', 'Obs.']] },
    { chave: 'vidros', titulo: 'Vidros (medida dos panos)', colunas: [['vidro', 'Vidro'], ['largura', 'Largura'], ['altura', 'Altura'], ['qtd', 'Qtd'], ['fixacao', 'Fixação'], ['condicao', 'Condição'], ['esp_vidro', 'Esp. vidro']] },
    { chave: 'variaveis', titulo: 'Variáveis', colunas: [['variavel', 'Var.'], ['descricao', 'Descrição'], ['padrao', 'Padrão'], ['min_max', 'Mín–Máx'], ['opcoes', 'Opções'], ['condicao', 'Condição'], ['condicao_opcoes', 'Condição das opções']] },
    { chave: 'formulas', titulo: 'Fórmulas', colunas: [['variavel', 'Variável'], ['descricao', 'Descrição'], ['formula', 'Fórmula']] },
]

const SEM_LIMITE = 'sem limite no arquivo'
const limite = (min: number | null, max: number | null) => {
    if (min === null && max === null) return SEM_LIMITE
    if (min === null) return `máx ${max} mm`
    if (max === null) return `mín ${min} mm`
    return `${min} a ${max} mm`
}
const rotuloDaSerie = (serie: string | null) => (serie === null ? 'Sem série' : `Série ${serie}`)

function AbaDaTipologiaAberta({ motorId, codigo }: { motorId: string; codigo: string }) {
    const [dados, setDados] = useState<RespostaDaTipologia | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const carregar = useCallback(async () => {
        setErro(null)
        try {
            setDados(await chamarRota<RespostaDaTipologia>(ROTAS_DO_CATALOGO.tipologiasDoMotor(motorId, codigo)))
        } catch (e) {
            setErro((e as Error).message)
        }
    }, [motorId, codigo])
    useEffect(() => { setDados(null); carregar() }, [carregar])

    if (erro) return <Alert type="error" showIcon message={`Não foi possível ler a tipologia ${codigo}.`} description={erro} action={<Button onClick={carregar}>Tentar de novo</Button>} data-erro-da-tipologia />
    if (!dados) return <Card loading />
    const d = dados.detalhe
    return (
        <Space direction="vertical" style={{ width: '100%' }} data-tipologia={dados.tipologia}>
            <Descriptions size="small" column={{ xs: 1, sm: 2 }} bordered data-detalhe>
                <Descriptions.Item label="Descrição">{d?.descricao ?? '—'}</Descriptions.Item>
                <Descriptions.Item label="Tipo">{d?.tipo ?? '—'}</Descriptions.Item>
                <Descriptions.Item label="Largura">{d ? limite(d.larg_min_mm, d.larg_max_mm) : SEM_LIMITE}</Descriptions.Item>
                <Descriptions.Item label="Altura">{d ? limite(d.alt_min_mm, d.alt_max_mm) : SEM_LIMITE}</Descriptions.Item>
                <Descriptions.Item label="Linha no arquivo">{dados.linha_do_arquivo ?? '—'}</Descriptions.Item>
            </Descriptions>
            {ABAS_DA_TIPOLOGIA.map(({ chave, titulo, colunas }) => {
                const linhas = dados.abas[chave] ?? []
                return (
                    <Card key={chave} size="small" title={<span data-titulo-da-aba={chave}>{titulo}: {linhas.length}</span>}>
                        {linhas.length === 0 ? <Typography.Text type="secondary">Nenhuma linha no arquivo.</Typography.Text> : (
                            <Table<LinhaDaAba>
                                data-aba={chave} size="small" rowKey={(l) => String(l.ordem)} dataSource={linhas} pagination={false} scroll={{ x: true }}
                                columns={colunas.map(([coluna, cabecalho]) => ({
                                    title: cabecalho, dataIndex: coluna, key: coluna,
                                    render: (v: string | number | null) => (v === null || v === '' ? '' : coluna === 'cor_fixa' ? <Tag>{v}</Tag> : <span style={{ whiteSpace: 'pre-wrap', fontFamily: ['qtd', 'medida', 'condicao', 'formula', 'largura', 'altura'].includes(coluna) ? 'monospace' : undefined }}>{String(v)}</span>),
                                }))}
                            />
                        )}
                    </Card>
                )
            })}
        </Space>
    )
}

export function TipologiasDoMotor({ motorId }: { motorId: string }) {
    const [arvore, setArvore] = useState<RespostaDaArvore | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const [linha, setLinha] = useState<string | null>(null)
    const [serie, setSerie] = useState<string | null | undefined>(undefined)
    const [tipologia, setTipologia] = useState<string | null>(null)

    const carregar = useCallback(async () => {
        setErro(null)
        try {
            setArvore(await chamarRota<RespostaDaArvore>(ROTAS_DO_CATALOGO.tipologiasDoMotor(motorId)))
        } catch (e) {
            setErro((e as Error).message)
        }
    }, [motorId])
    useEffect(() => { carregar() }, [carregar])

    if (erro) return <Alert type="error" showIcon message="Não foi possível ler as tipologias do motor." description={erro} action={<Button onClick={carregar}>Tentar de novo</Button>} data-erro />
    if (!arvore) return <Card loading />

    const fornecedor = arvore.motor.fornecedor ?? 'Fornecedor não informado'
    const daLinha = arvore.linhas.find((l) => l.linha === linha) ?? null
    // a linha com uma série só (ou nenhuma) abre direto as tipologias: não há tabela a escolher
    const serieAberta = daLinha === null ? undefined : daLinha.series.length === 1 ? daLinha.series[0].serie : serie
    const daSerie = daLinha?.series.find((s) => s.serie === serieAberta) ?? null
    const abrirLinha = (l: string | null) => { setLinha(l); setSerie(undefined); setTipologia(null) }
    const abrirSerie = (s: string | null | undefined) => { setSerie(s); setTipologia(null) }

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <Card data-resumo>
                <Breadcrumb data-caminho items={[
                    { title: <a onClick={() => abrirLinha(null)}>{fornecedor}</a> },
                    ...(daLinha ? [{ title: <a onClick={() => abrirSerie(undefined)}>{daLinha.linha}</a> }] : []),
                    ...(daSerie && daLinha && daLinha.series.length > 1 ? [{ title: rotuloDaSerie(daSerie.serie) }] : []),
                    ...(tipologia && daSerie ? [{ title: tipologia }] : []),
                ]} />
                <Typography.Paragraph type="secondary" style={{ margin: '8px 0 0' }}>
                    Motor <strong>{arvore.motor.nome ?? arvore.motor.id}</strong>{arvore.motor.arquivado ? ' (arquivado)' : ''}: {arvore.total.toLocaleString('pt-BR')} tipologias
                    em {arvore.linhas.length} linhas. A linha e a série vêm da coluna Linha do arquivo do motor. Só leitura.
                </Typography.Paragraph>
            </Card>

            {daLinha === null ? (
                <Card title="Linhas" size="small">
                    {arvore.linhas.length === 0 ? <Empty description="O motor não tem tipologias." /> : (
                        <Space wrap data-linhas>
                            {arvore.linhas.map((l) => (
                                <Button key={l.linha} onClick={() => abrirLinha(l.linha)} data-linha={l.linha}>
                                    {l.linha} <Tag style={{ marginLeft: 8 }}>{l.total}</Tag>
                                </Button>
                            ))}
                        </Space>
                    )}
                </Card>
            ) : daSerie === null ? (
                <Card title={`Séries da linha ${daLinha.linha}`} size="small">
                    <Space wrap data-series>
                        {daLinha.series.map((s) => (
                            <Button key={String(s.serie)} onClick={() => abrirSerie(s.serie)} data-serie={s.serie ?? ''}>
                                {rotuloDaSerie(s.serie)} <Tag style={{ marginLeft: 8 }}>{s.tipologias.length}</Tag>
                            </Button>
                        ))}
                    </Space>
                </Card>
            ) : (
                <Card size="small" title={daLinha.series.length > 1 ? `${daLinha.linha} · ${rotuloDaSerie(daSerie.serie)}` : daLinha.linha}>
                    <Tabs
                        data-tipologias
                        activeKey={tipologia ?? undefined}
                        onChange={setTipologia}
                        items={daSerie.tipologias.map((t) => ({
                            key: t.tipologia,
                            label: <span data-aba-da-tipologia={t.tipologia} title={t.descricao ?? undefined}>{t.tipologia}</span>,
                            children: tipologia === t.tipologia ? <AbaDaTipologiaAberta motorId={motorId} codigo={t.tipologia} /> : null,
                        }))}
                    />
                    {tipologia === null && <Typography.Text type="secondary">Escolha uma tipologia nas abas acima.</Typography.Text>}
                </Card>
            )}
        </Space>
    )
}
