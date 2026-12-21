/**
 * A LINHA DE BASE DO AGENTE ORÇAMENTISTA (etapa 0, 08/12/2026).
 *
 * Roda o agente atual (`conduzirMensagem`, o mesmo da rota) contra cada caso de `casos/*.json`, turno a turno, e pontua o levantamento gravado
 * contra o gabarito (`pontuar`). O relatório vai para `docs/agente/avaliacao/<data>-<rotulo>.md` e `.json`.
 *
 * O banco é o HÍBRIDO (`banco-hibrido.ts`): a configuração da empresa é lida de produção com a chave de leitura; a conversa, o levantamento e
 * o orçamento moram em memória; toda escrita em produção é recusada antes da rede. O WhatsApp é interceptado (nada é enviado); o modelo é o
 * real. Variáveis:
 *   CHAVE_ANTHROPIC_AVALIACAO   a chave do modelo (o runtime da nuvem remove ANTHROPIC_*)
 *   SUPABASE_LEITURA_AVALIACAO  a chave do banco de produção (só leitura é usada). Opcional: sem ela, a chave vem do segredo de rede do
 *                               ambiente (cabeçalhos Authorization e apikey para o host do banco), e o cliente manda um valor de mentira
 *                               que o proxy troca
 *   AVALIACAO_ROTULO            opcional: o nome da rodada no relatório (padrão "linha-de-base")
 *   AVALIACAO_CASOS             opcional: ids separados por vírgula
 *   AVALIACAO_GRAVACAO          opcional (dono do produto, 21/12/2026: "organizar a estrutura para não gastar token do console"): "repetir" (o padrão)
 *                               repete a resposta gravada quando a MESMA pergunta volta ao modelo, e só chama a Anthropic (e grava) quando ela
 *                               mudou; "so-gravado" nunca chama a Anthropic (a pergunta nova é erro, custo zero garantido); "nova" chama sempre e
 *                               regrava. As gravações ficam em `scripts/avaliacao-do-agente/gravacoes/`, uma por pergunta
 *   AVALIACAO_TETO_DE_CHAMADAS  opcional: quantas chamadas REAIS à Anthropic a rodada pode fazer (padrão 60); passou, a chamada falha com a frase do teto
 *   AVALIACAO_VIA_GATEWAY       opcional: "1" manda as chamadas do modelo ao AI Gateway da Vercel (ai-gateway.vercel.sh), com o mesmo
 *                               modelo (anthropic/claude-sonnet-5.5). A chave vem do segredo de rede do ambiente (cabeçalho x-api-key);
 *                               o código do agente não muda, só o fetch desta rodada é desviado
 *   AVALIACAO_CROQUI_DA_MIGRACAO opcional: o caminho de uma migração que regrava o texto do agente CROQUI (a seção CROQUI/UNICO) e ainda não está em
 *                               produção. O texto entre $t$…$t$ dela substitui, SÓ NA LEITURA desta rodada e em memória (`Sobreposicao` do banco
 *                               híbrido), o texto lido de produção; nada é escrito. O caso cuja leitura não passou pela seção sai com erro
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { criarBancoHibrido, type BancoHibrido, type Sobreposicao } from '@/lib/atendimentos-ia/avaliacao/banco-hibrido'
import type { MidiaDaMensagem } from '@/lib/atendimentos-ia/payload-wuzapi'
import { pontuar, type Gabarito, type EsquadriaGravada, type Placar } from '@/lib/atendimentos-ia/avaliacao/placar'

const URL_DO_BANCO = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || 'https://jvthwpkwzpangnwhuyvj.supabase.co'
process.env.NEXT_PUBLIC_SUPABASE_URL = URL_DO_BANCO
process.env.SUPABASE_SERVICE_ROLE_KEY = 'avaliacao-nao-usa-esta-chave'
if (process.env.CHAVE_ANTHROPIC_AVALIACAO) process.env.ANTHROPIC_API_KEY = process.env.CHAVE_ANTHROPIC_AVALIACAO

const VIA_GATEWAY = process.env.AVALIACAO_VIA_GATEWAY === '1'
if (VIA_GATEWAY) {
    // o proxy troca o x-api-key pelo segredo de rede do Gateway; o valor daqui nunca sai válido
    process.env.ANTHROPIC_API_KEY = 'trocada-pelo-segredo-de-rede'
    const fetchOriginal = globalThis.fetch
    globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
        if (!url.startsWith('https://api.anthropic.com/')) return fetchOriginal(entrada, init)
        let corpo = init?.body
        if (typeof corpo === 'string') {
            const json = JSON.parse(corpo) as { model?: string }
            if (json.model && !json.model.includes('/')) json.model = 'anthropic/' + json.model.replace(/^claude-(\w+)-(\d+)-(\d+)$/, 'claude-$1-$2.$3')
            corpo = JSON.stringify(json)
        }
        return fetchOriginal(url.replace('https://api.anthropic.com/', 'https://ai-gateway.vercel.sh/'), { ...init, body: corpo })
    }) as typeof fetch
}


/**
 * GRAVAR E REPETIR (dono do produto, 21/12/2026, a proposta aprovada: "Aprovo a proposta"). A pergunta ao modelo é o corpo do pedido à Anthropic,
 * com o que muda de uma rodada para outra sem mudar a pergunta trocado por marcas fixas: os ids gerados (uuid), as datas e as horas. A mesma pergunta
 * repete a resposta gravada, sem custo e sem a variação do modelo; a pergunta nova (outro texto do agente, outro modelo, outro código que muda o
 * pedido) chama a Anthropic de verdade e é gravada. O teto conta só as chamadas reais.
 */
const MODO_DA_GRAVACAO = (process.env.AVALIACAO_GRAVACAO ?? 'repetir') as 'repetir' | 'so-gravado' | 'nova'
if (!['repetir', 'so-gravado', 'nova'].includes(MODO_DA_GRAVACAO)) throw new Error(`AVALIACAO_GRAVACAO: "${MODO_DA_GRAVACAO}" não é repetir, so-gravado nem nova`)
const TETO_DE_CHAMADAS = Number(process.env.AVALIACAO_TETO_DE_CHAMADAS ?? 60)
const DIR_GRAVACOES = join(__dirname, 'gravacoes')
const contagem = { reais: 0, repetidas: 0 }
/** A pergunta sem o que varia sem mudar o sentido: uuid, data e hora viram marcas fixas. */
function perguntaNormalizada(corpo: string): string {
    return corpo
        .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id>')
        .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})?/g, '<instante>')
        .replace(/\b\d{2}\/\d{2}\/\d{4}\b/g, '<data>')
        .replace(/\b\d{2}:\d{2}(:\d{2})?\b/g, '<hora>')
}
{
    const fetchDeAntes = globalThis.fetch
    let despejadas = 0
    globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
        if (!url.startsWith('https://api.anthropic.com/') || typeof init?.body !== 'string') return fetchDeAntes(entrada, init)
        const chave = createHash('sha256').update(perguntaNormalizada(init.body)).digest('hex').slice(0, 32)
        const arquivo = join(DIR_GRAVACOES, `${chave}.json`)
        // O DESPEJO (21/12/2026): com AVALIACAO_DESPEJO=<pasta>, cada pergunta vai inteira para a pasta — para medir o prompt bloco a bloco
        if (process.env.AVALIACAO_DESPEJO) writeFileSync(join(process.env.AVALIACAO_DESPEJO, `${String(++despejadas).padStart(3, '0')}-${chave}.json`), init.body)
        if (MODO_DA_GRAVACAO !== 'nova' && existsSync(arquivo)) {
            const g = JSON.parse(readFileSync(arquivo, 'utf8')) as { status: number; tipo: string; corpo: string }
            contagem.repetidas += 1
            return new Response(g.corpo, { status: g.status, headers: { 'content-type': g.tipo, 'request-id': `gravado-${chave}` } })
        }
        if (MODO_DA_GRAVACAO === 'so-gravado') throw new Error(`avaliação sem gasto (AVALIACAO_GRAVACAO=so-gravado): a pergunta ${chave} não está gravada`)
        if (contagem.reais >= TETO_DE_CHAMADAS) throw new Error(`avaliação: o teto de ${TETO_DE_CHAMADAS} chamadas reais à Anthropic foi atingido nesta rodada (AVALIACAO_TETO_DE_CHAMADAS)`)
        contagem.reais += 1
        const r = await fetchDeAntes(entrada, init)
        const corpo = await r.text()
        // só a resposta boa é gravada: o erro (sem saldo, prazo) não vira resposta repetida
        if (r.ok) {
            mkdirSync(DIR_GRAVACOES, { recursive: true })
            writeFileSync(arquivo, JSON.stringify({ status: r.status, tipo: r.headers.get('content-type') ?? 'application/json', corpo }) + '\n')
        }
        return new Response(corpo, { status: r.status, headers: r.headers })
    }) as typeof fetch
}

/** O texto do CROQUI de uma migração ainda não aplicada (o único bloco $t$…$t$ dela), ou nulo. Mais de um bloco: recusa, para não medir o texto errado. */
/**
 * AS SOBREPOSIÇÕES DE UM ARQUIVO (21/12/2026, o texto único do agente): AVALIACAO_SOBREPOSICOES=<arquivo .json> com uma lista de
 * { tabela, onde, campos } — o texto novo de uma seção ou da instrução de uma família, SÓ NA LEITURA desta rodada e em memória, para medir o
 * texto antes da migração que o grava. Nada é escrito.
 */
const SOBREPOSICOES_DO_ARQUIVO: Array<Omit<Sobreposicao, 'aplicadas'>> = process.env.AVALIACAO_SOBREPOSICOES
    ? (JSON.parse(readFileSync(resolve(process.env.AVALIACAO_SOBREPOSICOES), 'utf8')) as Array<Omit<Sobreposicao, 'aplicadas'>>)
    : []
const CROQUI_DA_MIGRACAO = ((): { caminho: string; texto: string } | null => {
    const caminho = process.env.AVALIACAO_CROQUI_DA_MIGRACAO
    if (!caminho) return null
    const sql = readFileSync(resolve(caminho), 'utf8').replace(/\r\n/g, '\n')
    const blocos = [...sql.matchAll(/\$t\$([\s\S]*?)\$t\$/g)].map((m) => m[1])
    if (blocos.length !== 1 || !/agente = 'CROQUI' AND s\.slot = 'UNICO'/.test(sql)) throw new Error(`AVALIACAO_CROQUI_DA_MIGRACAO: ${caminho} não é uma migração do texto do CROQUI com um bloco só`)
    return { caminho, texto: blocos[0] }
})()

const estado: { banco: BancoHibrido | null } = { banco: null }
jest.mock('@/supabase/admin', () => ({
    get supabaseAdmin() {
        if (!estado.banco) throw new Error('avaliação: banco híbrido não montado')
        return estado.banco.cliente
    },
}))

type Turno = { texto: string; arquivo?: { caminho: string; mime: string; tipo: 'imagem' | 'documento' } }
type Caso = { id: string; descricao: string; tenant_id: string; remetente_id: string; turnos: Turno[]; gabarito: Gabarito; observacoes?: string[] }
type ResultadoDoCaso = { id: string; descricao: string; respostas: string[][]; placar: Placar | null; erro: string | null; escritasBloqueadas: number; ms: number; ambientes?: Array<{ largura_mm: unknown; altura_mm: unknown; quantidade: unknown; ambientes: unknown }> }

/** O cliente de leitura com um tipo mínimo: os tipos completos, checados a partir de scripts/, levam o tsc ao TS2589 noutro arquivo. */
type Consulta = PromiseLike<{ data: unknown; error: { message: string } | null }> & { [m: string]: (...a: unknown[]) => Consulta }
type CriarCliente = (url: string, chave: string, o: object) => { from: (t: string) => Consulta }

const RAIZ = resolve(__dirname, '../..')
const DIR_CASOS = join(__dirname, 'casos')

function lerCasos(): Caso[] {
    const filtro = process.env.AVALIACAO_CASOS?.split(',').map((s) => s.trim()).filter(Boolean)
    return readdirSync(DIR_CASOS).filter((f) => f.endsWith('.json')).sort()
        .map((f) => JSON.parse(readFileSync(join(DIR_CASOS, f), 'utf8')) as Caso)
        .filter((c) => !filtro || filtro.includes(c.id))
}

/** O WhatsApp de mentira: o envio é capturado; o download de mídia devolve o arquivo do caso. */
function instalarWhatsApp(capturadas: string[], arquivo: () => Turno['arquivo'] | undefined) {
    const real = global.fetch
    const base = (process.env.WUZAPI_BASE_URL || 'https://usapi.adabtech.shop').replace(/\/$/, '')
    let n = 0
    global.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
        if (!url.startsWith(base)) return real(entrada, init)
        const corpo = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {}
        if (url.includes('/chat/download')) {
            const a = arquivo()
            if (!a) return new Response(JSON.stringify({ error: 'sem arquivo no caso' }), { status: 404 })
            const b64 = readFileSync(join(RAIZ, a.caminho)).toString('base64')
            return new Response(JSON.stringify({ data: { Data: `data:${a.mime};base64,${b64}` } }), { status: 200 })
        }
        if (url.includes('/chat/send/')) {
            capturadas.push(String(corpo.Body ?? corpo.Caption ?? `[${corpo.FileName ?? 'documento'}]`))
            n += 1
            return new Response(JSON.stringify({ data: { Id: `avaliacao-${n}` } }), { status: 200 })
        }
        return new Response(JSON.stringify({ data: {} }), { status: 200 })
    }) as typeof fetch
    return () => { global.fetch = real }
}

async function rodarCaso(caso: Caso): Promise<ResultadoDoCaso> {
    const inicio = Date.now()
    const real = (jest.requireActual('@supabase/supabase-js') as { createClient: CriarCliente }).createClient(URL_DO_BANCO, process.env.SUPABASE_LEITURA_AVALIACAO || 'trocada-pelo-segredo-de-rede', { auth: { autoRefreshToken: false, persistSession: false } })
    const sobreposicoes: Sobreposicao[] = [
        ...(CROQUI_DA_MIGRACAO ? [{ tabela: 'orcamentista_agente_secao', onde: { agente: 'CROQUI', slot: 'UNICO' }, campos: { texto: CROQUI_DA_MIGRACAO.texto }, aplicadas: 0 }] : []),
        ...SOBREPOSICOES_DO_ARQUIVO.map((x) => ({ ...x, aplicadas: 0 })),
    ]
    estado.banco = criarBancoHibrido(real, {}, sobreposicoes)
    const respostas: string[][] = []
    let turnoAtual: Turno | undefined
    const capturadas: string[] = []
    const desinstalar = instalarWhatsApp(capturadas, () => turnoAtual?.arquivo)
    try {
        // os módulos leem o banco pelo getter do mock; importados depois de montá-lo
        // require, não import(): o tipo inteiro de conversa-da-ia checado daqui (scripts/ vem antes de src/) leva o tsc ao TS2589 noutro arquivo
        const { conduzirMensagem } = jest.requireActual('@/lib/atendimentos-ia/conversa-da-ia') as { conduzirMensagem: (c: Record<string, unknown>) => Promise<unknown> }
        const { conversaDoRemetente, gravarEntrada, RAJADA } = jest.requireActual('@/lib/atendimentos-ia/conversa-gravada') as {
            conversaDoRemetente: (t: string, r: string, f: string) => Promise<string>
            gravarEntrada: (t: string, c: string, x: string, id: string, m: unknown) => Promise<Record<string, unknown>>
            RAJADA: { esperaMs: number }
        }
        RAJADA.esperaMs = 0
        const { data: rem, error } = await real.from('orcamentista_remetente_autorizado').select('telefone')
            .eq('tenant_id', caso.tenant_id).eq('id', caso.remetente_id).single()
        if (error || !rem) throw new Error(`remetente do caso não lido: ${error?.message ?? 'nenhuma linha'}`)
        const telefone = (rem as { telefone: string }).telefone
        const { data: con } = await real.from('orcamentista_config').select('wuzapi_token').eq('tenant_id', caso.tenant_id).maybeSingle()
        const wuzapiToken = (con as { wuzapi_token?: string } | null)?.wuzapi_token ?? 'avaliacao'
        for (const [i, turno] of caso.turnos.entries()) {
            turnoAtual = turno
            capturadas.length = 0
            const conversaId = await conversaDoRemetente(caso.tenant_id, caso.remetente_id, telefone)
            const midia: MidiaDaMensagem | null = turno.arquivo ? {
                tipo: turno.arquivo.tipo, mimetype: turno.arquivo.mime, nome: turno.arquivo.caminho.split('/').pop() ?? null, legenda: turno.texto || null,
                tamanho: null, segundos: null,
                download: { url: 'avaliacao', directPath: 'avaliacao', mediaKey: 'avaliacao', fileEncSHA256: 'avaliacao', fileSHA256: 'avaliacao', fileLength: null },
            } : null
            const entrada = await gravarEntrada(caso.tenant_id, conversaId, turno.texto, `avaliacao-${caso.id}-${i}`, midia)
            await conduzirMensagem({ tenantId: caso.tenant_id, remetenteId: caso.remetente_id, telefone, texto: turno.texto, wuzapiToken, conversaId, entrada, ...(midia ? { midia } : {}) })
            respostas.push([...capturadas])
            if (process.env.AVALIACAO_MEMORIA) writeFileSync(join(process.env.AVALIACAO_MEMORIA, `${caso.id}-turno${i + 1}.json`), JSON.stringify(estado.banco.memoria, null, 1))
        }
        // a sobreposição pedida que não alcançou a leitura: a rodada estaria medindo o texto de produção achando que mede o da migração
        if (sobreposicoes.some((x) => x.aplicadas === 0)) throw new Error('a seção CROQUI/UNICO não foi lida: a sobreposição do texto da migração não se aplicou')
        const mem = estado.banco.memoria
        // A MEMÓRIA (21/12/2026): com AVALIACAO_MEMORIA=<pasta>, o que a conversa gravou vai inteiro para <pasta>/<caso>.json — para conferir o orçamento item a item
        if (process.env.AVALIACAO_MEMORIA) writeFileSync(join(process.env.AVALIACAO_MEMORIA, `${caso.id}.json`), JSON.stringify(mem, null, 1))
        const lev = [...(mem.orcamentista_levantamento ?? [])].sort((a, b) => String(b.atualizado_em).localeCompare(String(a.atualizado_em)))[0]
        const itens = lev ? (mem.orcamentista_levantamento_item ?? []).filter((x) => x.levantamento_id === lev.id) : []
        // as esquadrias que ficaram retidas numa pergunta em aberto também contam como gravadas: o agente as anotou
        const gravadas: EsquadriaGravada[] = itens.map((x) => ({
            largura_mm: (x.largura_mm as number) ?? null, altura_mm: (x.altura_mm as number) ?? null, quantidade: (x.quantidade as number) ?? null,
            tipologia: (x.tipologia as string) ?? null, cor_perfil: (x.cor_perfil as string) ?? null, vidro_codigo: (x.vidro_codigo as string) ?? null,
        }))
        // os ambientes de cada esquadria gravada (o placar não os pontua; vão ao relatório para a leitura da planta ser conferida)
        const ambientes = itens.map((x) => ({ largura_mm: x.largura_mm ?? null, altura_mm: x.altura_mm ?? null, quantidade: x.quantidade ?? null, ambientes: x.ambientes ?? null }))
        return { id: caso.id, descricao: caso.descricao, respostas, placar: pontuar(caso.gabarito, gravadas, (lev?.nome as string) ?? null), erro: null, escritasBloqueadas: estado.banco.escritasBloqueadas.length, ms: Date.now() - inicio, ambientes }
    } catch (e) {
        return { id: caso.id, descricao: caso.descricao, respostas, placar: null, erro: e instanceof Error ? e.message : String(e), escritasBloqueadas: estado.banco?.escritasBloqueadas.length ?? 0, ms: Date.now() - inicio }
    } finally {
        desinstalar()
        jest.resetModules()
    }
}

function relatorio(rotulo: string, resultados: ResultadoDoCaso[]): string {
    const comNota = resultados.filter((r) => r.placar)
    const media = comNota.length ? comNota.reduce((s, r) => s + (r.placar as Placar).nota, 0) / comNota.length : 0
    const linhas = [
        `# Avaliação do agente — ${rotulo}`, '',
        `Data: ${new Date().toISOString()}. Casos: ${resultados.length}. Nota média: **${media.toFixed(1)}**. Chamadas ao modelo: ${contagem.reais} reais, ${contagem.repetidas} repetidas da gravação (modo ${MODO_DA_GRAVACAO}).${CROQUI_DA_MIGRACAO ? ` Texto do CROQUI: o da migração \`${CROQUI_DA_MIGRACAO.caminho}\` (sobreposto na leitura, nada escrito em produção).` : ''}`, '',
        '| caso | nota | achadas | inventadas | cliente | escritas bloqueadas | tempo |', '|---|---:|---:|---:|---|---:|---:|',
        ...resultados.map((r) => r.placar
            ? `| ${r.id} | ${r.placar.nota} | ${r.placar.achadas}/${r.placar.esperadas} | ${r.placar.inventadas.length} | ${r.placar.cliente ? (r.placar.cliente.certo ? 'certo' : 'errado') : '—'} | ${r.escritasBloqueadas} | ${(r.ms / 1000).toFixed(0)} s |`
            : `| ${r.id} | erro | — | — | — | ${r.escritasBloqueadas} | ${(r.ms / 1000).toFixed(0)} s |`),
        '',
    ]
    for (const r of resultados) {
        linhas.push(`## ${r.id}`, '', r.descricao, '')
        if (r.erro) linhas.push(`**Erro:** ${r.erro}`, '')
        r.respostas.forEach((rs, i) => linhas.push(`**Turno ${i + 1}:**`, '', ...rs.map((t) => '> ' + t.replace(/\n/g, '\n> ')), ''))
        if (r.placar) {
            for (const c of r.placar.conferencias) {
                const e = c.esquadria
                const erros = Object.entries(c.campos).filter(([, v]) => !v?.certo).map(([k, v]) => `${k}: esperado ${v?.esperado}, obtido ${v?.obtido ?? 'nulo'}`)
                linhas.push(`- ${e.largura_mm}x${e.altura_mm}: ${c.achada ? (erros.length ? erros.join('; ') : 'certo') : 'NÃO ACHADA'}`)
            }
            linhas.push('')
            if (r.ambientes?.length) {
                linhas.push('Gravadas (largura x altura, quantidade, ambientes):', '')
                for (const a of r.ambientes) linhas.push(`- ${a.largura_mm}x${a.altura_mm} x${a.quantidade}: ${Array.isArray(a.ambientes) ? (a.ambientes as Array<{ ambiente: string; quantidade: number }>).map((x) => `${x.ambiente} ${x.quantidade}`).join(', ') : 'sem ambiente'}`)
                linhas.push('')
            }
        }
    }
    return linhas.join('\n')
}

const pronto = VIA_GATEWAY || !!process.env.CHAVE_ANTHROPIC_AVALIACAO
const rodar = pronto ? test : test.skip

rodar('linha de base do agente orçamentista', async () => {
    const rotulo = process.env.AVALIACAO_ROTULO || 'linha-de-base'
    const resultados: ResultadoDoCaso[] = []
    for (const caso of lerCasos()) {
        const r = await rodarCaso(caso)
        console.log(`[AVALIACAO] caso=${r.id} nota=${r.placar?.nota ?? 'erro'} ms=${r.ms} reais=${contagem.reais} repetidas=${contagem.repetidas}${r.erro ? ` erro=${r.erro}` : ''}`)
        resultados.push(r)
    }
    const dir = join(RAIZ, 'docs/agente/avaliacao')
    mkdirSync(dir, { recursive: true })
    const dia = new Date().toISOString().slice(0, 10)
    writeFileSync(join(dir, `${dia}-${rotulo}.md`), relatorio(rotulo, resultados))
    writeFileSync(join(dir, `${dia}-${rotulo}.json`), JSON.stringify(resultados, null, 2) + '\n')
    // o relatório sai sempre; a rodada em que NENHUM caso rodou (chave errada, banco fora) fica vermelha
    expect(resultados.filter((r) => !r.erro).length).toBeGreaterThan(0)
})
