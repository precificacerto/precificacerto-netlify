/**
 * Agentes e setores DA EMPRESA — aba da Conectividade I.A. (dono do produto, 03/12/2026, noite).
 *
 * "Ficam as atribuições de cada setor, os gatilhos, o que pode e o que não pode fazer — tudo o que deve ser considerado do agente daquela
 * empresa. Os atendimentos de cada setor podem ser condicionados, alterados, modificados aqui: fica de acordo com o DNA da empresa. Um em
 * cima do outro, ocupando a tela toda, e ali o prompt de atendimento. E tudo o que está atribuído naquela empresa no super admin pode ser
 * transcrito para cá, copiado, para definir o que será feito ou não."
 *
 * É a mesma ideia da base própria da empresa (`ESPEC_Base_Propria_da_Empresa_Copia_do_Catalogo.md`): o super admin guarda o PADRÃO; a empresa
 * trabalha numa CÓPIA, que pode mudar; "Copiar do super admin" traz o padrão de volta, setor por setor, e a tela mostra o que difere.
 *
 * DEMONSTRAÇÃO: nada vai ao banco, e o que se edita aqui NÃO muda o agente que roda (o orçamentista segue com o prompt do código). A cópia
 * vive só nesta aba do navegador (sessionStorage). A versão de verdade pede tabela própria por empresa (migração, nível 3) e espera o "vai".
 */
import React, { useSyncExternalStore } from 'react'
import { Alert, Button, Card, Input, Space, Tag, Typography } from 'antd'

import { SETORES_DOS_AGENTES } from '@/page-parts/fluxo-da-venda/demonstracao.component'

export const AVISO_DOS_SETORES = 'Demonstração de tela: nada é gravado e o agente que roda não muda. A cópia da empresa fica só nesta aba do navegador.'

export type SetorDoAgente = { setor: string; atribuicoes: string[]; gatilhos: string[]; quem: string; pode: string[]; naoPode: string[]; prompt: string }
export type CampoDoSetor = Exclude<keyof SetorDoAgente, 'setor'>
export const CAMPOS: ReadonlyArray<{ campo: CampoDoSetor; rotulo: string }> = [
    { campo: 'atribuicoes', rotulo: 'Atribuições' }, { campo: 'gatilhos', rotulo: 'Gatilhos' }, { campo: 'quem', rotulo: 'Quem fala com ele' },
    { campo: 'pode', rotulo: 'Pode' }, { campo: 'naoPode', rotulo: 'Não pode' }, { campo: 'prompt', rotulo: 'Prompt de atendimento' },
]

/** O que pode e o que não pode, e o prompt, de cada setor no PADRÃO do super admin (as atribuições, os gatilhos e quem vêm de `SETORES_DOS_AGENTES`). */
const EXTRA: Record<string, Pick<SetorDoAgente, 'pode' | 'naoPode' | 'prompt'>> = {
    Comercial: {
        pode: ['Conversar com o vendedor, identificar o cliente e o levantamento', 'Classificar cada item: família, linha, formato, folhas e variações', 'Perguntar o que falta, tudo de uma vez, curto e objetivo', 'Gerar o levantamento e, depois do "sim", o orçamento'],
        naoPode: ['Calcular peça ou consultar preço na conversa', 'Listar os itens do levantamento no WhatsApp', 'Gerar levantamento com dúvida aberta', 'Inventar tipologia, vidro, opção, preço ou quantidade', 'Abrir levantamento novo quando a mensagem cita um que já existe'],
        prompt: 'Você é o agente comercial da empresa. Atende o vendedor pelo WhatsApp, identifica o cliente e o levantamento e classifica cada item pelo catálogo da empresa. Pergunte o que falta, tudo de uma vez, em perguntas curtas (sim/não ou escolha). Nunca liste os itens na conversa: o levantamento vai no arquivo. Nunca invente nem suponha: o que falta é falta nomeada. Toda resposta começa dizendo de qual levantamento se trata.',
    },
    Compras: {
        pode: ['Dizer o que precisa comprar e o que já tem em estoque', 'Perguntar se o material fora da proposta é acréscimo'],
        naoPode: ['Fechar compra ou mover dinheiro', 'Trocar peça, cor ou quantidade do orçamento aprovado'],
        prompt: 'Você é o agente de compras. Responde o que comprar e o que já há em estoque para os pedidos. Material fora da proposta: pergunte se é acréscimo antes de qualquer coisa.',
    },
    Fiscal: {
        pode: ['Montar a NF-e completa a partir do pedido', 'Mostrar o resumo final com as alterações manuais em destaque', 'Preparar a curadoria das notas de compra (XML)', 'Lembrar o SPED do mês'],
        naoPode: ['Emitir sem a confirmação manual de quem pode emitir', 'Decidir tributação: aplica as regras e os cadastros', 'Gerar duas notas de um pedido', 'Usar o certificado ou os dados de outra empresa'],
        prompt: 'Você é o agente fiscal. Monta a nota a partir do pedido com os cadastros e as regras tributárias da empresa. Falta dado: pergunte, nunca invente. Mostre o resumo final e só transmita depois do "confirmo" de quem pode emitir.',
    },
    Financeiro: {
        pode: ['Consultar fluxo de caixa, impostos e comissões para quem tem permissão'],
        naoPode: ['Lançar, pagar ou mover dinheiro', 'Mostrar dado financeiro a quem não tem permissão em Financeiro'],
        prompt: 'Você é o agente financeiro. Responde consultas de fluxo de caixa, impostos e comissões, só para quem tem permissão, sem lançar nem mover nada.',
    },
    Produção: {
        pode: ['Receber a medição final e alterar as medidas de fabricação', 'Acompanhar a produção dos itens do pedido'],
        naoPode: ['Mudar o valor de venda', 'Baixar estoque sem a conclusão da produção'],
        prompt: 'Você é o agente de produção. Recebe a medição final e ajusta as medidas de fabricação sem mexer no valor de venda.',
    },
}

/** O PADRÃO do super admin, setor por setor — a fonte de "Copiar do super admin". */
export const PADRAO_DO_SUPER_ADMIN: SetorDoAgente[] = SETORES_DOS_AGENTES.map((s) => ({
    setor: s.setor, atribuicoes: [...s.faz], gatilhos: [...s.gatilhos], quem: s.quem,
    pode: EXTRA[s.setor]?.pode ?? [], naoPode: EXTRA[s.setor]?.naoPode ?? ('travas' in s ? [...s.travas] : []), prompt: EXTRA[s.setor]?.prompt ?? '',
}))

export type CopiaDaEmpresa = Record<string, SetorDoAgente>
const padraoDo = (setor: string) => PADRAO_DO_SUPER_ADMIN.find((p) => p.setor === setor) as SetorDoAgente

/** O setor como a empresa o vê: a cópia dela, ou o padrão enquanto não mexeu. */
export const setorDaEmpresa = (c: CopiaDaEmpresa, setor: string): SetorDoAgente => c[setor] ?? padraoDo(setor)

export function alterarCampo(c: CopiaDaEmpresa, setor: string, campo: CampoDoSetor, valor: string | string[]): CopiaDaEmpresa {
    return { ...c, [setor]: { ...setorDaEmpresa(c, setor), [campo]: valor } }
}

/** Traz o padrão do super admin de volta para o setor (a cópia da empresa daquele setor é substituída). */
export function copiarDoSuperAdmin(c: CopiaDaEmpresa, setor: string): CopiaDaEmpresa {
    const p = padraoDo(setor)
    return { ...c, [setor]: { ...p, atribuicoes: [...p.atribuicoes], gatilhos: [...p.gatilhos], pode: [...p.pode], naoPode: [...p.naoPode] } }
}

/** Os campos em que a cópia da empresa difere do padrão. */
export function camposAlterados(c: CopiaDaEmpresa, setor: string): CampoDoSetor[] {
    const e = setorDaEmpresa(c, setor), p = padraoDo(setor)
    return CAMPOS.map((x) => x.campo).filter((k) => JSON.stringify(e[k]) !== JSON.stringify(p[k]))
}

/** Texto de várias linhas → lista (linha vazia não entra). */
export const linhas = (texto: string) => texto.split('\n').map((l) => l.trim()).filter((l) => l !== '')

// ── estado da demonstração ────────────────────────────────────────────────────────────────
const CHAVE = 'pc-demonstracao-setores-da-empresa-v2' // v2 (07/12/2026): os nomes dos setores mudaram
let estado: CopiaDaEmpresa | null = null
const ouvintes = new Set<() => void>()
function ler(): CopiaDaEmpresa {
    if (estado) return estado
    try {
        const s = typeof window !== 'undefined' ? window.sessionStorage.getItem(CHAVE) : null
        estado = s ? (JSON.parse(s) as CopiaDaEmpresa) : {}
    } catch {
        estado = {}
    }
    return estado
}
const SERVIDOR: CopiaDaEmpresa = {}
export function gravarSetores(muda: (c: CopiaDaEmpresa) => CopiaDaEmpresa) {
    estado = muda(ler())
    try { window.sessionStorage.setItem(CHAVE, JSON.stringify(estado)) } catch { /* sem sessionStorage: fica só na memória */ }
    ouvintes.forEach((o) => o())
}
function useCopia(): CopiaDaEmpresa {
    return useSyncExternalStore((o) => { ouvintes.add(o); return () => { ouvintes.delete(o) } }, ler, () => SERVIDOR)
}

const Lista = ({ setor, campo, valor, rotulo }: { setor: string; campo: CampoDoSetor; valor: string[]; rotulo: string }) => (
    <Input.TextArea aria-label={`${rotulo} — ${setor}`} data-campo={campo} autoSize={{ minRows: 5, maxRows: 30 }} value={valor.join('\n')}
        onChange={(e) => gravarSetores((c) => alterarCampo(c, setor, campo, e.target.value.split('\n')))}
        onBlur={(e) => gravarSetores((c) => alterarCampo(c, setor, campo, linhas(e.target.value)))} />
)

const Assunto = ({ titulo, ajuda, children }: { titulo: string; ajuda: string; children: React.ReactNode }) => (
    <div data-assunto={titulo} style={{ width: '100%' }}>
        <Typography.Text strong>{titulo}</Typography.Text>{' '}
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>{ajuda}</Typography.Text>
        <div style={{ marginTop: 4 }}>{children}</div>
    </div>
)

export function SetoresDosAgentesDaEmpresa() {
    const copia = useCopia()
    return (
        <div data-setores-da-empresa="">
            <Alert type="info" showIcon message={AVISO_DOS_SETORES} style={{ marginBottom: 12 }} />
            <Typography.Paragraph type="secondary">
                Cada setor como a empresa trabalha: atribuições, gatilhos, o que pode e o que não pode, e o prompt de atendimento. Parte do padrão do
                super admin; o que a empresa mudar fica marcado, e &quot;Copiar do super admin&quot; traz o padrão de volta.
            </Typography.Paragraph>
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
                {SETORES_DOS_AGENTES.map(({ setor }) => {
                    const s = setorDaEmpresa(copia, setor)
                    const alterados = camposAlterados(copia, setor)
                    const rotuloDe = (k: CampoDoSetor) => CAMPOS.find((x) => x.campo === k)!.rotulo
                    return (
                        <Card key={setor} data-setor-da-empresa={setor} style={{ width: '100%' }}
                            title={<span style={{ whiteSpace: 'normal' }}>{setor}</span>}
                            extra={(
                                <Space wrap size={8}>
                                    {alterados.length === 0
                                        ? <Tag data-situacao="igual">Igual ao super admin</Tag>
                                        : <Tag color="orange" data-situacao="alterado">Alterado: {alterados.map(rotuloDe).join(', ')}</Tag>}
                                    <Button size="small" disabled={alterados.length === 0} data-copiar={setor}
                                        onClick={() => gravarSetores((c) => copiarDoSuperAdmin(c, setor))}>Copiar do super admin</Button>
                                </Space>
                            )}>
                            {/* 03/12/2026, noite (dono do produto): cada assunto um embaixo do outro, na largura toda, com espaço de escrita —
                                é o prompt de atendimento e as instruções. Vale para todos os setores. */}
                            <Space direction="vertical" size={16} style={{ width: '100%' }} data-assuntos-empilhados="">
                                <Assunto titulo="Prompt de atendimento" ajuda="Como o agente deste setor se apresenta e conduz o atendimento.">
                                    <Input.TextArea aria-label={`Prompt de atendimento — ${setor}`} data-campo="prompt" autoSize={{ minRows: 8, maxRows: 40 }} value={s.prompt}
                                        onChange={(e) => gravarSetores((c) => alterarCampo(c, setor, 'prompt', e.target.value))} />
                                </Assunto>
                                <Assunto titulo="Atribuições" ajuda="Uma por linha."><Lista setor={setor} campo="atribuicoes" valor={s.atribuicoes} rotulo="Atribuições" /></Assunto>
                                <Assunto titulo="Gatilhos" ajuda="Uma expressão por linha: o que, dito na conversa, chama este setor."><Lista setor={setor} campo="gatilhos" valor={s.gatilhos} rotulo="Gatilhos" /></Assunto>
                                <Assunto titulo="Quem fala com ele" ajuda="As pessoas de cada setor se escolhem em Conexão do orquestrador.">
                                    <Input.TextArea aria-label={`Quem fala com ele — ${setor}`} data-campo="quem" autoSize={{ minRows: 3, maxRows: 12 }} value={s.quem}
                                        onChange={(e) => gravarSetores((c) => alterarCampo(c, setor, 'quem', e.target.value))} />
                                </Assunto>
                                <Assunto titulo="Pode" ajuda="Uma instrução por linha."><Lista setor={setor} campo="pode" valor={s.pode} rotulo="Pode" /></Assunto>
                                <Assunto titulo="Não pode" ajuda="Uma trava por linha."><Lista setor={setor} campo="naoPode" valor={s.naoPode} rotulo="Não pode" /></Assunto>
                            </Space>
                        </Card>
                    )
                })}
            </Space>
        </div>
    )
}
