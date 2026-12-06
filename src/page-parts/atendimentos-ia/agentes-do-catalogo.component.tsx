/**
 * A aba AGENTES do catálogo (PO, 04/12/2026, pedido 0135; migração 20261204001300): os agentes de atendimento com o texto de cada um, em seções
 * (papel, regras, o que perguntar, o que não perguntar, tarefa) — e, por FAMÍLIA, a instrução da etapa de levantamento. Tudo editável pelo super admin; vale na
 * hora para toda empresa. O código só LÊ daqui.
 *
 * A instrução da família mostra QUEM A LÊ: quem não alterou lê o catálogo; quem alterou continua com a versão dela (origem, marca "alterada pela empresa") e,
 * se o catálogo mudou depois, recebe o AVISO — a tela nunca sobrescreve a cópia de uma empresa. O que é só da empresa (observações da proposta, prazos, validade,
 * comissão, margens, nome e dados) NÃO mora aqui: fica no contexto dela.
 *
 * Tudo pelas rotas (`chamarRota`); a falha de leitura é ERRO, nunca uma lista vazia. A recusa da gravação aparece abaixo do campo.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Card, Collapse, Input, Space, Tag, Typography, message } from 'antd'
import { chamarRota } from '@/page-parts/atendimentos-ia/api'
import {
    AVISO_DA_INSTRUCAO_DA_FAMILIA, AVISO_DO_AGENTE_GLOBAL, LIMITE_DA_INSTRUCAO_DA_FAMILIA, LIMITE_DA_SECAO, ROTULO_DO_TIPO_DE_SECAO,
    rotaDaInstrucaoDaFamilia, rotaDaSecaoDoAgente, rotaDosAgentes,
    type InstrucaoDaFamiliaNoPainel, type PainelDosAgentes, type SecaoDoAgente,
} from '@/utils/atendimentos-ia-agentes'
import { montarCaixaUnica, separarCaixaUnica } from '@/utils/atendimentos-ia-diretrizes-em-uma-caixa'

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const contar = (t: string) => [...t.trim()].length

function CampoDeTexto({ inicial, limite, rotulo, onSalvar }: { inicial: string; limite: number; rotulo: string; onSalvar: (texto: string) => Promise<void> }) {
    const [texto, setTexto] = useState(inicial)
    const [erro, setErro] = useState<string | null>(null)
    const [salvando, setSalvando] = useState(false)
    useEffect(() => { setTexto(inicial) }, [inicial])
    const n = contar(texto)
    const acima = n > limite
    const mudou = texto.trim() !== inicial.trim()
    async function salvar() {
        setSalvando(true); setErro(null)
        try { await onSalvar(texto); message.success(`${rotulo} salvo`) } catch (e) { setErro((e as Error).message) } finally { setSalvando(false) }
    }
    return (
        <Space direction="vertical" size={4} style={{ width: '100%' }}>
            <Input.TextArea value={texto} onChange={(e) => setTexto(e.target.value)} autoSize={{ minRows: 3, maxRows: 18 }} aria-label={rotulo} data-campo-de-texto />
            <Space wrap>
                <Typography.Text type={acima ? 'danger' : 'secondary'} style={{ fontSize: 12 }} data-contador>{n.toLocaleString('pt-BR')} / {limite.toLocaleString('pt-BR')}</Typography.Text>
                <Button size="small" type="primary" disabled={!mudou || acima || n === 0} loading={salvando} onClick={salvar} data-salvar>Salvar</Button>
            </Space>
            {erro && <Alert type="error" showIcon message={erro} data-erro-do-campo />}
        </Space>
    )
}

function SecaoDoAgenteNaTela({ secao, depois }: { secao: SecaoDoAgente; depois: () => Promise<void> }) {
    return (
        <Card size="small" data-secao-do-agente={secao.id} title={<Space wrap><Tag>{ROTULO_DO_TIPO_DE_SECAO[secao.tipo]}</Tag>{secao.titulo}</Space>}
            extra={<Typography.Text type="secondary" style={{ fontSize: 12 }}>versão {secao.versao} · {quando(secao.atualizadoEm)}</Typography.Text>} style={{ marginBottom: 8 }}>
            <CampoDeTexto inicial={secao.texto} limite={LIMITE_DA_SECAO} rotulo={`Seção ${secao.titulo}`}
                onSalvar={async (texto) => { await chamarRota(rotaDaSecaoDoAgente(secao.id), 'PATCH', { texto }); await depois() }} />
        </Card>
    )
}

function InstrucaoDaFamilia({ item, depois }: { item: InstrucaoDaFamiliaNoPainel; depois: () => Promise<void> }) {
    const alteradas = item.empresas.filter((e) => e.origem === 'EMPRESA')
    const avisos = alteradas.filter((e) => e.avisoDeCatalogoNovo)
    return (
        <Card size="small" data-instrucao-da-familia={item.familia} style={{ marginBottom: 8 }}
            title={<Space wrap>{item.familiaRotulo}<Tag>{item.etapaNome}</Tag>{item.instrucao === null && <Tag color="red">sem instrução no catálogo</Tag>}</Space>}
            extra={item.versao !== null && item.atualizadoEm !== null ? <Typography.Text type="secondary" style={{ fontSize: 12 }}>versão {item.versao} · {quando(item.atualizadoEm)}</Typography.Text> : null}>
            <CampoDeTexto inicial={item.instrucao ?? ''} limite={LIMITE_DA_INSTRUCAO_DA_FAMILIA} rotulo={`Instrução de ${item.familiaRotulo}`}
                onSalvar={async (instrucao) => { await chamarRota(rotaDaInstrucaoDaFamilia, 'PUT', { familia: item.familia, etapa_catalogo_id: item.etapaCatalogoId, instrucao }); await depois() }} />
            <div style={{ marginTop: 8 }} data-quem-le>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {item.empresas.length === 0 ? 'Nenhuma empresa usa esta família.' : `Lida por ${item.empresas.length} empresa(s): ${item.empresas.length - alteradas.length} no catálogo, ${alteradas.length} com versão própria.`}
                </Typography.Text>
                {alteradas.map((e) => (
                    <div key={e.tenantId} data-empresa-alterada={e.tenantId} style={{ marginTop: 4 }}>
                        <Tag color="orange">alterada pela empresa</Tag>{e.nome}
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}> · baseada na versão {e.baseVersao ?? 'nenhuma'} do catálogo</Typography.Text>
                        {e.avisoDeCatalogoNovo && <Tag color="gold" style={{ marginLeft: 8 }} data-aviso-de-catalogo-novo>o catálogo mudou depois: a versão dela continua valendo</Tag>}
                    </div>
                ))}
                {avisos.length > 0 && <Alert type="warning" showIcon style={{ marginTop: 8 }} message={`${avisos.length} empresa(s) com versão própria não recebem a mudança do catálogo (sem sobrescrita).`} />}
            </div>
        </Card>
    )
}

/** UMA caixa só com as diretrizes de atendimento, por etapas (PO, 06/12/2026). Cada etapa grava na sua seção; a conversa lê o mesmo texto de antes. */
function DiretrizesEmUmaCaixa({ secoes, depois }: { secoes: SecaoDoAgente[]; depois: () => Promise<void> }) {
    const caixa = montarCaixaUnica(secoes)
    const [texto, setTexto] = useState(caixa)
    const [erro, setErro] = useState<string | null>(null)
    const [salvando, setSalvando] = useState(false)
    useEffect(() => { setTexto(caixa) }, [caixa])
    const mudou = texto.trim() !== caixa.trim()
    async function salvar() {
        setErro(null)
        const r = separarCaixaUnica(texto, secoes)
        if (r.ok === false) { setErro(r.recusa); return }
        setSalvando(true)
        try {
            for (const m of r.mudadas) await chamarRota(rotaDaSecaoDoAgente(m.id), 'PATCH', { texto: m.texto })
            message.success(r.mudadas.length === 0 ? 'Nada mudou' : 'Diretrizes salvas')
            await depois()
        } catch (e) { setErro((e as Error).message); await depois() } finally { setSalvando(false) }
    }
    return (
        <Space direction="vertical" size={4} style={{ width: '100%' }} data-diretrizes-em-uma-caixa>
            <Typography.Paragraph type="secondary" style={{ fontSize: 13, marginBottom: 4 }}>
                Escreva dentro de cada etapa. Não apague nem repita as linhas <code>=== Etapa N · Título ===</code>: elas dizem onde cada etapa começa.
            </Typography.Paragraph>
            <Input.TextArea value={texto} onChange={(e) => setTexto(e.target.value)} autoSize={{ minRows: 20, maxRows: 60 }} aria-label="Diretrizes de atendimento" />
            <Space wrap>
                <Button type="primary" disabled={!mudou} loading={salvando} onClick={salvar} data-salvar-diretrizes>Salvar</Button>
                <Button disabled={!mudou} onClick={() => { setTexto(caixa); setErro(null) }}>Desfazer</Button>
            </Space>
            {erro && <Alert type="error" showIcon message={erro} data-erro-do-campo />}
        </Space>
    )
}

export function AgentesDoCatalogo() {
    const [painel, setPainel] = useState<PainelDosAgentes | null>(null)
    const [erroAoLer, setErroAoLer] = useState<string | null>(null)
    const carregar = useCallback(async () => {
        try { setPainel(await chamarRota<PainelDosAgentes>(rotaDosAgentes)); setErroAoLer(null) } catch (e) { setPainel(null); setErroAoLer((e as Error).message) }
    }, [])
    useEffect(() => { carregar() }, [carregar])
    if (erroAoLer) return <Alert type="error" showIcon message="Não foi possível ler o catálogo de agentes." description={erroAoLer} action={<Button onClick={carregar}>Tentar de novo</Button>} />
    if (painel === null) return null
    return (
        <div data-aba-agentes-conteudo>
            <Alert type="info" showIcon message={AVISO_DO_AGENTE_GLOBAL} style={{ marginBottom: 12 }} />
            <Typography.Title level={5}>Diretrizes de atendimento</Typography.Title>
            <DiretrizesEmUmaCaixa secoes={painel.agentes.flatMap((a) => a.secoes)} depois={carregar} />
            <Typography.Title level={5} style={{ marginTop: 20 }}>Produtos: instrução do levantamento, por família</Typography.Title>
            <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>{AVISO_DA_INSTRUCAO_DA_FAMILIA}</Typography.Paragraph>
            {painel.familias.map((f) => <InstrucaoDaFamilia key={`${f.familia}:${f.etapaCatalogoId}`} item={f} depois={carregar} />)}
        </div>
    )
}
