/**
 * Atendimentos I.A. — o AVALIADOR DE FÓRMULAS do motor do fornecedor: dada uma TIPOLOGIA (as abas
 * 'Detalhe Tipologias', 'Variáveis', 'Fórmulas', 'Perfis' e 'Validações' do arquivo do motor), L e H
 * em mm e as escolhas das variáveis, a lista de PEÇAS — a entrada do agrupador de barras
 * (`agrupador-de-barras.ts`). Função PURA: não lê banco nem rede. Começou SÓ pela DP-02 (24/10/2026).
 *
 * NÃO HÁ eval NEM new Function: a fórmula passa por um tokenizador e um parser de descida recursiva,
 * e a árvore é avaliada aqui. O portão afirma isso lendo esta fonte.
 *
 * A ARITMÉTICA É RACIONAL EXATA (numerador e denominador em BigInt). As fórmulas têm decimais
 * (88.4, 104.2) e divisões (/450, /NF), e o ARREDMAIOR é um teto: em ponto flutuante,
 * ARREDMAIOR((0.1+0.2)*10) daria 4, porque (0.1+0.2)*10 = 3.0000000000000004 (medido). Com
 * racionais o teto é exato, e `=` é igualdade de verdade. O comprimento SAI em mm arredondado ao
 * micrômetro (meio para cima) — a mesma unidade inteira em que o agrupador conta.
 *
 * A GRAMÁTICA, medida no arquivo da Wolff:
 *     ou   := e ('or' e)*                 e    := cmp ('and' cmp)*
 *     cmp  := soma (('='|'<>'|'<'|'>'|'<='|'>=') soma)?
 *     soma := prod (('+'|'-') prod)*      prod := prim (('*'|'/') prim)*
 *     prim := ('-'|'+') prim | número | '&' NOME | NOME '(' args ')' | NOME | '(' ou ')'
 *   - número com PONTO decimal (88.4). A VÍRGULA é separador de argumento: as fórmulas da linha escrevem
 *     "(HMC-87,8)" e "IIF(M=1,80,64,8)", e essas formas são RECUSADAS (`NAO_PARSEIA`, ou IIF com 4
 *     argumentos) em vez de lidas por adivinhação. A DP-02 não as usa;
 *   - TRUNC(x) = a parte inteira, para o zero (motor VEZA, 01/12/2026: 233 usos, sempre com UM argumento).
 *   - funções: IIF(cond, a, b), ARREDMAIOR(x) = teto e ROUND(x) = o inteiro mais próximo, com a meia
 *     unidade para LONGE do zero (0,5 → 1; −0,5 → −1), como na planilha. ROUND entrou em 14/11/2026
 *     (tarefa 0006): medido em produção, 2.130 linhas da aba Perfis (25 tipologias, 5 motores) o usam,
 *     sempre com UM argumento — o de casas decimais não aparece nos dados e é recusado, não adivinhado.
 *     `and` e `or` são OPERADORES, em minúscula e entre parênteses, que é como os dados os escrevem
 *     (medido: nenhum maiúsculo, nenhum como função). Nome e número de argumentos são conferidos
 *     NA LEITURA da fórmula, inclusive no ramo que não vai rodar: função desconhecida nunca passa
 *     por estar num IIF que não escolheu aquele lado;
 *   - IIF, `and` e `or` só avaliam o que precisam. É o que a fórmula da DP-02 exige:
 *     HARI = IIF(ARI<3, …, (H+&MAI)), e com ARI = 1 o MAI fica no padrão, cuja opção não tem
 *     colchete — avaliar o outro ramo recusaria uma janela que não usa o MAI;
 *   - 'sempre', na coluna Condição, é verdadeiro.
 *
 * DE ONDE VEM O VALOR DE UM NOME, nesta ordem:
 *   1. L e H, da entrada;
 *   2. a aba 'Fórmulas' DA TIPOLOGIA — resolvida por dependência (HBAG → HFOL → HMC → H−Y), com
 *      memória, e com CICLO detectado e recusado com a cadeia, em vez de estourar a pilha;
 *   3. a aba 'Variáveis': a escolha, ou o Padrão. O Padrão pode ser número ("1") ou nome
 *      ("WOLFIL"), e o nome é resolvido de novo por esta mesma ordem;
 *   4. as CONSTANTES do Leia-me: WOLFIL = 0, WOLFIH = 0, WOLSPVC = 6.
 *   Nome que não está em lugar nenhum é `VARIAVEL_SEM_VALOR`. Nome que está na aba 'Fórmulas' E na
 *   'Variáveis' é recusado antes de avaliar (`NOME_EM_DUAS_FONTES`): não se escolhe um dos dois.
 *
 * `&X` é o número entre colchetes da opção ESCOLHIDA na variável X ("[33,00]" → 33). A opção SEM
 * colchete — DECISÃO DO DONO DO PRODUTO, 25/10/2026, que substitui a recusa de antes:
 *   - se o nome NÃO anuncia acréscimo, `&X` = 0. Fundamento, do Leia-me do motor: "&MAE, &ARI, &FV,
 *     &FF etc. são o valor (mm) da opção escolhida"; em MAE as opções 2 e 3 são "VÃO+50MM [50,00]" e
 *     "VÃO+100MM [100,00]" — o colchete é o "+50" do nome —, e "MEDIDA DO VÃO" é o arremate igual ao
 *     vão: soma zero. Regra geral, não exceção da DP-02;
 *   - se o nome ANUNCIA acréscimo ("+" seguido de número) e o colchete falta, é
 *     `MEDIDA_DA_OPCAO_AUSENTE`: o número do nome não é lido no lugar do colchete.
 * Até 25/10/2026 toda opção sem colchete era recusa (`faltou-dado-recusa-nomeada.md`, aparição 5), e
 * os padrões da DP-02 não fechavam; a decisão está registrada lá, datada.
 *
 * AS REGRAS DO WVETRO NA CONCEPÇÃO DA TIPOLOGIA (dono do produto, 17/11/2026: "a regra é a definição do WVetro, e o motor do
 * Precifica Certo deve ter isso na concepção da tipologia, como regra inviolável [...] cada tipologia tem suas variáveis"):
 *   - R1, A VARIÁVEL INATIVA VALE 0: a coluna Condição da aba 'Variáveis' falsa torna a variável inativa — o padrão e a escolha
 *     não valem, ela vale 0 e o &VAR dela vale 0. Medido no Orçamento 1182 (DP-17, H = 1.400): CMFI tem a condição
 *     (H-Y) entre 398,4 e 788,4, falsa; o WVetro não lança a cremona 1737, e o avaliador de antes lançava duas. A condição é
 *     avaliada na ordem de dependência (a de ARI cita TI, que cita ARR), pela mesma resolução de nomes. A condição que cita um
 *     nome que NÃO EXISTE em aba nenhuma (o `ARR` do fixture da DP-02, que não o declara) deixa a variável ATIVA, como antes
 *     desta regra — o motor (6) declara ARR e ARRP em todas as tipologias que os citam;
 *   - R2, A OPÇÃO TEM CONDIÇÃO: a coluna 'Condição das opções' ("1: (TI=1); 3: (TI=2)") diz quando cada opção vale; a que não
 *     aparece vale sempre. A escolha numa opção que não vale é recusa (ESCOLHA_FORA_DAS_OPCOES) nomeando as que valem; o PADRÃO
 *     numa opção que não vale não é usado — a variável fica sem valor e a recusa pede a escolha (nunca a opção inválida);
 *   - R3 e R4, A ESPESSURA NO INSUMO E NO VIDRO: a coluna 'Esp. vidro' das abas Insumos e Vidros, como a de Perfis: a linha só
 *     entra se a espessura informada estiver na lista; sem espessura, a linha vira FALTA nomeada (3349 = 5,6,8,24; 919 =
 *     18,20,21 — sem o filtro, as duas borrachas entravam juntas);
 *   - R5, O CORTE DO PERFIL SEM DECIMAL: o WVetro imprime a medida de corte cortando o decimal (953,6 → 953), como o pano de
 *     vidro desde 17/11/2026. A peça sai em mm inteiros, cortados; a que fica abaixo de 1 mm é COMPRIMENTO_NAO_POSITIVO.
 *
 * O QUE ESTE MÓDULO NÃO FAZ, e por quê:
 *   - NÃO lê 'Fórmulas da família' (a aba das fórmulas da LINHA). Ela é a fórmula mais comum entre as
 *     tipologias da linha ("% padrão"), com as variáveis da linha (NF = 4), e a DP-02 tem fórmula própria em
 *     'Fórmulas'. Medido: das 16 variáveis comparadas, 9 divergem;
 *   - OS TRÊS CAMINHOS (dono do produto, 12/11/2026, o comando único): além das PEÇAS da aba Perfis (o caminho de barra), devolve os INSUMOS
 *     da aba Insumos (código e quantidade, pela fórmula `Qtd` e pela `Condição`, na mesma gramática) e os VIDROS da aba Vidros (largura e altura
 *     em mm, pelas fórmulas da linha — LVID, HVID… —, e a quantidade). A falha de uma linha dessas NÃO recusa a tipologia: vira FALTA nomeada
 *     (`faltas`), e o preço sai parcial e dizendo — a regra de 12/11/2026 ("falta de preço não impede a evolução") vale também para a medida
 *     que o preço precisa. As peças de perfil continuam recusando como sempre;
 *   - o código da peça sai como está na coluna Perfil ("BZ0006/WOLFF"). Ligá-lo ao código do item
 *     da tabela de preço é outro passo.
 *
 * O BAGUETE É ESCOLHIDO PELA ESPESSURA DO VIDRO (Leia-me: "GB25/GB34 → 5,6,8 mm; GB8/GB19 → 18,20,21,
 * 24 mm"). Linha com 'Esp. vidro' só entra se a espessura informada estiver na lista. Sem espessura,
 * cada uma dessas linhas é recusada; com uma espessura que nenhum baguete atende, a avaliação é
 * recusada — o vidro ficaria sem baguete em silêncio.
 *
 * OS LIMITES NÃO TRAVAM (Leia-me: "fora do limite NÃO TRAVA: calcula e marca ⚠ ao vendedor (mm e
 * %)"). Condição da aba 'Validações' falsa vira AVISO com a mensagem e os valores dos nomes da
 * condição; L ou H fora dos limites do 'Detalhe Tipologias' vira AVISO com o valor, o limite, e o
 * excesso em mm e em %. Limite NULL não é limite (`ausente-vs-falso.md`).
 *
 * TODA RECUSA É NOMEADA — a linha da aba Perfis, o perfil, o campo (Condição, Qtd, Medida, Esp.
 * vidro), a variável e a fórmula onde o erro nasceu —, e todas saem: uma não esconde as outras.
 *
 * Para separar as duas formas do resultado, use `'recusas' in r` (e `'recusa' in r` em
 * `avaliarTexto`): com `strictNullChecks: false`, o tsc não estreita a união pelo booleano `ok`.
 *
 * Portão: `src/utils/__tests__/avaliador-de-formulas.test.ts`. Mutações:
 * `scripts/harness/avaliador-de-formulas/`.
 */

// ── As constantes do Leia-me ──────────────────────────────────────────────────────────────
/** Leia-me do Motor_Wolf_PVC.xlsx: "X = WOLFIL e Y = WOLFIH (globais = 0)"; "SPVCAL = WOLSPVC = 6 mm". */
export const CONSTANTES_DO_LEIA_ME: Readonly<Record<string, number>> = { WOLFIL: 0, WOLFIH: 0, WOLSPVC: 6 }

// ── A tipologia ───────────────────────────────────────────────────────────────────────────
/**
 * Uma linha da aba Variáveis. `descricao` e `condicao` não são lidas pelo avaliador: são o que a
 * conversa usa para perguntar a escolha ao vendedor, e QUANDO perguntar (`escolhas-da-tipologia.ts`).
 */
export type VariavelDaTipologia = {
    variavel: string; descricao: string | null; padrao: string | null; condicao: string | null; opcoes: string | null
    /** R2 (17/11/2026): "n: (condição); n: (condição)". Ausente ou nula = toda opção vale sempre. `lerTipologia` sempre a preenche. */
    condicao_opcoes?: string | null
}
export type FormulaDaTipologia = { variavel: string; formula: string }
export type PerfilDaTipologia = {
    perfil: string; descricao: string; corte: string; qtd: string; medida: string; posicao: string; esp_vidro: string | null; condicao: string
    /** A coluna 'Obs.' da linha (a nota de montagem: "MARCO - ALTURA", "MONT. FIXO"). Só INFORMA: não entra em conta nenhuma. `lerTipologia` sempre a preenche. */
    obs?: string | null
}
export type ValidacaoDaTipologia = { condicao: string; mensagem: string }
/** Uma linha da aba Insumos: o código, a descrição, a fórmula da quantidade e a condição. */
export type InsumoDaTipologia = {
    insumo: string; descricao: string | null; qtd: string; condicao: string
    /** R3 (17/11/2026): as espessuras de vidro em que a linha entra ("5,6,8,24"). Ausente ou nula = qualquer. `lerTipologia` sempre a preenche. */
    esp_vidro?: string | null
    /** A coluna 'Obs.' (a nota de montagem, "FIXAR NYL-190"). Só INFORMA. `lerTipologia` sempre a preenche. */
    obs?: string | null
}
/** Uma linha da aba Vidros: as fórmulas da largura e da altura do pano, a quantidade, a fixação e a condição. */
export type VidroDaTipologia = {
    vidro: string; largura: string; altura: string; qtd: string; fixacao: string | null; condicao: string
    /** R4 (17/11/2026): as espessuras em que a linha entra, como no insumo. */
    esp_vidro?: string | null
}
export type Tipologia = {
    codigo: string
    detalhe: { larg_min_mm: number | null; larg_max_mm: number | null; alt_min_mm: number | null; alt_max_mm: number | null }
    variaveis: VariavelDaTipologia[]
    formulas: FormulaDaTipologia[]
    perfis: PerfilDaTipologia[]
    validacoes: ValidacaoDaTipologia[]
    /** As abas Insumos e Vidros (12/11/2026). Ausentes = a tipologia não tem: nenhum insumo, nenhum vidro. */
    insumos?: InsumoDaTipologia[]
    vidros?: VidroDaTipologia[]
}

// ── A saída ───────────────────────────────────────────────────────────────────────────────
/**
 * DE QUAL LINHA DO MOTOR a peça, o insumo ou o pano saiu (22/11/2026, o orientativo de montagem): `linha` é a posição da linha na aba daquela
 * tipologia (1, 2, …, a mesma das mensagens "Linha N da aba …"), e `obs` a coluna 'Obs.' dela. SÓ INFORMAM: nenhuma conta as lê, e o
 * resultado do cálculo é o mesmo com ou sem elas. O avaliador sempre as preenche; opcionais no tipo porque a peça montada fora dele
 * (testes, o custo) não as tem.
 */
export type OrigemNoMotor = { linha?: number; obs?: string | null }
/** A peça — `codigo`, `comprimento_mm` e `quantidade` são o que o agrupador de barras lê. */
export type PecaDoPerfil = { codigo: string; descricao: string; comprimento_mm: number; quantidade: number; corte: string; posicao: string } & OrigemNoMotor
/** O insumo avaliado: o código como o motor o escreve, a descrição dele e a quantidade por esquadria (pode ser fracionária: silicone, fita). */
export type InsumoAvaliado = { codigo: string; descricao: string | null; quantidade: number } & OrigemNoMotor
/** O pano de vidro avaliado: largura e altura em mm (ao micrômetro) e quantas vezes ele entra por esquadria. */
export type VidroAvaliado = { vidro: string; largura_mm: number; altura_mm: number; quantidade: number; fixacao: string | null; linha?: number }
/** A linha de insumo ou de vidro que não se avaliou: falta nomeada, que NÃO recusa a tipologia. */
export type FaltaDoAvaliador = { aba: 'Insumos' | 'Vidros'; linha: number; codigo: string; mensagem: string }
export type LinhaAvaliada = { linha: number; perfil: string; entrou: boolean; motivo: 'CONDICAO_FALSA' | 'ESPESSURA_NAO_ATENDIDA' | 'QUANTIDADE_ZERO' | 'VIDRO_SEM_BAGUETE' | null }
export type AvisoDoAvaliador =
    | { origem: 'VALIDACAO'; condicao: string; mensagem: string; valores: Record<string, number> }
    | { origem: 'LIMITE'; medida: 'L' | 'H'; limite: 'MIN' | 'MAX'; valor_mm: number; limite_mm: number; excesso_mm: number; excesso_pct: number }
export type MotivoDaRecusa =
    | 'NAO_PARSEIA' | 'FUNCAO_DESCONHECIDA' | 'ARGUMENTOS_DA_FUNCAO' | 'TIPO_ERRADO' | 'DIVISAO_POR_ZERO' | 'VARIAVEL_SEM_VALOR' | 'CICLO'
    | 'VARIAVEL_SEM_OPCOES' | 'OPCAO_INEXISTENTE' | 'MEDIDA_DA_OPCAO_AUSENTE' | 'OPCOES_NAO_PARSEIAM' | 'NOME_EM_DUAS_FONTES'
    | 'ESCOLHA_DESCONHECIDA' | 'ESCOLHA_FORA_DAS_OPCOES' | 'MEDIDA_INVALIDA' | 'VARIAVEL_DE_IDENTIFICACAO'
    | 'QUANTIDADE_NAO_INTEIRA' | 'QUANTIDADE_NEGATIVA' | 'COMPRIMENTO_NAO_POSITIVO'
    | 'ESPESSURA_DO_VIDRO_AUSENTE' | 'ESPESSURAS_NAO_PARSEIAM' | 'NENHUM_BAGUETE_PARA_A_ESPESSURA'
    | 'ABA_AUSENTE' | 'CABECALHO_AUSENTE' | 'TIPOLOGIA_AUSENTE' | 'VALOR_INVALIDO'
const milimetrosBR = (n: number) => String(n).replace('.', ',')
/** A falta curta: "o vidro de 4 mm não é aceito nesta tipologia; as espessuras disponíveis são 5, 6 e 8 mm" — sem os códigos dos baguetes. */
export function faltaDoVidroSemBaguete(esp: number, disponiveis: readonly number[]): string {
    const ns = [...new Set(disponiveis)].sort((a, b) => a - b).map(milimetrosBR)
    const lista = ns.length > 1 ? `${ns.slice(0, -1).join(', ')} e ${ns[ns.length - 1]}` : ns.join('')
    return `o vidro de ${milimetrosBR(esp)} mm não é aceito nesta tipologia; ${ns.length > 1 ? 'as espessuras disponíveis são' : 'a espessura disponível é'} ${lista} mm`
}
/** A mesma, como frase: "O vidro de 4 mm não é aceito nesta tipologia; …." */
export const fraseDoVidroSemBaguete = (esp: number, disponiveis: readonly number[]) => {
    const f = faltaDoVidroSemBaguete(esp, disponiveis)
    return `${f.charAt(0).toUpperCase()}${f.slice(1)}.`
}

export type RecusaDoAvaliador = {
    motivo: MotivoDaRecusa
    mensagem: string
    linha?: number
    perfil?: string
    campo?: 'Condição' | 'Qtd' | 'Medida' | 'Esp. vidro' | 'Validação' | 'L' | 'H' | 'Espessura do vidro' | 'Escolha'
    variavel?: string
    formula?: string
    cadeia?: string[]
    aba?: string
    coluna?: string
    espessura_vidro_mm?: number
    /** As espessuras que os baguetes aceitam — na recusa NENHUM_BAGUETE_PARA_A_ESPESSURA (os da tipologia) e na ESPESSURA_DO_VIDRO_AUSENTE (os da linha). */
    espessuras_disponiveis_mm?: number[]
    comprimento_mm?: number
    quantidade?: number
}
export type ResultadoDaAvaliacao =
    | { ok: true; pecas: PecaDoPerfil[]; linhas: LinhaAvaliada[]; avisos: AvisoDoAvaliador[]; insumos: InsumoAvaliado[]; vidros: VidroAvaliado[]; faltas: FaltaDoAvaliador[]; trocas: TrocaDaOpcao[] }
    | { ok: false; recusas: RecusaDoAvaliador[] }
/**
 * A OPÇÃO PADRÃO QUE NÃO VALE (dono do produto, 26/11/2026; pedido 0030 — o orçamento 28-PVC, item 8, DP-73 5.150 × 2.550: a política deu RL = 1,
 * e a condição da opção 1, `(H-Y+52)<=2437.8`, é falsa com 2.550 — o cálculo parou com "a escolha RL = 1 não vale neste item"). A opção que veio
 * por PADRÃO (a política, o padrão da tipologia ou do motor — não dita pelo vendedor) e não vale dá lugar à única que vale, ou à primeira que vale
 * na ordem das opções; a troca é devolvida, para o rastro. A dita pelo vendedor continua recusa: quem pergunta é a conversa.
 */
export type TrocaDaOpcao = { variavel: string; de: number; para: number; motivo: 'unica_valida_padrao_invalido' | 'primeira_valida_padrao_invalido' }

export type EntradaDoAvaliador = {
    tipologia: Tipologia
    L_mm: number
    H_mm: number
    escolhas?: Readonly<Record<string, number>>
    espessura_vidro_mm?: number | null
    /**
     * A FRONTEIRA (dono do produto, 20/11/2026: o motor "NUNCA escolhe tipologia nem decide variação"): com `true`, o padrão do motor só vale em
     * variável SEM opções (uma medida); a variável COM opções sem escolha é recusa `VARIAVEL_DE_IDENTIFICACAO` — quem decide é o agente, antes
     * (`fronteira-das-escolhas.ts`). Sem a marca, o de antes (os testes do avaliador e o caminho que ainda não passa pela fronteira).
     */
    semDecidirVariacao?: boolean
    /**
     * O VIDRO SEM BAGUETE (dono do produto, 27/11/2026, pedido 0041): o vidro mini boreal de 4 mm não leva baguete nas FOLHAS DE VIDRO. Com `true`,
     * as linhas de perfil que dependem da espessura do vidro (a coluna Esp. vidro: os baguetes do vidro) não entram; o baguete da folha de TELA
     * (sem espessura) e o do lambri continuam. A espessura do vidro deixa de ser exigida por essas linhas.
     */
    semBagueteDoVidro?: boolean
    /** O arremate sai na MEDIDA DO VÃO (pedido 0042): `&ARI`, `&MAE` e `&MAI` valem 0. O cálculo da conversa liga; o avaliador puro, sem a marca, soma o colchete como sempre. */
    arremateNaMedidaDoVao?: boolean
    /** As variáveis cuja escolha veio por PADRÃO, não dita pelo vendedor (pedido 0030): a opção delas que não vale dá lugar a uma que vale. */
    escolhasPorPadrao?: readonly string[]
}

// ── O racional exato ──────────────────────────────────────────────────────────────────────
type Q = { n: bigint; d: bigint }
const Z = BigInt(0)
const UM = BigInt(1)
const MIL = BigInt(1000)
const DOIS = BigInt(2)
const DEZ = BigInt(10)

function mdc(a: bigint, b: bigint): bigint {
    let x = a < Z ? -a : a
    let y = b < Z ? -b : b
    while (y !== Z) { const t = x % y; x = y; y = t }
    return x
}
function racional(n: bigint, d: bigint = UM): Q {
    if (d < Z) { n = -n; d = -d }
    const g = mdc(n, d)
    return g === Z || g === UM ? { n, d } : { n: n / g, d: d / g }
}
const soma = (a: Q, b: Q) => racional(a.n * b.d + b.n * a.d, a.d * b.d)
const subtracao = (a: Q, b: Q) => racional(a.n * b.d - b.n * a.d, a.d * b.d)
const produto = (a: Q, b: Q) => racional(a.n * b.n, a.d * b.d)
function quociente(a: Q, b: Q): Q {
    if (b.n === Z) throw new ErroDeAvaliacao('DIVISAO_POR_ZERO', 'Divisão por zero.')
    return racional(a.n * b.d, a.d * b.n)
}
const compara = (a: Q, b: Q) => { const x = a.n * b.d - b.n * a.d; return x < Z ? -1 : x > Z ? 1 : 0 }
/** O teto: para n ≥ 0, ⌈n/d⌉ = (n + d − 1) / d; para n < 0, a divisão do BigInt (que trunca para o zero) já é o teto. */
const teto = (a: Q): Q => racional(a.n >= Z ? (a.n + a.d - UM) / a.d : a.n / a.d)
/** O ROUND da planilha: o inteiro mais próximo, a meia unidade para LONGE do zero. Para n ≥ 0, ⌊(2n + d) / 2d⌋ (a
 *  divisão do BigInt trunca, e com os dois lados positivos truncar é o piso); para n < 0, o simétrico do de −n. */
const arredonda = (a: Q): Q => a.n >= Z ? racional((DOIS * a.n + a.d) / (DOIS * a.d)) : racional(-((DOIS * -a.n + a.d) / (DOIS * a.d)))
/** O TRUNC da planilha: a parte inteira, para o ZERO (3,7 → 3; −3,7 → −3). A divisão do BigInt já trunca para o zero. */
const trunca = (a: Q): Q => racional(a.n / a.d)
const ehInteiro = (a: Q) => a.d === UM
/** As variáveis cujo `&X` vale 0 nas fórmulas (o colchete delas nunca encolhe peça nem vidro): ver o comentário em `amp`. */
export const COLCHETES_QUE_NAO_DESCONTAM: ReadonlySet<string> = new Set(['MD'])

/** Os `&X` do arremate: valem 0 quando a entrada traz `arremateNaMedidaDoVao`. */
export const ARREMATE_NA_MEDIDA_DO_VAO: ReadonlySet<string> = new Set(['ARI', 'MAE', 'MAI'])

/** Número decimal escrito com ponto ("88.4") ou, nos colchetes das opções, com vírgula ("33,00"). */
function deDecimal(texto: string, separador: '.' | ','): Q | null {
    const m = (separador === '.' ? /^(\d+)(?:\.(\d+))?$/ : /^(\d+)(?:,(\d+))?$/).exec(texto)
    if (!m) return null
    const casas = m[2] ?? ''
    let escala = UM
    for (let k = 0; k < casas.length; k++) escala *= DEZ   // sem `**`: o alvo ES2015 não exponencia bigint
    return racional(BigInt(m[1] + casas), escala)
}
/** Um número da entrada, pelo texto decimal dele — sem notação exponencial. */
function deNumero(x: number): Q | null {
    if (!Number.isFinite(x)) return null
    const t = String(x)
    const neg = t.startsWith('-')
    const q = deDecimal(neg ? t.slice(1) : t, '.')
    return q === null ? null : neg ? racional(-q.n, q.d) : q
}
const paraNumero = (a: Q) => Number(a.n) / Number(a.d)
/** Em mm, arredondado ao micrômetro, meio para cima (para o lado do +∞). */
function aoMicrometro(a: Q): number {
    const m = a.n * MIL
    let r = m / a.d
    const resto = m - r * a.d
    if (resto !== Z && (resto < Z ? -resto : resto) * DOIS >= a.d) r = resto > Z ? r + UM : r
    return Number(r) / 1000
}
/**
 * Em mm INTEIROS, com o decimal CORTADO (dono do produto, 17/11/2026: "Respeita o formato do WVetro, cortando o decimal do vidro"). O pano
 * de 1532,8 mm sai 1532, como no WVetro (orçamento 1163). Só para o pano de vidro positivo: a divisão de bigint trunca para o zero.
 */
const aoMilimetroCortado = (a: Q): number => Number(a.n / a.d)

// ── O erro de avaliação ───────────────────────────────────────────────────────────────────
class ErroDeAvaliacao extends Error {
    motivo: MotivoDaRecusa
    variavel?: string
    formula?: string
    cadeia?: string[]
    constructor(motivo: MotivoDaRecusa, mensagem: string, extra: { variavel?: string; formula?: string; cadeia?: string[] } = {}) {
        super(mensagem)
        this.motivo = motivo
        Object.assign(this, extra)
    }
}

// ── O tokenizador ─────────────────────────────────────────────────────────────────────────
type Token = { t: 'num' | 'nome' | 'op' | 'amp' | 'fim'; v: string; pos: number }
/**
 * O `<>` É "DIFERENTE" (16/11/2026), e vem ANTES de `<=` e `<` para o lexer o ler inteiro.
 *
 * Por que entrou: as condições dos DESENHOS das tipologias o usam — 107 das 771 condições por variável, medido em
 * produção em 16/11/2026 —, e sem ele toda essa fatia recusava com NAO_PARSEIA, ou seja, a esquadria saía sem figura
 * sem ninguém saber por quê. Medido no mesmo dia: `<>` NÃO aparece em NENHUMA das 231.700 condições e fórmulas do
 * motor (regras, insumos, vidros e variáveis), então nada que hoje calcula muda — o operador só deixa de recusar.
 */
const OPERADORES = ['<>', '<=', '>=', '+', '-', '*', '/', '(', ')', ',', '=', '<', '>']

function tokens(texto: string): Token[] {
    const saida: Token[] = []
    let i = 0
    while (i < texto.length) {
        const c = texto[i]
        if (c === ' ' || c === '\t') { i++; continue }
        const num = /^\d+(?:\.\d+)?/.exec(texto.slice(i))
        if (num) { saida.push({ t: 'num', v: num[0], pos: i }); i += num[0].length; continue }
        // letras acentuadas valem no nome (motor VEZA, 01/12/2026: a variável "ESPAÇOENTRERIPADO"); o nome que não está em aba nenhuma segue VARIAVEL_SEM_VALOR
        const nome = /^[A-Za-z_\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF][A-Za-z0-9_\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF]*/.exec(texto.slice(i))
        if (nome) {
            saida.push({ t: nome[0] === 'and' || nome[0] === 'or' ? 'op' : 'nome', v: nome[0], pos: i })
            i += nome[0].length
            continue
        }
        if (c === '&') { saida.push({ t: 'amp', v: '&', pos: i }); i++; continue }
        const op = OPERADORES.find((o) => texto.startsWith(o, i))
        if (op) { saida.push({ t: 'op', v: op, pos: i }); i += op.length; continue }
        throw new ErroDeAvaliacao('NAO_PARSEIA', `A fórmula "${texto}" tem um caractere que não se lê na posição ${i + 1}: "${c}".`)
    }
    saida.push({ t: 'fim', v: '', pos: texto.length })
    return saida
}

// ── O parser ──────────────────────────────────────────────────────────────────────────────
type No =
    | { k: 'num'; v: Q }
    | { k: 'nome'; nome: string }
    | { k: 'amp'; nome: string }
    | { k: 'bin'; op: string; a: No; b: No }
    | { k: 'fn'; nome: NomeDeFuncao; args: No[] }

/** As funções do arquivo e o número de argumentos de cada uma (Leia-me; ROUND medido nos dados, 14/11/2026). */
type NomeDeFuncao = 'IIF' | 'ARREDMAIOR' | 'ROUND' | 'TRUNC'
const FUNCOES: Readonly<Record<NomeDeFuncao, number>> = { IIF: 3, ARREDMAIOR: 1, ROUND: 1, TRUNC: 1 }
const ehFuncao = (nome: string): nome is NomeDeFuncao => Object.prototype.hasOwnProperty.call(FUNCOES, nome)
/** "IIF, ARREDMAIOR e ROUND" — a lista da frase da função desconhecida, tirada da tabela acima. */
const LISTA_DAS_FUNCOES = (() => { const n = Object.keys(FUNCOES); return `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}` })()

function ler(texto: string): No {
    const ts = tokens(texto)
    let i = 0
    const olha = () => ts[i]
    const naoLe = (o: string): never => {
        const t = olha()
        throw new ErroDeAvaliacao('NAO_PARSEIA', `A fórmula "${texto}" não se lê na posição ${t.pos + 1}: esperava ${o}, veio ${t.t === 'fim' ? 'o fim' : `"${t.v}"`}.`)
    }
    const ehOp = (v: string) => olha().t === 'op' && olha().v === v

    function ou(): No {
        let a = e()
        while (ehOp('or')) { i++; a = { k: 'bin', op: 'or', a, b: e() } }
        return a
    }
    function e(): No {
        let a = cmp()
        while (ehOp('and')) { i++; a = { k: 'bin', op: 'and', a, b: cmp() } }
        return a
    }
    function cmp(): No {
        const a = somaOuSub()
        const t = olha()
        if (t.t === 'op' && ['=', '<>', '<', '>', '<=', '>='].includes(t.v)) { i++; return { k: 'bin', op: t.v, a, b: somaOuSub() } }
        return a
    }
    function somaOuSub(): No {
        let a = prodOuQuoc()
        while (ehOp('+') || ehOp('-')) { const op = olha().v; i++; a = { k: 'bin', op, a, b: prodOuQuoc() } }
        return a
    }
    function prodOuQuoc(): No {
        let a = prim()
        while (ehOp('*') || ehOp('/')) { const op = olha().v; i++; a = { k: 'bin', op, a, b: prim() } }
        return a
    }
    function prim(): No {
        const t = olha()
        // O MENOS UNÁRIO (0101, 02/12/2026): "(-0.5*L+3.5*H+6080)" e "/-16395.25" — o sinal liga ao primário que vem depois, antes de * e /: 0 - x
        if (ehOp('-')) { i++; return { k: 'bin', op: '-', a: { k: 'num', v: deDecimal('0', '.') as Q }, b: prim() } }
        if (ehOp('+')) { i++; return prim() }
        if (t.t === 'num') { i++; return { k: 'num', v: deDecimal(t.v, '.') as Q } }
        if (t.t === 'amp') {
            i++
            const n = olha()
            if (n.t !== 'nome') naoLe('um nome depois de "&"')
            i++
            return { k: 'amp', nome: n.v }
        }
        if (t.t === 'nome') {
            i++
            if (!ehOp('(')) return { k: 'nome', nome: t.v }
            i++
            const args: No[] = [ou()]
            while (ehOp(',')) { i++; args.push(ou()) }
            if (!ehOp(')')) naoLe('")"')
            i++
            if (!ehFuncao(t.v)) {
                throw new ErroDeAvaliacao('FUNCAO_DESCONHECIDA', `A fórmula "${texto}" usa a função "${t.v}", que não existe aqui: as funções são ${LISTA_DAS_FUNCOES}.`)
            }
            const aridade = FUNCOES[t.v]
            if (args.length !== aridade) {
                throw new ErroDeAvaliacao('ARGUMENTOS_DA_FUNCAO', `A fórmula "${texto}" chama ${t.v} com ${args.length} argumento(s); ${t.v} recebe ${aridade}.`)
            }
            return { k: 'fn', nome: t.v, args }
        }
        if (ehOp('(')) {
            i++
            const dentro = ou()
            if (!ehOp(')')) naoLe('")"')
            i++
            return dentro
        }
        return naoLe('um número, um nome ou "("')
    }

    const arvore = ou()
    if (olha().t !== 'fim') naoLe('o fim da fórmula')
    return arvore
}

/** Os nomes que aparecem numa árvore, na ordem em que aparecem, sem repetir. */
function nomesDa(no: No, saida: string[] = []): string[] {
    if (no.k === 'nome' && !saida.includes(no.nome)) saida.push(no.nome)
    if (no.k === 'bin') { nomesDa(no.a, saida); nomesDa(no.b, saida) }
    if (no.k === 'fn') no.args.forEach((x) => nomesDa(x, saida))
    return saida
}

// ── A avaliação ───────────────────────────────────────────────────────────────────────────
type Valor = { tipo: 'n'; q: Q } | { tipo: 'b'; b: boolean }
type Ambiente = { nome: (nome: string, pilha: string[]) => Q; amp: (nome: string) => Q }

function numeroDe(v: Valor, onde: string): Q {
    if (v.tipo !== 'n') throw new ErroDeAvaliacao('TIPO_ERRADO', `${onde}: esperava um número, veio uma condição.`)
    return v.q
}
function condicaoDe(v: Valor, onde: string): boolean {
    if (v.tipo !== 'b') throw new ErroDeAvaliacao('TIPO_ERRADO', `${onde}: esperava uma condição, veio um número.`)
    return v.b
}

function valorDo(no: No, amb: Ambiente, pilha: string[]): Valor {
    switch (no.k) {
        case 'num': return { tipo: 'n', q: no.v }
        case 'nome': return { tipo: 'n', q: amb.nome(no.nome, pilha) }
        case 'amp': return { tipo: 'n', q: amb.amp(no.nome) }
        case 'fn': {
            if (no.nome === 'IIF') {
                // só o ramo escolhido é avaliado
                return condicaoDe(valorDo(no.args[0], amb, pilha), 'O primeiro argumento do IIF')
                    ? valorDo(no.args[1], amb, pilha) : valorDo(no.args[2], amb, pilha)
            }
            if (no.nome === 'ROUND') return { tipo: 'n', q: arredonda(numeroDe(valorDo(no.args[0], amb, pilha), 'O argumento do ROUND')) }
            if (no.nome === 'TRUNC') return { tipo: 'n', q: trunca(numeroDe(valorDo(no.args[0], amb, pilha), 'O argumento do TRUNC')) }
            return { tipo: 'n', q: teto(numeroDe(valorDo(no.args[0], amb, pilha), 'O argumento do ARREDMAIOR')) }
        }
        case 'bin': {
            if (no.op === 'and') {
                return { tipo: 'b', b: condicaoDe(valorDo(no.a, amb, pilha), 'O lado esquerdo do and') && condicaoDe(valorDo(no.b, amb, pilha), 'O lado direito do and') }
            }
            if (no.op === 'or') {
                return { tipo: 'b', b: condicaoDe(valorDo(no.a, amb, pilha), 'O lado esquerdo do or') || condicaoDe(valorDo(no.b, amb, pilha), 'O lado direito do or') }
            }
            const a = numeroDe(valorDo(no.a, amb, pilha), `O lado esquerdo de "${no.op}"`)
            const b = numeroDe(valorDo(no.b, amb, pilha), `O lado direito de "${no.op}"`)
            switch (no.op) {
                case '+': return { tipo: 'n', q: soma(a, b) }
                case '-': return { tipo: 'n', q: subtracao(a, b) }
                case '*': return { tipo: 'n', q: produto(a, b) }
                case '/': return { tipo: 'n', q: quociente(a, b) }
                case '=': return { tipo: 'b', b: compara(a, b) === 0 }
                case '<>': return { tipo: 'b', b: compara(a, b) !== 0 }
                case '<': return { tipo: 'b', b: compara(a, b) < 0 }
                case '>': return { tipo: 'b', b: compara(a, b) > 0 }
                case '<=': return { tipo: 'b', b: compara(a, b) <= 0 }
                default: return { tipo: 'b', b: compara(a, b) >= 0 }
            }
        }
    }
}

/** Lê e avalia um texto; o erro que nasce aqui leva este texto como a fórmula onde nasceu. */
function avaliar(texto: string, amb: Ambiente, pilha: string[]): Valor {
    try {
        return valorDo(ler(texto), amb, pilha)
    } catch (e) {
        if (e instanceof ErroDeAvaliacao && e.formula === undefined) e.formula = texto
        throw e
    }
}

// ── As opções de uma variável ─────────────────────────────────────────────────────────────
type Opcao = { valor: number; rotulo: string; medida: Q | null }
/**
 * As opções de uma variável, para quem PERGUNTA a escolha: o número e o rótulo, sem o valor entre
 * colchetes. O MESMO leitor do avaliador — um segundo leitor das mesmas opções poderia discordar dele.
 */
export function opcoesDaVariavel(texto: string | null): Array<{ valor: number; rotulo: string }> | null {
    if (texto === null) return null
    const lidas = opcoesDe(texto)
    return lidas === null ? null : lidas.map((o) => ({ valor: o.valor, rotulo: o.rotulo }))
}
/** O nome da opção anuncia um acréscimo: "VÃO+50MM", "VÃO + 100 MM". */
const ANUNCIA_ACRESCIMO = /\+\s*\d/

/** "1 = BZ0006 - ARREMATE 65MM [33,00]; 4 = SEM ARREMATE INTERNO" → as opções, ou null se um pedaço não casar. */
function opcoesDe(texto: string): Opcao[] | null {
    const saida: Opcao[] = []
    for (const pedaco of texto.split(';')) {
        const m = /^\s*(\d+)\s*=\s*(.+?)(?:\s*\[(\d+(?:,\d+)?)\])?\s*$/.exec(pedaco)
        if (!m) return null
        saida.push({ valor: Number(m[1]), rotulo: m[2], medida: m[3] === undefined ? null : deDecimal(m[3], ',') })
    }
    return saida
}

/** R2: "1: (TI=1); 2: (TI=1); 3: (TI=2)" → valor → condição, ou null se um pedaço não casar. O ";" só separa antes de "<número>:". */
export function condicoesDasOpcoesDe(texto: string): Map<number, string> | null {
    const saida = new Map<number, string>()
    for (const pedaco of texto.split(/;\s*(?=\d+\s*:)/)) {
        const m = /^\s*(\d+)\s*:\s*(.+?)\s*;?\s*$/.exec(pedaco)
        if (!m || saida.has(Number(m[1]))) return null
        saida.set(Number(m[1]), m[2])
    }
    return saida
}

/** R3/R4: as espessuras de uma linha ("5,6,8,24"), ou null se não se leem; a lista vazia não existe (é coluna vazia). */
function espessurasDe(texto: string): number[] | null {
    const lista = texto.split(',').map((x) => x.trim())
    return lista.every((x) => /^\d+$/.test(x)) ? lista.map(Number) : null
}

// ── O ambiente da tipologia ───────────────────────────────────────────────────────────────
type Contexto = {
    entrada: EntradaDoAvaliador
    L: Q
    H: Q
    formulas: Map<string, string>
    variaveis: Map<string, VariavelDaTipologia>
    opcoes: Map<string, Opcao[]>
    /** R2: a condição de cada opção, por variável (a opção que não está no mapa vale sempre). */
    condicoesDasOpcoes: Map<string, Map<number, string>>
    memoria: Map<string, Q>
    /** R1: o valor de cada variável já resolvida (0 quando inativa), pela mesma memória das fórmulas, numa chave à parte. */
    memoriaDasVariaveis: Map<string, Q>
    /** As opções padrão trocadas por uma que vale (pedido 0030), na ordem em que o cálculo as achou. */
    trocas: TrocaDaOpcao[]
}

function ambienteDa(ctx: Contexto): Ambiente {
    /** R1: a Condição da variável. Falsa = inativa. O nome que não existe em aba nenhuma deixa a variável ativa (o ARR do fixture). */
    const ativa = (v: VariavelDaTipologia, pilha: string[]): boolean => {
        const c = (v.condicao ?? '').trim()
        if (c === '' || c === 'sempre') return true
        try {
            return condicaoDe(avaliar(c, amb, pilha), `A condição da variável ${v.variavel}`)
        } catch (e) {
            if (e instanceof ErroDeAvaliacao && e.motivo === 'VARIAVEL_SEM_VALOR' && e.variavel !== undefined && !ctx.variaveis.has(e.variavel)
                && !ctx.formulas.has(e.variavel) && CONSTANTES_DO_LEIA_ME[e.variavel] === undefined) return true
            throw e
        }
    }
    /** R2: as opções da variável que valem agora (as sem condição sempre valem). */
    const opcoesQueValem = (v: VariavelDaTipologia, pilha: string[]): number[] | null => {
        const lidas = ctx.opcoes.get(v.variavel)
        if (!lidas) return null
        const conds = ctx.condicoesDasOpcoes.get(v.variavel)
        if (!conds || conds.size === 0) return lidas.map((o) => o.valor)
        return lidas.filter((o) => {
            const c = conds.get(o.valor)
            return c === undefined ? true : condicaoDe(avaliar(c, amb, pilha), `A condição da opção ${o.valor} de ${v.variavel}`)
        }).map((o) => o.valor)
    }
    const valorDaVariavelAtiva = (variavel: VariavelDaTipologia, pilha: string[]): Q => {
        const nome = variavel.variavel
        if (!ativa(variavel, pilha)) return racional(Z)
        const escolha = ctx.entrada.escolhas?.[nome]
        const validas = ctx.condicoesDasOpcoes.has(nome) ? opcoesQueValem(variavel, pilha) : null
        if (escolha !== undefined) {
            if (validas && !validas.includes(escolha)) {
                // a opção que veio por PADRÃO e não vale: a única que vale, ou a primeira na ordem das opções — nunca falta (pedido 0030)
                if (validas.length > 0 && (ctx.entrada.escolhasPorPadrao ?? []).includes(nome)) {
                    const para = validas[0]
                    // uma vez por variável: o valor dela fica na memória das variáveis, e esta função não volta a ser chamada para ela
                    ctx.trocas.push({ variavel: nome, de: escolha, para, motivo: validas.length === 1 ? 'unica_valida_padrao_invalido' : 'primeira_valida_padrao_invalido' })
                    return deNumero(para) as Q
                }
                throw new ErroDeAvaliacao('ESCOLHA_FORA_DAS_OPCOES',
                    `A escolha ${nome} = ${escolha} não vale neste item: ${validas.length ? `as opções que valem são ${validas.join(', ')}` : 'nenhuma opção vale'}.`, { variavel: nome })
            }
            return deNumero(escolha) as Q
        }
        if (ctx.entrada.semDecidirVariacao && ctx.opcoes.has(nome)) {
            throw new ErroDeAvaliacao('VARIAVEL_DE_IDENTIFICACAO',
                `A variável ${nome} (${variavel.descricao ?? nome}) tem opções e chegou ao motor sem valor: escolher a opção é do agente (o vendedor, a política da empresa ou a principal), não do padrão do motor.`, { variavel: nome })
        }
        const padrao = variavel.padrao?.trim() ?? ''
        if (padrao === '') {
            throw new ErroDeAvaliacao('VARIAVEL_SEM_VALOR', `A variável ${nome} não foi escolhida e não tem padrão.`, { variavel: nome })
        }
        const numero = deDecimal(padrao, '.')
        const valor = numero ?? numeroDe(avaliar(padrao, amb, pilha), `O padrão de ${nome}`)
        if (validas && !validas.some((x) => compara(deNumero(x) as Q, valor) === 0)) {
            throw new ErroDeAvaliacao('VARIAVEL_SEM_VALOR',
                `A variável ${nome} não foi escolhida, e o padrão ${paraNumero(valor)} não vale neste item: ${validas.length ? `escolha entre ${validas.join(', ')}` : 'nenhuma opção vale'}.`, { variavel: nome })
        }
        return valor
    }
    const amb: Ambiente = {
        nome(nome, pilha) {
            if (nome === 'L') return ctx.L
            if (nome === 'H') return ctx.H
            if (pilha.includes(nome)) {
                const cadeia = [...pilha.slice(pilha.indexOf(nome)), nome]
                throw new ErroDeAvaliacao('CICLO', `As fórmulas formam um ciclo: ${cadeia.join(' → ')}.`, { variavel: nome, cadeia })
            }
            const formula = ctx.formulas.get(nome)
            if (formula !== undefined) {
                const guardado = ctx.memoria.get(nome)
                if (guardado) return guardado
                const v = numeroDe(avaliar(formula, amb, [...pilha, nome]), `A fórmula de ${nome}`)
                ctx.memoria.set(nome, v)
                return v
            }
            const variavel = ctx.variaveis.get(nome)
            if (variavel) {
                const guardado = ctx.memoriaDasVariaveis.get(nome)
                if (guardado) return guardado
                const v = valorDaVariavelAtiva(variavel, [...pilha, nome])
                ctx.memoriaDasVariaveis.set(nome, v)
                return v
            }
            const constante = CONSTANTES_DO_LEIA_ME[nome]
            if (constante !== undefined) return deNumero(constante) as Q
            throw new ErroDeAvaliacao('VARIAVEL_SEM_VALOR', `"${nome}" não é medida, fórmula, variável nem constante desta tipologia: não tem valor.`, { variavel: nome })
        },
        amp(nome) {
            const opcoes = ctx.opcoes.get(nome)
            if (!opcoes) {
                throw new ErroDeAvaliacao('VARIAVEL_SEM_OPCOES', `&${nome}: ${nome} não é uma variável com opções nesta tipologia.`, { variavel: nome })
            }
            const variavel = ctx.variaveis.get(nome)
            // R1: a variável inativa vale 0, e o &VAR dela também
            if (variavel && !ativa(variavel, [nome])) return racional(Z)
            // O COLCHETE QUE NÃO DESCONTA (dono do produto, 27/11/2026, pedido 0041): o vidro sai na MEDIDA DO WVETRO, porque o relatório de vidros
            // vai para a vidraçaria — a folga do FV (calço e folga) vale para o CALÇO, não para encolher o vidro; e a esteira da persiana dividida
            // não desconta o mancal (&MD, 18 mm). A opção continua escolhida (decide o calço e o divisor); só o número do colchete não entra.
            if (COLCHETES_QUE_NAO_DESCONTAM.has(nome)) return racional(Z)
            // O ARREMATE É A MEDIDA DO VÃO (dono do produto, 27/11/2026, pedido 0042 — substitui a decisão de 17/11/2026, "o certo é o do motor"): com a marca
            // `arremateNaMedidaDoVao`, `&ARI`, `&MAE` e `&MAI` (o acréscimo da opção do arremate: [48], [50], [100]) não entram; o BZ1770 e o BZ0010 saem com a medida do vão.
            if (ctx.entrada.arremateNaMedidaDoVao === true && ARREMATE_NA_MEDIDA_DO_VAO.has(nome)) return racional(Z)
            const escolhido = paraNumero(amb.nome(nome, []))
            const opcao = opcoes.find((o) => o.valor === escolhido)
            if (!opcao) {
                throw new ErroDeAvaliacao('OPCAO_INEXISTENTE', `&${nome}: a variável ${nome} vale ${escolhido}, e não há opção ${escolhido}.`, { variavel: nome })
            }
            if (opcao.medida === null) {
                // o nome que anuncia acréscimo sem trazer o colchete: falta o número, e ele não é suposto
                if (ANUNCIA_ACRESCIMO.test(opcao.rotulo)) {
                    throw new ErroDeAvaliacao('MEDIDA_DA_OPCAO_AUSENTE',
                        `&${nome}: a opção ${opcao.valor} da variável ${nome} ("${opcao.rotulo}") anuncia um acréscimo e não tem a medida entre colchetes. &${nome} não tem valor, e nenhum é suposto.`,
                        { variavel: nome })
                }
                // sem colchete e sem acréscimo no nome ("MEDIDA DO VÃO"): soma zero — decisão de 25/10/2026
                return racional(Z)
            }
            return opcao.medida
        },
    }
    return amb
}

function recusaDe(e: unknown, onde: Partial<RecusaDoAvaliador>): RecusaDoAvaliador {
    if (!(e instanceof ErroDeAvaliacao)) throw e
    const r: RecusaDoAvaliador = { motivo: e.motivo, mensagem: e.message, ...onde }
    if (e.variavel !== undefined) r.variavel = e.variavel
    if (e.formula !== undefined) r.formula = e.formula
    if (e.cadeia !== undefined) r.cadeia = e.cadeia
    if (onde.perfil !== undefined) r.mensagem = `Linha ${onde.linha} da aba Perfis (${onde.perfil}), ${onde.campo}: ${e.message}`
    return r
}

/** Monta o contexto, ou devolve as recusas da entrada — antes de avaliar qualquer linha. */
function montar(entrada: EntradaDoAvaliador): { ctx: Contexto } | { recusas: RecusaDoAvaliador[] } {
    const recusas: RecusaDoAvaliador[] = []
    const t = entrada.tipologia
    const L = entrada.L_mm > 0 ? deNumero(entrada.L_mm) : null
    const H = entrada.H_mm > 0 ? deNumero(entrada.H_mm) : null
    if (!L) recusas.push({ motivo: 'MEDIDA_INVALIDA', campo: 'L', mensagem: `L = ${entrada.L_mm} mm não é uma medida: tem de ser um número positivo.` })
    if (!H) recusas.push({ motivo: 'MEDIDA_INVALIDA', campo: 'H', mensagem: `H = ${entrada.H_mm} mm não é uma medida: tem de ser um número positivo.` })
    const esp = entrada.espessura_vidro_mm
    if (esp !== undefined && esp !== null && !(Number.isFinite(esp) && esp > 0)) {
        recusas.push({ motivo: 'MEDIDA_INVALIDA', campo: 'Espessura do vidro', mensagem: `A espessura do vidro ${esp} mm não é uma medida: tem de ser um número positivo.` })
    }

    const formulas = new Map(t.formulas.map((f) => [f.variavel, f.formula]))
    const variaveis = new Map(t.variaveis.map((v) => [v.variavel, v]))
    for (const nome of formulas.keys()) {
        if (variaveis.has(nome)) {
            recusas.push({ motivo: 'NOME_EM_DUAS_FONTES', variavel: nome, mensagem: `${nome} está na aba Fórmulas e na aba Variáveis: não se escolhe uma das duas.` })
        }
    }
    const opcoes = new Map<string, Opcao[]>()
    for (const v of t.variaveis) {
        if (v.opcoes === null || v.opcoes.trim() === '') continue
        const lidas = opcoesDe(v.opcoes)
        if (!lidas) recusas.push({ motivo: 'OPCOES_NAO_PARSEIAM', variavel: v.variavel, mensagem: `As opções de ${v.variavel} não se leem como "<valor> = <rótulo> [<medida>]": "${v.opcoes}".` })
        else opcoes.set(v.variavel, lidas)
    }
    const condicoesDasOpcoes = new Map<string, Map<number, string>>()
    for (const v of t.variaveis) {
        const texto = (v.condicao_opcoes ?? '').trim()
        if (texto === '') continue
        const lidas = condicoesDasOpcoesDe(texto)
        if (!lidas) recusas.push({ motivo: 'OPCOES_NAO_PARSEIAM', variavel: v.variavel, mensagem: `A condição das opções de ${v.variavel} não se lê como "<valor>: <condição>; …": "${texto}".` })
        else condicoesDasOpcoes.set(v.variavel, lidas)
    }
    for (const [nome, valor] of Object.entries(entrada.escolhas ?? {})) {
        if (!variaveis.has(nome)) {
            recusas.push({ motivo: 'ESCOLHA_DESCONHECIDA', campo: 'Escolha', variavel: nome, mensagem: `A escolha ${nome} = ${valor} não é de uma variável desta tipologia.` })
            continue
        }
        const lidas = opcoes.get(nome)
        if (deNumero(valor) === null || (lidas && !lidas.some((o) => o.valor === valor))) {
            recusas.push({
                motivo: 'ESCOLHA_FORA_DAS_OPCOES', campo: 'Escolha', variavel: nome,
                mensagem: `A escolha ${nome} = ${valor} não é ${lidas ? `uma das opções de ${nome} (${lidas.map((o) => o.valor).join(', ')})` : 'um número'}.`,
            })
        }
    }
    if (recusas.length) return { recusas }
    return { ctx: { entrada, L: L as Q, H: H as Q, formulas, variaveis, opcoes, condicoesDasOpcoes, memoria: new Map(), memoriaDasVariaveis: new Map(), trocas: [] } }
}

// ── A API ─────────────────────────────────────────────────────────────────────────────────
/** Avalia um texto solto, com valores para os nomes (e as constantes do Leia-me). */
export function avaliarTexto(texto: string, valores: Readonly<Record<string, number>> = {}):
    { ok: true; valor: number | boolean } | { ok: false; recusa: RecusaDoAvaliador } {
    const amb: Ambiente = {
        nome(nome) {
            const v = valores[nome] ?? CONSTANTES_DO_LEIA_ME[nome]
            if (v === undefined) throw new ErroDeAvaliacao('VARIAVEL_SEM_VALOR', `"${nome}" não tem valor.`, { variavel: nome })
            return deNumero(v) as Q
        },
        amp(nome) { throw new ErroDeAvaliacao('VARIAVEL_SEM_OPCOES', `&${nome}: não há variáveis com opções num texto solto.`, { variavel: nome }) },
    }
    try {
        const v = avaliar(texto, amb, [])
        return { ok: true, valor: v.tipo === 'b' ? v.b : paraNumero(v.q) }
    } catch (e) {
        return { ok: false, recusa: recusaDe(e, {}) }
    }
}

/** O valor de um nome (fórmula, variável ou constante) para uma entrada — exato, sem arredondar. */
export function valorDaVariavel(entrada: EntradaDoAvaliador, nome: string): number {
    const m = montar(entrada)
    if ('recusas' in m) throw new Error(m.recusas.map((r) => r.mensagem).join(' | '))
    try {
        return paraNumero(ambienteDa(m.ctx).nome(nome, []))
    } catch (e) {
        throw new Error(recusaDe(e, {}).mensagem)
    }
}

/** A lista de peças de uma tipologia, ou as recusas — todas, na ordem das linhas. */
export function avaliarTipologia(entrada: EntradaDoAvaliador): ResultadoDaAvaliacao {
    const m = montar(entrada)
    if ('recusas' in m) return { ok: false, recusas: m.recusas }
    const ctx = m.ctx
    const amb = ambienteDa(ctx)
    const recusas: RecusaDoAvaliador[] = []
    const pecas: PecaDoPerfil[] = []
    const linhas: LinhaAvaliada[] = []
    const esp = entrada.espessura_vidro_mm ?? null
    let baguetesComCondicao = 0
    let baguetesAtendidos = 0
    const espessurasDosBaguetes = new Set<number>()

    entrada.tipologia.perfis.forEach((p, i) => {
        const linha = i + 1
        const onde = (campo: RecusaDoAvaliador['campo']) => ({ linha, perfil: p.perfil, campo })
        try {
            const condicao = p.condicao.trim() === 'sempre' ? true : condicaoDe(avaliar(p.condicao, amb, []), 'A condição')
            if (!condicao) { linhas.push({ linha, perfil: p.perfil, entrou: false, motivo: 'CONDICAO_FALSA' }); return }
        } catch (e) { recusas.push(recusaDe(e, onde('Condição'))); return }

        if (p.esp_vidro !== null && p.esp_vidro.trim() !== '') {
            if (entrada.semBagueteDoVidro === true) { linhas.push({ linha, perfil: p.perfil, entrou: false, motivo: 'VIDRO_SEM_BAGUETE' }); return }
            const lista = p.esp_vidro.split(',').map((x) => x.trim())
            if (!lista.every((x) => /^\d+$/.test(x))) {
                recusas.push({ motivo: 'ESPESSURAS_NAO_PARSEIAM', ...onde('Esp. vidro'), mensagem: `Linha ${linha} da aba Perfis (${p.perfil}): as espessuras "${p.esp_vidro}" não se leem.` })
                return
            }
            baguetesComCondicao++
            for (const x of lista) espessurasDosBaguetes.add(Number(x))
            if (esp === null) {
                recusas.push({ motivo: 'ESPESSURA_DO_VIDRO_AUSENTE', ...onde('Esp. vidro'), espessuras_disponiveis_mm: lista.map(Number), mensagem: `Linha ${linha} da aba Perfis (${p.perfil}): o baguete depende da espessura do vidro (${p.esp_vidro} mm), e ela não foi informada.` })
                return
            }
            if (!lista.map(Number).includes(esp)) { linhas.push({ linha, perfil: p.perfil, entrou: false, motivo: 'ESPESSURA_NAO_ATENDIDA' }); return }
            baguetesAtendidos++
        }

        let quantidade: Q
        try {
            quantidade = numeroDe(avaliar(p.qtd, amb, []), 'A quantidade')
        } catch (e) { recusas.push(recusaDe(e, onde('Qtd'))); return }
        if (!ehInteiro(quantidade)) {
            recusas.push({ motivo: 'QUANTIDADE_NAO_INTEIRA', ...onde('Qtd'), formula: p.qtd, quantidade: paraNumero(quantidade),
                mensagem: `Linha ${linha} da aba Perfis (${p.perfil}): a quantidade "${p.qtd}" dá ${paraNumero(quantidade)}, que não é inteiro.` })
            return
        }
        if (quantidade.n < Z) {
            recusas.push({ motivo: 'QUANTIDADE_NEGATIVA', ...onde('Qtd'), formula: p.qtd, quantidade: paraNumero(quantidade),
                mensagem: `Linha ${linha} da aba Perfis (${p.perfil}): a quantidade "${p.qtd}" dá ${paraNumero(quantidade)}.` })
            return
        }
        if (quantidade.n === Z) { linhas.push({ linha, perfil: p.perfil, entrou: false, motivo: 'QUANTIDADE_ZERO' }); return }

        let medida: Q
        try {
            medida = numeroDe(avaliar(p.medida, amb, []), 'A medida')
        } catch (e) { recusas.push(recusaDe(e, onde('Medida'))); return }
        // R5 (17/11/2026): o corte sai em mm inteiros, com o decimal CORTADO, como no WVetro (953,6 → 953)
        if (medida.n <= Z || aoMilimetroCortado(medida) === 0) {
            recusas.push({ motivo: 'COMPRIMENTO_NAO_POSITIVO', ...onde('Medida'), formula: p.medida, comprimento_mm: aoMicrometro(medida),
                mensagem: `Linha ${linha} da aba Perfis (${p.perfil}): a medida "${p.medida}" dá ${aoMicrometro(medida)} mm — não há peça de comprimento zero ou negativo${medida.n > Z ? ' (com o decimal cortado, menos de 1 mm)' : ''}.` })
            return
        }

        pecas.push({ codigo: p.perfil, descricao: p.descricao, comprimento_mm: aoMilimetroCortado(medida), quantidade: Number(quantidade.n), corte: p.corte, posicao: p.posicao,
            linha, obs: p.obs ?? null })
        linhas.push({ linha, perfil: p.perfil, entrou: true, motivo: null })
    })

    if (esp !== null && baguetesComCondicao > 0 && baguetesAtendidos === 0) {
        // a frase do vendedor (dono do produto, 08/11/2026): a espessura pedida e as que o motor aceita, distintas e em ordem — sem os códigos
        // dos baguetes nem os pares repetidos ("GB25/WOLFF: 5,6,8; GB25/WOLFF: 5,6,8; …"), que não ajudam ninguém
        const disponiveis = [...espessurasDosBaguetes]
        recusas.push({ motivo: 'NENHUM_BAGUETE_PARA_A_ESPESSURA', campo: 'Espessura do vidro', espessura_vidro_mm: esp, espessuras_disponiveis_mm: disponiveis,
            mensagem: fraseDoVidroSemBaguete(esp, disponiveis) })
    }

    const avisos: AvisoDoAvaliador[] = []
    entrada.tipologia.validacoes.forEach((v) => {
        try {
            if (condicaoDe(avaliar(v.condicao, amb, []), 'A validação')) return
            const valores: Record<string, number> = {}
            for (const nome of nomesDa(ler(v.condicao))) valores[nome] = paraNumero(amb.nome(nome, []))
            avisos.push({ origem: 'VALIDACAO', condicao: v.condicao, mensagem: v.mensagem, valores })
        } catch (e) { recusas.push(recusaDe(e, { campo: 'Validação' })) }
    })
    const d = entrada.tipologia.detalhe
    const limites: Array<['L' | 'H', number, number | null, number | null]> = [['L', entrada.L_mm, d.larg_min_mm, d.larg_max_mm], ['H', entrada.H_mm, d.alt_min_mm, d.alt_max_mm]]
    for (const [medida, valor, min, max] of limites) {
        const v = deNumero(valor) as Q
        for (const [limite, lim] of [['MIN', min], ['MAX', max]] as Array<['MIN' | 'MAX', number | null]>) {
            if (lim === null) continue
            const l = deNumero(lim) as Q
            const fora = limite === 'MIN' ? compara(v, l) < 0 : compara(v, l) > 0
            if (!fora) continue
            const excesso = limite === 'MIN' ? subtracao(l, v) : subtracao(v, l)
            avisos.push({ origem: 'LIMITE', medida, limite, valor_mm: valor, limite_mm: lim, excesso_mm: paraNumero(excesso),
                excesso_pct: paraNumero(produto(quociente(excesso, l), racional(BigInt(100)))) })
        }
    }

    if (recusas.length) return { ok: false, recusas }

    // ── os insumos e os vidros (12/11/2026): a linha que não se avalia é FALTA nomeada, nunca recusa nem zero ──
    const faltas: FaltaDoAvaliador[] = []
    /** R3/R4: a linha com 'Esp. vidro' só entra se a espessura informada estiver na lista; sem espessura, é FALTA nomeada. */
    const espessuraAtende = (lista: string | null | undefined, falta: (msg: string) => void): boolean => {
        if (lista === null || lista === undefined || lista.trim() === '') return true
        const ns = espessurasDe(lista)
        if (!ns) { falta(`as espessuras "${lista}" não se leem.`); return false }
        if (esp === null) { falta(`a linha depende da espessura do vidro (${lista} mm), e ela não foi informada.`); return false }
        return ns.includes(esp)
    }
    const insumos: InsumoAvaliado[] = []
    ;(entrada.tipologia.insumos ?? []).forEach((x, i) => {
        const linha = i + 1
        const onde = (msg: string) => faltas.push({ aba: 'Insumos', linha, codigo: x.insumo, mensagem: `Linha ${linha} da aba Insumos (${x.insumo}): ${msg}` })
        try {
            const condicao = x.condicao.trim() === 'sempre' ? true : condicaoDe(avaliar(x.condicao, amb, []), 'A condição')
            if (!condicao) return
            if (!espessuraAtende(x.esp_vidro, onde)) return
            const q = numeroDe(avaliar(x.qtd, amb, []), 'A quantidade')
            if (q.n < Z) { onde(`a quantidade "${x.qtd}" dá ${paraNumero(q)}.`); return }
            if (q.n === Z) return
            insumos.push({ codigo: x.insumo, descricao: x.descricao, quantidade: aoMicrometro(q), linha, obs: x.obs ?? null })
        } catch (e) { onde(recusaDe(e, {}).mensagem) }
    })
    const vidros: VidroAvaliado[] = []
    ;(entrada.tipologia.vidros ?? []).forEach((x, i) => {
        const linha = i + 1
        const onde = (msg: string) => faltas.push({ aba: 'Vidros', linha, codigo: x.vidro, mensagem: `Linha ${linha} da aba Vidros (${x.vidro}): ${msg}` })
        try {
            const condicao = x.condicao.trim() === 'sempre' ? true : condicaoDe(avaliar(x.condicao, amb, []), 'A condição')
            if (!condicao) return
            if (!espessuraAtende(x.esp_vidro, onde)) return
            const q = numeroDe(avaliar(x.qtd, amb, []), 'A quantidade')
            if (!ehInteiro(q) || q.n < Z) { onde(`a quantidade "${x.qtd}" dá ${paraNumero(q)}, que não é um inteiro positivo.`); return }
            if (q.n === Z) return
            const largura = numeroDe(avaliar(x.largura, amb, []), 'A largura')
            const altura = numeroDe(avaliar(x.altura, amb, []), 'A altura')
            if (largura.n <= Z || altura.n <= Z) { onde(`o pano dá ${aoMicrometro(largura)} × ${aoMicrometro(altura)} mm — não há vidro de medida zero ou negativa.`); return }
            const l = aoMilimetroCortado(largura), h = aoMilimetroCortado(altura)
            if (l === 0 || h === 0) { onde(`o pano dá ${aoMicrometro(largura)} × ${aoMicrometro(altura)} mm — com o decimal cortado, menos de 1 mm.`); return }
            vidros.push({ vidro: x.vidro, largura_mm: l, altura_mm: h, quantidade: Number(q.n), fixacao: x.fixacao, linha })
        } catch (e) { onde(recusaDe(e, {}).mensagem) }
    })
    return { ok: true, pecas, linhas, avisos, insumos, vidros, faltas, trocas: ctx.trocas }
}

// ── A leitura das abas, pelo NOME da coluna ───────────────────────────────────────────────
export type AbaDoMotor = { cabecalho?: readonly string[]; linhas: ReadonlyArray<Readonly<Record<string, unknown>>> }
export type AbasDoMotor = Readonly<Record<string, AbaDoMotor>>

/**
 * As colunas que o avaliador lê, por aba. Lidas pelo NOME do cabeçalho, nunca pela posição: uma
 * coluna acrescentada pelo fornecedor no meio da aba não desloca nada.
 */
export const COLUNAS_LIDAS: Readonly<Record<string, readonly string[]>> = {
    'Detalhe Tipologias': ['Código', 'Larg. mín (mm)', 'Larg. máx (mm)', 'Alt. mín (mm)', 'Alt. máx (mm)'],
    'Variáveis': ['Código', 'Var.', 'Descrição', 'Padrão', 'Condição', 'Opções'],
    'Fórmulas': ['Código', 'Variável', 'Fórmula'],
    'Perfis': ['Código', 'Perfil', 'Descrição', 'Corte', 'Qtd', 'Medida', 'Posição', 'Esp. vidro', 'Condição'],
    'Validações': ['Código', 'Condição válida', 'Mensagem'],
}
/** As abas que o avaliador lê SE EXISTIREM (12/11/2026): sem elas, a tipologia não tem insumo nem vidro. */
export const COLUNAS_OPCIONAIS: Readonly<Record<string, readonly string[]>> = {
    'Insumos': ['Código', 'Insumo', 'Descrição', 'Qtd (fórmula)', 'Condição'],
    'Vidros': ['Código', 'Vidro', 'Largura', 'Altura', 'Qtd', 'Fixação', 'Condição'],
}
/**
 * As COLUNAS opcionais (17/11/2026, motor 6): lidas quando estão no cabeçalho; ausentes, valem nulo — o motor de antes, sem elas,
 * calcula como antes. 'Condição das opções' (R2) na Variáveis, 'Esp. vidro' (R3/R4) na Insumos e na Vidros.
 */
export const COLUNAS_OPCIONAIS_DAS_ABAS: Readonly<Record<string, readonly string[]>> = {
    'Variáveis': ['Condição das opções'],
    'Insumos': ['Esp. vidro'],
    'Vidros': ['Esp. vidro'],
}

/**
 * As linhas da aba 'Variáveis' de UMA tipologia, pelo nome da coluna. Ponto único: o avaliador e a
 * conversa (que só precisa das variáveis para perguntar as escolhas) leem por aqui.
 */
export function variaveisDaAba(aba: AbaDoMotor, codigo: string): VariavelDaTipologia[] {
    const texto = (v: unknown) => (v === null || v === undefined ? null : String(v))
    return aba.linhas.filter((l) => l['Código'] === codigo).map((l) => ({
        variavel: texto(l['Var.']) ?? '', descricao: texto(l['Descrição']), padrao: texto(l['Padrão']),
        condicao: texto(l['Condição']), opcoes: texto(l['Opções']), condicao_opcoes: texto(l['Condição das opções']),
    }))
}

export function lerTipologia(abas: AbasDoMotor, codigo: string): { ok: true; tipologia: Tipologia } | { ok: false; recusas: RecusaDoAvaliador[] } {
    const recusas: RecusaDoAvaliador[] = []
    for (const [aba, colunas] of Object.entries(COLUNAS_LIDAS)) {
        const a = abas[aba]
        if (!a) { recusas.push({ motivo: 'ABA_AUSENTE', aba, mensagem: `A aba "${aba}" não está no arquivo.` }); continue }
        for (const coluna of colunas) {
            if (!(a.cabecalho ?? []).includes(coluna)) recusas.push({ motivo: 'CABECALHO_AUSENTE', aba, coluna, mensagem: `A aba "${aba}" não tem a coluna "${coluna}" no cabeçalho.` })
        }
    }
    if (recusas.length) return { ok: false, recusas }

    const daTipologia = (aba: string) => abas[aba].linhas.filter((l) => l['Código'] === codigo)
    const texto = (v: unknown) => (v === null || v === undefined ? null : String(v))
    const textoObrigatorio = (v: unknown) => texto(v) ?? ''
    const limite = (aba: string, coluna: string, v: unknown): number | null => {
        if (v === null || v === undefined) return null
        if (typeof v === 'number' && Number.isFinite(v)) return v
        recusas.push({ motivo: 'VALOR_INVALIDO', aba, coluna, mensagem: `"${coluna}" da tipologia ${codigo} não é número: ${JSON.stringify(v)}.` })
        return null
    }

    const detalhe = daTipologia('Detalhe Tipologias')[0]
    if (!detalhe) return { ok: false, recusas: [{ motivo: 'TIPOLOGIA_AUSENTE', aba: 'Detalhe Tipologias', mensagem: `A tipologia ${codigo} não está no 'Detalhe Tipologias'.` }] }
    const tipologia: Tipologia = {
        codigo,
        detalhe: {
            larg_min_mm: limite('Detalhe Tipologias', 'Larg. mín (mm)', detalhe['Larg. mín (mm)']),
            larg_max_mm: limite('Detalhe Tipologias', 'Larg. máx (mm)', detalhe['Larg. máx (mm)']),
            alt_min_mm: limite('Detalhe Tipologias', 'Alt. mín (mm)', detalhe['Alt. mín (mm)']),
            alt_max_mm: limite('Detalhe Tipologias', 'Alt. máx (mm)', detalhe['Alt. máx (mm)']),
        },
        variaveis: variaveisDaAba(abas['Variáveis'], codigo),
        formulas: daTipologia('Fórmulas').map((l) => ({ variavel: textoObrigatorio(l['Variável']), formula: textoObrigatorio(l['Fórmula']) })),
        perfis: daTipologia('Perfis').map((l) => ({
            perfil: textoObrigatorio(l['Perfil']), descricao: textoObrigatorio(l['Descrição']), corte: textoObrigatorio(l['Corte']),
            qtd: textoObrigatorio(l['Qtd']), medida: textoObrigatorio(l['Medida']), posicao: textoObrigatorio(l['Posição']),
            esp_vidro: texto(l['Esp. vidro']), condicao: textoObrigatorio(l['Condição']), obs: texto(l['Obs.']),
        })),
        validacoes: daTipologia('Validações').map((l) => ({ condicao: textoObrigatorio(l['Condição válida']), mensagem: textoObrigatorio(l['Mensagem']) })),
        // as abas OPCIONAIS (12/11/2026): ausentes no arquivo, a tipologia não tem insumo nem vidro — nunca recusa
        insumos: abas['Insumos'] ? daTipologia('Insumos').map((l) => ({
            insumo: textoObrigatorio(l['Insumo']), descricao: texto(l['Descrição']), qtd: textoObrigatorio(l['Qtd (fórmula)']), condicao: textoObrigatorio(l['Condição']) || 'sempre',
            esp_vidro: texto(l['Esp. vidro']), obs: texto(l['Obs.']),
        })) : [],
        vidros: abas['Vidros'] ? daTipologia('Vidros').map((l) => ({
            vidro: textoObrigatorio(l['Vidro']), largura: textoObrigatorio(l['Largura']), altura: textoObrigatorio(l['Altura']), qtd: textoObrigatorio(l['Qtd']),
            fixacao: texto(l['Fixação']), condicao: textoObrigatorio(l['Condição']) || 'sempre', esp_vidro: texto(l['Esp. vidro']),
        })) : [],
    }
    if (recusas.length) return { ok: false, recusas }
    return { ok: true, tipologia }
}
