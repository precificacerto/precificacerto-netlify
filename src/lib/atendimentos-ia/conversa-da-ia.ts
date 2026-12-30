/**
 * Atendimentos I.A. — a CONVERSA: a IA responde no WhatsApp e monta o LEVANTAMENTO, achado pelo NOME.
 *
 * ══ A ARQUITETURA (dono do produto, 25/10/2026) ══
 * O LEVANTAMENTO é a entidade (`orcamentista_levantamento` e `_item`, migração 20261025000003), de UM
 * remetente, achado pelo nome. A conversa não é identidade de nada: o ESTADO mora no levantamento e na pergunta em aberto, e
 * nada se grava em `orcamentista_pre_definicao`. A decisão 4 (nada em `orcamentista_conversa` nem em `orcamentista_mensagem`)
 * foi REVOGADA em 03/11/2026: a conversa é GRAVADA, dentro do tenant, como HISTÓRICO para o modelo e para a IDEMPOTÊNCIA do
 * reenvio — ver "A CONVERSA GRAVADA" abaixo.
 *
 * ══ A PERGUNTA EM ABERTO do roteamento pelo nome (dono do produto, 26/10/2026; `pergunta-em-aberto.ts`) ══
 * Fora da montagem, a pergunta que a conversa fez (nome parecido, nome que falta, confirmação do acréscimo)
 * é guardada em `orcamentista_pergunta_em_aberto` — o código da pergunta, o nome e os levantamentos citados
 * e as esquadrias que esperam resposta; NUNCA o texto da mensagem — e apagada quando se resolve. "Não
 * reverte a decisão 4": é estado, como `escolhas`. O texto da pergunta é refeito pelo código e vai ao
 * prompt; um nome que não está no texto vale só se for um dos que ela citou ("é o mesmo"). A esquadria que
 * chegou antes de o vendedor dizer o levantamento vai para o levantamento NOVO que ele nomear, e só entra
 * num que JÁ EXISTE com o "sim" dele ("Confirma antes"). Sem a migração 20261026000002, nada disso: a
 * conversa é a de antes, e a linha [IA] diz `aberta=ausente`.
 *
 * ══ O ROTEAMENTO, nesta ordem ══
 *   - o remetente tem um levantamento EM_MONTAGEM, tocado há menos de 24 h (havendo vários, o mais recentemente tocado — a migração
 *     20261105000001 derrubou o "um por remetente") → a mensagem continua nele, com a pergunta em aberto
 *     no prompt. É isso que faz o "4" de uma pergunta de arremate cair no lugar. SALVO (05/11/2026) quando a mensagem traz um
 *     cliente/nome DIFERENTE do levantamento em montagem, ou pede "novo": aí ela sai da montagem e segue o roteamento pelo nome;
 *     a montagem com mais de 24 h sem toque não captura mais a mensagem (`montagemExpirou`);
 *   - senão, o NOME que a IA leu, SÓ se estiver no texto do vendedor (`nomeDaMensagem`):
 *       ausente → pergunta o nome, e não cria nada;
 *       IGUAL a um dele (sem caixa e sem acento, `compararNome`) → ALTERAÇÃO: sobrescreve (decisão 3)
 *         e refaz o trajeto INTEIRO — pendências, barras, preço, mão de obra; com "novo", diz que o
 *         nome já existe;
 *       PARECIDO ("Casa do João 2", "João") → PERGUNTA se é novo, citando os que existem. Nunca decide
 *         por semelhança (decisão 1). Com "novo", cria;
 *       NOVO → cria, EM_MONTAGEM até não faltar nada.
 *
 * ══ O APANHADO (dono do produto, 26/10/2026; `apanhado.ts`) ══
 * Com o levantamento sem pendência, a resposta é o APANHADO — uma linha por esquadria (tipologia, quantidade,
 * largura, altura e vidro) e o pé com a cor, o arremate e a guarnição — SEM preço e sem código de fornecedor.
 * Ele espera o "sim" numa pergunta em aberto (CONFIRMAR_APANHADO, migração 20261026000003); o que vier antes
 * do "sim", mesmo sem nome, é alteração dele e refaz o apanhado. Com o "sim" sai o levantamento FORMAL, o de
 * sempre, com o bloco de preço inteiro. Sem a migração (a CHECK recusa o valor) ou sem a tabela, o formal sai
 * direto, como antes, e a linha [IA] diz `apanhado=sem_migracao`. Sem exceção: o admin que altera o levantamento
 * de outro vendedor também recebe o apanhado; a pergunta acha o levantamento pelo id, e a permissão de admin é
 * conferida de novo no "sim".
 *
 * ══ VÁRIAS TABELAS (dono do produto, 26/10/2026; migração 20261026000004) ══
 * PR D (dono do produto, 02/11/2026): a lista de tipologias é a dos MOTORES das famílias da conta (a base de conhecimento → a
 * etapa com GERAR_LEVANTAMENTO → o motor, `motor-da-familia.ts`); com mais de uma família, cada linha do prompt diz a família (e o fornecedor do motor).
 * A esquadria guarda de qual família é e o motor que a calcula (`familia` e `motor_id` em `orcamentista_levantamento_item`): o
 * código no motor de uma família só, aquela; em mais de uma, a conversa PERGUNTA de qual família (`proximaPendencia`) — nunca
 * escolhe, nunca "a primeira". A resposta vem em `itens[].familia` e/ou `itens[].fornecedor`, e cada um vale só se o vendedor o
 * disse (`ditoNaMensagem`) e se, juntos, apontam UMA das famílias daquela tipologia. As abas (e as escolhas de arremate) são as do
 * motor da família da esquadria. (Até o PR D, a fonte era a tabela de fornecedor, em `tabela_id`.) Um levantamento com várias famílias é
 * calculado uma vez por família (`mensagemDoLevantamento`).
 *
 * ══ QUEM ALTERA — decisão 2, REVISTA (dono do produto, 25/10/2026) ══
 * (a) o vendedor que criou e (b) quem é admin NA EMPRESA (`permissao-do-remetente.ts`: `users.role =
 * 'admin'` pela cadeia remetente → employees → users, com falha fechada). O nome continua único por
 * vendedor; a busca pelo nome olha primeiro os DO REMETENTE, e só um pedido de ALTERAÇÃO sem nome dele
 * vai além:
 *   - não é admin → "não encontrei um levantamento seu com esse nome", a MESMA frase exista ou não o
 *     de outro vendedor — a resposta não revela o que é dos outros;
 *   - é admin → o nome IGUAL na empresa: um → altera o do criador, que continua dono; mais de um →
 *     PERGUNTA de qual vendedor, citando os nomes, e nunca escolhe (nem o mais recente); com o vendedor
 *     dito e presente no texto, o dele.
 * O admin não MONTA levantamento de outro: o EM_MONTAGEM é de um remetente, e as perguntas seguintes
 * iriam para o criador. Uma alteração do admin que deixaria pendência não é gravada, e a resposta diz
 * o que falta mandar junto.
 *
 * ══ A REGRA QUE NÃO SE NEGOCIA: a LLM PROPÕE, o código VALIDA e GRAVA ══
 * Saída estruturada: uma ferramenta (SEM `strict` desde 05/11/2026 — ver a ferramenta); `tool_choice` é `auto` porque o forçado é recusado com
 * 400 pelo `claude-sonnet-5-5` — e sem a chamada, nada é gravado nem enviado. Cada valor passa por
 * `aplicarProposta` (`levantamento-em-montagem.ts`): a tipologia e a cor só das listas, exatas; a
 * LLM não escolhe tenant nem remetente. A PRÓXIMA pergunta é decidida pelo código
 * (`proximaPendencia`), não pela LLM. O levantamento é gravado ANTES do envio: se o envio falhar, o
 * que o vendedor disse não se perde.
 *
 * ══ O ARREMATE: o padrão é ASSUMIDO e confirmado, nunca perguntado (dono do produto, 25/10/2026) ══
 * Com os campos da esquadria preenchidos, a conversa vai DIRETO ao levantamento com o Padrão da aba
 * Variáveis, e o arquivo diz, nas pré-definições consideradas, qual arremate foi usado — a confirmação que abria a resposta
 * ("Considerando guarnição e arremate padrão, certo!") saiu em 08/11/2026: era repetição do rodapé da folha. Só quando o vendedor PEDE outro arremate a conversa mostra
 * as opções daquela variável, por extenso e sem número. Os códigos e os números vão ao PROMPT — sem
 * eles a LLM não tem como registrar a escolha, e foi esse o DEFEITO 1 medido em produção (b0465e57:
 * `propostos=1 descartados=1` nas três respostas, e a mesma pergunta de volta) —, nunca ao vendedor.
 *
 * ══ NADA FALHA EM SILÊNCIO (regras R1 e R2, e o DEFEITO 3) ══
 *   - todo update de levantamento ou de item confere que ATINGIU a linha; o que não atinge é erro;
 *   - uma mensagem que não muda nada no levantamento não toca o banco, e a resposta DIZ que não
 *     registrou — nunca devolve a mesma pergunta como se nada fosse. Vale em TODO caminho que pergunta
 *     (R2, 26/10/2026): a pergunta do nome, a do nome parecido e a da confirmação também;
 *   - remetente autorizado SEMPRE recebe resposta: falta de chave, de saldo, erro da LLM ou do banco
 *     viram uma frase que diz o que falhou. Silêncio só quando o próprio envio falha.
 *
 * ══ A CONVERSA GRAVADA E A CONVERSA SEM FORMULÁRIO (dono do produto, 03/11/2026; `conversa-gravada.ts`, `redacao-da-resposta.ts`) ══
 * A rota grava a entrada (com o `Info.ID`) e a conversa grava a saída depois de enviada, com `responde_a` e o id do envio. O
 * modelo recebe as ÚLTIMAS MENSAGENS da conversa (20, 24 horas, 6.000 caracteres; o formal com preço vira "[levantamento formal
 * enviado]"; saída acima de 600 caracteres entra cortada): "nunca mandar dinheiro ao modelo" é inviolável. O reenvio do WUZAPI
 * de uma entrada já respondida é 200 sem conduzir nem reenviar; só se reenvia a saída cujo primeiro envio falhou de fato; sem
 * saída e com a entrada mais velha que a janela da rota, a mensagem é conduzida de novo. UMA pergunta por turno cobre TODAS as
 * pendências (`pendenciasDoLevantamento`, `perguntaDasPendencias`). As frases fixas de pergunta e confirmação são REDIGIDAS pelo
 * modelo (`falar`): o rascunho é a frase de sempre, o código valida números, nomes, caixa alta, dinheiro e código de fornecedor,
 * e manda o rascunho quando a redação não passa; a mesma resposta nunca sai duas vezes seguidas. Ficam fixas as falhas, as faltas
 * de configuração, o apanhado e o levantamento formal. A personalidade está no prompt base.
 *
 * ══ O CONTEXTO DO ATENDIMENTO (dono do produto, 26/10/2026; `contexto-do-atendimento.ts`) ══
 * "O PROMPT MANDA EM QUANDO E EM QUE FORMA. O CÓDIGO MANDA EM DE ONDE VEM O NÚMERO." Com contexto gravado, ele
 * vai num bloco no FIM do sistema. A ferramenta tem a `fala`: uma frase da IA que ABRE a resposta do
 * código — até 600 caracteres, sem número em forma nenhuma; filtro disparado, a fala cai e a resposta é a do
 * código, sozinha. O texto que a IA reformula numa pergunta também cai se trouxer DINHEIRO. Nenhum número da
 * resposta sai da IA, e o caminho — apanhado, "sim", levantamento — continua decidido pelo código.
 *
 * ══ O PROMPT BASE DO PRODUTO (dono do produto, 03/11/2026; `atendimentos-ia-prompt-base.ts`) ══
 * A regra do PRODUTO mora no código e abre o sistema de TODA empresa: as duas etapas, nunca valor nem percentual,
 * a tipologia é trabalho do agente, o nome é o do cliente, de correr sem folhas ditas é 2 folhas em 2 trilhos, nunca
 * assumir medida, ler a mensagem inteira. O contexto da empresa vem DEPOIS, e em conflito "o base vence nas regras de
 * 'nunca' e a empresa vence no resto". Desde então a `fala` e o filtro de dinheiro da pergunta reformulada valem para
 * toda empresa — com ou sem contexto. E o código cumpre o que o base diz: a tipologia se pergunta em linguagem de obra
 * (`PERGUNTAS_DA_TIPOLOGIA`), o nome sai do cliente (`nomeDoCliente`), e a resposta que não coube na tipologia ou no nome
 * vira a pergunta em OUTRAS palavras (`outraPergunta`) — nunca o "Não consegui registrar" com a mesma frase.
 *
 * ══ AS ETAPAS DECLARADAS DA FAMÍLIA (dono do produto, 04/11/2026; `motor-da-familia.ts`) ══
 * A conversa executa o que a família DECLARA: a AÇÃO de cada etapa decide o papel (GERAR_LEVANTAMENTO = este apanhado e a gravação, com o motor dela
 * dando as tipologias e as Variáveis; CALCULAR_BARRAS = o cálculo de `mensagemDoLevantamento`, com o motor dela), e o número é só a ORDEM. Falta de
 * etapa, etapa sem motor, ação sem executor (APANHAR, CONFIRMAR, ENVIAR ainda não têm código), ação repetida ou cálculo antes do levantamento é ERRO
 * NOMEADO (`conferirEtapasParaExecutar`) que a conversa responde antes de chamar o modelo — nunca silêncio, nunca o fluxo antigo. A família só com a
 * etapa de levantamento grava e devolve as esquadrias sem cálculo. A INSTRUÇÃO da etapa corrente (a de GERAR_LEVANTAMENTO, a única que fala com o
 * modelo) entra no sistema, identificada pela etapa, SÓ quando preenchida (`instrucao_etapa=N` no log); a escrita em etapa que não usa o modelo não
 * tem efeito, e o log diz (`instrucao_sem_efeito=`).
 *
 * ══ A INSTRUÇÃO DE CADA CATEGORIA (dono do produto, 03/11/2026; `instrucoes-da-categoria.ts`) ══
 * O texto livre que o consultor escreve em cada categoria da base de conhecimento vai ao sistema, depois das listas e antes do contexto da
 * empresa, identificado pela categoria — SÓ as categorias com instrução preenchida. A linha [IA] diz quantas (`instrucoes=N`), ou
 * `instrucoes=sem_migracao` antes da coluna existir.
 *
 * ══ PORTA NÃO É JANELA, QUANTIDADE PADRÃO 1, OS LIMITES E O AGRUPAMENTO (dono do produto, 03/11/2026; `tipologias-candidatas.ts`) ══
 * A lista de tipologias vai ao modelo com a descrição e os LIMITES, e já filtrada pela palavra da mensagem (porta × janela) quando ela traz uma
 * só; a IA classifica a palavra de cada item em `abertura`; o CÓDIGO descarta a tipologia que contradiz a palavra ou que não cabe a medida
 * (`aplicarProposta`, que devolve as `recusas`), e a resposta nomeia a medida e a faixa das que sobraram — nunca "a mais próxima". Quantidade
 * não dita é 1, sem perguntar. Itens completos e iguais (tipologia, medidas, escolhas, cor, vidro) viram um, com as unidades somadas
 * (`agruparIguais`); a linha gravada que se fundiu sai por DELETE conferido.
 *
 * ══ O RESGATE DO LEVANTAMENTO ANTIGO E O CONTEXTO QUE NÃO SE PERDE (dono do produto, 03/11/2026) ══
 * O caso real (De Paula, 03/11, 16:30 a 16:34 UTC): "Cliente: Geronimo Silva" caiu em NOME PARECIDO porque o nome do cliente ganhava o prefixo
 * "Levantamento" e o levantamento existente não o tinha; "Geison Silva novo" não virou nome (a IA só mandou `novo`), e as esquadrias da mensagem
 * ficaram retidas numa pergunta que a resposta não citava. As decisões:
 *   1. o prefixo "Levantamento" SAI: o nome é o do cliente, puro; a comparação ignora o prefixo nos dois lados (`formaComparavel`);
 *   2. as esquadrias retidas NUNCA se perdem: `emEspera` ACUMULA as da pergunta em aberto e as da mensagem nova (`juntarEsquadrias`; a reenviada
 *      idêntica conta uma vez);
 *   3. o nome vem em resposta LIVRE ("Geison Silva novo", "é o Geison Silva"): a IA extrai, e o código confere que as PALAVRAS estão no texto;
 *   4. o RESGATE é conversa: até 3 levantamentos parecidos, numerados, do mais recente ao mais antigo, com data e estado; o vendedor responde do
 *      jeito dele ("o primeiro", "é o do Geronimo", "o de ontem" → `opcao`), o código CONFIRMA numa frase curta ("Então é o Geronimo Silva, de
 *      01/11, certo?") e segue com o "sim"; "não" devolve a lista; "novo <nome>" cria. Nunca se exige o nome exato nem uma forma ditada.
 *   A confirmação do resgate é gravada como CONFIRMAR_ACRESCIMO COM `nome` (a CHECK de `pergunta` em produção não aceita outro código, e
 *   nenhuma migração foi pedida); o escolhido vai primeiro em `levantamentos`, os outros depois. A pergunta repetida, no roteamento pelo nome,
 *   volta em OUTRA forma — nunca "Não consegui registrar a sua resposta".
 *
 * ══ NUNCA LANÇA ══
 * Quem chama responde 200 ao WUZAPI aconteça o que acontecer: um erro da LLM não pode virar reenvio em
 * laço. Toda falha vira uma linha `[IA]` e uma frase ao vendedor que diz o que falhou, sem detalhe técnico.
 *
 * ══ O LOG ══
 * Uma linha `[IA]` em `console.error`: o id do levantamento, a rota, propostos, descartados, se
 * enviou, o desfecho, COMO o nome foi lido (`nome=veio|faltou|fora_do_texto|da_pergunta`), a pergunta
 * em aberto lida (`aberta=<código>|ausente|expirada|-`; `expirada` é a linha com mais de 24 h, ignorada), o contexto (`contexto=sim|vazio|sem_migracao`) e, com ele, o que
 * aconteceu com a fala (`fala=usada|ausente|descartada_numero|descartada_longa`) e, quando houve chamada à IA, o tempo dela e os tokens de
 * entrada e saída que a API devolve (`ia_ms=`, `ia_entrada=`, `ia_saida=`; "-" quando a API não os deu). NUNCA a chave, o telefone, o texto, o nome do
 * levantamento ou a pergunta. Num
 * 4xx da Anthropic a linha leva a `mensagem=` do erro, mascarada antes de cortada.
 *
 * Portão: `src/utils/__tests__/atendimentos-ia-levantamento-por-nome.test.ts`.
 */
import type { MidiaDaMensagem } from '@/lib/atendimentos-ia/payload-wuzapi'
import { conferirMidiaBaixada, fraseDaMidiaRecusadaPelaIa, fraseDaRecusa, instrucaoDaRajada, leituraDaMidia, marcaNoLog, type AnexoParaOModelo } from '@/lib/atendimentos-ia/midia-da-mensagem'
import { baixarMidia } from '@/lib/atendimentos-ia/midia-do-wuzapi'
import { transcreverAudio } from '@/lib/atendimentos-ia/transcricao-do-audio'
import { atravessarNoSim, atualizarPeloPedido, fraseDoErroDoSistema, resumoDasFaltas, type ResultadoDoSim } from './travessia-do-levantamento'
import { calcularOrcamento, ErroDoCalculo, faltaDoParcial } from './orcamento-calculado'
import { numeroExibidoDoOrcamento } from './numero-do-orcamento-servidor'
import { avisoSemOsPercentuaisMantidos, numeroDoResumo, fraseDoNumeroInexistente, fraseDoResumoCalculado, fraseDoResumoSimples, fraseDoResumoDoLevantamento, ehConfirmacaoCurta, MARCA_DO_LEVANTAMENTO_MOSTRADO, nomeDoOrcamento, numeroCitado, numeroDoComplemento, pedidoSemNumero, referenciaPorNumero, travaDeCoerencia, type ReferenciaPorNumero } from './referencia-por-numero'
import { acharReferencia, levantamentosParaIdentificar } from './referencia-por-numero-servidor'
import { dependenciasDoServidor, destinosDoWhatsApp, enviarAoPrimeiroQueAceitar, etapaDoPreco, reenviarOArquivo } from './cadeia-do-sim'
import { telefonesCasam } from '@/utils/atendimentos-ia-telefone-do-autorizado'
import { frasesDoItem, irmaPedida, itensCitados, pedidosDaCorrecao as pedidosDoAplicadorDaMensagem, type PedidoDoItem } from '@/lib/atendimentos-ia/aplicador'
import { fotoDePe } from '@/lib/atendimentos-ia/foto-de-pe'
import { linhasDoMotor, secoesComFuncionamento, padronizarColunas, funcionamentosDaLinha, secoesDaFicha, linhaComOEscritoPrevalecendo, pedidoComAResposta, textoComOEscritoPrevalecendo } from '@/lib/atendimentos-ia/secao-do-item'
import { comOTextoDaImagem, fraseDaFichaDeLevantamentoExistente, fraseDaImagemRecusada, fraseDeConfirmarDaImagem, fraseDeConfirmarDaImagemEmOutrasPalavras, textoDaImagemDaProposta } from '@/lib/atendimentos-ia/lido-da-imagem'
import { criteriosQueSeparam, fraseDeQualOrcamento, fraseDeQualOrcamentoEmOutrasPalavras, type CriterioDoDesempate, fraseDoOrcamentoSemArquivo, lerOrcamentosDosLevantamentos, ordemDoOrcamento, orcamentosDaLista, pedidoDeAtualizar, pedidoDoResgate, type OpcaoDoOrcamento } from '@/lib/atendimentos-ia/resgate-do-orcamento'
/** A saída gravada quando depois do "sim" só o arquivo foi enviado (12/11/2026, 4.3): o texto não sai ao vendedor, é a marca da resposta. */
export const SAIDA_SO_O_ARQUIVO = '[o arquivo do orçamento foi enviado, sem texto]'
/**
 * O ORÇAMENTO PEDIDO COM UMA ALTERAÇÃO ESPERANDO O "SIM" (dono do produto, 19/11/2026): "o agente ENTREGA o orçamento existente, porque foi isso
 * que o vendedor pediu, e avisa em UMA linha que há uma alteração aguardando confirmação e que ela não está nesse orçamento. Secretária traz o
 * que foi pedido e avisa o que ficou pendente; não troca uma coisa pela outra nem trava." A confirmação pendente FICA em aberto.
 */
export const FRASE_ALTERACAO_FORA_DO_ORCAMENTO = 'Há uma alteração no levantamento aguardando a sua confirmação, e ela não está neste orçamento.'
/** O levantamento que levantou SEM a confirmação gravada (a migração da pergunta em aberto pendente): sem o "sim" registrado não há orçamento. */
export const FRASE_DO_ARQUIVO_SEM_A_CONFIRMACAO = 'O arquivo do orçamento não chegou a você: a confirmação do levantamento não pôde ser registrada, e sem ela o orçamento não é gerado. Avise o responsável pela conta: falta uma atualização do sistema.'
/** O id gravado quando o canal aceitou o arquivo sem devolver id: a saída está enviada, e o reenvio não a manda de novo. */
const SEM_ID_DO_ARQUIVO = 'documento-sem-id'
import { supabaseAdmin } from '@/supabase/admin'
import { fraseDoArquivoQueNaoChegou } from '@/lib/atendimentos-ia/arquivo-que-nao-chegou'
import { URL_DA_API_ANTHROPIC, VERSAO_DA_API_ANTHROPIC, modeloDaPrimeiraChamada } from '@/lib/atendimentos-ia/modelo-da-ia'
import { esforcoDaPrimeiraChamada } from '@/lib/atendimentos-ia/agente-novo'
import { AVISO_DA_ULTIMA_RODADA, FERRAMENTAS_DE_CONSULTA, INSTRUCAO_DO_CICLO, NOMES_DE_CONSULTA, RODADAS_DE_CONSULTA, executarConsulta, type DadosDaConsulta } from '@/lib/atendimentos-ia/ciclo-de-consulta'
import { paraOLog } from '@/utils/atendimentos-ia-mascara-do-log'
import {
    FRASE_SEM_CORES, familiasDoCodigo, lerPerfilDaEmpresa, lerCoresDaPortaPorFamilia, lerFamiliasDaEmpresa, linhaDoCandidato, lerVariaveisDasTipologias, lerMarcosDasTipologias, mensagemDoLevantamento,
    type CandidatoDeTipologia, type FamiliasDaEmpresaLidas,
} from '@/lib/atendimentos-ia/levantamento-da-conversa'
import type { FolhaGerada, FolhaRecusada } from '@/lib/atendimentos-ia/folha-do-levantamento'
import { agruparIguais,
    CAMPOS_DA_ESQUADRIA, aplicarProposta, familiaDaEsquadria, itemVazio, pendenciasDoLevantamento, perguntaDasPendencias, resolverFamilias,
    type DefinicaoDaTipologia, type ItemDoLevantamento, type Pendencia,
} from '@/lib/atendimentos-ia/levantamento-em-montagem'
import { distinguirItens, fraseDaAtualizacao, numeroDoItem, fraseDaCorrespondenciaAmbigua, type DestinoDoItem } from '@/lib/atendimentos-ia/acrescimo-ou-alteracao'
import { JANELA_EM_VOO_MS, RAJADA, contextoDaConversa, gravarSaida, lerRajada, outraEntradaRespondida, lerHistorico, marcarEnvio, saidaDaEntrada, type Entrada, type MensagemDoHistorico } from '@/lib/atendimentos-ia/conversa-gravada'
import { prazo } from '@/lib/atendimentos-ia/prazo'
import { CONTINUACOES_DA_LISTA_CORTADA, MAX_TOKENS_DA_PRIMEIRA_CHAMADA, PRAZO_ATE_OS_CABECALHOS_MS, PRAZOS_ATE_OS_CABECALHOS_MS, TENTATIVAS_DA_PRIMEIRA_CHAMADA, blocosDoSistema, instrucaoDaContinuacao, itensCompletosDoJsonCortado } from '@/lib/atendimentos-ia/pedido-ao-modelo'
import { lerFluxo } from '@/lib/atendimentos-ia/resposta-em-fluxo'
import { CODIGO_DE_FORNECEDOR, PALAVRA_ESQUADRIA, redigir, type MotivoDaRedacao, type Redacao } from '@/lib/atendimentos-ia/redacao-da-resposta'
import { vidroPodado } from '@/lib/atendimentos-ia/vidro'
import { arvoreDasLinhas, pelaLinhaDita } from '@/lib/atendimentos-ia/linha-dita'
import { fraseDoLevantamentoEmArquivo, linhaDoPedido, linhasDeItemDaFicha, pedidoDaLinha } from '@/lib/atendimentos-ia/leitura-da-ficha'
import { gravarPedidos, lerPedidos } from '@/lib/atendimentos-ia/pedido-do-item-servidor'
import { paredeAbaixoDoItem } from '@/lib/atendimentos-ia/parede-abaixo'
import { comAsParedesGravadas, gravarParedesAbaixo } from '@/lib/atendimentos-ia/parede-abaixo-servidor'
import { tipologiaSemVidro } from '@/lib/atendimentos-ia/tipologia-sem-vidro'
import { referenciaDaDescricao, resolverVidroDito } from '@/lib/atendimentos-ia/vidro-do-catalogo'
import { referenciaDo, type ItemDeVidro } from '@/lib/atendimentos-ia/vidro-da-tabela'
import type { VariaveisDaTipologia } from '@/lib/atendimentos-ia/escolhas-da-tipologia'
import { compararNome, formaComparavel, nomeDaMensagem, nomeDitoOuRetomado, nomeDoCliente, nomeSemPrefixo, normalizarNome } from '@/lib/atendimentos-ia/nome-do-levantamento'
import { fraseDaCorForaDaLista, perguntasDaTipologia, type JaDito } from '@/lib/atendimentos-ia/pre-definicao'
import { etapaDasSaidas } from '@/lib/atendimentos-ia/etapa-do-levantamento'
import { atributosNoLog, falaDeSerie, seriesDasCandidatas, FICA_ASSIM, itensDaPergunta, opcoesDoItem, serieDoCaminho, trocarSerie, trocarParaSeries, fraseDaEtapaUm, vidroDaMaioria, fraseDosLimitesDeTodos, seriesDaPergunta, seriesDaResposta, fraseDoForaDoLimite, fraseDoPedidoDeAutorizacao, origemDaTipologiaProposta, padraoDaEsquadria, travessaDasCandidatas, persianaContrariada, tipologiaPrincipal, tipologiaAssumida, codigoDaFicha, fraseDaTipologiaAssumida, type AtributoAssumido } from '@/lib/atendimentos-ia/tipologia-padrao'
import { autorizacaoVale, gravarLimites, lerLimites, limitesDisponiveis, limiteVencido, pedidoEmAberto, type LimiteDoItem, type MudancaDoLimite } from '@/lib/atendimentos-ia/autorizacao-do-limite'
import { FaltaDeConfiguracao, lerTextosDosAgentes, type TextosDosAgentes } from './catalogo-de-agentes'
import { LIMITE_DA_FALA } from '@/utils/atendimentos-ia-contexto'
import { blocoDasInstrucoes, lerInstrucoesDaEmpresa, type InstrucaoDaCategoria } from '@/lib/atendimentos-ia/instrucoes-da-categoria'
import { blocoDosPadroesDeAmbiente, instrucaoComCroqui, type PadraoDoAmbiente } from '@/lib/atendimentos-ia/leitura-de-croqui'
import { lerPadroesDoAmbiente } from '@/lib/atendimentos-ia/leitura-de-croqui-servidor'
import { blocoDosTextosDoCaminho, familiasDoCaminhoAtivo, textosDoCaminhoAtivo, type TextoDoCaminho } from '@/lib/atendimentos-ia/textos-do-caminho'
import { lerTextosDoCaminho } from '@/lib/atendimentos-ia/textos-do-caminho-servidor'
import { blocoDasDescricoesDasEtapas, blocoDasInstrucoesDasEtapas, type InstrucaoDaEtapa } from '@/lib/atendimentos-ia/motor-da-familia'
import { aberturaDita, cabeNosLimites, itemCitado, itensComTipoDito, linhasDoItem, filtrarPeloAcumulado, linhaDizOTipo, filtrarPorAbertura, fraseDaAberturaRecusada, fraseDeNenhumaTipologiaCabe, linhaDaEsquadria, linhasNumeradas, medidasDaLinha, medidasNaOrdemEscrita, numeroOuNulo, palavrasDeAbertura } from '@/lib/atendimentos-ia/tipologias-candidatas'
import { lerPoliticaDaEmpresa } from '@/lib/atendimentos-ia/politica-da-empresa-servidor'
import { escolhasParaOPrompt, puxadorDito, opcoesDeArremateNoPrompt, lerEscolhasDoItem, modulosNaoDitos, paraOAgente, variavelDeModulos, semAsPecasNaoPedidas, variaveisSemPadraoNoPrompt, variaveisSemPadraoParaOPrompt } from '@/lib/atendimentos-ia/escolhas-da-tipologia'
import { permissaoDoRemetente, type Permissao } from '@/lib/atendimentos-ia/permissao-do-remetente'
import {
    gerarArquivoDoLevantamento, lerLevantamentoDoArquivo, type Funcionario, lerNomeDaEmpresa, lerPerfilDoVendedor, lerVendedorDoRemetente, funcionariosPeloNome,
    montarDadosDaFolha, resumoDoArquivo, resumoDoArquivoParaOPrompt, textoDoEnvioDoArquivo, type DetalheDaTipologia, CONFERE_O_ARQUIVO,
} from '@/lib/atendimentos-ia/arquivo-do-levantamento'
import {
    condicoesComOCadastro, FRASE_FALTA_O_VENDEDOR, fraseDoVendedorInativo, fraseDoVendedorNaoAchado, fraseDosHomonimos, fraseDosHomonimosIndistinguiveis, homonimosDistinguiveis, lerDadosDaMensagem, perguntaDasCondicoes,
    type CondicoesDoLevantamento,
} from '@/lib/atendimentos-ia/dados-do-levantamento'
import {
    apagarPerguntaEmAberto, confirmacaoVale, esquadriasDaProposta, esquadriasEquivalentes, gravarPerguntaEmAberto, juntarComplementos, juntarEsquadrias, lerPerguntaEmAberto, marcaDaConfirmacao, montagemExpirou,
    type CodigoDaPergunta, type EsquadriaProposta, type PerguntaEmAberto,
} from '@/lib/atendimentos-ia/pergunta-em-aberto'
import { descricaoParaOVendedor } from '@/lib/atendimentos-ia/descricao-para-o-vendedor'
import type { MarcosDaTipologia } from '@/lib/atendimentos-ia/trilhos-do-marco'
import { aprenderNoDicionario, lerCoresCanonicas, lerDicionarioDaConta } from '@/lib/atendimentos-ia/dicionario-servidor'
import { MEDIDA_PADRAO_DA_PORTA_INTERNA, medidaPadraoDoItemGravado } from '@/lib/atendimentos-ia/porta-interna-padrao'
import { palavrasDaCor, resolverCorCanonica, resolverCorDaPorta } from '@/lib/atendimentos-ia/cor-canonica'
import { FRASE_DA_PALHETA_DE_PVC_SO_EM_BRANCO } from '@/lib/atendimentos-ia/fronteira-das-escolhas'
import { pedidoDeSeparacao } from '@/lib/atendimentos-ia/separacao-na-conversa'
import { separarPelaConversa } from '@/lib/atendimentos-ia/separar-item-do-orcamento'
import { fraseDaPalhetaNaCopia, fraseDaCopiaFeita, fraseDaCopiaInexistente, fraseDaCorEntendida, fraseDaCorSemResolver, pedidoDeCopia, resolverCorDaCopia } from '@/lib/atendimentos-ia/copia-do-levantamento'
import { copiarLevantamento } from '@/lib/atendimentos-ia/copia-do-levantamento-servidor'
import { proporReferencia, type OpcaoDoCatalogo } from '@/lib/atendimentos-ia/referencia-pelo-modelo'
import { fraseDoQueEntendi, normalizarExpressao, procurarNoDicionario, type LinhaDoDicionario } from '@/utils/atendimentos-ia-dicionario'
import { itensDeVidroDoPrincipal, lerVidrosPadraoDaConta, vidroCodigoDaEsquadria, vidroNoConsiderado, vidroPadraoDaEsquadria, type VidrosPadraoDaConta } from '@/lib/atendimentos-ia/vidro-padrao'
import { duploSemComposicao, vidroDitoNaLinhaDaMedida, vidroDoBlocoDaMedida } from '@/lib/atendimentos-ia/cabecalho-do-bloco'
import { DESCRICAO_DA_FALA, blocoDoContexto, falaValida, lerContextoDoAtendimento, temDinheiro, type ContextoLido, type FalaLida } from '@/lib/atendimentos-ia/contexto-do-atendimento'

export const PREFIXO_DO_LOG_DA_IA = '[IA]'
/** A leitura dos padrões de vidro que FALHOU (não a tabela ausente), nomeada ao vendedor — por que o vidro de cada esquadria é perguntado. */
export const FRASE_DO_VIDRO_PADRAO_QUE_NAO_FOI_LIDO = 'Falta: o vidro padrão da empresa não pôde ser lido agora, e por isso pergunto o vidro de cada item.'
export const NOME_DA_FERRAMENTA = 'registrar_levantamento'
const EM_MONTAGEM = 'EM_MONTAGEM'
const COMPLETO = 'COMPLETO'
/** 0134: o levantamento cancelado nunca é usado pelo agente (nem por número, nem por nome). */
const CANCELADO = 'CANCELADO'
const wuzapi = () => (process.env.WUZAPI_BASE_URL || 'https://usapi.adabtech.shop').replace(/\/$/, '')

/** Os desfechos cuja resposta diz que NADA foi gravado: a `fala` do modelo ("Ajustes lançados") não os abre (0046). */
const DESFECHOS_SEM_FALA: ReadonlySet<string> = new Set(['contagem-nao-fecha'])
export type DesfechoDaIa =
    /** A série da linha em dúvida, perguntada ANTES do levantamento da ficha (16/12/2026): "considero a série 40 ou 65?" */
    | 'pergunta-da-serie'
    | 'sem-chave' | 'sem-saldo' | 'erro-da-llm' | 'recusa' | 'sem-proposta' | 'sem-tipologias'
    /** A resposta do modelo foi cortada pelo limite de saída e as continuações não fecharam a lista (24/11/2026): nunca "não respondeu". */
    | 'lista-cortada'
    /** 0083: a cor da cópia não se resolveu: a pergunta traz as mais próximas, nunca "qual item vai para a cor X" */
    | 'copia-cor-nao-resolvida'
    /** 0106: o item separado num orçamento próprio (por barra inteira) */
    | 'separou'
    /** A 1ª chamada ao modelo não voltou no prazo (04/11/2026): a linha sai no instante do estouro E no fim do turno. */
    | 'prazo-esgotado'
    | 'sem-nome' | 'nome-parecido' | 'nome-existe' | 'qual-esquadria' | 'nao-encontrado' | 'qual-vendedor' | 'alteracao-incompleta'
    /** A frase não disse se é para alterar um item do levantamento que já existe ou acrescentar outro: a conversa pergunta (21/11/2026). */
    | 'alterar-ou-acrescentar'
    /** a lista lida não virou o mesmo número de itens e de unidades: nada gravado (25/11/2026, pedido 0026) */
    | 'contagem-nao-fecha'
    | 'nao-avancou' | 'confirmar-acrescimo' | 'confirmar-resgate' | 'nao-acrescentou' | 'nao-confirmou'
    /** 0137: o que o vendedor pediu para ACRESCENTAR já está no levantamento (mesma tipologia, medidas, cor e quantidade): nada novo é gravado */
    | 'ja-no-levantamento'
    /** O ARQUIVO do levantamento enviado para conferir (06/11/2026); recusado pelo gerador; não enviado; o vendedor dito que não está no cadastro. */
    | 'arquivo' | 'arquivo-recusado' | 'arquivo-nao-enviado' | 'vendedor-nao-achado'
    | 'perguntou' | 'sem-cores' | 'sem-linha' | 'padrao-nomeado' | 'levantou' | 'recusou' | 'envio-falhou' | 'erro' | 'nenhuma-cabe'
    /** O reenvio do WUZAPI de uma entrada já respondida (200 sem conduzir), e o reenvio da saída cujo primeiro envio falhou (03/11/2026). */
    | 'repetida' | 'reenviada'
    /** A outra imagem da mesma rajada já fez esta pergunta (pedido 0028): as retidas se juntam, e nada sai de novo. */
    | 'retida-na-rajada'
    /** A RAJADA É UM ENVIO (pedido 0029): há entrada mais nova na mesma rajada, e é ela que conduz — esta não grava nem responde. */
    | 'rajada-seguidora'
    /** A mídia do vendedor que não foi lida — o áudio, o vídeo, a planilha, o que passou do limite ou falhou ao baixar (18/11/2026): a resposta diz o quê. */
    | 'midia-nao-lida'
    /** O PEDIDO DE ORÇAMENTO pelo nome (18/11/2026): a lista para escolher; o arquivo mandado de novo; o orçamento sem arquivo, nomeado. */
    | 'qual-orcamento' | 'orcamento-reenviado' | 'orcamento-sem-arquivo'
    /** A referência por número a um levantamento ou orçamento que existe (0050): o resumo e o arquivo; a inexistente, os cinco últimos; a incompleta, a escolha que falta. */
    | 'referencia-por-numero' | 'referencia-inexistente' | 'referencia-pendente'
    /** O NOME (e a cidade, e o vidro) lido SÓ da foto ou do PDF espera um "sim" curto antes de gravar (18/11/2026). */
    | 'confirmar-da-imagem'

/** O que o vendedor disse sobre o levantamento que já existe (21/11/2026): mudar um item dele, ou pôr um item novo. */
export type IntencaoNoLevantamento = 'alterar' | 'acrescentar' | 'substituir'
/**
 * A PERGUNTA, quando a frase não diz (dono do produto, 21/11/2026): "se a frase não disser qual dos dois, PERGUNTE em vez de escolher". As
 * esquadrias ficam retidas; a resposta "acrescenta" (ou o "sim") acrescenta, e "altera o item N" altera aquele item.
 */
// NUNCA A LISTA NA CONVERSA (dono do produto, 25/11/2026; pedido 0028): "PROIBIDO listar os itens do levantamento na conversa, em qualquer
// desfecho. O levantamento sai só no arquivo." A pergunta é curta e nomeia o levantamento; os itens não são repetidos
export const fraseDeAlterarOuAcrescentar = (nome: string, _nExistentes: number, esquadrias: Array<Record<string, unknown>>): string =>
    fraseDaCorrespondenciaAmbigua(nome, esquadrias.map((): null => null))

/**
 * As retidas que ALTERAM itens de um levantamento que já existe, quando o vendedor só disse o nome dele (pedido 0028, item 3): a confirmação é
 * sim ou não, sem a lista — "É para atualizar o orçamento de marcelo e rita?".
 */
export const fraseDeAtualizarOOrcamento = (nome: string) => `É para atualizar o orçamento de “${nome}”? Responda sim ou não.`
/** A mesma pergunta em outras palavras (R2). */
export const fraseDeAlterarOuAcrescentarEmOutrasPalavras = (nome: string) =>
    `Preciso saber, para o “${nome}”: é um item novo, para acrescentar, ou é para alterar um item que já está lá (e qual)?`
/**
 * A LISTA INTEIRA PARA UM LEVANTAMENTO QUE JÁ EXISTE (dono do produto, 25/11/2026; pedido 0026): "a reformulação vale inteira — lista nova para
 * cliente que já tem levantamento é alteração do antigo, mas o conteúdo passa a ser exatamente o da lista nova, sem mescla por posição, sem
 * pergunta e sem sobra de item antigo". A lista é a mensagem com DUAS OU MAIS esquadrias inteiras (a tipologia, ou as duas medidas).
 */
export const esquadriaInteira = (e: Record<string, unknown>) => (typeof e.tipologia === 'string' && e.tipologia !== '') || (e.largura_mm != null && e.altura_mm != null)
export const ehListaInteira = (esquadrias: ReadonlyArray<Record<string, unknown>>) => esquadrias.filter(esquadriaInteira).length >= 2
/** Os itens lidos que não trouxeram nada que valesse (25/11/2026, pedido 0027): nada foi alterado, e nada se calcula com o que estava antes. */
export const fraseDosItensSemNada = (lidos: number) =>
    `Li ${lidos} ${lidos === 1 ? 'item' : 'itens'} na sua mensagem, mas não consegui tirar deles o que muda (tipologia, medida, quantidade, cor ou vidro). `
    + 'Nada foi alterado. Mande de novo, com o que muda em cada item.'
/**
 * O vidro dito que o catálogo não resolve (pedido 0056, 28/11/2026): o texto livre não é gravado, o vidro antigo fica como estava (nada é alterado em
 * silêncio) e a conversa PERGUNTA o vidro, dizendo por que o dito não serve. Linguagem de obra: sem código de fornecedor nem referência.
 */
export const fraseDoVidroQueNaoResolveu = (motivos: readonly string[]) =>
    `${motivos.length === 1 ? 'Não consegui achar esse vidro' : 'Não consegui achar esses vidros'} na tabela de vidros: ${[...new Set(motivos)].join('; ')}. `
    + 'Nada foi alterado. Me diga o vidro de novo, com o tipo, a cor e a espessura (por exemplo, “mini boreal 4 mm” ou “temperado incolor 8 mm”).'
/** A lista que não vira o mesmo número de itens e de unidades: nada é gravado, e a resposta diz os números (25/11/2026, pedido 0026). */
export const fraseDaContagemQueNaoFecha = (lidas: number, montados: number, somaLida: number, somaMontada: number) =>
    `Não consegui montar a lista inteira: li ${lidas} itens (${somaLida} unidades) e só ${montados} (${somaMontada} unidades) fecharam. `
    + 'Nada foi gravado. Mande a lista de novo, com um item por linha.'
/** As retidas dizem todas "acrescentar": a confirmação de antes (o levantamento), não a pergunta de qual das duas. */
const soAcrescentar = (itens: ReadonlyArray<Record<string, unknown>>) => itens.length > 0 && itens.every((i) => i.intencao === 'acrescentar')

export type Rota = 'REFERENCIA' | 'MONTAGEM' | 'NOVO' | 'ALTERACAO' | 'ALTERACAO_ADMIN' | 'SEM_NOME' | 'PARECIDO' | 'RESGATE' | 'NOME_EXISTE' | 'NAO_ENCONTRADO' | 'QUAL_VENDEDOR' | 'ORCAMENTO' | 'QUAL_ORCAMENTO' | 'DA_IMAGEM' | '-'
/**
 * Como o nome foi lido — NUNCA o nome em si (dono do produto, 26/10/2026): `veio` (está no texto),
 * `faltou` (a IA não leu nenhum), `fora_do_texto` (a IA leu um que não está no texto, e ele não vale),
 * `da_pergunta` (não está no texto, mas é um dos que a pergunta em aberto citou), `do_cliente` (o nome saiu do
 * cliente que está no texto, 03/11/2026).
 */
type MarcaDoNome = '-' | 'veio' | 'faltou' | 'fora_do_texto' | 'da_pergunta' | 'da_conversa' | 'do_cliente' | 'da_imagem' | 'do_contexto'
/**
 * A chamada à IA, medida (dono do produto, 26/10/2026): o tempo, do envio do pedido à resposta lida, e os tokens de
 * entrada e de saída que a própria API devolve em `usage`. SÓ NÚMERO — nunca o texto do pedido nem o da resposta.
 * Sem `usage` (um erro da API), o token é null, que vai ao log como "-", nunca zero. Sem chamada, `ms` é null.
 */
type MedidaDaIa = {
    ms: number | null; entrada: number | null; saida: number | null
    /** Os tokens de RACIOCÍNIO dentro da saída (`usage.output_tokens_details.thinking_tokens`, 05/11/2026): '-' quando a API não os dá. */
    raciocinio: number | null
    /** O `stop_reason` da resposta (05/11/2026): `tool_use` é o esperado; `max_tokens` diz que o teto de saída cortou. */
    parada: string | null
    /** O cache do prefixo (05/11/2026): quantos tokens foram LIDOS do cache e quantos foram ESCRITOS nele nesta chamada. */
    cacheLido: number | null; cacheEscrito: number | null
    /** Em fluxo (05/11/2026): ms até os cabeçalhos da tentativa que respondeu, ms até o primeiro token, quantas tentativas, e o request-id da API. */
    cabecalhosMs: number | null; primeiroTokenMs: number | null; tentativas: number | null; requestId: string | null
    /** Quantas vezes a resposta veio cortada e a continuação foi pedida (24/11/2026); os tokens das chamadas somam em `entrada`, `saida` e `raciocinio`. */
    continuacoes?: number | null
    /** ETAPA 2 (08/12/2026): quantas rodadas do ciclo de consulta a mensagem teve. */
    consultas?: number | null
}
/**
 * A OBSERVABILIDADE POR ETAPA (dono do produto, 06/11/2026): "cada etapa do atendimento tem de dizer, no log, o que recebeu, o que fez e o
 * que faltou — para a gente saber em qual delas o erro ocorreu, sem adivinhar." SÓ LOG: as linhas são montadas ao longo do turno e saem
 * juntas, na saída única (`anotar`), logo depois da linha [IA]; a etapa que o turno não alcançou sai `nao_chegou`. Só contagens e
 * códigos (esquadria `e1`, campo, tipologia, motivo, variável) — nunca texto do vendedor, telefone, chave ou valor em reais.
 */
export const PREFIXO_DO_LOG_DA_ETAPA = '[ETAPA'
export type EtapasDoTurno = { coletar: string | null; casar: string | null; montar: string | null; calcular: string | null }
const ETAPAS_DO_LOG = [[1, 'coletar'], [2, 'casar'], [3, 'montar'], [4, 'calcular']] as const
/** Uma lista no log: vazia é `-`; longa é cortada e contada, nunca calada. */
const listaNoLog = (xs: readonly string[], max = 12) => (xs.length === 0 ? '-' : xs.length <= max ? xs.join(',') : `${xs.slice(0, max).join(',')},+${xs.length - max}`)
/** O campo da esquadria no log, curto. */
const CAMPO_NO_LOG: Record<string, string> = { tipologia: 'tipologia', largura_mm: 'largura', altura_mm: 'altura', quantidade: 'quantidade', cor_perfil: 'cor', vidro: 'vidro' }
const campoNoLog = (campo: string) => CAMPO_NO_LOG[campo] ?? campo
const nuloNoLog = (v: number | string | null | undefined) => (v === null || v === undefined ? '-' : String(v))

type Rastro = {
    /** As linhas por etapa (06/11/2026); `null` = a etapa não foi alcançada neste turno. */
    etapas: EtapasDoTurno
    levantamento: string; identificacao?: string; trava?: string; rota: Rota; propostos: number; descartados: number; enviou: boolean; admin: Permissao | null
    nome: MarcaDoNome; aberta: CodigoDaPergunta | 'ausente' | 'expirada' | '-'; ia: MedidaDaIa
    contexto: ContextoLido['estado'] | '-'; fala: FalaLida['motivo'] | '-'
    /** Quantas instruções de categoria foram ao sistema, ou `sem_migracao`; '-' quando não houve chamada à IA. */
    instrucoes: string
    /** O padrão por ambiente da empresa (08/12/2026): quantos entraram no prompt, ou o estado sem nenhum. */
    padroesDeAmbiente: string
    /** Quantas instruções de etapa (a corrente, por família) foram ao sistema (04/11/2026); '-' sem chamada. */
    instrucoesDasEtapas: number | '-'
    descricoesDasEtapas: number | '-'
    textosDoCaminho: string
    /** As instruções escritas em etapas que não falam com o modelo, `numero:ACAO:caracteres` separadas por vírgula; '' quando não há. */
    instrucoesSemEfeito: string
    /** A intenção sobre o levantamento que já existe (21/11/2026): alterar, acrescentar, ou a pergunta feita por não ter sido dita. */
    intencao: IntencaoNoLevantamento | 'perguntou' | '-' | `distinguiu:${string}`
    /** 0139: o estado do levantamento foi recalculado pelos itens e voltou a COMPLETO */
    estadoRecalculado: 'COMPLETO' | '-'
    /** Quantos itens iguais se fundiram nesta mensagem (03/11/2026). */
    fundidos: number
    /**
     * O CAMINHO de cada esquadria desta mensagem no agrupamento, `e<ordem>:<CAMINHO>` (06/11/2026): GRAVADA_NOVA, SUBSTITUIU_QUANTIDADE,
     * IGNORADA_IGUAL ou SOMADA_NA_MENSAGEM. "O log atual só disse agrupados=2, que é o que escondeu a causa."
     */
    caminhos: string[]
    /** Quantas esquadrias da mensagem eram reenvio idêntico de uma já retida na pergunta em aberto (03/11/2026). */
    reenviadas: number
    /** Quantas mensagens da conversa foram ao modelo (03/11/2026); '-' sem chamada. */
    historico: number | '-'
    /** A gravação da saída: `sim`, `sem_migracao` (sem a coluna responde_a) ou `falhou` (a resposta já tinha saído; só o log). */
    gravacao: 'sim' | 'sem_migracao' | 'falhou' | '-'
    /** O que aconteceu com a redação pelo modelo (03/11/2026); '-' quando a resposta não passou por ela. */
    redacao: MotivoDaRedacao | '-'
    /** Vidros propostos de que NADA estava na mensagem, e caíram inteiros (04/11/2026). */
    vidrosNaoDitos: number
    /** Vidros propostos PODADOS ao que a mensagem diz — a parte completada pelo modelo caiu, o dito ficou (04/11/2026, "pode, não derrube"). */
    vidrosPodados: number
    /** As tipologias do modelo que contradiziam a persiana da linha e saíram (16/12/2026). */
    persianaContrariada: number
    /** Esquadrias que receberam o vidro padrão da base de conhecimento — o CÓDIGO, por grupo de tipologia (13/11/2026; era o da instrução até então). */
    vidrosPadrao: number
    vidrosSemCodigo: number
    itensRemovidos: number
    /** 0137: quantos itens pedidos para acrescentar já estavam no levantamento (e foram descartados) */
    jaEstavam: number
    vidrosDeTodos: number
    /** 08/12/2026: os itens que receberam o vidro do cabeçalho do bloco, e os que o padrão não cobriu porque o cabeçalho disse outro vidro. */
    vidrosDoCabecalho: number
    vidrosPadraoRecusados: number
    /** A conferência da lista (25/11/2026): "lidas:N/itens:K unidades:A/B"; '-' quando a mensagem não é a lista inteira do levantamento. */
    contagem: string
    /** As tipologias que o MODELO escolheu para um item com pedido de autorização em aberto, e que não entraram (25/11/2026, pedido 0026). */
    tipologiasDoModeloRecusadas: number
    /** Os vidros do padrão cuja referência não achou item na tabela vigente (25/11/2026): a falta fica no log, e o vendedor lê a frase, nunca a sigla. */
    vidrosForaDaTabela: number
    /** A leitura dos padrões de vidro que NÃO deu (a tabela ausente ou a leitura que falhou): nenhum padrão entrou, e a conversa pergunta. */
    vidroPadraoLeitura: '-' | 'sem_migracao' | 'falhou'
    /** 0100: o aviso TÉCNICO das faltas do motor (modelo que não existe no catálogo) — o vendedor lê a frase de obra, nós lemos isto */
    semModelo: string
    /** A lista do prompt pelo ACUMULADO (05/11/2026): `enviadas/total` e quantos trechos filtraram; '-' sem chamada. */
    lista: string
    trechos: number
    /** Trechos para os quais nenhuma tipologia sobrou e trouxeram a lista inteira (a rede de segurança). */
    trechosSemCandidata: number
    /** Itens que o modelo devolveu SEM nenhum campo da esquadria (05/11/2026): foi assim que as esquadrias do Jorge Koss se perderam. */
    itensSemCampos: number
    /** A montagem (05/11/2026): `expirada` (mais de 24 h sem toque, não captura a mensagem), `outro_cliente` ou `novo` (a mensagem saiu dela). */
    montagem: '-' | 'expirada' | 'outro_cliente' | 'novo' | 'fora_do_contexto'
    /**
     * O CONTEXTO DO TURNO (18/11/2026): `sem_migracao` (a 20261118000005 pendente: a montagem só se alcança pelo nome), `pergunta_fora` (a
     * confirmação guardada cita um levantamento que não é o da última saída, e não vale); '-' quando o contexto foi lido e nada caiu.
     */
    contextoDoTurno: '-' | 'sem_migracao' | 'pergunta_fora'
    /** Esquadrias que receberam a cor PREDOMINANTE da base por não ter cor dita (05/11/2026). */
    coresPadrao: number
    /** Esquadrias que receberam a tipologia PADRÃO do código — de correr, 2 folhas, lisa (05/11/2026). */
    tipologiasPadrao: number
    /** A ORDEM DETERMINANTE (20/11/2026; a linha padrão de 19/11 dentro dela): quantas tipologias do modelo viraram a PRINCIPAL do grupo. */
    linhaPadrao: number
    /** A PEÇA NÃO PEDIDA (19/11/2026): quantos itens ganharam a opção que não acrescenta a peça (UT = NÃO). */
    pecasNaoPedidas: number
    /**
     * A autorização da medida fora do limite (18/11/2026): `pediu:e1,autorizou:e2,negou:e3,limpou:e4`, ou `sem_migracao` (a 20261118000001 não
     * aplicada: a conversa pede a medida certa, como antes); '-' sem nada.
     */
    limite: string
    /** O PEDIDO DE ORÇAMENTO (18/11/2026): quantos orçamentos o nome achou, ou `sem_migracao` (a QUAL_ORCAMENTO não ficou guardada); '-' sem o pedido. */
    qualOrcamento: string
    /**
     * O LIDO SÓ DA IMAGEM (18/11/2026): `perguntou` (a confirmação curta foi feita), `confirmou`, `recusou`, `sem_migracao` (a CONFIRMAR_DA_IMAGEM
     * não ficou guardada — a 20261118000004 pendente —, e a conversa pergunta de quem é, como antes); '-' sem nada lido da imagem.
     */
    daImagem: string
    /** A ALTURA É A SEGUNDA MEDIDA (19/11/2026): quantas esquadrias propostas com as medidas trocadas voltaram à ordem escrita. */
    medidasNaOrdem: number
    /** Os itens que a etapa 1 fechou pela linha do próprio item, quando o contexto inteiro não fechou (16/12/2026). */
    pelaLinhaDoItem: string
    /** O aplicador da correção em campos (21/12/2026): pedidos/aplicados e os itens sem irmã no motor. */
    aplicador: string
    /** A coluna em lista fechada (22/12/2026): `conferidas/itens`, ou `sem_cabecalho` quando o modelo não escreveu a linha COLUNAS. */
    colunasDaFicha: string
    /** Quantas leituras do dicionário ("6T" é o vidro tal) o turno fez: saíram da resposta (17/12/2026) e ficam no log. */
    entendidos: number
    /** A etapa do levantamento da ficha, lida das saídas gravadas (17/12/2026), e se a mensagem a corrige. */
    etapaLida?: string
    /** O PASSO DO ROTEIRO DA FICHA (dono do produto, 20/12/2026): "passo1:novo", "passo2:serie", "passo3:item11", "passo4:arquivo"… — onde o agente estava. */
    roteiro?: string
    /** A mídia da mensagem (18/11/2026), `<tipo>:<desfecho>` — `imagem:lida`, `audio:audio`, `pdf:pdf_grande`…; '-' sem mídia. Nunca a legenda nem o nome. */
    midia: string
    /** A rajada (pedido 0029): quantas entradas este turno juntou (`entradas=N`), e quantas mídias delas não se leram; '-' sem rajada. */
    rajada: string
    /** O complemento (pedido 0029): as linhas de vidro ou cor que foram ao item de mesmo número; e as tipologias do modelo que saíram delas. */
    complementos: number
    tipologiasDoModeloNoComplemento: number
}
const FALA_NO_LOG: Record<FalaLida['motivo'], string> = { usada: 'usada', ausente: 'ausente', numero: 'descartada_numero', longa: 'descartada_longa', sobre_valor: 'descartada_sobre_valor', esquadria: 'descartada_esquadria' }

function anotar(r: Rastro, desfecho: DesfechoDaIa, detalhe = '') {
    // a permissão só aparece quando foi consultada; o motivo é um código, nunca um nome
    const admin = r.admin === null ? '' : 'motivo' in r.admin ? ` admin=nao motivo_admin=${r.admin.motivo}` : ' admin=sim'
    const ia = r.ia.ms === null ? '' : ` ia_ms=${r.ia.ms} ia_entrada=${r.ia.entrada ?? '-'} ia_saida=${r.ia.saida ?? '-'}`
        + ` ia_raciocinio=${r.ia.raciocinio ?? '-'} ia_parada=${r.ia.parada ?? '-'} ia_cache_lido=${r.ia.cacheLido ?? '-'} ia_cache_escrito=${r.ia.cacheEscrito ?? '-'}`
        + ` ia_cabecalhos_ms=${r.ia.cabecalhosMs ?? '-'} ia_primeiro_token_ms=${r.ia.primeiroTokenMs ?? '-'} ia_tentativas=${r.ia.tentativas ?? '-'} ia_request_id=${r.ia.requestId ?? '-'}`
        + (r.ia.continuacoes ? ` ia_continuacoes=${r.ia.continuacoes}` : '')
        + (r.ia.consultas ? ` ia_consultas=${r.ia.consultas}` : '')
    // o contexto e a fala: o ESTADO, nunca o texto
    const contexto = (r.contexto === '-' ? '' : ` contexto=${r.contexto}${r.fala === '-' ? '' : ` fala=${FALA_NO_LOG[r.fala]}`}`)
        + (r.instrucoes === '-' ? '' : ` instrucoes=${r.instrucoes}`) + (r.padroesDeAmbiente === '-' ? '' : ` padroes_ambiente=${r.padroesDeAmbiente}`) + (r.instrucoesDasEtapas === '-' ? '' : ` instrucao_etapa=${r.instrucoesDasEtapas}`)
        + (r.descricoesDasEtapas === '-' ? '' : ` descricao_etapa=${r.descricoesDasEtapas}`) + (r.intencao === '-' ? '' : ` intencao=${r.intencao}`) + (r.estadoRecalculado === '-' ? '' : ` estado_recalculado=${r.estadoRecalculado}`) + (r.textosDoCaminho === '-' ? '' : ` textos_caminho=${r.textosDoCaminho}`)
        + (r.instrucoesSemEfeito === '' ? '' : ` instrucao_sem_efeito=${r.instrucoesSemEfeito}`)
        + (r.fundidos > 0 ? ` agrupados=${r.fundidos}` : '') + (r.caminhos.length > 0 ? ` caminhos=${r.caminhos.join(',')}` : '') + (r.reenviadas > 0 ? ` reenviadas=${r.reenviadas}` : '')
        + (r.historico === '-' ? '' : ` historico=${r.historico}`) + (r.gravacao === '-' ? '' : ` gravacao=${r.gravacao}`) + (r.redacao === '-' ? '' : ` redacao=${r.redacao}`)
        + (r.jaEstavam > 0 ? ` ja_estavam=${r.jaEstavam}` : '') + (r.vidrosNaoDitos > 0 ? ` vidro_nao_dito=${r.vidrosNaoDitos}` : '') + (r.vidrosPodados > 0 ? ` vidro_podado=${r.vidrosPodados}` : '') + (r.persianaContrariada > 0 ? ` persiana_contrariada=${r.persianaContrariada}` : '') + (r.vidrosPadrao > 0 ? ` vidro_padrao=${r.vidrosPadrao}` : '') + (r.vidrosSemCodigo > 0 ? ` vidro_sem_codigo=${r.vidrosSemCodigo}` : '') + (r.itensRemovidos > 0 ? ` itens_removidos=${r.itensRemovidos}` : '') + (r.vidrosDeTodos > 0 ? ` vidro_de_todos=${r.vidrosDeTodos}` : '') + (r.vidrosDoCabecalho > 0 ? ` vidro_do_cabecalho=${r.vidrosDoCabecalho}` : '') + (r.vidrosPadraoRecusados > 0 ? ` vidro_padrao_recusado=${r.vidrosPadraoRecusados}` : '') + (r.contagem === '-' ? '' : ` contagem=${r.contagem}`) + (r.tipologiasDoModeloRecusadas > 0 ? ` tipologia_do_modelo_recusada=${r.tipologiasDoModeloRecusadas}` : '') + (r.vidrosForaDaTabela > 0 ? ` vidro_fora_da_tabela=${r.vidrosForaDaTabela}` : '') + (r.vidroPadraoLeitura === '-' ? '' : ` vidro_padrao_leitura=${r.vidroPadraoLeitura}`) + (r.semModelo === '' ? '' : ` sem_modelo=${r.semModelo.replace(/[\s]+/g, '_')}`)
        // a lista pelo acumulado e os itens vazios (05/11/2026): só números
        + (r.lista === '-' ? '' : ` lista=${r.lista} trechos=${r.trechos}`) + (r.trechosSemCandidata > 0 ? ` trechos_sem_candidata=${r.trechosSemCandidata}` : '')
        + (r.itensSemCampos > 0 ? ` itens_sem_campos=${r.itensSemCampos}` : '')
        // a montagem e os padrões (05/11/2026)
        + (r.montagem === '-' ? '' : ` montagem=${r.montagem}`) + (r.contextoDoTurno === '-' ? '' : ` contexto_do_turno=${r.contextoDoTurno}`) + (r.coresPadrao > 0 ? ` cor_padrao=${r.coresPadrao}` : '') + (r.tipologiasPadrao > 0 ? ` tipologia_padrao=${r.tipologiasPadrao}` : '') + (r.linhaPadrao > 0 ? ` principal=${r.linhaPadrao}` : '') + (r.pecasNaoPedidas > 0 ? ` sem_peca_nao_pedida=${r.pecasNaoPedidas}` : '') + (r.limite === '-' ? '' : ` limite=${r.limite}`) + (r.qualOrcamento === '-' ? '' : ` qual_orcamento=${r.qualOrcamento}`) + (r.daImagem === '-' ? '' : ` da_imagem=${r.daImagem}`) + (r.medidasNaOrdem > 0 ? ` medidas_na_ordem=${r.medidasNaOrdem}` : '') + (r.pelaLinhaDoItem ? ` pela_linha_do_item=${r.pelaLinhaDoItem}` : '') + (r.aplicador ? ` aplicador=${r.aplicador}` : '') + (r.colunasDaFicha ? ` colunas=${r.colunasDaFicha}` : '') + (r.entendidos > 0 ? ` entendidos=${r.entendidos}` : '') + (r.etapaLida ? ` etapa=${r.etapaLida}` : '') + (r.roteiro ? ` roteiro=${r.roteiro}` : '')
        + (r.midia === '-' ? '' : ` midia=${r.midia}`) + (r.rajada === '-' ? '' : ` rajada=${r.rajada}`)
        + (r.complementos > 0 ? ` complementos=${r.complementos}` : '') + (r.tipologiasDoModeloNoComplemento > 0 ? ` tipologia_do_modelo_no_complemento=${r.tipologiasDoModeloNoComplemento}` : '')
    console.error(`${PREFIXO_DO_LOG_DA_IA} levantamento=${r.levantamento} rota=${r.rota} propostos=${r.propostos} descartados=${r.descartados} enviou=${r.enviou ? 'sim' : 'nao'} desfecho=${desfecho}${admin} nome=${r.nome} aberta=${r.aberta}${contexto}${ia}${detalhe ? ` ${detalhe}` : ''}`)
    // as linhas por etapa (06/11/2026), na ordem do turno; a última é a resposta, que todo turno tem
    for (const [n, nome] of ETAPAS_DO_LOG) console.error(`${PREFIXO_DO_LOG_DA_ETAPA} ${n} ${nome}] ${r.etapas[nome] ?? 'nao_chegou'}`)
    console.error(`${PREFIXO_DO_LOG_DA_ETAPA} 5 responder] desfecho=${desfecho} enviou=${r.enviou ? 'sim' : 'nao'} redacao=${r.redacao} gravacao=${r.gravacao}`)
}

// ── As frases fixas do roteamento ───────────────────────────────────────────────────────────
/** Sem nome e sem cliente em lugar nenhum: pergunta o CLIENTE, que é o nome do levantamento (03/11/2026). */
/**
 * O "SIM" SOLTO (dono do produto, 18/11/2026): a resposta que não tem pergunta à espera dela — nada em aberto no contexto. Nunca escolhe um
 * levantamento por conta própria (foi assim que o "sim" do Alfredo Soares fechou o levantamento da Daiane Pilger): diz que não entendeu.
 */
export const FRASE_RESPOSTA_SEM_PERGUNTA = 'Não entendi a que a sua resposta se refere: não tenho nenhuma pergunta esperando por ela agora. Me diga de qual cliente é e o que você precisa.'
export const FRASE_SEM_NOME = 'Para eu anotar, me diga o nome do cliente — por exemplo: Cliente João Silva. Se for sobre um levantamento que você já fez, me diga de quem é.'
/** A mesma pergunta em OUTRAS palavras, quando a resposta não trouxe o cliente: nunca a mesma frase de novo. */
export const OUTRAS_PERGUNTAS_DO_NOME = [
    'Ainda não tenho o cliente deste levantamento. Mande o nome do cliente, por exemplo: Cliente Maria Souza.',
    'De quem é esta obra? Escreva o nome do cliente (por exemplo: Cliente Pedro Lima) ou o nome de um levantamento que você já fez.',
] as const
/**
 * A reformulação quando a resposta do vendedor não coube no campo (dono do produto, 03/11/2026): "reformule a pergunta em
 * outras palavras em vez de repetir". Uma das OUTRAS formas — nenhuma delas é a pergunta de sempre —, escolhida pela
 * mensagem: sem guardar estado (nenhuma migração nesta mudança), duas mensagens diferentes tendem a receber formas
 * diferentes. LIMITE CONHECIDO: duas reformulações seguidas podem cair na mesma forma; a pergunta de sempre nunca volta.
 */
export function outraPergunta(outras: readonly string[], mensagem: string): string {
    let h = 0
    for (const ch of normalizarNome(mensagem)) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0
    return outras[h % outras.length]
}
// ── O RESGATE (dono do produto, 03/11/2026): conversa, não formulário ──
/** O que a lista do resgate mostra de cada levantamento: o nome, a data (de criação, no fuso do Brasil) e o estado. */
/**
 * Uma opção do resgate: o levantamento e o que o DESEMPATA (dono do produto, 18/11/2026: "NÃO PERGUNTE ENDEREÇO"; o agente afunila com o que JÁ
 * TEM) — a cidade (`endereco`, que guarda só a cidade), a data e, no levantamento sem valor, a família e a quantidade de itens.
 */
export type OpcaoDeResgate = { id?: string; nome: string; criado_em: string; estado: string; endereco?: string | null; familias?: string[]; nItens?: number }
export const LIMITE_DO_RESGATE = 3
const FUSO_DO_VENDEDOR = 'America/Sao_Paulo'
/** dd/mm/aaaa no fuso do vendedor; uma data que não se lê sai como "data não lida", nunca como hoje. */
export function dataBR(iso: string): string {
    const d = new Date(iso)
    return Number.isNaN(d.getTime()) ? 'data não lida' : new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO_DO_VENDEDOR, day: '2-digit', month: '2-digit', year: 'numeric' }).format(d)
}
export const estadoPorExtenso = (estado: string) => (estado === EM_MONTAGEM ? 'em montagem' : estado === COMPLETO ? 'completo' : estado.toLowerCase())
/** As opções do resgate: do mais recente ao mais antigo, no máximo LIMITE_DO_RESGATE. */
export function opcoesDeResgate<L extends OpcaoDeResgate>(existentes: readonly L[]): L[] {
    return [...existentes].sort((a, b) => (a.criado_em < b.criado_em ? 1 : a.criado_em > b.criado_em ? -1 : 0)).slice(0, LIMITE_DO_RESGATE)
}
/** O desempate do LEVANTAMENTO: a cidade, a data, a família e, com a família igual, a quantidade de itens (o valor só existe no orçamento). */
export const CRITERIOS_DO_LEVANTAMENTO: readonly CriterioDoDesempate<OpcaoDeResgate>[] = [
    { nome: 'cidade', valor: (o) => (typeof o.endereco === 'string' && o.endereco.trim() ? o.endereco.trim() : null) },
    { nome: 'data', valor: (o) => dataBR(o.criado_em) },
    { nome: 'familia', valor: (o) => (o.familias?.length ? o.familias.join(' e ') : null) },
    { nome: 'itens', valor: (o) => (o.nItens === undefined ? null : `${o.nItens} ${o.nItens === 1 ? 'item' : 'itens'}`) },
]
const linhasDoResgate = (opcoes: readonly OpcaoDeResgate[]) => {
    const criterios = criteriosQueSeparam(opcoes, CRITERIOS_DO_LEVANTAMENTO)
    return opcoes.map((o, k) => `${k + 1}) ${o.nome} — ${[...criterios.map((c) => c.valor(o)).filter((v): v is string => v !== null), estadoPorExtenso(o.estado)].join(', ')}`)
}
const listaDoResgate = (opcoes: readonly OpcaoDeResgate[]) => linhasDoResgate(opcoes).join('\n')
/** A lista numerada; o vendedor responde do jeito dele, e se for novo diz o nome. Nunca "responda: novo X" nem "escreva o nome exatamente". */
export const fraseDoNomeParecido = (nome: string, opcoes: readonly OpcaoDeResgate[]) =>
    `Pelo que você escreveu (“${nome}”), pode ser ${opcoes.length > 1 ? 'um destes levantamentos' : 'este levantamento'}:\n${listaDoResgate(opcoes)}\n`
    + `${opcoes.length > 1 ? 'É algum deles? Me diga qual.' : 'É esse?'} Se for um cliente novo, me diga o nome dele que eu começo.`
/** A mesma lista, em outras palavras — quando a resposta não disse qual é (R2, sem "Não consegui registrar"). */
export const fraseDoResgateEmOutrasPalavras = (nome: string, opcoes: readonly OpcaoDeResgate[]) =>
    `Ainda não entendi de qual levantamento é (“${nome}”). Olha de novo:\n${listaDoResgate(opcoes)}\n`
    + `Pode me dizer o número, o nome do cliente ou a data. Se não for nenhum, me diga o nome do cliente novo.`
/** A confirmação do resgate: uma frase curta, e a conversa segue com o "sim". */
export const fraseDeConfirmarResgate = (o: OpcaoDeResgate) => `Então é o “${o.nome}”, de ${dataBR(o.criado_em)}, certo?`
export const fraseDeConfirmarResgateEmOutrasPalavras = (o: OpcaoDeResgate) =>
    `Só para eu ter certeza: estamos falando do “${o.nome}”, de ${dataBR(o.criado_em)}? Me responde sim ou não.`
/** O "não" à confirmação: a lista volta sem o recusado; sem sobrar nenhum, pergunta o cliente novo. */
export const fraseDoResgateRecusado = (recusado: OpcaoDeResgate, outras: readonly OpcaoDeResgate[]) =>
    outras.length
        ? `Certo, não é o “${recusado.nome}”. Então é qual destes?\n${listaDoResgate(outras)}\nOu, se for um cliente novo, me diga o nome dele.`
        : `Certo, não é o “${recusado.nome}”. Então é um cliente novo? Me diga o nome dele que eu começo.`
export const fraseDoNomeQueJaExiste = (nome: string) =>
    `Já tenho um levantamento “${nome}”. Quer alterar esse? Me diga o que muda. Se for outro cliente, me diga o nome dele.`
export const fraseDeQualEsquadria = (nome: string, nItens: number) =>
    `O levantamento “${nome}” tem ${nItens} itens. Qual deles muda? Diga o número (de 1 a ${nItens}) e o que muda.`
/** Para quem não é admin: a MESMA frase exista ou não o levantamento de outro vendedor. */
export const fraseDeNaoEncontrei = (nome: string) =>
    `Não achei um levantamento seu com o nome “${nome}”. Se for um cliente novo, me diga o nome dele que eu começo; se já existe, me diga de quem é.`
export const fraseDeNaoEncontreiNaEmpresa = (nome: string) =>
    `Não achei um levantamento com o nome “${nome}” na empresa. Se for um cliente novo, me diga o nome dele que eu começo; se já existe, me diga de quem é.`
export const fraseDeQualVendedor = (nome: string, vendedores: string[]) =>
    `O levantamento “${nome}” existe para mais de um vendedor: ${vendedores.join(', ')}. De qual vendedor é? Escreva o nome do levantamento, o do vendedor e o que muda.`
export const fraseDaAlteracaoIncompleta = (nome: string, vendedor: string, pergunta: string) =>
    `A alteração deixaria o levantamento “${nome}”, de ${vendedor}, incompleto — falta: ${pergunta} Mande a alteração com isso junto. Nada foi gravado.`
/**
 * R2: a mensagem não mudou nada — a resposta diz isso, em vez de repetir a pergunta como se nada fosse. Sem "Não consegui registrar" e
 * sem mandar responder numa forma ditada (dono do produto, 03/11/2026); o modelo a redige em outras palavras (`falar`).
 */
export const fraseDeNaoRegistrei = (pergunta: string) => `Essa resposta não me deu o que falta. ${pergunta}`
/** O arquivo que o gerador recusou (06/11/2026): cada recusa nomeada, e o que fazer — nunca uma folha aproximada. */
export const fraseDoArquivoRecusado = (recusas: readonly string[]) =>
    `Não consegui gerar o arquivo do levantamento:\n${recusas.map((r) => `• ${r}`).join('\n')}\nMe diga o que corrigir.`
export const FALHA_NO_ENVIO_DO_ARQUIVO = 'O levantamento foi gravado, mas não consegui enviar o arquivo dele agora. Mande o nome do levantamento de novo para eu reenviar.'
/**
 * O mesmo arquivo de novo, sem mudar nada: não se reenvia; a resposta diz que nada mudou e repete a pergunta. FECHA IGUAL ao envio do arquivo
 * (dono do produto, 26/11/2026, pedido 0035; REFERENCIA_UNICA §2.6): a mesma `CONFERE_O_ARQUIVO`, e por isso sai FIXA, sem o modelo reescrever.
 */
export const FRASE_O_ARQUIVO_NAO_MUDOU = `Essa resposta não mudou nada no levantamento: o arquivo que enviei continua valendo. ${CONFERE_O_ARQUIVO}`
export const fraseDeNaoApliquei = (nome: string) =>
    `Não consegui aplicar o que você pediu no levantamento “${nome}”: o que entendi não é um valor aceito (por exemplo, uma cor, tipologia ou arremate fora da lista). Nada foi alterado. Diga de novo o que muda.`
const milhar = (n: unknown) => (typeof n === 'number' ? new Intl.NumberFormat('pt-BR').format(n) : '?')
/**
 * O NOME de uma esquadria proposta como o vendedor o lê: a descrição da tipologia, resolvida com os módulos que a proposta traz. Nulo quando o
 * motor não a descreve.
 */
export type NomeDaTipologia = (e: Record<string, unknown>) => string | null
/** Os módulos que a proposta traz nas escolhas (`{variavel, opcao}`), para a descrição: só número inteiro. */
const modulosDaProposta = (escolhas: unknown): Record<string, number> => Object.fromEntries((Array.isArray(escolhas) ? escolhas : []).flatMap((x): Array<[string, number]> =>
    (x && typeof x === 'object' && typeof (x as { variavel?: unknown }).variavel === 'string' && typeof (x as { opcao?: unknown }).opcao === 'number'
        ? [[(x as { variavel: string }).variavel, (x as { opcao: number }).opcao]] : [])))
/** O nome pela Detalhe do motor: a quantidade de módulos que ninguém disse não se escreve (ainda não é um item gravado). */
export const nomePelaDetalhe = (detalhe: DetalheDaTipologia): NomeDaTipologia => (e) =>
    descricaoParaOVendedor(detalhe(String(e.tipologia), typeof e.familia === 'string' ? e.familia : null)?.descricao, modulosDaProposta(e.escolhas), 'omite')
/** Uma esquadria proposta, por extenso, com o que foi dito; o que não foi dito não vira texto inventado. */
export const esquadriaPorExtenso = (e: Record<string, unknown>, nomeDe: NomeDaTipologia) => [
    // a descrição resolvida, nunca o código (dono do produto, 24/11/2026, pedido 0023); a tipologia que o motor não descreve não ganha nome inventado
    typeof e.tipologia === 'string' ? nomeDe(e) ?? 'tipologia sem descrição no motor' : 'tipologia não dita',
    e.largura_mm !== undefined || e.altura_mm !== undefined ? `${milhar(e.largura_mm)} x ${milhar(e.altura_mm)} mm` : null,
    typeof e.quantidade === 'number' ? `${e.quantidade} unidade(s)` : null,
    typeof e.cor_perfil === 'string' ? e.cor_perfil : null,
    typeof e.vidro === 'string' ? e.vidro : null,
].filter(Boolean).join(', ')
/**
 * A esquadria que veio ANTES de o vendedor dizer o levantamento não entra num que já existe sem ele
 * confirmar (dono do produto, 26/10/2026: "Confirma antes").
 */
export const fraseDeConfirmarAcrescimo = (nome: string, _nExistentes: number, esquadrias: Array<Record<string, unknown>>) =>
    `Vou acrescentar ${esquadrias.length > 1 ? `${esquadrias.length} itens` : '1 item'} ao levantamento “${nome}”. Confirma? Responda sim para acrescentar, ou diga o nome de outro levantamento.`
/** A mesma confirmação em outras palavras (R2 no roteamento pelo nome, sem "Não consegui registrar"). */
export const fraseDeConfirmarAcrescimoEmOutrasPalavras = (nome: string) =>
    `Para eu acrescentar ao “${nome}”, preciso do seu sim. Se for de outro levantamento, me diga de qual.`
/** O "não" ao apanhado: nada de preço, e a conversa pede o que muda. A pergunta continua em aberto. */
export const fraseDoApanhadoNaoConfirmado = (nome: string) =>
    `Certo, o levantamento “${nome}” não foi confirmado. Diga o que muda — medida, vidro ou quantidade — e eu refaço o apanhado.`
/**
 * 0137: o item proposto é IGUAL a um que já está gravado (tipologia, medidas, quantidade e cor; a família quando dita) — e cada gravado casa uma vez só (`livres` perde o casado).
 */
export function igualAUmGravado(raw: unknown, livres: ItemDoLevantamento[]): boolean {
    if (typeof raw !== 'object' || raw === null) return false
    const r = raw as Record<string, unknown>
    if (typeof r.tipologia !== 'string' || typeof r.largura_mm !== 'number' || typeof r.altura_mm !== 'number' || typeof r.quantidade !== 'number' || typeof r.cor_perfil !== 'string') return false
    const k = livres.findIndex((i) => i.tipologia === r.tipologia && i.largura_mm === r.largura_mm && i.altura_mm === r.altura_mm && i.quantidade === r.quantidade
        && i.cor_perfil !== null && normalizarExpressao(i.cor_perfil) === normalizarExpressao(String(r.cor_perfil))
        && (typeof r.familia !== 'string' || i.familia === null || i.familia === r.familia))
    if (k < 0) return false
    livres.splice(k, 1)
    return true
}

/** 0137: o que foi pedido para acrescentar já está no levantamento — nada foi gravado. */
export const fraseDoQueJaEstaNoLevantamento = (nome: string, quantos: number): string =>
    `${quantos === 1 ? 'Esse item já está' : 'Esses itens já estão'} no levantamento “${nome}”: não acrescentei nada. Se for para ter mais, me diga quantas unidades a mais.`
export const fraseDoAcrescimoRecusado = (nome: string) =>
    `Não acrescentei nada ao levantamento “${nome}”. De qual levantamento é o item? Diga o nome dele.`
/** DEFEITO 3: o remetente autorizado sempre recebe resposta, e ela diz o que falhou. */
export const FALHA_SEM_CHAVE = 'Não consegui processar a sua mensagem: o atendimento por IA está sem a chave de acesso configurada. Avise o administrador.'
export const FALHA_SEM_SALDO = 'Não consegui processar a sua mensagem: a conta do serviço de IA está sem saldo de créditos. Avise o administrador.'
/**
 * A LISTA GRANDE DEMAIS (dono do produto, 24/11/2026): a resposta do modelo foi cortada pelo limite de saída e, pedida a continuação, não fechou.
 * O vendedor lê a VERDADE — não "o serviço de IA não respondeu": a IA respondeu, e a lista não coube. Nada é gravado pela metade.
 */
export const falhaDaListaCortada = (lidas: number): string => (lidas > 0
    ? `Não consegui ler a sua lista inteira: ela é grande demais para uma resposta só, e a leitura parou depois de ${lidas} ${lidas === 1 ? 'item' : 'itens'}. Nada foi gravado. Me mande a lista em duas partes, uma mensagem para cada metade.`
    : 'Não consegui ler a sua lista: ela é grande demais para uma resposta só, e a leitura parou antes do primeiro item. Nada foi gravado. Me mande a lista em duas partes, uma mensagem para cada metade.')
export const FALHA_DA_IA = 'Não consegui processar a sua mensagem: o serviço de IA não respondeu. Nada foi gravado; mande de novo em alguns minutos.'
/** O prazo da 1ª chamada estourou (dono do produto, 04/11/2026: "não consegui processar agora, me mande de novo"). */
export const FALHA_PRAZO_DA_IA = 'Não consegui processar a sua mensagem agora: o serviço de IA demorou demais para responder. Nada foi gravado; me mande de novo.'
export const FALHA_RECUSA = 'Não consegui processar a sua mensagem: o serviço de IA recusou o conteúdo. Nada foi gravado; reescreva a mensagem.'
export const FALHA_DO_BANCO_ANTES = 'Não consegui processar a sua mensagem: houve um erro ao ler o levantamento. Nada foi gravado; mande de novo.'
export const FALHA_DO_BANCO_AO_GRAVAR = 'Não consegui concluir: houve um erro ao gravar o levantamento, e ele pode não ter sido gravado por inteiro. Mande de novo o nome do levantamento e o que muda.'
export const FALHA_NO_CALCULO = 'O levantamento foi gravado, mas houve um erro ao calcular o preço. Mande o nome do levantamento de novo para eu refazer a conta.'

/** Quando o remetente não tem nome nem o employee dele. */
const VENDEDOR_SEM_NOME = '(vendedor sem nome cadastrado)'

// ── A FERRAMENTA — a saída estruturada ──────────────────────────────────────────────────────
/**
 * O que NÃO foi dito é OMITIDO, não `null`: os campos são opcionais e de tipo simples, sem união.
 *
 * SEM `strict` (dono do produto, 05/11/2026). A ferramenta foi `strict: true` até aqui, dentro dos "Schema complexity limits" da API
 * (16 uniões, 24 opcionais somando os esquemas strict do pedido); o `vidro_padrao` (04/11/2026) foi o 24º opcional. O que se mediu com o
 * esquema NO limite: sem `thinking`, a API ficou 45 a 50 s sem responder e devolveu `400 Schema is too complex` — o travamento de 04/11 20:11
 * a 05/11 02:41 em produção; com `thinking: between_tools`, respondeu em 5 s mas a ferramenta veio SEM tipologia, medida, quantidade, cor
 * ou vidro (só `abertura` e uma `familia` inventada), 8 de 8 repetições e os cinco turnos do Jorge Koss (`propostos=0, 0, 1, 0, 0`). A MESMA
 * ferramenta sem `strict` extraiu tudo em 3,7 a 7 s. A validação da entrada já é nossa (`valorValido`, `nomeDaMensagem`, `aberturaDoItem`,
 * as podas de vidro e fornecedor): o `strict` só forçava a gramática. O portão (8) confere que a ferramenta NÃO vai strict.
 */
const texto = { type: 'string' }
const inteiro = { type: 'integer' }
export const FERRAMENTA = {
    name: NOME_DA_FERRAMENTA,
    description: 'Registra o que o vendedor disse nesta mensagem. Chame SEMPRE, uma vez por resposta.',
    input_schema: {
        type: 'object',
        additionalProperties: false,
        required: ['itens'],
        properties: {
            nome: { ...texto, description: 'O nome do levantamento, copiado INTEIRO como o vendedor o escreveu NESTA mensagem (ou na foto ou no PDF dela). Com a pergunta do nome em aberto, o nome que ele respondeu de qualquer jeito ("Geison Silva novo" → Geison Silva). Omita se ele não escreveu.' },
            texto_da_imagem: { ...texto, description: 'SÓ quando a mensagem traz FOTO ou PDF: todo o texto escrito nele, copiado linha a linha como está (nomes, cidade, medidas, vidro). Nunca complete nem corrija. Sem foto nem PDF, omita.' },
            cliente: { ...texto, description: 'O nome do CLIENTE, copiado como o vendedor o escreveu NESTA mensagem (ou na foto ou no PDF dela) (ex.: "Cliente: Geronimo Silva" → Geronimo Silva). O nome do levantamento é o nome do cliente, puro. Omita se ele não escreveu.' },
            novo: { type: 'boolean', description: 'true SÓ quando o vendedor disse explicitamente que é um levantamento novo.' },
            opcao: { ...inteiro, description: 'Quando a pergunta em aberto lista levantamentos ou orçamentos numerados e o vendedor escolheu um deles — pelo número ("o 2"), pela ordem ("o primeiro", "o último"), pelo nome ("é o do Geronimo") ou pela data ("o de ontem") —, o número dele na lista. Senão, omita.' },
            alteracao: { type: 'string', enum: ['alterar', 'acrescentar', 'substituir'], description: 'O que o vendedor DISSE sobre um levantamento que já existe: "alterar" quando pede para MUDAR um item que já está lá (troca, muda, altera, corrige); "acrescentar" quando pede para pôr um item NOVO (acrescenta, adiciona, inclui, mais uma); "substituir" quando pede para TROCAR o levantamento inteiro pelo que mandou (substitui, refaz, vale esta lista). Se ele não disse nenhum dos três, omita.' },
            vendedor: { ...texto, description: 'O nome do VENDEDOR dono do levantamento, copiado como foi escrito NESTA mensagem. Omita se não foi escrito.' },
            vendedor_opcao: { ...inteiro, description: 'Quando a pergunta em aberto lista FUNCIONÁRIOS, numerados, e o vendedor escolheu um deles — pelo número, pelo nome completo ou pela data do cadastro —, o número dele na lista. Senão, omita.' },
            vendedor_do_levantamento: { ...texto, description: 'Quando quem escreve LANÇA o levantamento PARA outro vendedor, dizendo isso sobre o VENDEDOR ("é do Cristiano", "é para o Cristiano", "o vendedor é o Cristiano", "vendedor: Cristiano", "lança para o Cristiano"): o nome dele, copiado como foi escrito NESTA mensagem. NUNCA o nome do CLIENTE, nem um nome solto ("levantamento do João" é o cliente João). Omita se não foi dito.' },
            dados_do_cliente: {
                type: 'object',
                additionalProperties: false,
                description: 'Os dados do cliente e da obra, SÓ os que o vendedor escreveu NESTA mensagem (ou na foto ou no PDF dela), copiados. Omita o que não foi dito.',
                properties: {
                    telefone: texto, email: texto, edificacao: { ...texto, description: 'O tipo da edificação, como dito (casa, sobrado, prédio...).' },
                    endereco: { ...texto, description: 'A cidade da obra (ou o endereço), copiada como foi escrita.' }, obs_obra: { ...texto, description: 'Uma observação da OBRA, copiada.' },
                    data_entrega: { ...texto, description: 'A data de entrega dita, como AAAA-MM-DD (o vendedor escreve 27/11/26 → 2026-11-27).' },
                },
            },
            condicoes: {
                type: 'object',
                additionalProperties: false,
                description: 'As condições comerciais que o vendedor DISSE NESTA mensagem (comissão, reserva técnica, lucro). NUNCA invente, NUNCA use o cadastro: só o número dito. Omita o que não foi dito.',
                properties: {
                    comissao_percentual: { type: 'number' }, comissao_modo: { type: 'string', enum: ['PROPORCIONAL', 'CONGELADA'] },
                    reserva_tecnica_percentual: { type: 'number' }, reserva_tecnica_responsavel: { ...texto, description: 'Quem recebe a reserva técnica (o arquiteto, o decorador), copiado.' },
                    lucro_projetado_percentual: { type: 'number' },
                },
            },
            remover: { type: 'array', items: inteiro, description: 'Os NÚMEROS dos itens que o vendedor pediu para EXCLUIR/REMOVER/TIRAR do levantamento ("excluir item 5", "tira o 3 e o 4"). Cada instrução vale por conta própria. Omita se ele não pediu.' },
            vidro_de_todos: { ...texto, description: 'O vidro que o vendedor deu PARA TODOS os itens que ainda estão sem vidro ("todos incolor 6 mm", "todos com vidro 8mm"), copiado como ele escreveu, sem acrescentar têmpera, cor ou palavra que ele não disse. Omita se ele não disse "todos".' },
            serie_de_todos: { ...texto, description: 'SÓ na CORREÇÃO de um levantamento que já existe: a SÉRIE que o vendedor disse para TODOS os itens ("Série 40, exceto item 5 e 10" → 40; os itens da exceção levam a deles em itens[].serie), só o número. Omita se ele não disse.' },
            confirma: { type: 'boolean', description: 'Só quando a pergunta em aberto pede confirmação: true se o vendedor confirmou, false se negou. Senão, omita.' },
            itens: {
                type: 'array',
                description: 'As esquadrias ditas NESTA mensagem, com SÓ os campos ditos. Vazio se nenhuma.',
                items: {
                    type: 'object',
                    additionalProperties: false,
                    properties: {
                        ordem: { ...inteiro, description: 'O número da esquadria, SÓ quando o vendedor disse qual é.' },
                        tipologia: texto, largura_mm: inteiro, altura_mm: inteiro, quantidade: inteiro, cor_perfil: texto,
                        modulos_horizontais: { ...inteiro, description: 'SÓ quando a linha DESTE item escreve quantos módulos HORIZONTAIS ele tem ("com 03 módulos horizontais"): o número escrito. Omita se não está escrito.' },
                        modulos_verticais: { ...inteiro, description: 'SÓ quando a linha DESTE item escreve quantos módulos VERTICAIS ele tem ("e 05 módulos verticais"): o número escrito. Omita se não está escrito.' },
                        vidro: { ...texto, description: 'O vidro COMO o vendedor o escreveu NESTA mensagem ("vidro 4mm" → vidro 4mm), sem acrescentar têmpera, cor ou qualquer palavra que ele não disse. Omita se ele não disse. O CABEÇALHO DO BLOCO vale para as linhas abaixo dele: em "Janelas PVC Amadeirado Vidro DUPLO" seguido de linhas de medida, cada um desses itens tem o vidro "Vidro DUPLO" (copiado do cabeçalho), até o próximo cabeçalho. A composição com três números e "/" ("6/9/6") é o vidro DUPLO — vidro de 6 mm + câmara de ar de 9 mm + vidro de 6 mm —: copie a composição inteira como ele escreveu; o tipo ou a cor dita junto ("6/9/6 temperado", "6/9/6 fumê") é do SEGUNDO vidro, e o primeiro é incolor comum; sem cor dita, o duplo é incolor, e a cor não se pergunta.' },
                        vidro_padrao: { ...texto, description: 'SÓ quando o vendedor NÃO disse o vidro desta esquadria e a instrução da categoria VIDRO, ou o padrão do AMBIENTE dela, define um padrão: o padrão, copiado de lá. Senão, omita.' },
                        // A CORREÇÃO EM CAMPOS (21/12/2026, o aplicador): o código acha a irmã no motor com o que foi pedido (`aplicador.ts`)
                        serie: { ...texto, description: 'SÓ na CORREÇÃO de um levantamento que já existe: a SÉRIE que o vendedor disse PARA ESTE ITEM ("item 5 e 10 que serão 65" → 65 nos itens 5 e 10), só o número. Omita se ele não disse a série deste item.' },
                        extras: { type: 'array', items: { type: 'string', enum: ['persiana'] }, description: 'SÓ na CORREÇÃO: ["persiana"] quando o vendedor disse que ESTE item tem persiana (integrada). "Itens 1 a 3 com persiana" → nos itens 1, 2 e 3. Omita se ele não disse.' },
                        abertura: { type: 'string', enum: ['porta', 'janela'], description: 'A PALAVRA que o vendedor usou para esta esquadria: "porta" (também porta-janela e porta janela) ou "janela". SÓ se ele a escreveu; senão, omita.' },
                        fornecedor: { ...texto, description: 'O nome do FORNECEDOR como está na lista, SÓ quando o vendedor disse de qual fornecedor é a tipologia.' },
                        familia: { ...texto, description: 'A FAMÍLIA (ex.: PVC, Alumínio) como está na lista, SÓ quando o vendedor disse de qual família é a tipologia.' },
                        ambientes: {
                            type: 'array',
                            description: 'Os AMBIENTES desta esquadria e quantas unidades vão em cada um, SÓ como o vendedor disse NESTA mensagem ("2 no quarto e 1 na sala") ou como está no croqui (planta baixa) dela: o nome do cômodo copiado como está escrito, e a quantidade de aberturas desta esquadria nele. Omita se não foi dito.',
                            items: { type: 'object', additionalProperties: false, required: ['ambiente', 'quantidade'], properties: { ambiente: texto, quantidade: inteiro } },
                        },
                        obs: { ...texto, description: 'Uma observação DESTA esquadria que o vendedor escreveu NESTA mensagem, copiada. Omita se não houver.' },
                    },
                },
            },
            escolhas: {
                type: 'array',
                description: 'Só o arremate ou o fechamento que o vendedor disse NESTA mensagem, em palavras: o CÓDIGO da variável e o NÚMERO da opção que corresponde. Vazio se ele não disse.',
                // os dois são obrigatórios na escolha (03/11/2026): a escolha sem um deles era descartada de qualquer jeito (e, enquanto a
                // ferramenta foi strict, o limite de 24 opcionais precisava de lugar para a `opcao` do resgate)
                items: { type: 'object', additionalProperties: false, required: ['variavel', 'opcao'], properties: { variavel: texto, opcao: inteiro } },
            },
            opcoes_de: {
                type: 'array',
                description: 'O CÓDIGO das variáveis cujas opções o vendedor pediu para ver, ou que ele quer trocar sem dizer por qual.',
                items: texto,
            },
            pergunta: {
                type: 'object',
                additionalProperties: false,
                description: 'Só quando a pergunta em aberto é sobre um CAMPO e você precisa reformulá-la: duas tipologias possíveis, ou a tipologia que ainda não dá para concluir — então pergunte em linguagem de obra o que falta (janela ou porta, como abre), nunca "qual a tipologia" — e nunca o que tem natural (folhas, módulos, persiana, bandeira, peitoril).',
                properties: { campo: { type: 'string', enum: [...CAMPOS_DA_ESQUADRIA] }, texto },
            },
        },
    },
}

/**
 * A ferramenta ENVIADA: a de cima e mais a `fala` (21 opcionais, dentro dos 24). Desde o prompt base (03/11/2026) ela vale
 * para TODA empresa — "a frase de abertura passa a valer para TODA empresa, já que todas terão o base. Mantenha o filtro
 * que derruba qualquer frase com número." Antes, só com contexto.
 */
export const FERRAMENTA_COM_FALA = {
    ...FERRAMENTA,
    input_schema: { ...FERRAMENTA.input_schema, properties: { ...FERRAMENTA.input_schema.properties, fala: { ...texto, description: DESCRICAO_DA_FALA } } },
}

type ContextoDoPrompt = {
    /** Os textos dos agentes, lidos do catálogo (0135): o prompt base e as duas partes do agente de levantamento. */
    agentes: TextosDosAgentes
    /** O contexto da empresa, ou null — e null é o prompt base sozinho, sem o bloco da empresa. */
    contexto: string | null
    candidatos: readonly CandidatoDeTipologia[]
    /**
     * A ÁRVORE DE LINHAS E SÉRIES no lugar da lista (bloco 3, 16/12/2026): com foto ou PDF, o modelo não recebe a lista de tipologias — lê e
     * copia; o código escolhe a tipologia pela linha da ficha. Nula fora da foto e do PDF (a lista vai como antes).
     */
    arvore?: readonly string[] | null
    /** A conta tem mais de uma família: cada linha diz a família (e o fornecedor do motor), e a regra da família entra. */
    variasFamilias: boolean
    cores: readonly string[]
    montagem: { nome: string; itens: Array<Omit<ItemDoLevantamento, 'familia' | 'motor_id'>> } | null
    perguntaEmAberto: string | null
    /** A data de hoje (dd/mm/aaaa), só quando a pergunta em aberto lista levantamentos com data: "o de ontem" precisa dela. */
    hoje: string | null
    /** As escolhas de arremate de cada tipologia com as abas: código e números, só para a LLM. */
    escolhasPorTipologia: Array<{ tipologia: string; linhas: string[] }>
    /** As variáveis SEM PADRÃO de cada tipologia (06/11/2026): código e descrição, só para a LLM; vazia, nenhuma seção. */
    variaveisSemPadraoPorTipologia: Array<{ tipologia: string; linhas: string[] }>
    /** As instruções das categorias PREENCHIDAS (03/11/2026); vazia, nenhuma seção. */
    instrucoes: readonly InstrucaoDaCategoria[]
    /** O padrão por ambiente da empresa, só as linhas preenchidas (08/12/2026). */
    padroesDeAmbiente: readonly PadraoDoAmbiente[]
    /** A instrução da etapa CORRENTE de cada família (a de GERAR_LEVANTAMENTO), só as preenchidas (04/11/2026); vazia, nenhuma seção. */
    instrucoesDasEtapas: readonly InstrucaoDaEtapa[]
    /** A DESCRIÇÃO da etapa corrente, do catálogo (20261120000001), só as escritas; vazia, nenhuma seção. */
    descricoesDasEtapas: readonly InstrucaoDaEtapa[]
    /** Os textos da empresa do CAMINHO ATIVO, por família e por fornecedor (20261121000003), só os escritos; vazia, nenhuma seção. */
    textosDoCaminho: readonly TextoDoCaminho[]
    /** O que o ciclo de consulta enxerga (08/12/2026; o único agente desde 09/12/2026): o catálogo inteiro e as cores DESTA empresa, lidos pelo servidor. */
    consulta: DadosDaConsulta
}

/** Como o modelo lê os limites compactos da lista (05/11/2026): a sigla, a faixa, os unilaterais, e o que a ausência quer dizer. */
/**
 * O CAMINHO na lista de tipologias (dono do produto, 15/12/2026): "Fornecedor, linha, série e tipologia. [...] Se a pessoa chegar e trazer a
 * tipologia, ou se o agente tiver alguma dúvida, [...] ele já consegue identificar com brevidade." O caminho só orienta a busca: não escolhe.
 */
export const INSTRUCAO_DO_CAMINHO = 'O caminho é a organização do catálogo do fornecedor: linha › série (alumínio) ou só a linha (PVC); INDEPENDENTES é o que não tem linha. Quando o vendedor disser a linha ou a série ("Belíssima 40", "linha 30", "Europa 60"), procure entre as tipologias desse caminho; quando ele disser o código, o caminho diz de qual linha e série ela é. O caminho sozinho NUNCA escolhe a tipologia.'
export const LEGENDA_DOS_LIMITES = 'limites em mm: L largura, A altura; "A 388-2439" é a faixa, "≥" só o mínimo, "≤" só o máximo; sem L ou sem A, o arquivo não traz o limite'
/**
 * A INSTRUÇÃO DA FOTO E DO PDF SEM A LISTA (bloco 3, dono do produto, 16/12/2026): o levantamento é a leitura do que foi recebido, sem critério
 * nem motor; a tipologia, o código escolhe pela linha da ficha (o texto da imagem), dentro da linha e da série ditas.
 */
export const INSTRUCAO_SEM_A_LISTA = 'FOTO OU PDF: a lista de tipologias NÃO vem nesta mensagem. NÃO preencha `tipologia` nem `escolhas`: o sistema escolhe a tipologia pela linha que você copiar. '
    + 'Em texto_da_imagem copie cada item como está escrito (a coluna marcada, o que está escrito na linha, a linha e a série); em cada item preencha só o que foi lido: '
    + 'quantidade, largura e altura em mm, cor, vidro, ambiente. Diga a LINHA e a SÉRIE como a ficha ou o vendedor as dizem, usando os nomes abaixo quando casarem.'
export type SistemaDoPedido = { estavel: string; volatil: string }
/**
 * O sistema em DOIS blocos (05/11/2026): o ESTÁVEL — igual entre as chamadas da mesma conta enquanto o catálogo e a base de conhecimento não
 * mudam: o prompt base, as regras, a lista de tipologias, as cores, as escolhas, as instruções e o contexto da empresa — e o VOLÁTIL, que muda
 * a cada mensagem: a montagem, a data e a pergunta em aberto. O estável vai marcado para o cache; o volátil vem depois dele.
 */
function sistema(c: ContextoDoPrompt): SistemaDoPedido {
    const doProduto = [
        // o PROMPT BASE abre o sistema de toda empresa (03/11/2026); o contexto da empresa vai no FIM. O texto vem do catálogo de agentes (0135)
        c.agentes.base,
        '',
        // O TEXTO DO AGENTE mora no catálogo (aba Agentes, 0135): o código só lê. A parte de antes da linha da família e a de depois
        c.agentes.levantamentoAntes,
        ...(c.variasFamilias ? ['- familia e fornecedor: a mesma tipologia pode estar no motor de mais de uma família da empresa. SÓ o que o vendedor disse — a família, o fornecedor, ou os dois —, escrito EXATAMENTE como está na lista. NUNCA escolha sozinho.'] : []),
        c.agentes.levantamentoDepois,
        `- fala: uma frase sua para abrir a resposta, no tom da empresa (o contexto dela, quando houver), até ${LIMITE_DA_FALA} caracteres. SEM número nenhum — nem em algarismo, nem por extenso, nem valor em reais. NÃO fale de valor, preço, cálculo ou orçamento, nem explique como o sistema funciona. Se não tiver o que dizer, omita.`,
        `- Responda SEMPRE chamando a ferramenta ${NOME_DA_FERRAMENTA}, uma vez.`,
        // o CICLO DE CONSULTA (08/12/2026; o único agente desde 09/12/2026): é do PRODUTO, igual para toda empresa — fica antes da parte da empresa (o prefixo do cache)
        '', INSTRUCAO_DO_CICLO,
        '',
        // A FOTO E O PDF SEM A LISTA (bloco 3, 16/12/2026): a árvore de linhas e séries e a instrução; a tipologia é do código
        ...(c.arvore ? [INSTRUCAO_SEM_A_LISTA, ...(c.arvore.length ? ['Linhas e séries dos fornecedores da empresa:', ...c.arvore] : [])] : [
            // a lista ENXUTA (05/11/2026): a descrição sem a linha de produto no fim, e os limites compactos — o cabeçalho diz como lê-los
            c.variasFamilias
                ? `Tipologias dos motores das famílias da empresa (código | descrição | tipo | ${LEGENDA_DOS_LIMITES} | família | fornecedor${c.candidatos.some((x) => x.caminho) ? ' | caminho' : ''}):`
                : `Tipologias do motor da família da empresa (código | descrição | tipo | ${LEGENDA_DOS_LIMITES}${c.candidatos.some((x) => x.caminho) ? ' | caminho' : ''}):`,
            // o caminho do organograma (15/12/2026): só quando alguma tipologia o tem — sem ele, a lista e o cabeçalho são os de antes
            ...(c.candidatos.some((x) => x.caminho) ? [INSTRUCAO_DO_CAMINHO] : []),
            ...(c.candidatos.length ? c.candidatos.map((x) => linhaDoCandidato(x, c.variasFamilias)) : ['(nenhuma)']),
        ]),
        '',
        `Cores da empresa (cor_perfil): ${c.cores.length ? c.cores.join(', ') : '(nenhuma)'}`,
        '',
        // AS ESCOLHAS SÓ ONDE O MODELO AS PREENCHE (21/12/2026, o prompt em blocos): na foto e no PDF a instrução manda NÃO preencher `escolhas`
        // (`INSTRUCAO_SEM_A_LISTA`) — o bloco (6,7 mil caracteres medidos) era ruído; no texto e no áudio, vai como antes
        ...(c.arvore ? [] : [
            'Escolhas de arremate e de fechamento (USO INTERNO — código = descrição: número = opção). Cada linha de opções vai UMA vez, com o número entre colchetes; a tipologia diz quais usa:',
            ...opcoesDeArremateNoPrompt(c.escolhasPorTipologia),
            // as variáveis sem padrão (06/11/2026): só quando alguma tipologia tem — nenhuma linha quando não há
            ...variaveisSemPadraoNoPrompt(c.variaveisSemPadraoPorTipologia),
        ]),
        // a instrução de cada categoria preenchida (03/11/2026): nenhuma linha quando não há
        ...(c.instrucoes.length ? ['', ...blocoDasInstrucoes(c.instrucoes)] : []),
        // o padrão por ambiente da empresa (08/12/2026): só as linhas preenchidas — nenhuma linha quando não há
        ...(c.padroesDeAmbiente.length ? ['', ...blocoDosPadroesDeAmbiente(c.padroesDeAmbiente)] : []),
        // a instrução da etapa corrente (04/11/2026): só a da etapa que fala com o modelo, só quando preenchida — nenhuma linha quando não há
        ...(c.instrucoesDasEtapas.length ? ['', ...blocoDasInstrucoesDasEtapas(c.instrucoesDasEtapas, c.variasFamilias)] : []),
        // a descrição da etapa corrente, do catálogo (20261120000001): só quando escrita — nenhuma linha quando não há
        ...(c.descricoesDasEtapas.length ? ['', ...blocoDasDescricoesDasEtapas(c.descricoesDasEtapas, c.variasFamilias)] : []),
        // os textos da empresa do CAMINHO ATIVO (por família e por fornecedor, 20261121000003): só os escritos — nenhuma linha quando não há
        ...(c.textosDoCaminho.length ? ['', ...blocoDosTextosDoCaminho(c.textosDoCaminho)] : []),
    ].join('\n')
    // o contexto da empresa vai no FIM do estável, DEPOIS do base: o que vem antes é o mesmo para toda empresa
    const estavel = c.contexto === null ? doProduto : `${doProduto}\n\n${blocoDoContexto(c.contexto).join('\n')}`
    // o VOLÁTIL (05/11/2026): o que muda a cada mensagem vem por último, fora do prefixo cacheado — a regra "Pergunta em aberto (quando houver, no fim)" é literal
    const volatil = [
        c.montagem
            ? `Levantamento em montagem: “${c.montagem.nome}”, esquadrias (null = ainda não dito): ${JSON.stringify(c.montagem.itens)}`
            : 'Levantamento em montagem: nenhum.',
        ...(c.hoje ? [`Hoje é ${c.hoje}.`] : []),
        ...(c.perguntaEmAberto ? [`Pergunta em aberto: ${c.perguntaEmAberto}`] : []),
    ].join('\n')
    return { estavel, volatil }
}

// ── A LLM ───────────────────────────────────────────────────────────────────────────────────
type ResultadoDaLlm =
    | { tipo: 'ok'; proposta: Record<string, unknown> }
    | { tipo: 'sem-saldo' | 'erro-da-llm' | 'recusa' | 'sem-proposta' | 'prazo-esgotado' | 'midia-recusada'; detalhe: string }
    /** Cortada em `max_tokens` mesmo depois das continuações: `lidas` são as esquadrias que vieram inteiras (nenhuma é gravada). */
    | { tipo: 'lista-cortada'; detalhe: string; lidas: number }
/** UMA chamada: o resultado, ou `cortada` (parou em `max_tokens` sem fechar a ferramenta) com as esquadrias que vieram inteiras. */
type ResultadoDeUmaChamada = ResultadoDaLlm | { tipo: 'cortada'; itens: Array<Record<string, unknown>>; detalhe: string }
    /** ETAPA 2: o modelo pediu consultas antes de propor — os blocos da resposta (raciocínio intacto) e as chamadas de consulta. */
    | { tipo: 'consulta'; blocos: Array<Record<string, unknown>>; chamadas: Array<{ id: string; name: string; input: unknown }> }
/** Uma rodada do ciclo de consulta: a resposta do modelo e os resultados, como vão de volta à API. */
type MensagemDoCiclo = { role: 'user' | 'assistant'; content: Array<Record<string, unknown>> }

/** Sem saldo: 402 `billing_error`, ou o 400 com "credit balance" que a API também já devolveu. */
function ehSemSaldo(status: number, erro: { type?: unknown; message?: unknown } | undefined): boolean {
    if (status === 402 || erro?.type === 'billing_error') return true
    return status === 400 && typeof erro?.message === 'string' && /credit balance/i.test(erro.message)
}

/** A mensagem de um 4xx: mascarada (a chave entre os segredos), sem aspas nem quebras, e SÓ DEPOIS cortada. */
const MAXIMO_DA_MENSAGEM_NO_LOG = 300
function mensagemParaOLog(mensagem: unknown, chave: string): string {
    if (typeof mensagem !== 'string') return '-'
    return paraOLog(mensagem, [chave]).replace(/["\r\n]+/g, ' ').slice(0, MAXIMO_DA_MENSAGEM_NO_LOG)
}

const tokens = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)

/**
 * O PRAZO da 1ª chamada (dono do produto, 04/11/2026): 45 s. Medido em 03/11: 2,2 a 7,4 s nas mensagens seguintes, 11,8 e 21,2 s na
 * primeira mensagem de uma sessão; em 04/11 uma delas passou de 49 s e a função morreu aos 60 s. Estourado, o vendedor recebe
 * `FALHA_PRAZO_DA_IA` e a linha `[IA]` sai ANTES do fim do turno, com o motivo.
 */
// 90 s desde 22/12/2026: aos 45 s a resposta do vendedor à ficha (série, item 11, persiana — o modelo pensa 2 a 4 mil tokens nela) se perdia
// por prazo-esgotado em 4 de 7 avaliações; os 45 s eram de quando a função morria aos 60 s, e a rota tem 300 s desde 04/11/2026
export const PRAZO_DA_PRIMEIRA_CHAMADA_MS = 90_000

/**
 * A 1ª CHAMADA, COM A CONTINUAÇÃO DA LISTA CORTADA (dono do produto, 24/11/2026): `stop_reason=max_tokens` nunca vira "não respondeu". As
 * esquadrias que vieram inteiras são guardadas, a conversa pede SÓ as que faltam e junta as partes na ordem; os outros campos valem os da
 * chamada que fechou. O prazo de 45 s é o da chamada INTEIRA, continuações incluídas; os tokens de todas somam na medida.
 */
async function chamarLlm(chave: string, mensagem: string, contexto: ContextoDoPrompt, medida: MedidaDaIa, historico: readonly MensagemDoHistorico[], anexo: AnexoParaOModelo | null = null): Promise<ResultadoDaLlm> {
    const inicio = Date.now()
    const guardadas: Array<Record<string, unknown>> = []
    const soma = { entrada: null as number | null, saida: null as number | null, raciocinio: null as number | null }
    const somar = (a: number | null, b: number | null) => (a === null && b === null ? null : (a ?? 0) + (b ?? 0))
    const fechar = <R extends ResultadoDaLlm>(r: R, continuacoes: number): R => {
        medida.entrada = soma.entrada; medida.saida = soma.saida; medida.raciocinio = soma.raciocinio
        medida.ms = Date.now() - inicio
        if (continuacoes > 0) medida.continuacoes = continuacoes
        return r
    }
    // o CICLO DE CONSULTA (etapa 2, 08/12/2026): as rodadas de consulta desta mensagem, na ordem; vazio no modo atual
    const rodadas: MensagemDoCiclo[] = []
    let consultas = 0
    for (let volta = 0; ; volta++) {
        const restante = PRAZO_DA_PRIMEIRA_CHAMADA_MS - (Date.now() - inicio)
        const r = await umaChamadaALlm(chave, mensagem, contexto, medida, historico, anexo, guardadas.length === 0 && volta === 0 ? null : guardadas.length, restante, rodadas)
        soma.entrada = somar(soma.entrada, medida.entrada); soma.saida = somar(soma.saida, medida.saida); soma.raciocinio = somar(soma.raciocinio, medida.raciocinio)
        if (r.tipo === 'consulta') {
            consultas += 1
            medida.consultas = consultas
            const dados = contexto.consulta
            const ultima = consultas >= RODADAS_DE_CONSULTA
            const resultados: Array<Record<string, unknown>> = r.chamadas.map((ch) => {
                const res = executarConsulta(ch.name, ch.input, dados)
                return { type: 'tool_result', tool_use_id: ch.id, content: res.texto, ...(res.erro ? { is_error: true } : {}) }
            })
            rodadas.push({ role: 'assistant', content: r.blocos }, { role: 'user', content: ultima ? [...resultados, { type: 'text', text: AVISO_DA_ULTIMA_RODADA }] : resultados })
            // a rodada de consulta não é continuação da lista cortada: o contador das continuações não anda
            volta -= 1
            if (consultas > RODADAS_DE_CONSULTA) return fechar({ tipo: 'sem-proposta', detalhe: `consultas=${consultas} sem_registro=sim` }, 0)
            if (PRAZO_DA_PRIMEIRA_CHAMADA_MS - (Date.now() - inicio) <= PRAZO_ATE_OS_CABECALHOS_MS) return fechar({ tipo: 'prazo-esgotado', detalhe: `limite_ms=${PRAZO_DA_PRIMEIRA_CHAMADA_MS} consultas=${consultas}` }, 0)
            continue
        }
        if (r.tipo === 'ok') {
            // as partes juntas, na ordem: as guardadas das respostas cortadas e as desta
            if (guardadas.length > 0) r.proposta.itens = [...guardadas, ...(Array.isArray(r.proposta.itens) ? r.proposta.itens : [])]
            return fechar(r, volta)
        }
        if (r.tipo !== 'cortada') return fechar(r, volta)
        guardadas.push(...r.itens)
        // sem continuação que reste, ou sem prazo para outra: a verdade — a lista não coube
        const semPrazo = PRAZO_DA_PRIMEIRA_CHAMADA_MS - (Date.now() - inicio) <= PRAZO_ATE_OS_CABECALHOS_MS
        if (volta >= CONTINUACOES_DA_LISTA_CORTADA || semPrazo) {
            return fechar({ tipo: 'lista-cortada', lidas: guardadas.length, detalhe: `stop_reason=max_tokens continuacoes=${volta} lidas=${guardadas.length}${semPrazo && volta < CONTINUACOES_DA_LISTA_CORTADA ? ' sem_prazo=sim' : ''}` }, volta)
        }
    }
}

/** UMA chamada ao modelo. `guardadas` (só na continuação) é quantas esquadrias as respostas cortadas já trouxeram inteiras; `prazoMs`, o que resta do prazo geral. */
async function umaChamadaALlm(chave: string, mensagem: string, contexto: ContextoDoPrompt, medida: MedidaDaIa, historico: readonly MensagemDoHistorico[], anexo: AnexoParaOModelo | null, guardadas: number | null, prazoMs: number,
    rodadas: readonly MensagemDoCiclo[] = []): Promise<ResultadoDeUmaChamada> {
    const inicio = Date.now()
    // o prazo GERAL (45 s) vale para a chamada inteira: as tentativas, a leitura do corpo em fluxo e as continuações da lista cortada
    const limite = prazo(Math.max(1, prazoMs))
    // a continuação (24/11/2026): a MESMA mensagem, com o aviso de quantas esquadrias já estão guardadas — o modelo devolve só as que faltam
    const continuacao = guardadas === null ? [] : [{ type: 'text' as const, text: instrucaoDaContinuacao(guardadas) }]
    // a medida é DESTA chamada: quem soma as continuações é quem chama (sem isto, a chamada que falha antes do `usage` repetiria a anterior)
    medida.entrada = null; medida.saida = null; medida.raciocinio = null
    const s = sistema(contexto)
    const corpoDoPedido = JSON.stringify({
        // O MODELO POR CONTA entraria aqui, junto do teto: hoje não há coluna para ele —
        // `orcamentista_config.modelo` é o modelo de ATENDIMENTO (ver `modelo-da-ia.ts`).
        // o modelo pelo que chega (21/12/2026): texto no Haiku, foto ou PDF no Sonnet — ver `modeloDaPrimeiraChamada`
        model: modeloDaPrimeiraChamada(anexo !== null),
        // o teto é o MÁXIMO DO MODELO (24/11/2026): a lista do vendedor não é cortada por uma constante nossa — ver `pedido-ao-modelo.ts`
        max_tokens: MAX_TOKENS_DA_PRIMEIRA_CHAMADA,
        // SEM `thinking` (dono do produto, 05/11/2026): o `between_tools` do #226 saiu — medido com a ferramenta sem strict, a chamada sem o
        // parâmetro respondeu em 3,7 s com ~400 tokens de saída, contra 7 s e ~700 com ele. O `effort` low fica; o teto e o cache também
        // o modo novo (etapa 1 do plano, 08/12/2026) raciocina mais; desligado por padrão — ver `agente-novo.ts`
        output_config: { effort: esforcoDaPrimeiraChamada(anexo !== null) },
        // EM FLUXO (05/11/2026): os cabeçalhos chegam quando a API aceita o pedido, não quando termina de gerar
        stream: true,
        // o sistema em dois blocos: o estável marcado para o cache, o volátil depois (05/11/2026)
        system: blocosDoSistema(s.estavel, s.volatil),
        // a `fala` vale para toda empresa (03/11/2026); o filtro de número continua derrubando a que traz número
        // com o ciclo de consulta (etapa 2), as ferramentas SÓ DE LEITURA vão junto; sem ele, só a de sempre
        tools: [FERRAMENTA_COM_FALA, ...FERRAMENTAS_DE_CONSULTA],
        tool_choice: { type: 'auto' },
        // o HISTÓRICO da conversa (03/11/2026): as últimas mensagens, já sem dinheiro e cortadas; a desta vez por último
        // A FOTO OU O PDF (18/11/2026): o bloco antes do texto, com a instrução de não adivinhar número; sem anexo, o texto puro, como sempre
        // AS RODADAS DO CICLO (etapa 2) vêm depois da mensagem, como a API as devolveu; a continuação da lista cortada entra então na ÚLTIMA delas
        messages: rodadas.length === 0
            ? [...historico, { role: 'user', content: anexo ? [...(anexo.extras ?? []), anexo.bloco, { type: 'text', text: anexo.instrucao }, { type: 'text', text: mensagem }, ...continuacao]
                : continuacao.length ? [{ type: 'text', text: mensagem }, ...continuacao] : mensagem }]
            : [...historico, { role: 'user', content: anexo ? [...(anexo.extras ?? []), anexo.bloco, { type: 'text', text: anexo.instrucao }, { type: 'text', text: mensagem }] : mensagem },
                ...rodadas.slice(0, -1), { ...rodadas[rodadas.length - 1], content: [...rodadas[rodadas.length - 1].content, ...continuacao] }],
    })
    let r: Response | null = null
    let corpo: Record<string, unknown> | null
    // ATÉ OS CABEÇALHOS: 10 s por tentativa, duas tentativas (05/11/2026). O abort da primeira derruba o socket dela; a segunda abre outro
    for (let tentativa = 1; tentativa <= TENTATIVAS_DA_PRIMEIRA_CHAMADA; tentativa++) {
        medida.tentativas = tentativa
        const cabecalhos = prazo(PRAZOS_ATE_OS_CABECALHOS_MS[tentativa - 1] ?? PRAZO_ATE_OS_CABECALHOS_MS)
        try {
            r = await fetch(URL_DA_API_ANTHROPIC, {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-api-key': chave, 'anthropic-version': VERSAO_DA_API_ANTHROPIC },
                // o prazo geral vale para a conexão E para a leitura do corpo; o dos cabeçalhos só até a resposta começar
                signal: AbortSignal.any([limite.signal, cabecalhos.signal]),
                body: corpoDoPedido,
            })
            cabecalhos.limpar()
            break
        } catch (e) {
            cabecalhos.limpar()
            if (limite.estourou()) { medida.ms = Date.now() - inicio; limite.limpar(); return { tipo: 'prazo-esgotado', detalhe: `limite_ms=${PRAZO_DA_PRIMEIRA_CHAMADA_MS} tentativas=${tentativa}` } }
            if (cabecalhos.estourou()) {
                if (tentativa < TENTATIVAS_DA_PRIMEIRA_CHAMADA) continue
                medida.ms = Date.now() - inicio; limite.limpar()
                return { tipo: 'prazo-esgotado', detalhe: `limite_ms=${PRAZO_DA_PRIMEIRA_CHAMADA_MS} sem_cabecalhos_ms=${PRAZOS_ATE_OS_CABECALHOS_MS.slice(0, tentativa).join('+')} tentativas=${tentativa}` }
            }
            medida.ms = Date.now() - inicio; limite.limpar()
            return { tipo: 'erro-da-llm', detalhe: `excecao=${e instanceof Error ? e.name : 'desconhecida'} tentativas=${tentativa}` }
        }
    }
    if (!r) { limite.limpar(); return { tipo: 'erro-da-llm', detalhe: 'sem-resposta' } }
    medida.cabecalhosMs = Date.now() - inicio
    medida.requestId = r.headers.get('request-id')
    if (!r.ok) {
        // o erro da API vem em JSON mesmo com stream pedido; o corpo que não é JSON segue nulo e o status decide
        corpo = (await r.json().catch((): null => null)) as Record<string, unknown> | null
    } else {
        try {
            const lido = await lerFluxo(r.body, inicio)
            medida.primeiroTokenMs = lido.primeiroTokenMs
            if (lido.mensagem.erro) {
                medida.ms = Date.now() - inicio; limite.limpar()
                const tipoDoErro = lido.mensagem.erro.type
                return { tipo: 'erro-da-llm', detalhe: `fluxo=erro tipo=${typeof tipoDoErro === 'string' ? tipoDoErro : '-'}` }
            }
            corpo = { stop_reason: lido.mensagem.stop_reason, usage: lido.mensagem.usage, content: lido.mensagem.content }
        } catch {
            medida.ms = Date.now() - inicio
            limite.limpar()
            if (limite.estourou()) return { tipo: 'prazo-esgotado', detalhe: `limite_ms=${PRAZO_DA_PRIMEIRA_CHAMADA_MS} cabecalhos_ms=${medida.cabecalhosMs} corpo=interrompido` }
            return { tipo: 'erro-da-llm', detalhe: 'fluxo=interrompido' }
        }
    }
    limite.limpar()
    medida.ms = Date.now() - inicio
    const uso = (corpo?.usage ?? null) as {
        input_tokens?: unknown; output_tokens?: unknown; cache_read_input_tokens?: unknown; cache_creation_input_tokens?: unknown
        output_tokens_details?: { thinking_tokens?: unknown } | null
    } | null
    medida.entrada = tokens(uso?.input_tokens)
    medida.saida = tokens(uso?.output_tokens)
    // o que a gente precisava para parar de adivinhar (05/11/2026): o raciocínio dentro da saída, o motivo da parada e o cache
    medida.raciocinio = tokens(uso?.output_tokens_details?.thinking_tokens)
    medida.cacheLido = tokens(uso?.cache_read_input_tokens)
    medida.cacheEscrito = tokens(uso?.cache_creation_input_tokens)
    medida.parada = typeof corpo?.stop_reason === 'string' ? corpo.stop_reason : null
    if (!r.ok) {
        const erro = (corpo?.error ?? undefined) as { type?: unknown; message?: unknown } | undefined
        const janela = r.status >= 400 && r.status < 500 ? ` mensagem="${mensagemParaOLog(erro?.message, chave)}"` : ''
        if (ehSemSaldo(r.status, erro)) return { tipo: 'sem-saldo', detalhe: `status=${r.status} motivo="a conta da Anthropic está sem saldo de créditos"${janela}` }
        // o pedido COM a mídia recusado pela API (as páginas do PDF, o formato, o tamanho do pedido): recusa nomeada da mídia, não "não consegui processar"
        if (anexo && (r.status === 400 || r.status === 413)) return { tipo: 'midia-recusada', detalhe: `status=${r.status} tipo=${typeof erro?.type === 'string' ? erro.type : '-'}${janela}` }
        return { tipo: 'erro-da-llm', detalhe: `status=${r.status} tipo=${typeof erro?.type === 'string' ? erro.type : '-'}${janela}` }
    }
    if (corpo?.stop_reason === 'refusal') return { tipo: 'recusa', detalhe: '' }
    const blocos = Array.isArray(corpo?.content) ? (corpo?.content as Array<Record<string, unknown>>) : []
    const chamada = blocos.find((b) => b.type === 'tool_use' && b.name === NOME_DA_FERRAMENTA)
    const fechou = !!chamada && !!chamada.input && typeof chamada.input === 'object'
    // CORTADA NO TETO DE SAÍDA (24/11/2026): a ferramenta não fechou. As esquadrias que vieram INTEIRAS no JSON cortado seguem para a continuação;
    // a que o corte pegou no meio não é aproveitada
    if (!fechou && corpo?.stop_reason === 'max_tokens') {
        const cortado = blocos.find((b) => b.type === 'tool_use' && b.name === NOME_DA_FERRAMENTA && typeof b.json_cortado === 'string')?.json_cortado
        const itens = typeof cortado === 'string' ? itensCompletosDoJsonCortado(cortado) : []
        return { tipo: 'cortada', itens, detalhe: `stop_reason=max_tokens inteiras=${itens.length}` }
    }
    // o modelo pediu CONSULTAS antes de propor (etapa 2): os blocos voltam como vieram (o raciocínio com a assinatura), sem os campos nossos
    if (!chamada && corpo?.stop_reason === 'tool_use') {
        const chamadas = blocos.filter((b) => b.type === 'tool_use' && typeof b.name === 'string' && NOMES_DE_CONSULTA.has(b.name) && typeof b.id === 'string')
            .map((b) => ({ id: b.id as string, name: b.name as string, input: b.input }))
        if (chamadas.length > 0) {
            const devolvidos = blocos.map((b) => (b.type === 'tool_use' ? { type: 'tool_use', id: b.id, name: b.name, input: b.input ?? {} } : b))
            return { tipo: 'consulta', blocos: devolvidos, chamadas }
        }
    }
    if (!chamada || !chamada.input || typeof chamada.input !== 'object') return { tipo: 'sem-proposta', detalhe: `stop_reason=${String(corpo?.stop_reason ?? '-')}` }
    return { tipo: 'ok', proposta: chamada.input as Record<string, unknown> }
}

// ── O BANCO ─────────────────────────────────────────────────────────────────────────────────
type Levantamento = { id: string; nome: string; nome_normalizado: string; estado: string; criado_em: string; atualizado_em: string | null; endereco?: string | null; familias?: string[]; nItens?: number }
type ItemGravado = ItemDoLevantamento & { id: string }
// a família e o motor do cálculo (PR D): `tabela_id` não é lido nem escrito pela conversa desde então
const COLUNAS_DO_ITEM = `id, ordem, ${CAMPOS_DA_ESQUADRIA.join(', ')}, escolhas, familia, motor_id, ambientes, obs`

/**
 * O DESEMPATE da lista do resgate (18/11/2026): as famílias (o rótulo do catálogo) e a quantidade de itens de cada levantamento, numa leitura só —
 * a cidade já vem com o levantamento. A lista que já se separa pela cidade ou pela data não as mostra (`criteriosQueSeparam`).
 */
async function comDesempate<L extends { id: string }>(tenantId: string, ls: readonly L[]): Promise<Array<L & { familias: string[]; nItens: number }>> {
    if (ls.length === 0) return []
    const { data, error } = await supabaseAdmin.from('orcamentista_levantamento_item').select('levantamento_id, familia')
        .eq('tenant_id', tenantId).in('levantamento_id', ls.map((l) => l.id))
    if (error) throw new Error(`orcamentista_levantamento_item: ${error.message}`)
    const itens = (data ?? []) as Array<{ levantamento_id: string; familia: string | null }>
    const chaves = [...new Set(itens.map((i) => i.familia).filter((f): f is string => !!f))]
    const rotulo = new Map<string, string>()
    if (chaves.length) {
        const cat = await supabaseAdmin.from('orcamentista_familia_catalogo').select('chave, rotulo').in('chave', chaves)
        if (cat.error) throw new Error(`orcamentista_familia_catalogo: ${cat.error.message}`)
        for (const f of (cat.data ?? []) as Array<{ chave: string; rotulo: string }>) rotulo.set(f.chave, f.rotulo)
    }
    return ls.map((l) => {
        const deste = itens.filter((i) => i.levantamento_id === l.id)
        return { ...l, nItens: deste.length, familias: [...new Set(deste.map((i) => i.familia).filter((f): f is string => !!f).map((f) => rotulo.get(f) ?? f))].sort() }
    })
}

/** Os levantamentos do remetente — só dele, no tenant dele (decisão 2). */
async function lerLevantamentos(tenantId: string, remetenteId: string, soEmMontagem: boolean): Promise<Levantamento[]> {
    let q = supabaseAdmin.from('orcamentista_levantamento').select('id, nome, nome_normalizado, estado, criado_em, atualizado_em, endereco')
        .eq('tenant_id', tenantId).eq('remetente_id', remetenteId).neq('estado', CANCELADO)
    if (soEmMontagem) q = q.eq('estado', EM_MONTAGEM)
    const { data, error } = await q.order('criado_em', { ascending: true })
    if (error) throw new Error(`orcamentista_levantamento: ${error.message}`)
    return (data ?? []) as Levantamento[]
}

type LevantamentoDaEmpresa = Levantamento & { remetente_id: string }

/** As formas gravadas que valem por ESTE nome: a comparável e a com o prefixo de antes (03/11/2026). */
const formasGravadasDoNome = (nome: string) => [formaComparavel(nome), `levantamento ${formaComparavel(nome)}`]

/** Os levantamentos da empresa com ESTE nome (com ou sem o prefixo de antes), de qualquer vendedor — só para o admin. */
async function lerLevantamentosDaEmpresaPeloNome(tenantId: string, nome: string): Promise<LevantamentoDaEmpresa[]> {
    const { data, error } = await supabaseAdmin.from('orcamentista_levantamento').select('id, nome, nome_normalizado, estado, remetente_id, criado_em')
        .eq('tenant_id', tenantId).neq('estado', CANCELADO).in('nome_normalizado', formasGravadasDoNome(nome)).order('criado_em', { ascending: true })
    if (error) throw new Error(`orcamentista_levantamento: ${error.message}`)
    return (data ?? []) as LevantamentoDaEmpresa[]
}

/** Um levantamento da empresa pelo id, de qualquer vendedor: o da pergunta em aberto do apanhado. */
async function lerLevantamentoDaEmpresa(tenantId: string, id: string): Promise<LevantamentoDaEmpresa | null> {
    const { data, error } = await supabaseAdmin.from('orcamentista_levantamento').select('id, nome, nome_normalizado, estado, remetente_id, criado_em')
        .eq('tenant_id', tenantId).eq('id', id).maybeSingle()
    if (error) throw new Error(`orcamentista_levantamento: ${error.message}`)
    return (data ?? null) as LevantamentoDaEmpresa | null
}

/** O nome de cada vendedor: o do remetente; na falta, o do employee ligado a ele. */
async function nomesDosVendedores(tenantId: string, remetenteIds: string[]): Promise<Map<string, string>> {
    const { data, error } = await supabaseAdmin.from('orcamentista_remetente_autorizado').select('id, nome, employee_id')
        .eq('tenant_id', tenantId).in('id', remetenteIds)
    if (error) throw new Error(`orcamentista_remetente_autorizado: ${error.message}`)
    const remetentes = (data ?? []) as Array<{ id: string; nome: string | null; employee_id: string | null }>
    const semNome = remetentes.filter((r) => !r.nome?.trim() && r.employee_id).map((r) => r.employee_id as string)
    const doEmployee = new Map<string, string>()
    if (semNome.length) {
        const { data: emps, error: e2 } = await supabaseAdmin.from('employees').select('id, name').eq('tenant_id', tenantId).in('id', semNome)
        if (e2) throw new Error(`employees: ${e2.message}`)
        for (const e of (emps ?? []) as Array<{ id: string; name: string | null }>) if (e.name?.trim()) doEmployee.set(e.id, e.name.trim())
    }
    return new Map(remetenteIds.map((id) => {
        const r = remetentes.find((x) => x.id === id)
        return [id, r?.nome?.trim() || (r?.employee_id ? doEmployee.get(r.employee_id) : undefined) || VENDEDOR_SEM_NOME]
    }))
}

/**
 * A DEFINIÇÃO (as Variáveis de cada tipologia, pela família da esquadria) e o DETALHE (a descrição e a linha da tipologia, da Detalhe do motor)
 * que a folha do levantamento usa. Uma montagem só, para a conversa e para a tela dos Levantamentos I.A. (`copia-divergente.md`).
 */
function definicaoEDetalhe(tabela: FamiliasDaEmpresaLidas, variaveisPorFamilia: Record<string, Record<string, VariaveisDaTipologia>>, doCodigo: ReturnType<typeof familiasDoCodigo>,
    marcosPorFamilia: Record<string, Record<string, MarcosDaTipologia>>) {
    const definicao: DefinicaoDaTipologia = (e) => {
        const daEsquadria = familiaDaEsquadria(e, doCodigo)
        return e.tipologia !== null && daEsquadria && 'familia' in daEsquadria ? variaveisPorFamilia[daEsquadria.familia]?.[e.tipologia] ?? null : null
    }
    // a descrição e a linha da tipologia, da Detalhe do motor (os candidatos já lidos): é o que a folha do levantamento escreve na faixa do item
    const detalhe: DetalheDaTipologia = (tipologia, familia) => {
        const d = tabela.candidatos.find((x) => x.tipologia === tipologia && (familia === null || x.familia === familia)) ?? tabela.candidatos.find((x) => x.tipologia === tipologia)
        // os marcos de correr da tipologia, da aba Perfis do motor da família (25/11/2026): é deles que sai em quantos trilhos as folhas correm
        return d ? { descricao: d.descricao, linha: d.linha, caminho: d.caminho ?? null, tipo: d.tipo, fornecedor: d.fornecedor, marcos: marcosPorFamilia[d.familia]?.[tipologia] ?? null, semVidro: d.n_vidros === 0 } : null
    }
    return { definicao, detalhe }
}

/**
 * O ARQUIVO de um levantamento GRAVADO, para a tela dos Levantamentos I.A. (dono do produto, 11/11/2026): a MESMA folha que a conversa envia,
 * montada do que está no banco, no tenant do chamador. Só lê; nada é gravado nem enviado. A recusa vem nomeada (a configuração que falta, o
 * levantamento que não é da empresa, a folha que não fecha).
 */
export async function arquivoDoLevantamentoGravado(tenantId: string, levantamentoId: string): Promise<FolhaGerada | FolhaRecusada> {
    const contexto = await contextoDaFolhaDaEmpresa(tenantId)
    if ('recusa' in contexto) return { ok: false, recusas: [contexto.recusa] }
    const [itens, vidros] = await Promise.all([lerItens(tenantId, levantamentoId), lerVidrosPadraoDaConta(tenantId)])
    // o vidro do padrão no CONSIDERADO, como a conversa o escreve (13/11/2026): a mesma folha nos dois lugares
    const vidroPadrao = vidros.ok ? (i: ItemDoLevantamento) => vidroNoConsiderado(vidros, i, contexto.candidatos) : undefined
    return (await gerarArquivoDoLevantamento({ tenantId, levantamentoId, itens, definicao: contexto.definicao, detalhe: contexto.detalhe, vidroPadrao })).folha
}

/**
 * A DEFINIÇÃO e o DETALHE da tipologia na empresa, montados como a conversa os monta (`definicaoEDetalhe`): o que o arquivo do levantamento e o
 * arquivo do ORÇAMENTO (11/11/2026) escrevem por item — a descrição, o tipo, a linha, o fornecedor, as variáveis ditas e a cor do acessório.
 * Só lê. A configuração que falta volta como a frase que a nomeia.
 */
export async function contextoDaFolhaDaEmpresa(tenantId: string): Promise<{ definicao: DefinicaoDaTipologia; detalhe: DetalheDaTipologia; candidatos: CandidatoDeTipologia[] } | { recusa: string }> {
    const tabela = await lerFamiliasDaEmpresa(tenantId)
    if ('frase' in tabela) return { recusa: tabela.frase }
    // o documento mostra o que foi calculado: a aba completa, com o Padrão (a conversa, não — `paraOAgente`)
    const [variaveisLidas, marcosLidos] = await Promise.all([
        Promise.all(tabela.familias.map(async (f) => [f.familia, await lerVariaveisDasTipologias(f.levantamento.id, 'documento')] as const)),
        Promise.all(tabela.familias.map(async (f) => [f.familia, await lerMarcosDasTipologias(f.levantamento.id)] as const)),
    ])
    return { ...definicaoEDetalhe(tabela, Object.fromEntries(variaveisLidas), familiasDoCodigo(tabela), Object.fromEntries(marcosLidos)), candidatos: tabela.candidatos }
}

async function lerItens(tenantId: string, levantamentoId: string): Promise<ItemGravado[]> {
    const { data, error } = await supabaseAdmin.from('orcamentista_levantamento_item').select(COLUNAS_DO_ITEM)
        .eq('tenant_id', tenantId).eq('levantamento_id', levantamentoId).order('ordem', { ascending: true })
    if (error) throw new Error(`orcamentista_levantamento_item: ${error.message}`)
    // a lista de colunas é montada em tempo de execução: o tipo gerado do supabase não a lê
    // o `null` de uma variável é a marca de que o vendedor pediu as opções: ele é preservado
    return ((data ?? []) as unknown as ItemGravado[]).map((i) => ({
        ...i, escolhas: i.escolhas ? lerEscolhasDoItem(i.escolhas) : null,
        // os ambientes e a obs (20261106000002): nulo é "não informado"; a lista vazia não existe (a CHECK do banco a recusa)
        ambientes: Array.isArray(i.ambientes) && i.ambientes.length ? i.ambientes : null, obs: typeof i.obs === 'string' && i.obs.trim() ? i.obs : null,
    }))
}

export const camposDoItem = (i: ItemDoLevantamento) => ({
    ordem: i.ordem, tipologia: i.tipologia, largura_mm: i.largura_mm, altura_mm: i.altura_mm, quantidade: i.quantidade,
    cor_perfil: i.cor_perfil, vidro: i.vidro, escolhas: i.escolhas,
    // a família e o motor que a calcula (PR D, dono do produto, 02/11/2026); a exigida acompanha o motor, pelas CHECKs da tabela
    familia: i.familia, motor_id: i.motor_id, motor_familia_exigida: i.motor_id ? i.familia : null,
    // os ambientes e a obs (06/11/2026): o ausente é nulo, nunca a lista vazia
    ambientes: i.ambientes && i.ambientes.length ? i.ambientes : null, obs: i.obs ?? null,
})
/** A esquadria como vai ao prompt: sem a família e o motor gravados, que são internos (a família a IA vê na lista). */
// derivada de `camposDoItem`, e não uma segunda lista de campos: um campo novo da esquadria chega aos dois (`copia-divergente.md`)
const camposParaOPrompt = (i: ItemDoLevantamento): Omit<ItemDoLevantamento, 'familia' | 'motor_id'> => {
    const campos: Partial<ItemDoLevantamento> & { motor_familia_exigida?: unknown } = camposDoItem(i)
    delete campos.familia
    delete campos.motor_id
    delete campos.motor_familia_exigida
    return campos as Omit<ItemDoLevantamento, 'familia' | 'motor_id'>
}

/**
 * O fornecedor ou a família que a IA pôs vale SÓ se o vendedor o disse: uma palavra do nome, de 3 letras ou
 * mais, está na mensagem (sem caixa e sem acento). "é da Wolff" diz "Wolff Perfis", "a de PVC" diz "PVC";
 * "pode ser o primeiro" não diz nenhum — e a pergunta não se responde pela IA.
 */
/**
 * O VENDEDOR PEDIU O PEDIDO TOTAL (pedido 0034-B): "orça pelo pedido total", "pelas barras", "pelas barras inteiras". Pela palavra dele,
 * na mensagem — o modelo não decide isto.
 */
export function pediuPedidoTotal(texto: string): boolean {
    const t = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    // 0106: "esse orçamento é por barra", "barra inteira" também marcam o modo BARRA INTEIRA
    if (pediuAproveitamento(texto)) return false
    return /\bpedido\s+total\b/.test(t) || /\b(?:pelas?|por)\s+barras?(\s+inteiras?)?\b/.test(t) || /\bbarras?\s+inteiras?\b/.test(t)
}
/** 0106: a volta ao padrão — "por aproveitamento", "pelo consumo". */
export function pediuAproveitamento(texto: string): boolean {
    const t = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    // 0107: "pelo consumo", "por aproveitamento", "só o que usa" → PELO CONSUMO
    return /\b(?:por|pelo)\s+(?:aproveitamento|consumo)\b/.test(t) || /\bso\s+o\s+que\s+(?:usa|usar|consome|gasta)\b/.test(t)
}
export function ditoNaMensagem(nome: unknown, texto: string): boolean {
    if (typeof nome !== 'string') return false
    const palavrasDoTexto = new Set(normalizarNome(texto).split(/[^a-z0-9]+/))
    return normalizarNome(nome).split(/[^a-z0-9]+/).some((p) => p.length >= 3 && palavrasDoTexto.has(p))
}

/**
 * Grava o levantamento: cria (sem `existente`) ou sobrescreve (decisão 3) — o estado, o `atualizado_em`
 * (o único rastro), as esquadrias que mudaram e as novas. Nenhuma esquadria é apagada. `donoId` é o
 * remetente que CRIOU: numa alteração do admin, o levantamento continua do criador.
 */
/** O erro que aconteceu DEPOIS de começar a gravar: a resposta ao vendedor é outra. */
class ErroAoGravar extends Error {}

/** Os campos do item como ficam no banco: a comparação "mudou alguma coisa?" é sobre eles. */
const mesmosItens = (a: readonly ItemDoLevantamento[], b: readonly ItemDoLevantamento[]) =>
    JSON.stringify(a.map(camposDoItem)) === JSON.stringify(b.map(camposDoItem))

async function gravarLevantamento(
    tenantId: string, donoId: string, nome: string, existente: { id: string; itens: ItemGravado[] } | null,
    itens: ItemDoLevantamento[], estado: string,
    /** As colunas do levantamento que esta mensagem muda (os dados do cliente, as condições e o vendedor, 20261106000002); vazio, nenhuma. */
    colunas: Record<string, unknown> = {},
    /**
     * O `vidro_codigo` de cada esquadria (13/11/2026): o código do padrão, ou nulo (`vidroCodigoDaEsquadria`); `undefined` = a coluna não é escrita
     * nesta esquadria. Recebe a gravada (`anterior`), para quem decide saber se o vidro MUDOU neste turno.
     */
    vidroCodigoDe?: (item: ItemDoLevantamento, anterior: ItemGravado | undefined) => string | null | undefined,
): Promise<string> {
    const agora = new Date().toISOString()
    let id: string
    let antes: ItemGravado[] = []
    if (existente) {
        id = existente.id
        antes = existente.itens
        const { data, error } = await supabaseAdmin.from('orcamentista_levantamento').update({ estado, atualizado_em: agora, ...colunas })
            .eq('id', id).eq('tenant_id', tenantId).eq('remetente_id', donoId).select('id')
        if (error) throw new ErroAoGravar(`orcamentista_levantamento: ${error.message}`)
        // R1: update que não atinge linha é ERRO — nunca vira "pergunta de novo"
        if ((data ?? []).length !== 1) throw new ErroAoGravar(`orcamentista_levantamento: o update atingiu ${(data ?? []).length} linha(s), e devia atingir 1`)
    } else {
        const { data, error } = await supabaseAdmin.from('orcamentista_levantamento')
            .insert({ tenant_id: tenantId, remetente_id: donoId, nome, nome_normalizado: normalizarNome(nome), estado, ...colunas })
            .select('id').single()
        if (error || !data) throw new ErroAoGravar(`orcamentista_levantamento: ${error?.message ?? 'sem linha'}`)
        id = (data as { id: string }).id
    }
    const novos: Array<Record<string, unknown>> = []
    for (const item of itens) {
        const anterior = antes.find((a) => a.ordem === item.ordem)
        const vidroCodigo = vidroCodigoDe?.(item, anterior)
        const codigo = vidroCodigo === undefined ? {} : { vidro_codigo: vidroCodigo }
        if (!anterior) { novos.push({ tenant_id: tenantId, levantamento_id: id, ...camposDoItem(item), ...codigo }); continue }
        if (JSON.stringify(camposDoItem(anterior)) === JSON.stringify(camposDoItem(item))) continue
        const { data: tocados, error } = await supabaseAdmin.from('orcamentista_levantamento_item').update({ ...camposDoItem(item), ...codigo, atualizado_em: agora })
            .eq('id', anterior.id).eq('tenant_id', tenantId).eq('levantamento_id', id).select('id')
        if (error) throw new ErroAoGravar(`orcamentista_levantamento_item: ${error.message}`)
        if ((tocados ?? []).length !== 1) throw new ErroAoGravar(`orcamentista_levantamento_item: o update da esquadria ${item.ordem} atingiu ${(tocados ?? []).length} linha(s), e devia atingir 1`)
    }
    if (novos.length) {
        const { error } = await supabaseAdmin.from('orcamentista_levantamento_item').insert(novos)
        if (error) throw new ErroAoGravar(`orcamentista_levantamento_item: ${error.message}`)
    }
    // o AGRUPAMENTO (03/11/2026) pode fundir uma esquadria gravada em outra: a linha que não voltou sai — e o DELETE confere quantas
    // atingiu (R1), como o update. É o único DELETE da conversa fora da pergunta em aberto.
    const sumiram = antes.filter((a) => !itens.some((i) => i.ordem === a.ordem))
    if (sumiram.length) {
        const { data: apagados, error } = await supabaseAdmin.from('orcamentista_levantamento_item').delete()
            .in('id', sumiram.map((a) => a.id)).eq('tenant_id', tenantId).eq('levantamento_id', id).select('id')
        if (error) throw new ErroAoGravar(`orcamentista_levantamento_item: ${error.message}`)
        if ((apagados ?? []).length !== sumiram.length) throw new ErroAoGravar(`orcamentista_levantamento_item: o delete atingiu ${(apagados ?? []).length} linha(s), e devia atingir ${sumiram.length}`)
    }
    return id
}

// ── O ENVIO ─────────────────────────────────────────────────────────────────────────────────
/**
 * Texto pelo WUZAPI: `POST /chat/send/text`, header `token`, corpo `{ Phone, Body }` — o mesmo
 * caminho de `sendWuzapiText` em `src/lib/wuzapi-send.ts`, que é a referência. O destino é o
 * número como o WhatsApp o entregou (a parte de usuário do JID), sem variantes: ele já é o do
 * WhatsApp.
 */
/** O PRAZO do envio ao WUZAPI (04/11/2026): o envio que não volta não pode segurar o turno até a Vercel o matar sem log. */
export const PRAZO_DO_ENVIO_MS = 30_000
type Envio = { ok: boolean; id: string | null; status: number | null; prazoEsgotado: boolean }
/** O que o log diz do envio que falhou: o status HTTP, `prazo_esgotado`, ou `sem resposta` (a falha de rede). */
const statusDoEnvio = (e: Envio) => (e.status !== null ? String(e.status) : e.prazoEsgotado ? 'prazo_esgotado' : 'sem resposta')

async function enviarTexto(token: string, telefone: string, texto: string): Promise<Envio> {
    const limite = prazo(PRAZO_DO_ENVIO_MS)
    try {
        const r = await fetch(`${wuzapi()}/chat/send/text`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', token },
            signal: limite.signal,
            body: JSON.stringify({ Phone: telefone, Body: texto }),
        })
        const corpo = (await r.json().catch((): null => null)) as { data?: { Id?: unknown } } | null
        const id = typeof corpo?.data?.Id === 'string' ? corpo.data.Id : null
        return { ok: r.ok, id, status: r.status, prazoEsgotado: false }
    } catch {
        return { ok: false, id: null, status: null, prazoEsgotado: limite.estourou() }
    } finally {
        limite.limpar()
    }
}

/**
 * O DOCUMENTO pelo WUZAPI (06/11/2026): `POST /chat/send/document`, header `token`, corpo `{ Phone, FileName, Document }` com o PDF em base64 —
 * o mesmo caminho de `sendWuzapiDocument` em `src/lib/wuzapi-send.ts`, que é a referência (o prefixo `data:application/octet-stream;base64,`).
 */
export async function enviarDocumento(token: string, telefone: string, nomeDoArquivo: string, pdf: Uint8Array): Promise<Envio> {
    const limite = prazo(PRAZO_DO_ENVIO_MS)
    try {
        const r = await fetch(`${wuzapi()}/chat/send/document`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', token },
            signal: limite.signal,
            body: JSON.stringify({ Phone: telefone, FileName: nomeDoArquivo, Document: `data:application/octet-stream;base64,${Buffer.from(pdf).toString('base64')}` }),
        })
        const corpo = (await r.json().catch((): null => null)) as { data?: { Id?: unknown } } | null
        const id = typeof corpo?.data?.Id === 'string' ? corpo.data.Id : null
        return { ok: r.ok, id, status: r.status, prazoEsgotado: false }
    } catch {
        return { ok: false, id: null, status: null, prazoEsgotado: limite.estourou() }
    } finally {
        limite.limpar()
    }
}

/**
 * A pergunta com TODAS as pendências (03/11/2026); o texto da LLM só quando é sobre o MESMO campo que o código pôs em primeiro, e aí
 * ele entra no lugar da pergunta fixa daquele campo — o resto do que falta vem junto.
 */
function perguntaPara(ps: readonly Pendencia[], nItens: number, proposta: Record<string, unknown>, jaDito?: JaDito): string {
    const fixa = perguntaDasPendencias(ps, nItens, null, jaDito)
    const p = ps[0]
    if (!p || !('campo' in p)) return fixa
    const q = proposta.pergunta && typeof proposta.pergunta === 'object' ? (proposta.pergunta as { campo?: unknown; texto?: unknown }) : {}
    const t = typeof q.texto === 'string' ? q.texto.trim() : ''
    // o que chega ao vendedor não traz código de fornecedor (26/10/2026): a reformulação que traz vai para a fixa
    if (q.campo !== p.campo || t === '' || t.length > 500 || CODIGO_DE_FORNECEDOR.test(t)) return fixa
    // a reformulação que traz DINHEIRO também vai para a fixa: o número é do código (para toda empresa, desde o prompt base)
    if (temDinheiro(t)) return fixa
    // e a que diz "esquadria" (13/11/2026: "Item N" no lugar de "Esquadria N", em tudo que o vendedor vê)
    if (PALAVRA_ESQUADRIA.test(t)) return fixa
    return perguntaDasPendencias(ps, nItens, t, jaDito)
}

// ── A PERGUNTA EM ABERTO DO ROTEAMENTO PELO NOME (`pergunta-em-aberto.ts`) ──────────────────
/** A pergunta guardada, com os levantamentos que ela cita relidos e o texto refeito pelo código. */
type PerguntaRefeita = {
    p: PerguntaEmAberto; citados: Levantamento[]; texto: string
    /** O que vai ao prompt no lugar de `texto`, quando a IA precisa de mais do que o vendedor viu (a lista do resgate, na confirmação). */
    paraOPrompt?: string
    /** Na CONFIRMAR_APANHADO: o levantamento do apanhado, com o dono — o admin confirma o de outro vendedor. */
    doApanhado?: LevantamentoDaEmpresa
    /** Na QUAL_ORCAMENTO (18/11/2026): os orçamentos da lista, relidos, na ordem dela. */
    orcamentos?: OpcaoDoOrcamento[]
}

/**
 * Refaz o texto da pergunta guardada, a partir das colunas — nunca de um texto guardado. Os citados são
 * os que ainda existem; a pergunta que cita levantamento e não acha nenhum não vale mais (null).
 */
async function refazerPergunta(
    tenantId: string, p: PerguntaEmAberto, doRemetente: Levantamento[], definicao: DefinicaoDaTipologia, detalhe: DetalheDaTipologia,
): Promise<PerguntaRefeita | null> {
    const citados = p.levantamentos.map((id) => doRemetente.find((l) => l.id === id)).filter((l): l is Levantamento => !!l)
    if (p.pergunta === 'SEM_NOME') return { p, citados, texto: FRASE_SEM_NOME }
    // a lista dos ORÇAMENTOS (18/11/2026): os orçamentos dos levantamentos citados, relidos na ordem guardada; o que sumiu sai, e sem nenhum a pergunta não vale
    if (p.pergunta === 'QUAL_ORCAMENTO') {
        // um orçamento por FAMÍLIA (23/11/2026): o levantamento repetido na lista é um orçamento de cada família; a contagem que mudou anula a lista
        const orcamentos = orcamentosDaLista(p.levantamentos, await lerOrcamentosDosLevantamentos(tenantId, citados))
        return orcamentos && orcamentos.length && p.nome ? { p, citados, orcamentos, texto: fraseDeQualOrcamento(p.nome, orcamentos) } : null
    }
    // a CONFIRMAÇÃO DO LIDO DA IMAGEM (18/11/2026): não cita levantamento; refeita do nome e do que a imagem deu (a cidade, os vidros)
    if (p.pergunta === 'CONFIRMAR_DA_IMAGEM') return p.nome ? { p, citados: [], texto: fraseDeConfirmarDaImagem(p.nome, p.dadosDaImagem ?? {}) } : null
    if (p.pergunta !== 'CONFIRMAR_APANHADO' && citados.length === 0) return null
    if (p.pergunta === 'NOME_PARECIDO') {
        const lista = await comDesempate(tenantId, opcoesDeResgate(citados))
        return p.nome ? { p, citados: lista, texto: fraseDoNomeParecido(p.nome, lista) } : null
    }
    // a CONFIRMAÇÃO DO RESGATE (03/11/2026): CONFIRMAR_ACRESCIMO com nome; o escolhido é o primeiro citado — se ele sumiu, a pergunta não vale mais
    if (p.pergunta === 'CONFIRMAR_ACRESCIMO' && p.nome !== null) {
        const escolhido = citados.find((l) => l.id === p.levantamentos[0])
        if (!escolhido) return null
        const lista = await comDesempate(tenantId, opcoesDeResgate(citados))
        return { p, citados: [escolhido, ...lista.filter((l) => l.id !== escolhido.id)], texto: fraseDeConfirmarResgate(escolhido), paraOPrompt: `${fraseDeConfirmarResgate(escolhido)} (Os levantamentos parecidos com “${p.nome}” eram: ${linhasDoResgate(lista).join('; ')}.)` }
    }
    // o ARQUIVO enviado espera o "sim" (06/11/2026): o texto da pergunta é o RESUMO da folha refeita do levantamento como está gravado — vai
    // ao prompt no lugar do PDF, e é por ele que se sabe que uma mensagem não mudou nada. Achado pelo id na EMPRESA, e não entre os do
    // remetente: o admin que alterou o de outro vendedor também confirma (26/10/2026)
    if (p.pergunta === 'CONFIRMAR_APANHADO') {
        const doApanhado = p.levantamentos[0] ? await lerLevantamentoDaEmpresa(tenantId, p.levantamentos[0]) : null
        if (!doApanhado) return null
        const dados = await dadosDaFolhaGravada(tenantId, doApanhado.id, definicao, detalhe)
        if (!dados) return null
        return { p, citados: [doApanhado], doApanhado, texto: resumoDoArquivo(dados), paraOPrompt: resumoDoArquivoParaOPrompt(dados) }
    }
    if (citados.length === 0) return null
    if (p.itens.length === 0) return null
    const existentes = await lerItens(tenantId, citados[0].id)
    // a pergunta guardada diz de qual das duas é pela intenção que as retidas levam (21/11/2026): "acrescentar" dito é a confirmação de antes. Sem
    // intenção (pedido 0028), a pergunta é refeita pelo mesmo critério com que foi feita: a correspondência que não se decide pergunta se
    // substitui ou é mais um; a que se decide pergunta só se é para atualizar o orçamento
    if (soAcrescentar(p.itens)) return { p, citados: [citados[0]], texto: fraseDeConfirmarAcrescimo(citados[0].nome, existentes.length, p.itens) }
    const destinos = distinguirItens(p.itens, existentes)
    const ambiguas = destinos === null ? p.itens.map((): null => null) : destinos.flatMap((d) => (d.tipo === 'ambiguo' ? [d.ordem] : []))
    return { p, citados: [citados[0]], texto: ambiguas.length > 0 ? fraseDaCorrespondenciaAmbigua(citados[0].nome, ambiguas) : fraseDeAtualizarOOrcamento(citados[0].nome) }
}

/**
 * A folha do levantamento como está GRAVADO, sem a data de geração: o resumo dela é a DEFINIÇÃO — o que o vendedor confere e confirma. É por ela
 * que se sabe que uma mensagem não mudou o arquivo, e se o "sim" já dado continua valendo (08/11/2026). Null quando o levantamento não se lê.
 */
async function dadosDaFolhaGravada(tenantId: string, levantamentoId: string, definicao: DefinicaoDaTipologia, detalhe: DetalheDaTipologia) {
    const [doArquivo, empresa, lidos] = await Promise.all([lerLevantamentoDoArquivo(tenantId, levantamentoId), lerNomeDaEmpresa(tenantId), lerItens(tenantId, levantamentoId)])
    if (!doArquivo) return null
    // a parede abaixo da janela (30/12/2026), como no arquivo enviado: o resumo refeito do gravado diz o mesmo que a folha (R2)
    const itens = await comAsParedesGravadas(tenantId, levantamentoId, lidos)
    const [doVendedor, politica] = await Promise.all([lerPerfilDoVendedor(tenantId, doArquivo.vendedor_employee_id, itens.map((i) => (i as { familia?: string | null }).familia ?? null)), lerPoliticaDaEmpresa(tenantId, (() => { const f = [...new Set(itens.map((i) => (i as { familia?: string | null }).familia ?? null))]; return f.length === 1 ? f[0] : null })())])
    return montarDadosDaFolha({ empresa: empresa ?? '', levantamento: doArquivo, itens, definicao, detalhe, geradoEm: new Date(0), doVendedor, politica })
}

/** O nome que não está no texto vale SÓ se for um dos que a pergunta em aberto citou ("é o mesmo"). */
function nomeDaPergunta(nome: unknown, aberta: PerguntaRefeita): string | null {
    if (typeof nome !== 'string' || !nome.trim()) return null
    const forma = formaComparavel(nome)
    const citado = aberta.citados.find((l) => formaComparavel(l.nome_normalizado) === forma)
    if (citado) return citado.nome
    return aberta.p.nome && formaComparavel(aberta.p.nome) === forma ? aberta.p.nome : null
}

function marcaDoNome(nome: unknown, noTexto: string | null, naPergunta: string | null, daConversa: string | null, doCliente: string | null): MarcaDoNome {
    if (noTexto !== null) return 'veio'
    if (naPergunta !== null) return 'da_pergunta'
    // RETOMADO das mensagens recentes da conversa (16/11/2026): não veio nesta mensagem, mas não foi inventado
    if (daConversa !== null) return 'da_conversa'
    if (doCliente !== null) return 'do_cliente'
    return typeof nome !== 'string' || !nome.trim() ? 'faltou' : 'fora_do_texto'
}

/** A pergunta em aberto é do resgate: a lista (NOME_PARECIDO) ou a confirmação dela (CONFIRMAR_ACRESCIMO com nome). */
const ehResgate = (p: PerguntaEmAberto) => p.pergunta === 'NOME_PARECIDO' || (p.pergunta === 'CONFIRMAR_ACRESCIMO' && p.nome !== null)
/** O levantamento que a `opcao` da ferramenta aponta na lista numerada: um inteiro de 1 a N; o resto não aponta nada. */
function opcaoDaLista<L>(opcao: unknown, lista: readonly L[]): L | null {
    return typeof opcao === 'number' && Number.isInteger(opcao) && opcao >= 1 && opcao <= lista.length ? lista[opcao - 1] : null
}

/** Os motivos do padrão que são só falta de informação: a pergunta da tipologia (ou a do modelo) já pergunta exatamente o que falta. */
const SO_FALTA_INFORMACAO: ReadonlySet<string> = new Set(['SEM_ABERTURA', 'SEM_TRECHO', 'JANELA_SEM_TIPO'])

// ── A CONVERSA ──────────────────────────────────────────────────────────────────────────────
export type Interlocutor = {
    tenantId: string; remetenteId: string; telefone: string; texto: string; wuzapiToken: string
    /** A conversa gravada (03/11/2026): a conversa do remetente e a entrada desta mensagem, já gravada pela rota. */
    conversaId: string
    entrada: Entrada
    /** A foto, o PDF, o áudio… que veio na mensagem (18/11/2026): só os metadados; a conversa baixa e lê, ou recusa nomeando. */
    midia?: MidiaDaMensagem
}

/** Conduz uma mensagem do vendedor. NUNCA lança: toda falha vira uma linha `[IA]`. */
export async function conduzirMensagem(c: Interlocutor): Promise<DesfechoDaIa> {
    const rastro: Rastro = {
        etapas: { coletar: null, casar: null, montar: null, calcular: null },
        levantamento: '-', rota: '-', propostos: 0, descartados: 0, enviou: false, admin: null, nome: '-', aberta: '-', ia: { ms: null, entrada: null, saida: null, raciocinio: null, parada: null, cacheLido: null, cacheEscrito: null, cabecalhosMs: null, primeiroTokenMs: null, tentativas: null, requestId: null },
        midia: '-', rajada: '-', complementos: 0, tipologiasDoModeloNoComplemento: 0, contexto: '-', fala: '-', instrucoes: '-', padroesDeAmbiente: '-', instrucoesDasEtapas: '-', intencao: '-', estadoRecalculado: '-', descricoesDasEtapas: '-', textosDoCaminho: '-', instrucoesSemEfeito: '', fundidos: 0, caminhos: [], reenviadas: 0, historico: '-', gravacao: '-', redacao: '-', vidrosNaoDitos: 0, vidrosPodados: 0, persianaContrariada: 0, vidrosPadrao: 0, vidrosSemCodigo: 0, itensRemovidos: 0, jaEstavam: 0, vidrosDeTodos: 0, vidrosDoCabecalho: 0, vidrosPadraoRecusados: 0, contagem: '-', tipologiasDoModeloRecusadas: 0, vidrosForaDaTabela: 0, vidroPadraoLeitura: '-', semModelo: '', lista: '-', trechos: 0, trechosSemCandidata: 0, itensSemCampos: 0, montagem: '-', contextoDoTurno: '-', coresPadrao: 0, tipologiasPadrao: 0, linhaPadrao: 0, pecasNaoPedidas: 0, limite: '-', qualOrcamento: '-', daImagem: '-', medidasNaOrdem: 0, pelaLinhaDoItem: '', aplicador: '', colunasDaFicha: '', entendidos: 0,
    }
    const fim = (desfecho: DesfechoDaIa, detalhe = ''): DesfechoDaIa => { anotar(rastro, desfecho, detalhe); return desfecho }
    // a fala da IA, já filtrada: abre a resposta do código. Sem contexto, ou com o filtro disparado, não há
    let abertura: string | null = null
    // o histórico da conversa (03/11/2026): lido antes da IA; a última saída é com o que a resposta de agora não pode coincidir
    let historico: MensagemDoHistorico[] = []
    let ultimaSaida: string | null = null
    let saidas: readonly string[] = []
    let blocoDaEmpresa: string | null = null
    /** A saída é GRAVADA depois de enviada, com o id do envio (ou nulo, quando falhou). A gravação nunca derruba a resposta: só o log. */
    const gravar = async (texto: string, idDoEnvio: string | null) => {
        try {
            // a saída leva o levantamento que este turno tratou: o contexto do próximo
            const r = await gravarSaida(c.tenantId, c.conversaId, c.entrada.id, texto, idDoEnvio, rastro.levantamento !== '-' ? rastro.levantamento : null)
            // sem a coluna do contexto a saída é gravada sem ela ('sem_contexto'); a marca no log vem da leitura do contexto, que falha junto
            rastro.gravacao = r === 'sem_migracao' ? 'sem_migracao' : 'sim'
        } catch (e) {
            rastro.gravacao = 'falhou'
            console.error(`${PREFIXO_DO_LOG_DA_IA} a saida nao foi gravada: ${e instanceof Error ? e.message : 'erro desconhecido'}`)
        }
    }
    let relatoDoTurno: string | null = null
    // NO LEVANTAMENTO, SÓ O TEXTO DO CÓDIGO (dono do produto, 17/12/2026, o caso Anderson: "As perguntas têm que ser diretas, objetivas e não trazer
    // a suposição do elemento"): a fala do modelo e a redação reescreviam a pergunta e punham o que o código não disse — "Opções: 300, 400, 600…" no
    // puxador, "(é porta, não janela)", "Nada foi alterado ainda. Confirma para eu aplicar?" e o eco do que ele achou que ouviu. Nas rotas do
    // levantamento da FICHA (o turno da ficha e as etapas lidas das saídas, do arquivo até o preço), nenhum dos dois entra
    let naEtapaDaFicha = false
    const noLevantamento = () => naEtapaDaFicha
    const responder = async (textoDaResposta: string, desfecho: DesfechoDaIa, detalhe = '', comAbertura_ = true): Promise<DesfechoDaIa> => {
        const comAbertura = comAbertura_ && !noLevantamento()
        // UMA SÓ RESPOSTA, VERDADEIRA (pedido 0046): a `fala` do modelo abre a resposta do código ("Ajustes lançados…"), e o modelo não sabe o que o código
        // gravou. Onde a resposta diz que NADA foi gravado ou que falta dado, a fala não a antecede — ela contradiria o resto
        const comFala = comAbertura && abertura && !DESFECHOS_SEM_FALA.has(desfecho) ? `${abertura}\n\n${textoDaResposta}` : textoDaResposta
        // o relato do que foi feito e do que não foi, por instrução (pedido 0059): escrito pelo código, vai na frente de qualquer resposta do turno
        const textoBruto = relatoDoTurno ? `${relatoDoTurno}\n\n${comFala}` : comFala
        // A TRAVA DE COERÊNCIA (0078): resposta que já abre por "Levantamento N (Cliente)" / "Orçamento N-PVC (Cliente)" nunca pergunta o cliente nem "qual levantamento"
        const trava = travaDeCoerencia(textoBruto)
        if (trava.descartou) rastro.trava = 'pergunta_de_identidade_descartada'
        const texto = trava.texto
        const envio = await enviarTexto(c.wuzapiToken, c.telefone, texto)
        await gravar(texto, envio.ok ? envio.id : null)
        if (!envio.ok) return fim('envio-falhou', `status_envio=${statusDoEnvio(envio)}${detalhe ? ` ${detalhe}` : ''}`)
        rastro.enviou = true
        return fim(desfecho, detalhe)
    }
    /**
     * A frase do MODELO (03/11/2026): o rascunho é a frase fixa de sempre, com o conteúdo obrigatório; o modelo a redige com a
     * personalidade e o histórico; o código valida (`redacaoValida`) e, se não passar, manda o rascunho. A redação já é a resposta
     * inteira: a `fala` não a antecede. A mesma resposta nunca sai duas vezes seguidas: a igual à última saída cai na validação.
     */
    const falar = async (rascunho: string, desfecho: DesfechoDaIa, detalhe = ''): Promise<DesfechoDaIa> => {
        const chave = process.env.ANTHROPIC_API_KEY
        if (noLevantamento()) { rastro.redacao = 'desligada_no_levantamento'; return await responder(rascunho, desfecho, `${detalhe}${ultimaSaida !== null && rascunho === ultimaSaida ? `${detalhe ? ' ' : ''}repetida=sim` : ''}`) }
        const r: Redacao = chave ? await redigir(chave, rascunho, { blocoDaEmpresa, historico, mensagem: c.texto, ultimaSaida }) : { texto: null, motivo: 'erro' }
        rastro.redacao = r.motivo
        if (r.texto !== null) return await responder(r.texto, desfecho, detalhe, false)
        return await responder(rascunho, desfecho, `${detalhe}${ultimaSaida !== null && rascunho === ultimaSaida ? `${detalhe ? ' ' : ''}repetida=sim` : ''}`)
    }
    // em que ponto a falha aconteceu decide a frase: antes de gravar, ao gravar, ou depois
    let gravando = false
    let gravado = false
    // O PEDIDO DE ORÇAMENTO DO NOME QUE AINDA NÃO TEM ORÇAMENTO (dono do produto, 19/11/2026, o caso da Daiane Pilger): "Quando ele pedir orçamento,
    // não pode devolver o levantamento para confirmar" — os levantamentos do nome dito, para o pedido valer como o "sim" e ir direto ao orçamento
    let pedidoDoOrcamento: ReadonlySet<string> | null = null
    try {
        // O REENVIO DO WUZAPI (03/11/2026): a entrada já estava gravada. Com a saída enviada, 200 sem conduzir nem reenviar; com a saída
        // sem id de envio (o envio falhou de fato), só o reenvio do texto gravado; sem saída, em voo (a primeira ainda roda) não se faz
        // nada — e mais velha que a janela, a primeira morreu, e a mensagem é conduzida de novo
        if (c.entrada.repetida) {
            const saida = await saidaDaEntrada(c.tenantId, c.entrada.id)
            if (saida === 'sem_migracao') return fim('repetida', 'gravacao=sem_migracao')
            if (saida && saida.enviada) return fim('repetida')
            if (saida) {
                const envio = await enviarTexto(c.wuzapiToken, c.telefone, saida.texto)
                if (!envio.ok) return fim('envio-falhou', `status_envio=${statusDoEnvio(envio)} reenvio=sim`)
                rastro.enviou = true
                if (envio.id) await marcarEnvio(c.tenantId, saida.id, envio.id)
                return fim('reenviada')
            }
            const idade = Date.now() - new Date(c.entrada.criadoEm).getTime()
            if (idade < JANELA_EM_VOO_MS) return fim('repetida', 'em_voo=sim')
            // a SEGUIDORA de uma rajada (pedido 0029) não tem saída própria: quem respondeu foi a última da rajada — o reenvio não conduz de novo
            if (c.midia && (await outraEntradaRespondida(c.tenantId, c.conversaId, c.entrada).catch((): false => false)) === true) return fim('repetida', 'rajada=seguidora')
        }
        // A RAJADA É UM ENVIO (dono do produto, 25/11/2026; pedido 0029): a entrada com mídia espera a rajada fechar; se chegou outra foto ou PDF
        // MAIS NOVO na rajada, esta não grava nem responde (a mais nova junta tudo); a última junta o texto (as legendas) e a mídia das anteriores e
        // conduz UMA vez. O texto sem mídia segue sozinho, como sempre. Sem a coluna `midia` (a migração 20261125000001 pendente), cada entrada segue
        // sozinha, como antes
        let midiasDaRajada: MidiaDaMensagem[] = []
        // O RESPIRO (0121): vale para toda entrada, texto ou mídia — espera `RAJADA.esperaMs` desde que a rota a entregou à conversa (a entrada chega aqui no instante em que é gravada)
        if (!c.entrada.repetida && (!c.midia || c.entrada.midiaGravada === true)) {
            if (RAJADA.esperaMs > 0) await new Promise<void>((r) => setTimeout(r, RAJADA.esperaMs))
            const rajada = await lerRajada(c.tenantId, c.conversaId, c.entrada).catch((): 'sem_migracao' => 'sem_migracao')
            if (rajada !== 'sem_migracao') {
                if (!('anteriores' in rajada)) return fim('rajada-seguidora')
                if (rajada.anteriores.length > 0) {
                    rastro.rajada = `entradas=${rajada.anteriores.length + 1}`
                    midiasDaRajada = rajada.anteriores.flatMap((e) => (e.midia && typeof e.midia === 'object' ? [e.midia as MidiaDaMensagem] : []))
                    c = { ...c, texto: [...rajada.anteriores.map((e) => e.texto), c.texto].filter((t) => t.trim() !== '').join('\n') }
                }
            }
        }
        const chave = process.env.ANTHROPIC_API_KEY
        if (!chave) return await responder(FALHA_SEM_CHAVE, 'sem-chave')

        // A MÍDIA (18/11/2026): baixada e conferida ANTES de qualquer leitura de catálogo; o que não se lê responde dizendo o que chegou e o que fazer
        let anexo: AnexoParaOModelo | null = null
        if (c.midia) {
            const leitura = leituraDaMidia(c.midia)
            if ('motivo' in leitura) { rastro.midia = marcaNoLog(c.midia, leitura.motivo); return await falar(leitura.frase, 'midia-nao-lida') }
            const baixada = await baixarMidia(c.wuzapiToken, c.midia)
            if ('detalhe' in baixada) { rastro.midia = marcaNoLog(c.midia, 'falhou_ao_baixar', leitura.como); return await falar(fraseDaRecusa(c.midia, 'falhou_ao_baixar'), 'midia-nao-lida', `download=${baixada.detalhe}`) }
            // O ÁUDIO (tarefa 0018, 18/11/2026): a transcrição vira o TEXTO da mensagem (com a legenda, se houver) — o modelo lê o que foi dito,
            // e a entrada gravada continua o marcador `[áudio]`. Cada recusa diz o que chegou e o que fazer; o texto transcrito nunca vai ao log
            if (leitura.como === 'audio') {
                const t = await transcreverAudio(c.tenantId, baixada.bytes, c.midia.mimetype, c.midia.segundos)
                if ('motivo' in t) {
                    rastro.midia = marcaNoLog(c.midia, t.motivo, 'audio')
                    return await falar(fraseDaRecusa(c.midia, t.motivo, t.segundos !== null ? { segundos: t.segundos } : {}), 'midia-nao-lida', t.detalhe)
                }
                rastro.midia = `${marcaNoLog(c.midia, 'lida', 'audio')} transcricao=${t.provider} segundos=${t.segundos ?? '-'} uso=${t.uso}`
                c = { ...c, texto: [c.texto, t.texto].filter((x) => x && x.trim()).join('\n') }
            } else {
            // A FOTO DE PÉ (21/12/2026): a ficha de lado é lida errado; a foto vai ao modelo da leitura já girada (`foto-de-pe.ts`)
            const dePe = leitura.como === 'imagem' ? await fotoDePe(process.env.ANTHROPIC_API_KEY, baixada.bytes) : null
            const conferida = conferirMidiaBaixada(c.midia, leitura.como, dePe?.bytes ?? baixada.bytes)
            if ('motivo' in conferida) { rastro.midia = marcaNoLog(c.midia, conferida.motivo, leitura.como); return await falar(conferida.frase, 'midia-nao-lida') }
            anexo = conferida.anexo
            rastro.midia = `${marcaNoLog(c.midia, 'lida', leitura.como)}${dePe ? ` giro=${dePe.graus ?? dePe.detalhe}` : ''}`
            }
        }
        // AS OUTRAS MÍDIAS DA RAJADA (pedido 0029): baixadas e conferidas como a do turno, e entregues ao modelo NA MESMA chamada; a que não se lê
        // fica de fora, contada no log (`rajada=… nao_lidas=N`) — o turno segue com as que se leram
        // 09/12/2026 (Anderson, Presidente Lucena): a rajada de 7 com a planta, a fachada e a planilha em FOTO e um ÁUDIO por último perdia as fotos (só iam ao
        // modelo se a última fosse foto ou PDF) e o outro áudio (contado como não lido). Agora: o ÁUDIO da rajada é transcrito para o texto, como o do turno;
        // e, sem foto no turno, a primeira foto da rajada vira o anexo e as outras vão junto
        if (midiasDaRajada.length > 0) {
            let naoLidas = 0
            const daRajada: AnexoParaOModelo[] = []
            const transcritos: string[] = []
            for (const m of midiasDaRajada) {
                const leitura = leituraDaMidia(m)
                if ('motivo' in leitura) { naoLidas += 1; continue }
                const baixada = await baixarMidia(c.wuzapiToken, m)
                if ('detalhe' in baixada) { naoLidas += 1; continue }
                if (leitura.como === 'audio') {
                    const t = await transcreverAudio(c.tenantId, baixada.bytes, m.mimetype, m.segundos)
                    if ('motivo' in t) { naoLidas += 1; continue }
                    transcritos.push(t.texto)
                    continue
                }
                const dePe = leitura.como === 'imagem' ? await fotoDePe(process.env.ANTHROPIC_API_KEY, baixada.bytes) : null
                const conferida = conferirMidiaBaixada(m, leitura.como, dePe?.bytes ?? baixada.bytes)
                if ('motivo' in conferida) { naoLidas += 1; continue }
                daRajada.push(conferida.anexo)
            }
            if (naoLidas > 0) rastro.rajada += ` nao_lidas=${naoLidas}`
            if (transcritos.length > 0) {
                rastro.rajada += ` audios=${transcritos.length}`
                // os áudios de ANTES, na ordem em que chegaram, antes do texto deste turno
                c = { ...c, texto: [...transcritos, c.texto].filter((x) => x && x.trim()).join('\n') }
            }
            if (daRajada.length > 0) {
                // sem foto ou PDF no turno (o turno foi texto ou áudio): a primeira da rajada é o anexo, com a instrução dela
                const principal: AnexoParaOModelo = anexo ?? daRajada[0]
                const extras = (anexo ? daRajada : daRajada.slice(1)).map((a) => a.bloco)
                anexo = extras.length > 0 ? { ...principal, extras, instrucao: `${principal.instrucao}\n${instrucaoDaRajada(extras.length + 1)}` } : principal
            }
        }

        // O TETO DE CONSUMO entraria aqui, ANTES da chamada (dono do produto, 22/10/2026: não agora).

        // Sem a lista de tipologias não há de onde a IA escolher, nem com o que calcular: a conversa
        // diz o que falta, sem chamar a LLM.
        // a falta de configuração (família, etapa, motor, tabela de preço) volta com a frase que a nomeia (PR D)
        // AS LEITURAS INDEPENDENTES VÃO JUNTAS (dono do produto, 04/11/2026): medido em produção, as 24 leituras em série antes do modelo
        // custavam 5 a 8 s por turno. Primeira onda: o que só depende da conta e da conversa. A ordem das RESPOSTAS continua a de antes.
        const [tabela, perfil, emMontagemLidos, contexto, lido, instrucoes, contextoLido, textosLidos, coresCanonicas, coresDaPorta, padroesLidos] = await Promise.all([
            lerFamiliasDaEmpresa(c.tenantId),
            // as cores do Perfil e a cor PREDOMINANTE da base (05/11/2026): a cor não dita é ela
            lerPerfilDaEmpresa(c.tenantId),
            lerLevantamentos(c.tenantId, c.remetenteId, true),
            // o contexto da empresa: vazio (ou a tabela ausente) é o pedido de hoje
            lerContextoDoAtendimento(c.tenantId),
            // o histórico da conversa (03/11/2026): as últimas mensagens, sem dinheiro, e a última saída como foi enviada
            lerHistorico(c.tenantId, c.conversaId, c.entrada.id),
            // a instrução de cada categoria preenchida (03/11/2026)
            lerInstrucoesDaEmpresa(c.tenantId),
            // o levantamento que a última saída tratou: o contexto do turno (18/11/2026)
            contextoDaConversa(c.tenantId, c.conversaId),
            // os textos da empresa por família e por fornecedor (20261121000003); o filtro do caminho ativo vem depois, com a montagem lida
            lerTextosDoCaminho(c.tenantId),
            // 0076: a lista canônica de cor (o fornecedor), na mesma onda: a cor do item e a predominante são SEMPRE o nome dela
            lerCoresCanonicas(),
            // 0134: a lista de cores de cada família de porta (a cor é validada pela tabela da família do item)
            lerCoresDaPortaPorFamilia(c.tenantId),
            // o padrão por ambiente da empresa (08/12/2026): nunca lança
            lerPadroesDoAmbiente(c.tenantId),
        ] as const)
        if ('frase' in tabela) return await responder(tabela.frase, 'sem-tipologias', `motivo=${tabela.motivo}${tabela.detalhe ? ` ${tabela.detalhe}` : ''}`)
        const doCodigo = familiasDoCodigo(tabela)
        const variasFamilias = tabela.familias.length > 1
        // a instrução escrita numa etapa que não fala com o modelo não tem efeito: o log diz qual (04/11/2026)
        rastro.instrucoesSemEfeito = tabela.familias.flatMap((f) => f.instrucoesSemEfeito.map((i) => `${i.numero}:${i.acao}:${i.caracteres}`)).join(',')
        // 0076: a lista de cores da empresa e a predominante falam o nome CANÔNICO ("Golden OAK" da base é AMADEIRADO GOLDEN OAK); o que o leitor não resolve fica como está
        const emCanonica = (c: string) => { const r = resolverCorCanonica(c, coresCanonicas); return 'cor' in r ? r.cor : c }
        const cores = coresCanonicas.length > 0 ? [...new Set(perfil.cores.map(emCanonica))] : perfil.cores
        const corPredominante = perfil.corPredominante === null || coresCanonicas.length === 0 ? perfil.corPredominante : emCanonica(perfil.corPredominante)
        // A MONTAGEM EXPIRA EM 24 H (dono do produto, 05/11/2026), como a pergunta em aberto: a que ficou mais de 24 h sem toque não captura
        // a mensagem de hoje — fica no banco como está, alcançável pelo nome. A linha [IA] diz `montagem=expirada`
        // Pode haver VÁRIAS em montagem do mesmo remetente (20261105000001): a mensagem sem nome cai na mais recentemente tocada
        const agora = new Date()
        const toque = (l: Levantamento) => Date.parse(l.atualizado_em ?? l.criado_em) || 0
        const montagensVivas = emMontagemLidos.filter((l) => !montagemExpirou(l.atualizado_em, l.criado_em, agora)).sort((a, b) => toque(b) - toque(a))
        if (emMontagemLidos.length > 0 && montagensVivas.length === 0) rastro.montagem = 'expirada'
        const [candidata] = montagensVivas
        // O CONTEXTO DO TURNO (dono do produto, 18/11/2026 — o "Sim" que respondia ao levantamento 24, do Alfredo Soares, e fechou o 23, da
        // Daiane Pilger, em montagem): "Se eu confirmei o Alfredo, tem que vir Alfredo [...] o turno age sobre o levantamento que foi citado,
        // criado ou confirmado naquele fio — e sobre nenhum outro." A montagem não é escolhida pelo ESTADO nem pela data: ela só captura a
        // mensagem quando é o levantamento que a ÚLTIMA saída tratou (gravado nela, 20261118000005). Fora do contexto, ela não é lida, não
        // recebe arquivo e não muda — a mensagem segue pelo nome e pela pergunta em aberto. Sem a migração o contexto é desconhecido: a montagem
        // nunca captura sem o nome (o vendedor que diz o nome chega a ela pelo caminho do nome)
        const contextoDoTurno = contextoLido === 'sem_migracao' ? null : contextoLido.levantamentoId
        if (contextoLido === 'sem_migracao') rastro.contextoDoTurno = 'sem_migracao'
        const emMontagem = contextoDoTurno === null ? undefined : montagensVivas.find((l) => l.id === contextoDoTurno)
        if (candidata && !emMontagem) rastro.montagem = 'fora_do_contexto'
        // Segunda onda: o que depende da família ou da montagem. As Variáveis de cada tipologia, POR FAMÍLIA, do motor do LEVANTAMENTO dela
        // (a etapa com GERAR_LEVANTAMENTO), por motor_id; os itens da montagem; e a pergunta em aberto do roteamento pelo nome — só fora da
        // montagem, que guarda a sua no levantamento — com os levantamentos do remetente que ela cita
        const [variaveisLidas, marcosLidos, itensDaMontagem, pergunta, limitesDaMontagem] = await Promise.all([
            // a aba COMPLETA, lida uma vez (pedido 0037): o agente recebe a forma SEM o Padrão (`paraOAgente`, a fronteira de 20/11/2026), e a
            // ESCOLHA DO DESENHO da folha recebe a completa — a condição do catálogo lê o padrão numérico (LT, LM, HI…), e sem ele 8 dos 11 itens
            // do levantamento 28 saíram sem figura em 26/11/2026
            Promise.all(tabela.familias.map(async (f) => [f.familia, await lerVariaveisDasTipologias(f.levantamento.id, 'documento')] as const)),
            // os marcos de correr (25/11/2026), na MESMA onda das Variáveis: a descrição da folha diz em quantos trilhos as folhas correm
            Promise.all(tabela.familias.map(async (f) => [f.familia, await lerMarcosDasTipologias(f.levantamento.id)] as const)),
            emMontagem ? lerItens(c.tenantId, emMontagem.id) : Promise.resolve([] as ItemGravado[]),
            // lida também na montagem (05/11/2026): a mensagem que traz OUTRO cliente, ou "novo", sai da montagem e aí a pergunta vale
            (async (): Promise<{ lida: PerguntaEmAberto | null | 'ausente' | 'expirada'; valida: PerguntaEmAberto | null; doRemetente: Levantamento[] | null }> => {
                const lida = await lerPerguntaEmAberto(c.tenantId, c.remetenteId)
                // a pergunta que VALE nesta mensagem — a guarda única: a 'ausente' não existe, e a 'expirada' (mais de 24 h, 05/11/2026) é como
                // se não houvesse; nada dela vai ao modelo, e os levantamentos que ela cita não são lidos
                const valida = lida !== null && lida !== 'ausente' && lida !== 'expirada' ? lida : null
                const doRemetente = valida ? await lerLevantamentos(c.tenantId, c.remetenteId, false) : null
                return { lida, valida, doRemetente }
            })(),
            // o pedido de autorização da medida fora do limite, gravado no item (18/11/2026)
            emMontagem ? lerLimites(c.tenantId, emMontagem.id) : Promise.resolve(new Map<number, LimiteDoItem>()),
        ] as const)
        const paraOAgenteDaFamilia = (porTipologia: Record<string, VariaveisDaTipologia>) => Object.fromEntries(Object.entries(porTipologia).map(([t, v]) => [t, paraOAgente(v)]))
        const { definicao, detalhe } = definicaoEDetalhe(tabela, Object.fromEntries(variaveisLidas.map(([f, v]) => [f, paraOAgenteDaFamilia(v)])), doCodigo, Object.fromEntries(marcosLidos))
        const definicaoDoDesenho = definicaoEDetalhe(tabela, Object.fromEntries(variaveisLidas), doCodigo, Object.fromEntries(marcosLidos)).definicao
        // TODAS as pendências da montagem (03/11/2026): a pergunta em aberto é uma só, e cobre todas
        const pendenciasAbertas = emMontagem ? pendenciasDoLevantamento(itensDaMontagem, definicao, doCodigo, (i) => tipologiaSemVidro(i, tabela.candidatos)) : []
        const pendenciaAberta = pendenciasAbertas[0] ?? null
        // a montagem sem pendência de esquadria que ficou esperando as CONDIÇÕES COMERCIAIS (06/11/2026): a pergunta delas é a pergunta em aberto
        let perguntaDasCondicoesAberta: string | null = null
        if (emMontagem && !pendenciaAberta && itensDaMontagem.length > 0) {
            const doArquivo = await lerLevantamentoDoArquivo(c.tenantId, emMontagem.id)
            const homonimosAbertos = doArquivo?.vendedor_nome && !doArquivo.vendedor_employee_id ? (await funcionariosPeloNome(c.tenantId, doArquivo.vendedor_nome, normalizarNome)).ativos : []
            if (homonimosAbertos.length > 1 && doArquivo?.vendedor_nome) perguntaDasCondicoesAberta = fraseDosHomonimos(doArquivo.vendedor_nome, homonimosAbertos)
            else if (doArquivo && !doArquivo.vendedor_nome) perguntaDasCondicoesAberta = FRASE_FALTA_O_VENDEDOR
            else if (doArquivo) {
                const r = condicoesComOCadastro(doArquivo, await lerPerfilDoVendedor(c.tenantId, doArquivo.vendedor_employee_id, itensDaMontagem.map((i) => i.familia ?? null)))
                if (r.faltam.length) perguntaDasCondicoesAberta = perguntaDasCondicoes(r.faltam, doArquivo.vendedor_nome)
            }
        }
        const lida = pergunta?.lida ?? null
        const marcaDaAberta: Rastro['aberta'] = lida === 'ausente' || lida === 'expirada' ? lida : lida ? lida.pergunta : '-'
        // sem a tabela (migração pendente), nada se grava nela; com a linha lá (válida OU expirada), ela é apagada quando se resolve
        const guardaLida = lida !== 'ausente'
        const temLinhaLida = lida !== null && lida !== 'ausente'
        const valida = pergunta?.valida ?? null
        const doRemetente: Levantamento[] | null = pergunta?.doRemetente ?? null
        // A CONFIRMAÇÃO que cita UM levantamento (o arquivo do apanhado, o acréscimo) só vale se ele é o contexto: o "sim" responde a ÚLTIMA coisa
        // que o agente perguntou, e só a ela (18/11/2026). Sem a migração do contexto, vale como antes
        const citaForaDoContexto = valida !== null && contextoLido !== 'sem_migracao'
            && (valida.pergunta === 'CONFIRMAR_APANHADO' || (valida.pergunta === 'CONFIRMAR_ACRESCIMO' && valida.nome === null))
            && valida.levantamentos[0] !== contextoDoTurno
        if (citaForaDoContexto) rastro.contextoDoTurno = 'pergunta_fora'
        const abertaLida = valida && doRemetente && !citaForaDoContexto ? await refazerPergunta(c.tenantId, valida, doRemetente, definicao, detalhe) : null
        // NA MONTAGEM a pergunta do roteamento não vale (ela guarda a sua no levantamento) — até a mensagem sair da montagem (abaixo)
        let aberta = emMontagem ? null : abertaLida
        let guardaPergunta = emMontagem ? false : guardaLida
        let temLinha = emMontagem ? false : temLinhaLida
        rastro.aberta = emMontagem ? '-' : marcaDaAberta

        // PORTA × JANELA (03/11/2026): a palavra DESTA mensagem continua valendo para a recusa da tipologia proposta (`aplicarProposta`)
        const aberturaDaMensagem = aberturaDita(c.texto)
        // A LISTA PELO ACUMULADO (dono do produto, 05/11/2026): as mensagens do vendedor na conversa mais esta, trecho a trecho — porta ou
        // janela E o tipo do motor (correr, maxim-ar, giro…); o trecho sem candidata traz a lista inteira. Só a lista do prompt: a validação
        // da tipologia proposta continua contra a lista inteira (`tipologias-candidatas.ts`)
        const acumulado = [...lido.mensagens.filter((m) => m.role === 'user').map((m) => m.content), c.texto]
        let filtro = filtrarPeloAcumulado(tabela.candidatos, acumulado)
        // 0137: quem fala de porta interna SEMPRE recebe as tipologias das famílias de porta interna habilitadas (o filtro por palavra não pode deixá-las de fora)
        const falaDePortaInterna = acumulado.some((t) => /\bportas?\s+internas?\b/.test(normalizarExpressao(t)))
        const dasPortasInternas = falaDePortaInterna ? tabela.candidatos.filter((x) => x.familia.startsWith('PORTA_INTERNA') && !filtro.candidatos.includes(x)) : []
        if (dasPortasInternas.length > 0) filtro = { ...filtro, candidatos: [...filtro.candidatos, ...dasPortasInternas] }
        // A LISTA PELA LINHA DITA (dono do produto, 16/12/2026): com a linha do organograma dita ("belíssima", "linha 25", "L-25"), o modelo lê só
        // as tipologias dela — e as escolhas e variáveis só dessas e das que o levantamento em montagem já tem. A validação continua com a lista inteira
        const pelaLinha = pelaLinhaDita(filtro.candidatos, tabela.candidatos, acumulado)
        // A FOTO E O PDF SEM A LISTA (bloco 3, dono do produto, 16/12/2026): o modelo lê e copia; a tipologia é escolhida pelo código, pela linha da
        // ficha. No lugar da lista (e das escolhas e variáveis dela), a árvore de linhas e séries. Texto e áudio continuam com a lista
        const semALista = anexo !== null
        const arvore = semALista ? arvoreDasLinhas(tabela.candidatos.map((x) => x.caminho)) : null
        const candidatosDoPrompt = semALista ? [] : pelaLinha.candidatos
        if (semALista) rastro.lista = `0/${tabela.candidatos.length} arvore=${arvore?.length ?? 0}`
        else if (pelaLinha.linhas.length) rastro.lista = `${candidatosDoPrompt.length}/${tabela.candidatos.length} linha=${pelaLinha.linhas.length}`
        else rastro.lista = `${candidatosDoPrompt.length}/${tabela.candidatos.length}`
        const tipologiasDaMontagem = new Set(itensDaMontagem.map((i) => i.tipologia).filter((t): t is string => t !== null))
        const doPrompt = tabela.candidatos.filter((x) => candidatosDoPrompt.includes(x) || tipologiasDaMontagem.has(x.tipologia))
        rastro.trechos = filtro.trechos
        rastro.trechosSemCandidata = filtro.semCandidata
        const escolhasPorTipologia = doPrompt.flatMap((x) => {
            const def = definicao({ tipologia: x.tipologia, familia: x.familia })
            const linhas = def ? escolhasParaOPrompt(def) : []
            return linhas.length ? [{ tipologia: variasFamilias ? `${x.tipologia} de ${x.rotulo}` : x.tipologia, linhas }] : []
        })
        const variaveisSemPadraoPorTipologia = doPrompt.flatMap((x) => {
            const def = definicao({ tipologia: x.tipologia, familia: x.familia })
            const linhas = def ? variaveisSemPadraoParaOPrompt(def) : []
            return linhas.length ? [{ tipologia: variasFamilias ? `${x.tipologia} de ${x.rotulo}` : x.tipologia, linhas }] : []
        })
        // o contexto, o histórico e as instruções já lidos na primeira onda: o rastro só os anota com a lista de tipologias em mãos
        rastro.contexto = contexto.estado
        blocoDaEmpresa = contexto.texto === null ? null : blocoDoContexto(contexto.texto).join('\n')
        historico = lido.mensagens
        ultimaSaida = lido.ultimaSaida
        saidas = lido.saidas ?? (lido.ultimaSaida !== null ? [lido.ultimaSaida] : [])
        rastro.historico = historico.length
        rastro.instrucoes = instrucoes.estado === 'sem_migracao' ? 'sem_migracao' : String(instrucoes.instrucoes.length)
        rastro.padroesDeAmbiente = padroesLidos.estado === 'sim' ? String(padroesLidos.padroes.length) : padroesLidos.estado === 'vazio' ? '-' : padroesLidos.estado
        // a instrução da etapa corrente de cada família (04/11/2026): só a de GERAR_LEVANTAMENTO, só preenchida
        const instrucoesDasEtapas = tabela.familias.flatMap((f) => (f.instrucaoDoLevantamento ? [f.instrucaoDoLevantamento] : []))
        rastro.instrucoesDasEtapas = instrucoesDasEtapas.length
        // a descrição da etapa corrente, do catálogo (20261120000001): só a escrita
        const descricoesDasEtapas = tabela.familias.flatMap((f) => (f.descricaoDoLevantamento ? [f.descricaoDoLevantamento] : []))
        rastro.descricoesDasEtapas = descricoesDasEtapas.length
        // O CAMINHO ATIVO (20261121000003): a família das esquadrias em montagem que já a têm; sem nenhuma, as famílias que a conversa oferece
        const textosDoCaminho = textosDoCaminhoAtivo(textosLidos, familiasDoCaminhoAtivo(itensDaMontagem, tabela.familias))
        rastro.textosDoCaminho = textosLidos.estado === 'sem_migracao' ? 'sem_migracao' : String(textosDoCaminho.length)
        // o pedido gravado que ainda vale para o item, dito de novo: a medida e o limite da tipologia pedida (a primeira linha do motor com o código)
        const fraseDoPedidoGravado = (l: LimiteDoItem | undefined, i: ItemDoLevantamento): string | null => {
            if (!l || !pedidoEmAberto(l, i)) return null
            const doCodigoPedido = tabela.candidatos.filter((x) => x.tipologia === l.tipologia).slice(0, 1)
            return doCodigoPedido.length ? fraseDoPedidoDeAutorizacao(i, doCodigoPedido, doCodigoPedido[0]) : null
        }
        // O PEDIDO DE AUTORIZAÇÃO EM ABERTO (18/11/2026) vai ao modelo como pergunta em aberto: o "sim" do vendedor é a resposta a ele
        const pedidosDaMontagem = limitesDaMontagem === 'sem_migracao' ? [] : itensDaMontagem.flatMap((i) => {
            const frase = fraseDoPedidoGravado(limitesDaMontagem.get(i.ordem), i)
            return frase === null ? [] : [itensDaMontagem.length > 1 ? `Item ${i.ordem}: ${frase}` : frase]
        })
        // A REFERÊNCIA POR NÚMERO (pedido 0050, 27/11/2026): "levantamento N" / "orçamento N", com ou sem verbo, é o registro N que JÁ EXISTE na empresa, e
        // vence qualquer pergunta pendente (que é abandonada). Decidido ANTES do modelo: a mensagem sem conteúdo de esquadria não é lista nova nem resposta
        // A IDENTIFICAÇÃO DETERMINÍSTICA (pedido 0062, regras invioláveis do PO, 28/11/2026): ANTES do modelo, no código. Ordem: (a) o número de levantamento/orçamento
        // citado em QUALQUER posição (com o texto do próprio agente colado, com ou sem verbo); (b) o nome de cliente de um levantamento que já existe; (c) o levantamento
        // ativo da conversa; (d) só então novo. O modelo nunca decide qual levantamento é. Dois com o mesmo nome: pergunta listando.
        // COPIAR (0083, 30/11/2026): "copia o orçamento 34 e faz na cor preto" cria um levantamento NOVO com os itens do 34 (o 34 não é tocado) e o mostra, perguntando se gera o orçamento
        let referenciaDaCopia: ReferenciaPorNumero | null = null
        let avisoDaCopia = ''
        // SEPARAR UM ITEM NUM ORÇAMENTO PRÓPRIO (pedido 0106, 02/12/2026): "separa a porta marrom num orçamento próprio" — no código, antes do modelo. O número
        // dito é o do levantamento; sem número, o levantamento mais recente de quem fala. O item é o dito pelo número ou o ÚNICO que as palavras descrevem
        const pedidoSeparacao = pedidoDeSeparacao(c.texto)
        if (pedidoSeparacao) {
            const adminDaSeparacao = (await permissaoDoRemetente(c.tenantId, c.remetenteId)).admin === true
            if (temLinhaLida) await apagarPerguntaEmAberto(c.tenantId, c.remetenteId)
            const r = await separarPelaConversa(c.tenantId, c.remetenteId, adminDaSeparacao, pedidoSeparacao)
            return await responder(r.frase, r.desfecho, r.rastro, false)
        }
        const pedidoCopia = pedidoDeCopia(c.texto)
        if (pedidoCopia) {
            const adminDaCopia = (await permissaoDoRemetente(c.tenantId, c.remetenteId)).admin === true
            if (temLinhaLida) await apagarPerguntaEmAberto(c.tenantId, c.remetenteId)
            let corDaCopia: string | null = null
            if (pedidoCopia.cor !== null) {
                const dic = await lerDicionarioDaConta(c.tenantId)
                const doDic = dic.ok ? procurarNoDicionario('COR', pedidoCopia.cor, dic.linhas, c.tenantId)?.referencia ?? null : null
                const lista = await lerCoresCanonicas()
                const r = resolverCorDaCopia(pedidoCopia.cor, lista, doDic)
                if (!('cor' in r)) return await responder(fraseDaCorSemResolver(pedidoCopia.cor, r.candidatas), 'copia-cor-nao-resolvida', `copia=levantamento:${pedidoCopia.numero}`)
                corDaCopia = r.cor
                avisoDaCopia = `${fraseDaCorEntendida(r.cor)} `
            }
            const feita = await copiarLevantamento({ tenantId: c.tenantId, remetenteId: c.remetenteId, admin: adminDaCopia, numero: pedidoCopia.numero, cor: corDaCopia, soItens: pedidoCopia.soItens })
            if (!('novo' in feita)) return await responder(fraseDaCopiaInexistente(pedidoCopia.numero), 'referencia-inexistente', `copia=levantamento:${pedidoCopia.numero} motivo=${feita.motivo}`)
            avisoDaCopia += `${fraseDaCopiaFeita(feita.origem.numero, feita.novo.numero, corDaCopia)} ${fraseDaPalhetaNaCopia(feita.palheta)}${feita.palheta ? ' ' : ''}`.replace(/\s+$/, ' ').replace(/ {2,}/g, ' ')
            rastro.identificacao = `copia=${feita.origem.numero}->${feita.novo.numero}`
            referenciaDaCopia = { tipo: 'levantamento', numero: feita.novo.numero }
        }
        // O NÚMERO NU QUE RESPONDE À PERGUNTA DO ITEM (dono do produto, 18/12/2026: "Item 11 (…): é lambri duplo 100, 155 ou 210 mm?" — "155"): com a
        // pergunta da etapa 1 em aberto, o número é a resposta, nunca o levantamento 155
        const respondeOItem = etapaDasSaidas(saidas)?.etapa === 'responde-a-etapa-um'
        let referencia: ReferenciaPorNumero | null = referenciaDaCopia ?? referenciaPorNumero(c.texto, { numeroNu: valida === null && !respondeOItem })
        // 0140: "então pode me atualizar o arquivo do levantamento?" (sem número) é o levantamento do CONTEXTO do turno — nunca um levantamento novo
        if (!referencia && contextoDoTurno !== null && valida === null) {
            const semNumero = pedidoSemNumero(c.texto)
            if (semNumero) {
                const adminDoContexto = (await permissaoDoRemetente(c.tenantId, c.remetenteId)).admin === true
                const numeroDoContexto = (await levantamentosParaIdentificar(c.tenantId, c.remetenteId, adminDoContexto, contextoDoTurno))[0]?.numero ?? null
                if (numeroDoContexto !== null) { referencia = { tipo: 'levantamento', numero: numeroDoContexto, ...(semNumero.calcular ? { calcular: true as const } : {}) }; rastro.identificacao = `contexto=${numeroDoContexto}` }
            }
        }
        let citado: { numero: number; nome: string } | null = null
        // O "SIM" AO LEVANTAMENTO MOSTRADO (0063, regras 2 e 4): a pergunta "Confirma para gerar o orçamento?" fica esperando; o "sim" a ELA calcula o orçamento
        // com as regras e os preços de hoje (o mesmo do pedido explícito do orçamento). Qualquer outro comando a cancela (a referência apaga a pergunta)
        if (!referencia && valida !== null && valida.pergunta === 'CONFIRMAR_APANHADO' && valida.nome === MARCA_DO_LEVANTAMENTO_MOSTRADO && ehConfirmacaoCurta(c.texto)) {
            const adminDoSim = (await permissaoDoRemetente(c.tenantId, c.remetenteId)).admin === true
            const doSim = (await levantamentosParaIdentificar(c.tenantId, c.remetenteId, adminDoSim, valida.levantamentos[0]))[0]
            if (doSim) referencia = { tipo: 'levantamento', numero: doSim.numero, calcular: true }
        }
        const ditoPorNumero = referencia ? null : numeroCitado(c.texto)
        if (ditoPorNumero?.tipo === 'levantamento') {
            // o número citado com texto em volta (a esquadria nova, a resposta colada): é o levantamento dele, e o modelo não decide qual é
            const adminDaIdentificacao = (await permissaoDoRemetente(c.tenantId, c.remetenteId)).admin === true
            const existentes = await levantamentosParaIdentificar(c.tenantId, c.remetenteId, adminDaIdentificacao)
            citado = existentes.find((l) => l.numero === ditoPorNumero.numero) ?? null
            if (citado) rastro.identificacao = `levantamento=${citado.numero}`
        }
        if (referencia) {
            rastro.rota = 'REFERENCIA'
            const admin = (await permissaoDoRemetente(c.tenantId, c.remetenteId)).admin === true
            const achado = await acharReferencia(c.tenantId, c.remetenteId, admin, referencia)
            if (temLinhaLida) await apagarPerguntaEmAberto(c.tenantId, c.remetenteId)
            if (achado.achou === 'nenhum') return await responder(fraseDoNumeroInexistente(referencia, achado.ultimos), 'referencia-inexistente', `referencia=${referencia.tipo}:${referencia.numero}`, false)
            const lev = achado.lev
            rastro.levantamento = lev.id
            const resumo = fraseDoResumoDoLevantamento(lev)
            const deps = dependenciasDoServidor((telefone, nomeDoArquivo, pdf) =>
                enviarAoPrimeiroQueAceitar(destinosDoWhatsApp(telefone, c.telefone), (destino) => enviarDocumento(c.wuzapiToken, destino, nomeDoArquivo, pdf)))
            // O levantamento em montagem que o "Atualize"/"levantamento N" relê: porta interna sem medida recebe o padrão, pendência de verdade é perguntada
            // (junta), e sem pendência o estado volta a COMPLETO. Devolve a resposta quando pergunta; null quando o levantamento ficou completo
            const completarEmMontagem = async () => {
        const itens = await lerItens(c.tenantId, lev.id)
        // REGRA INVIOLÁVEL da porta interna (PO, 06/12/2026): o "Atualize" relê os itens JÁ gravados; porta interna sem medida recebe 800 x 2100 e segue, nunca pergunta
        for (const it of itens) {
            const padrao = medidaPadraoDoItemGravado(it, doCodigo)
            if (padrao === null) continue
            const { error: erroDaMedida } = await supabaseAdmin.from('orcamentista_levantamento_item')
                .update({ largura_mm: padrao.largura_mm, altura_mm: padrao.altura_mm, obs: padrao.obs }).eq('id', it.id).eq('tenant_id', c.tenantId)
            if (erroDaMedida) throw new ErroAoGravar(`orcamentista_levantamento_item: não consegui gravar a medida padrão da porta interna (${erroDaMedida.message})`)
            it.largura_mm = padrao.largura_mm; it.altura_mm = padrao.altura_mm; it.obs = padrao.obs
        }
        const faltam = pendenciasDoLevantamento(itens, definicao, doCodigo, (i) => tipologiaSemVidro(i, tabela.candidatos))
        if (faltam.length > 0) return await falar(`${resumo.replace(/:$/, '')} ainda está em montagem. ${perguntaDasPendencias(faltam, itens.length)}`, 'referencia-pendente', `referencia=levantamento:${lev.numero} faltam=${faltam.length}`)
        // 0139 (PO, 05/12/2026): o estado gravado nunca recusa sozinho — a completude é RECALCULADA pelos itens; sem item incompleto, o levantamento
        // volta a COMPLETO (a limpeza de itens vazios não devolvia o estado) e segue. Só recusa nomeando o que falta (acima)
        const { data: promovido, error: erroDoEstado } = await supabaseAdmin.from('orcamentista_levantamento').update({ estado: COMPLETO, atualizado_em: new Date().toISOString() })
            .eq('id', lev.id).eq('tenant_id', c.tenantId).eq('estado', EM_MONTAGEM).select('id')
        if (erroDoEstado || (promovido ?? []).length > 1) throw new ErroAoGravar(`orcamentista_levantamento: não consegui recalcular o estado (${erroDoEstado?.message ?? 'linhas atingidas: ' + (promovido ?? []).length})`)
        rastro.estadoRecalculado = (promovido ?? []).length === 1 ? 'COMPLETO' : '-'
                return null
            }
            // "levantamento N"/"Atualize o levantamento N" (sem pedir o orçamento) em montagem: completa (padrões, pendências) e MOSTRA o levantamento;
            // o orçamento só sai no "sim" ou no pedido explícito (REGRA INVIOLÁVEL, PO, 06/12/2026: levantamento é uma etapa, orçamento é outra)
            if (achado.achou === 'levantamento' && referencia.calcular !== true && lev.estado !== COMPLETO) {
                const pergunta = await completarEmMontagem()
                if (pergunta !== null) return pergunta
                lev.estado = COMPLETO
            }
            // O LEVANTAMENTO E O ORÇAMENTO SÃO ETAPAS SEPARADAS (0063, correção da regra 2 da 0050): "levantamento N" mostra o LEVANTAMENTO de hoje e pergunta
            // se gera o orçamento — NÃO calcula. O "sim" depois dele calcula (a pergunta CONFIRMAR_APANHADO fica esperando); o pedido explícito do orçamento
            // ("orçamento 13-PVC", "gerar orçamento do levantamento 13") calcula direto
            if (achado.achou === 'levantamento' && referencia.calcular !== true && lev.estado === COMPLETO) {
                const itensDoLev = await lerItens(c.tenantId, lev.id)
                const vidrosDoLev = await lerVidrosPadraoDaConta(c.tenantId)
                const { dados, folha } = await gerarArquivoDoLevantamento({ tenantId: c.tenantId, levantamentoId: lev.id, itens: itensDoLev, definicao, detalhe, definicaoDoDesenho,
                    vidroPadrao: vidrosDoLev.ok ? (i) => vidroNoConsiderado(vidrosDoLev, i, tabela.candidatos) : undefined })
                if ('recusas' in folha) return await responder(`${resumo} ${fraseDoArquivoRecusado(folha.recusas)}`, 'arquivo-recusado', `referencia=levantamento:${lev.numero}`, false)
                if (!dados) return await responder(`${resumo} ${fraseDoArquivoRecusado(['O levantamento não foi achado.'])}`, 'arquivo-recusado', `referencia=levantamento:${lev.numero}`, false)
                const guardadaDoLev = await gravarPerguntaEmAberto(c.tenantId, c.remetenteId, { pergunta: 'CONFIRMAR_APANHADO', nome: MARCA_DO_LEVANTAMENTO_MOSTRADO, levantamentos: [lev.id], itens: [] })
                const envio = await enviarDocumento(c.wuzapiToken, c.telefone, folha.nomeDoArquivo, folha.pdf)
                const doArquivoDoLev = `arquivo_paginas=${folha.paginas} arquivo_enviado=${envio.ok ? 'sim' : `nao status_arquivo=${statusDoEnvio(envio)}`} pergunta=${guardadaDoLev ? 'sim' : 'sem_migracao'}`
                if (!envio.ok) return await responder(`${resumo} ${FALHA_NO_ENVIO_DO_ARQUIVO}`, 'arquivo-nao-enviado', doArquivoDoLev, false)
                return await responder(`${avisoDaCopia}${resumo} o levantamento está no arquivo, com os dados de hoje. Confirma para gerar o orçamento?`, 'arquivo', `referencia=levantamento:${lev.numero} ${doArquivoDoLev}`, false)
            }
            let sim: ResultadoDoSim
            if (achado.achou === 'orcamento') {
                // "orçamento N": o mesmo que o botão "Calcular" da tela — recalcula ESSE orçamento com as regras e preços de agora e gera o arquivo
                const n = String(achado.orc.numero)
                // o vendedor lê o NOME do orçamento (o número exibido), nunca o número interno (pedido 0058, item 4)
                const exibido = await numeroExibidoDoOrcamento(c.tenantId, achado.orc.id).catch(() => n)
                try {
                    const calc = await calcularOrcamento(c.tenantId, achado.orc.id)
                    const etapa = await etapaDoPreco(c.tenantId, achado.orc.id, deps)
                    sim = { rastro: `orcamento=${n} calculo=ok ${etapa.rastro}`, paraOVendedor: etapa.paraOVendedor, ...(etapa.enviadoPara ? { enviadoPara: etapa.enviadoPara, idDoEnvio: etapa.idDoEnvio ?? null } : {}),
                        ...(resumoDasFaltas(calc.faltas) ? { faltasDePreco: resumoDasFaltas(calc.faltas) } : {}) }
                } catch (e) {
                    sim = e instanceof ErroDoCalculo
                        ? { rastro: `orcamento=${n} calculo=recusou recusas=${e.recusas.length}`, paraOVendedor: fraseDoArquivoQueNaoChegou(null, `o cálculo do orçamento ${exibido} recusou. Falta: ${e.recusas.join('; ')}`) }
                        : { rastro: `orcamento=${n} calculo=falhou`, paraOVendedor: fraseDoArquivoQueNaoChegou(null, fraseDoErroDoSistema('o cálculo', exibido)) }
                }
            } else if (lev.estado !== COMPLETO) {
                // o levantamento ainda em montagem: carregado como o contexto da conversa; a pergunta é só a escolha que falta, item a item
                const pergunta = await completarEmMontagem()
                if (pergunta !== null) return pergunta
                sim = await atravessarNoSim(c.tenantId, lev.id, (orcId) => etapaDoPreco(c.tenantId, orcId, deps))
            } else {
                // "levantamento N": carrega, mostra o resumo e calcula com as regras e preços de agora — o mesmo caminho do "sim", sem reenviar o arquivo velho
                // 0137: com a família dita ("as portas internas do 39"), só o orçamento dela
                sim = await atravessarNoSim(c.tenantId, lev.id, (orcId) => etapaDoPreco(c.tenantId, orcId, deps), undefined, null,
                    referencia.familia === 'PORTA_INTERNA' ? (f) => f.startsWith('PORTA_INTERNA') : undefined)
            }
            rastro.etapas.calcular = `referencia=${referencia.tipo}:${referencia.numero} ${sim.rastro}`
            const orcamentos = ordemDoOrcamento(await lerOrcamentosDosLevantamentos(c.tenantId, [{ id: lev.id, nome: lev.nome }]))
            // 0137: com a família dita, só os orçamentos dela entram no resumo
            const feitos = achado.achou === 'orcamento' ? orcamentos.filter((o) => o.numero === achado.orc.numero)
                : referencia.familia === 'PORTA_INTERNA' ? orcamentos.filter((o) => o.familias.length > 0 && o.familias.every((f) => /porta\s+interna/i.test(f))) : orcamentos
            const quais = feitos.length ? feitos.map((o) => nomeDoOrcamento(o)).join(' e ') : achado.achou === 'orcamento' ? `orçamento “${achado.orc.nome}”` : null
            const entregue = sim.enviadoPara !== undefined && telefonesCasam(sim.enviadoPara, c.telefone)
            // o resumo do 0061: só o orçamento pelo NOME, o estado (completo ou PARCIAL com o que falta) e o arquivo; nada de quantidade de itens nem cor.
            // O que falta já vai NOMEADO no resumo: o texto dos questionamentos não se repete
            // O RESUMO SIMPLES (07/12/2026): arquivo entregue, nada faltando e todos com valor — o nome do cliente, uma linha por orçamento e o total. Senão, o resumo de sempre
            // sem observação na conversa (dono do produto, 22/12/2026): o parcial também sai no resumo simples; o que falta fica em Atualizações
            const simples = entregue && feitos.length > 0
                ? fraseDoResumoSimples(lev.nome, feitos.map((o) => ({ numeroExibido: numeroDoResumo(o), familias: o.familias, valor: o.valor }))) : null
            const cabeca = simples ?? (quais ? fraseDoResumoCalculado(lev, quais, entregue, sim.faltasDePreco ?? null) : resumo)
            const resto = entregue ? [simples ? avisoSemOsPercentuaisMantidos(sim.aviso) : sim.aviso] : [sim.paraOVendedor ?? fraseDoArquivoQueNaoChegou(null, 'o orçamento não foi gerado'), sim.aviso]
            return await responder([cabeca, ...resto].filter(Boolean).join('\n\n'), 'referencia-por-numero', `referencia=${referencia.tipo}:${referencia.numero} so_arquivo=${entregue ? 'sim' : 'nao'}`, false)
        }
        // os textos dos agentes vêm do catálogo; sem eles, falta de configuração NOMEADA (nunca um prompt pela metade)
        let agentes: TextosDosAgentes
        try { agentes = await lerTextosDosAgentes() } catch (e) {
            if (e instanceof FaltaDeConfiguracao) return await responder(e.frase, 'sem-tipologias', 'motivo=AGENTE')
            throw e
        }
        const resposta = await chamarLlm(chave, c.texto, {
            agentes, contexto: contexto.texto, instrucoes: instrucoes.instrucoes, padroesDeAmbiente: padroesLidos.padroes, instrucoesDasEtapas, descricoesDasEtapas, textosDoCaminho,
            candidatos: candidatosDoPrompt, arvore, variasFamilias, cores, escolhasPorTipologia, variaveisSemPadraoPorTipologia,
            montagem: emMontagem ? { nome: emMontagem.nome, itens: itensDaMontagem.map(camposParaOPrompt) } : null,
            perguntaEmAberto: pendenciaAberta ? [...pedidosDaMontagem, perguntaDasPendencias(pendenciasAbertas, itensDaMontagem.length, null, filtro.jaDito)].join('\n')
                : perguntaDasCondicoesAberta ?? aberta?.paraOPrompt ?? aberta?.texto ?? null,
            hoje: !pendenciaAberta && aberta && ehResgate(aberta.p) ? dataBR(new Date().toISOString()) : null,
            // o CICLO DE CONSULTA (etapa 2): o catálogo INTEIRO desta empresa (o servidor já o leu por tenant) e as cores dela; null no modo atual
            consulta: { candidatos: tabela.candidatos, cores },
        }, rastro.ia, historico, anexo && { ...anexo, instrucao: instrucaoComCroqui(anexo.instrucao, agentes.leituraDoCroqui) })
        // só existe com anexo, e o anexo só existe com a mídia
        if (resposta.tipo === 'midia-recusada') {
            rastro.etapas.coletar = `historico=${rastro.historico} ia=midia-recusada faltou=ia`
            rastro.midia = marcaNoLog(c.midia as MidiaDaMensagem, 'recusada_pela_ia', anexo?.como)
            return await falar(fraseDaMidiaRecusadaPelaIa(c.midia as MidiaDaMensagem), 'midia-nao-lida', resposta.detalhe)
        }
        // AS LINHAS DA MENSAGEM CONTRA AS LIDAS (24/11/2026): quantas linhas com texto o vendedor mandou e quantas esquadrias a IA devolveu — para
        // o corte da lista aparecer na medição em vez de sumir. Só contagem; com a foto ou o PDF, as linhas são as do texto que acompanha
        const linhasDaMensagem = c.texto.split('\n').filter((l) => l.trim() !== '').length
        if (resposta.tipo === 'lista-cortada') {
            rastro.etapas.coletar = `historico=${rastro.historico} ia=lista-cortada faltou=lista_inteira linhas_msg=${linhasDaMensagem} lidas=${resposta.lidas}`
            return await responder(falhaDaListaCortada(resposta.lidas), 'lista-cortada', resposta.detalhe)
        }
        if (resposta.tipo !== 'ok') {
            rastro.etapas.coletar = `historico=${rastro.historico} ia=${resposta.tipo} faltou=ia linhas_msg=${linhasDaMensagem} lidas=0`
            // o prazo estourou (04/11/2026): a linha [IA] sai AGORA, antes de qualquer envio — se a função morrer depois, o motivo já está no log
            if (resposta.tipo === 'prazo-esgotado') {
                // UM ENVIO, UMA RESPOSTA (pedido 0027): a outra mensagem da mesma rajada já respondeu — o aviso não sai, e o log diz por quê
                const outra = await outraEntradaRespondida(c.tenantId, c.conversaId, c.entrada).catch((): false => false)
                if (outra === true) return fim('prazo-esgotado', `${resposta.detalhe} aviso=suprimido_outra_respondeu`)
                anotar(rastro, 'prazo-esgotado', `${resposta.detalhe} antes_do_envio=sim`)
            }
            // DEFEITO 3: o vendedor sempre fica sabendo — sem detalhe técnico
            const frase = resposta.tipo === 'sem-saldo' ? FALHA_SEM_SALDO : resposta.tipo === 'recusa' ? FALHA_RECUSA : resposta.tipo === 'prazo-esgotado' ? FALHA_PRAZO_DA_IA : FALHA_DA_IA
            return await responder(frase, resposta.tipo, resposta.detalhe)
        }
        const proposta = resposta.proposta
        // 0062: o levantamento que a mensagem identifica (por número ou por nome) é o dono do nome — o modelo não decide qual é. O nome dele entra no texto
        // lido para o nome, porque o número citado não traz as palavras do nome
        if (citado) (proposta as { nome?: unknown }).nome = citado.nome
        const textoDoNome = citado ? `${c.texto}\n${citado.nome}` : c.texto
        // O TEXTO LIDO DA IMAGEM (dono do produto, 18/11/2026): conta como texto do vendedor para conferir o nome, a cidade e o vidro — mas o que
        // vier SÓ dele espera um "sim" curto antes de gravar (`lido-da-imagem.ts`). Só existe com a foto ou o PDF; nunca vai ao log
        // A COLUNA EM LISTA FECHADA (22/12/2026): a coluna de cada item é conferida contra os cabeçalhos da ficha (a linha COLUNAS) logo na entrada —
        // tudo o que vem depois (os pedidos gravados, o padrão, o arquivo) lê a coluna pelo nome da lista, nunca pela frase que o modelo escreveu
        const lidaDaImagem = textoDaImagemDaProposta(proposta, anexo !== null)
        const padronizada = lidaDaImagem === null ? null : padronizarColunas(lidaDaImagem)
        const textoDaImagem = padronizada ? padronizada.texto : lidaDaImagem
        if (padronizada && padronizada.itens > 0) rastro.colunasDaFicha = padronizada.comCabecalho ? `${padronizada.conferidas}/${padronizada.itens}` : 'sem_cabecalho'
        const textoComImagem = comOTextoDaImagem(c.texto, textoDaImagem)
        /** O nome lido SÓ da imagem: o que não passa no texto da mensagem e passa no texto da imagem. */
        const nomeDaImagem = textoDaImagem === null || nomeDaMensagem(proposta.nome, c.texto) !== null || nomeDoCliente(proposta, c.texto) !== null ? null
            : nomeDaMensagem(proposta.nome, textoComImagem) ?? nomeDoCliente(proposta, textoComImagem)
        // OS DADOS DO LEVANTAMENTO (06/11/2026): o cliente, as condições, o vendedor, e os ambientes e a obs de cada item — só o que foi DITO NESTA
        // mensagem (`dados-do-levantamento.ts`); o que não passa cai, e a proposta segue com o resto
        // os AMBIENTES lidos do croqui (08/12/2026): o nome conferido também no texto da imagem, e a quantidade contada no desenho
        const dadosDaMensagem = lerDadosDaMensagem(proposta, c.texto, textoDaImagem)
        // A MONTAGEM NÃO ABSORVE OUTRO CLIENTE (dono do produto, 05/11/2026): "Cliente: Maria Cristina" virou levantamento "Jorge Koss" porque
        // a rota MONTAGEM decidia antes de ler o nome. Agora o nome/cliente da mensagem é lido também aqui: um cliente DIFERENTE do levantamento
        // em montagem, ou o pedido de "novo", tira a mensagem da montagem e ela segue o roteamento pelo nome (novo, ou o existente que ela cita)
        // AS MENSAGENS RECENTES DA CONVERSA (16/11/2026): onde o nome pode ter sido dito antes — "é o mesmo de antes" retoma o que está nelas
        const naConversa = historico.map((m) => m.content)
        // a foto de OUTRO cliente também tira da montagem: o nome dela segue para a confirmação, nunca entra no levantamento em montagem
        const nomeNaMensagem = nomeDitoOuRetomado(proposta.nome, textoDoNome, naConversa) ?? nomeDoCliente(proposta, c.texto) ?? nomeDaImagem
        const outroCliente = emMontagem !== undefined && nomeNaMensagem !== null && normalizarNome(nomeSemPrefixo(nomeNaMensagem)) !== normalizarNome(emMontagem.nome)
        const pedeNovo = emMontagem !== undefined && proposta.novo === true
        const saiDaMontagem = outroCliente || pedeNovo
        // A FOTO DO LEVANTAMENTO EM MONTAGEM É DO VENDEDOR (16/12/2026, o caso Anderson: `vidro_nao_dito=14`): a exceção do "nome só da foto"
        // (18/11/2026) é para o cliente NOVO. Quando o nome da foto é o do levantamento em montagem, o texto dela vale como a mensagem para o vidro
        const fotoDoVendedor = textoDaImagem !== null && (nomeDaImagem === null || (emMontagem !== undefined && !saiDaMontagem))
        const textoDoVidro = fotoDoVendedor ? textoComImagem : c.texto
        if (saiDaMontagem) {
            rastro.montagem = pedeNovo ? 'novo' : 'outro_cliente'
            aberta = abertaLida
            guardaPergunta = guardaLida
            temLinha = temLinhaLida
            rastro.aberta = marcaDaAberta
        }
        // O TEXTO DA FOTO NAS LINHAS DO VENDEDOR (dono do produto, 19/11/2026, o caso do Dirceu Gonzalez: "Persiana - 1,80 x 1,40" escrito na
        // foto gerou "é janela ou porta?" e "como abre?", porque as linhas da conversa eram só "[imagem]" — `trechos=0` no log). A foto é o
        // vendedor escrevendo: o texto lido dela (nesta mensagem, ou o guardado na confirmação da foto, no turno do "sim") entra nas linhas que
        // decidem a abertura, o tipo e o padrão. A lista do prompt já foi; a decisão do padrão e a pergunta usam as linhas com a foto
        const textoDaFotoGuardado = aberta?.p.pergunta === 'CONFIRMAR_DA_IMAGEM' ? aberta.p.dadosDaImagem?.texto ?? null : null
        // O PEDIDO GUARDADO (a etapa 2, 16/12/2026): sem foto nova nesta mensagem, o que a ficha disse de cada item da montagem volta como a linha
        // dele, no formato da ficha — é o que o motor lê depois do "sim" para decidir o tipo (a foto da ficha não volta: o texto dela não é guardado)
        const pedidosGuardados = emMontagem && textoDaImagem === null && itensDaMontagem.length ? await lerPedidos(c.tenantId, emMontagem.id) : new Map<number, string>()
        // A RESPOSTA À PERGUNTA DE UM ITEM SÓ É DA LINHA DELE (18/12/2026, o tamanho do lambri: "155", e "maxim ar"): com o pedido gravado no turno da
        // ficha, a linha do item vem dele, e a resposta curta, solta, seria uma linha geral que a do item cala
        const daPerguntaDoItem = (() => { const e = etapaDasSaidas(saidas); return e?.etapa === 'responde-a-etapa-um' ? itensDaPergunta(e.saida) : [] })()
        // as frases do vendedor sobre cada item neste turno, para gravar na linha dele depois do levantamento (22/12/2026: a resposta não se perde).
        // A resposta à pergunta de UM item é dele inteira; a que cita itens vale, por frase, para cada item citado
        const respostasDoItem = new Map<number, { pedido: string; frase: string }>()
        if (daPerguntaDoItem.length) {
            for (const [ordem, pedido] of pedidosGuardados) {
                const frase = frasesDoItem(c.texto, ordem)
                const cita = itensCitados(c.texto).size > 0
                if (frase.trim() && (cita || (daPerguntaDoItem.length === 1 && daPerguntaDoItem[0] === ordem))) respostasDoItem.set(ordem, { pedido, frase })
            }
        }
        const textosDosPedidos = itensDaMontagem.flatMap((i) => {
            const p = pedidosGuardados.get(i.ordem)
            if (!p) return []
            const respondeEle = daPerguntaDoItem.length === 1 && daPerguntaDoItem[0] === i.ordem
            return [linhaDoPedido(i, respondeEle ? `${p} | ${c.texto}` : p)]
        })
        // O ESCRITO À MÃO PREVALECE SOBRE A COLUNA (dono do produto, 21/12/2026): a linha que o padrão lê já vem com ele ("FIXO" escrito na
        // coluna "Vidros Correr" é fixo; o "F (embaixo)" é o peitoril; a marca "asterisco na coluna" não é o extra coluna)
        const textosDaFoto = [textoDaImagem, textoDaFotoGuardado, ...(textosDosPedidos.length ? [textosDosPedidos.join('\n')] : [])]
            .filter((t): t is string => t !== null).map((t) => textoComOEscritoPrevalecendo(t))
        if (textosDaFoto.length) {
            filtro = filtrarPeloAcumulado(tabela.candidatos, [...acumulado, ...textosDaFoto])
            rastro.trechos = filtro.trechos
            rastro.trechosSemCandidata = filtro.semCandidata
            // quantas linhas o texto da foto tem (16/12/2026): diz se o modelo escreveu uma linha por item da ficha — a contagem, nunca o texto
            if (textoDaImagem !== null && rastro.midia !== '-') rastro.midia += ` linhas_imagem=${textoDaImagem.split('\n').flatMap(linhasNumeradas).filter((l) => l.trim() !== '').length}`
            // A SEÇÃO DO ITEM (21/12/2026): a linha fixa de cada item, lida coluna por coluna; por ora só medida — o aplicador a lê na etapa seguinte
            if (textoDaImagem !== null && rastro.midia !== '-') {
                const secoes = secoesDaFicha(textoDaImagem, linhasDoMotor(tabela.candidatos.map((x) => x.caminho)))
                if (secoes.length) rastro.midia += ` secoes=${secoes.length}/${secoesComFuncionamento(secoes)}`
            }
        }
        // A ALTURA É SEMPRE A SEGUNDA MEDIDA (dono do produto, 19/11/2026): a esquadria proposta com a largura e a altura trocadas em relação a
        // uma linha do vendedor volta à ordem escrita (`medidasNaOrdemEscrita`)
        if (Array.isArray(dadosDaMensagem.proposta.itens)) {
            const textosDasMedidas = [...acumulado, ...textosDaFoto]
            dadosDaMensagem.proposta.itens = dadosDaMensagem.proposta.itens.map((i) => {
                if (!i || typeof i !== 'object') return i
                const item = i as Record<string, unknown>
                const m = { largura_mm: numeroOuNulo(item.largura_mm), altura_mm: numeroOuNulo(item.altura_mm) }
                const na = medidasNaOrdemEscrita(m, textosDasMedidas)
                if (na === m) return i
                rastro.medidasNaOrdem += 1
                return { ...item, largura_mm: na.largura_mm, altura_mm: na.altura_mm }
            })
        }
        // a fala abre a resposta de TODA empresa (03/11/2026), filtrada: a que traz número cai
        const fala = falaValida(proposta.fala)
        rastro.fala = fala.motivo
        abertura = fala.fala
        const confirma = proposta.confirma === true ? true : proposta.confirma === false ? false : null
        // A INTENÇÃO SOBRE O LEVANTAMENTO QUE JÁ EXISTE (dono do produto, 21/11/2026): "alteração no levantamento pode ser a alteração do item
        // existente OU adicionar outro item [...] o defeito é o sistema decidir sozinho". O `true` de antes vale como "alterar"
        const intencaoDoModelo: IntencaoNoLevantamento | null = proposta.alteracao === true || proposta.alteracao === 'alterar' ? 'alterar' : proposta.alteracao === 'acrescentar' ? 'acrescentar' : proposta.alteracao === 'substituir' ? 'substituir' : null
        // 0134 (PO, 04/12/2026): "complemento N" / "adicional ao N" que acha o levantamento N é ACRESCENTAR, dito pelo vendedor — o agente não pergunta
        // se é alteração ou acréscimo (e "complemento" nunca vira nome de cliente: o levantamento já está achado pelo número)
        const intencaoDita: IntencaoNoLevantamento | null = intencaoDoModelo ?? (citado !== null && numeroDoComplemento(c.texto) !== null ? 'acrescentar' : null)
        // o fornecedor e a família que o vendedor NÃO disse saem da proposta: a pergunta de qual família não se responde pela IA.
        // O VIDRO também (04/11/2026): "copiado, nunca completado" — a palavra que não está na mensagem veio da instrução e cai; o que está fica
        // ("pode, não derrube": "incolor temperado 8 mm" sobre "vidro 8mm" vira "8 mm"); cai inteiro só quando NADA do vidro está na mensagem
        // O VIDRO LIDO DA IMAGEM (18/11/2026) passa pela mesma poda contra o texto da imagem, e só vale na confirmação da imagem (`comImagem`)
        // O VIDRO DITO VIRA A REFERÊNCIA DO CATÁLOGO (dono do produto, 28/11/2026, pedido 0056): o vidro que o vendedor disse é resolvido, na entrada,
        // contra a tabela de vidro do principal — o item retido e o gravado passam a trazer a DESCRIÇÃO do catálogo (a referência vai em `vidro_codigo`,
        // achada por ela na gravação). Não resolvido (ambíguo, sem cadastro, sem referência), o texto livre NÃO entra: o item fica sem vidro e a conversa
        // pergunta. Sem tabela de vidro do principal não há contra o que resolver: segue como antes, e o custo nomeia a falta.
        let catalogoDoVidro: ItemDeVidro[] = []
        const padroesDoVidroDaConta: string[] = [] // o desempate pelo padrão da empresa não é lido na entrada: "mini boreal" sem espessura pergunta
        // O CABEÇALHO DO BLOCO (dono do produto, 08/12/2026 — o levantamento 42: "contexto é o rei"): o vidro escrito na linha que vem antes das linhas
        // de item ("Janelas PVC Amadeirado Vidro DUPLO") vale para cada uma delas, até o próximo cabeçalho. O item que o modelo devolveu sem vidro (ou com
        // um vidro que não está na mensagem) recebe o do cabeçalho, copiado como foi escrito — e segue o mesmo caminho do vidro dito na linha. O "só
        // simples" não entra aqui: o padrão da empresa confere com ele lá embaixo (`cabecalho-do-bloco.ts`)
        for (const it of Array.isArray(dadosDaMensagem.proposta.itens) ? dadosDaMensagem.proposta.itens : []) {
            if (!it || typeof it !== 'object') continue
            const item = it as { vidro?: unknown; largura_mm?: unknown; altura_mm?: unknown }
            const temVidro = typeof item.vidro === 'string' && item.vidro.trim() !== '' && vidroPodado(item.vidro, textoDoVidro) !== null
            if (temVidro) continue
            const doBloco = vidroDoBlocoDaMedida(c.texto, item.largura_mm as number | null, item.altura_mm as number | null)
            if (doBloco === null || doBloco === 'AMBIGUO' || doBloco.tipo === 'SIMPLES') continue
            item.vidro = doBloco.texto
            rastro.vidrosDoCabecalho += 1
        }
        const propostosComVidro = (Array.isArray(dadosDaMensagem.proposta.itens) ? dadosDaMensagem.proposta.itens : [])
            .some((i) => !!i && typeof i === 'object' && typeof (i as { vidro?: unknown }).vidro === 'string' && String((i as { vidro: string }).vidro).trim() !== '')
        let catalogoLido = false
        const lerCatalogoDoVidro = async () => {
            if (catalogoLido) return
            catalogoLido = true
            try { catalogoDoVidro = await itensDeVidroDoPrincipal(c.tenantId) } catch { rastro.vidroPadraoLeitura = 'falhou' }
        }
        const vidroDeTodosDito = typeof (dadosDaMensagem.proposta as { vidro_de_todos?: unknown }).vidro_de_todos === 'string' && String((dadosDaMensagem.proposta as { vidro_de_todos: string }).vidro_de_todos).trim() !== ''
        if (propostosComVidro || vidroDeTodosDito) await lerCatalogoDoVidro()
        // O DICIONARIO DO AGENTE (pedido 0060, 28/11/2026): a palavra do vendedor (vidro, tipologia, cor) e procurada AQUI antes de tudo — a da empresa, depois a geral.
        // Achou = usa sem perguntar e diz o que entendeu; com dicionario e sem achar = pergunta, nunca chuta; SEM o dicionario (a tabela ainda nao
        // existe, ou nao tem linha daquele tipo) o agente segue como antes dele. Lido uma vez por turno, so quando ha o que procurar
        let linhasDoDicionario: LinhaDoDicionario[] = []
        const propostosComPalavra = (Array.isArray(dadosDaMensagem.proposta.itens) ? dadosDaMensagem.proposta.itens : []).length > 0 || vidroDeTodosDito
        if (propostosComPalavra) {
            const leituraDoDicionario = await lerDicionarioDaConta(c.tenantId)
            if (leituraDoDicionario.ok) linhasDoDicionario = leituraDoDicionario.linhas
            else if ('motivo' in leituraDoDicionario && leituraDoDicionario.motivo === 'falhou') rastro.vidroPadraoLeitura = 'falhou'
        }
        // 0076: a COR é SEMPRE o nome canônico da lista do fornecedor; a lista é lida uma vez por turno, só quando há esquadria proposta
        // 0134: a porta interna NUNCA lê a cor pela lista do PVC ("preto" não é PRETO LISO nem TEXTURADO). A lista dela é a da família do item; sem a família,
        // a união das famílias de porta da empresa. "portas internas" dito uma vez na mensagem vale para todas as portas dela (o item sem outra tipologia)
        const mensagemDizPortaInterna = /\bportas?\s+internas?\b/.test(normalizarExpressao(c.texto))
        const listaDaCorDoItem = (item: Record<string, unknown>): readonly string[] => {
            if (coresDaPorta.size === 0) return coresCanonicas
            const familia = typeof item.familia === 'string' ? item.familia : null
            if (familia !== null && coresDaPorta.has(familia)) return coresDaPorta.get(familia) as string[]
            const tipologia = typeof item.tipologia === 'string' ? item.tipologia : null
            const donasDoCodigo = tipologia !== null ? doCodigo(tipologia) : []
            const ePorta = (donasDoCodigo.length > 0 && donasDoCodigo.every((o) => o.formato === 'REVENDA'))
                || (mensagemDizPortaInterna && (tipologia === null || tipologia.startsWith('PI-')) && item.abertura !== 'janela')
            if (!ePorta) return coresCanonicas
            const familias = donasDoCodigo.length > 0 ? donasDoCodigo.map((o) => o.familia) : [...coresDaPorta.keys()]
            const uniao = [...new Set(familias.flatMap((f) => coresDaPorta.get(f) ?? []))]
            return uniao.length > 0 ? uniao : coresCanonicas
        }
        /** a cor que o MODELO propôs (3ª camada, conferida pelo código) para a palavra que o dicionário e o leitor não resolveram */
        const corViaModelo = new Map<string, string>()
        /**
         * A COR DA EMPRESA FORA DA LISTA DO FORNECEDOR (dono do produto, 21/12/2026; o caso do levantamento 43): a lista canônica é a do fornecedor de PVC,
         * mas a empresa também tem cores de outra família — o alumínio da Veza ("PINTURA MADEIRA CEREJEIRA REAL"). A cor dita que É uma cor da empresa
         * (as mesmas palavras, sem caixa nem acento) e que o fornecedor de PVC não tem fica como a empresa a escreve: nunca vira a "mais parecida" do PVC
         * (a cerejeira virava AMADEIRADO NOGUEIRA). A cor que o fornecedor tem continua pelo nome canônico, como sempre.
         */
        const chaveDaCor = (t: string) => [...palavrasDaCor(t)].sort().join(' ')
        const corDaEmpresaForaDoFornecedor = (dito: string): string | null => {
            const daEmpresa = cores.find((x) => chaveDaCor(x) === chaveDaCor(dito))
            return daEmpresa !== undefined && !coresCanonicas.some((x) => chaveDaCor(x) === chaveDaCor(daEmpresa)) ? daEmpresa : null
        }
        /** 0076: as cores ditas que servem para mais de uma canônica ("preto": liso ou texturado) — a conversa pergunta, nunca escolhe */
        const coresAmbiguas = new Map<string, { dito: string; candidatas: string[] }>()
        /** a pergunta da cor dita que não vale: a ambígua nomeia as candidatas; a que a empresa não tem, as cores da empresa */
        const fraseDaCorDita = (cor: string): string => {
            const a = coresAmbiguas.get(normalizarExpressao(cor))
            return a ? `A cor “${a.dito}” serve para ${a.candidatas.join(' ou ')} — qual delas é?` : fraseDaCorForaDaLista(cor, cores)
        }
        const corAprendida = new Map<string, string>()
        if (coresCanonicas.length > 0) {
            const palavrasDeCor = new Set<string>()
            for (const it of Array.isArray(dadosDaMensagem.proposta.itens) ? dadosDaMensagem.proposta.itens : []) {
                const dito = (it as { cor_perfil?: unknown }).cor_perfil
                const listaDoItem = listaDaCorDoItem(it as Record<string, unknown>)
                if (typeof dito !== 'string' || dito.trim() === '' || listaDoItem.some((x) => x === dito)) continue
                if (corDaEmpresaForaDoFornecedor(dito) !== null) continue
                if (procurarNoDicionario('COR', dito, linhasDoDicionario, c.tenantId) !== null) continue
                const r = resolverCorCanonica(dito, listaDoItem)
                if ('motivo' in r && r.motivo === 'NENHUMA' && palavrasDaCor(dito).length > 0) palavrasDeCor.add(dito.trim())
            }
            const opcoesDeCor: OpcaoDoCatalogo[] = coresCanonicas.map((n) => ({ referencia: n, descricao: n }))
            await Promise.all([...palavrasDeCor].slice(0, 4).map(async (p) => {
                const ref = await proporReferencia(process.env.ANTHROPIC_API_KEY, p, opcoesDeCor, historico)
                if (ref) corViaModelo.set(normalizarExpressao(p), ref)
            }))
        }
        const entendidos: string[] = []
        /** As esquadrias (pela ordem dita) cujo vidro dito não resolveu: na ALTERAÇÃO o vidro antigo não fica no lugar do que o vendedor disse. */
        const ordensComVidroNaoResolvido = new Set<number>()
        const motivosDoVidroNaoResolvido: string[] = []
        /** o relato por item (0059): só o vidro que DIZ algo e não resolveu; o texto que não diz vidro nenhum ("Não especificado") é ausente, não falha */
        const relatoDoVidroDoItem = new Map<number, string>()
        /** 08/12/2026: o "DUPLO" sem composição do item NOVO (sem número): a resposta diz o que falta, além do "Qual o vidro?" */
        const duplosSemComposicao = new Set<string>()
        /** 0073: o que o AGENTE aprendeu neste turno (leitor ou modelo) e vira linha do dicionário da empresa, marcada "aprendida" */
        const aprendidos = new Map<string, string>()
        /** 0073: a 3ª camada — as referências que o MODELO propôs (e o código conferiu) para o vidro que o dicionário e o leitor não resolveram */
        const viaModelo = new Map<string, string>()
        const vidroDoCatalogo = (texto: string, ordem: unknown): string | undefined => {
            // "DUPLO" sem a composição (08/12/2026): nem o dicionário, nem o modelo, nem o padrão — o item fica sem vidro e a conversa pergunta a composição
            if (duploSemComposicao(texto)) {
                const deObra = `“${texto.trim()}” não diz a composição do duplo (por exemplo 6/9/6)`
                rastro.vidrosSemCodigo += 1
                motivosDoVidroNaoResolvido.push(deObra)
                if (typeof ordem === 'number') { relatoDoVidroDoItem.set(ordem, deObra); ordensComVidroNaoResolvido.add(ordem) } else duplosSemComposicao.add(deObra)
                return undefined
            }
            if (catalogoDoVidro.length === 0) return texto
            // 1º o DICIONARIO: a palavra dita vira a referencia do catalogo, sem interpretar
            const noDicionario = procurarNoDicionario('VIDRO', texto, linhasDoDicionario, c.tenantId)
            if (noDicionario !== null) {
                const doCatalogo = catalogoDoVidro.find((i) => referenciaDo(i) === noDicionario.referencia && (i.descricao ?? '').trim() !== '')
                if (doCatalogo) { entendidos.push(fraseDoQueEntendi(texto, String(doCatalogo.descricao).trim())); return String(doCatalogo.descricao).trim() }
            }
            // 2º o LEITOR DETERMINÍSTICO de atributos (0073): tipo + cor + espessura, cor omitida = incolor, tipo omitido = float, ordem livre; o que
            // dá certo vira linha do dicionário. 3º o MODELO propõe e o código conferiu (`viaModelo`). Só pergunta quando as três falharem
            const pelaCamada = (referencia: string, descricao: string): string => {
                entendidos.push(fraseDoQueEntendi(texto, descricao))
                if (noDicionario === null) aprendidos.set(normalizarExpressao(texto), `${texto.trim()}\u0000${referencia}`)
                return descricao
            }
            const r = resolverVidroDito(texto, catalogoDoVidro, padroesDoVidroDaConta)
            if ('descricao' in r) return pelaCamada(r.referencia, r.descricao)
            const doModelo = viaModelo.get(normalizarExpressao(texto))
            const itemDoModelo = doModelo ? catalogoDoVidro.find((i) => referenciaDo(i) === doModelo && (i.descricao ?? '').trim() !== '') : undefined
            if (itemDoModelo) return pelaCamada(doModelo as string, String(itemDoModelo.descricao).trim())
            rastro.vidrosSemCodigo += 1
            if (r.motivo !== 'VIDRO_NAO_TRADUZIDO') {
                motivosDoVidroNaoResolvido.push(r.deObra)
                if (typeof ordem === 'number') relatoDoVidroDoItem.set(ordem, r.deObra)
            }
            if (typeof ordem === 'number') ordensComVidroNaoResolvido.add(ordem)
            return undefined
        }
        // 0073 — a 3ª camada, ANTES de montar os itens: o vidro que nem o dicionário nem o leitor resolveram vai ao modelo com a lista do catálogo (uma chamada
        // por palavra, no máximo 4 por turno); o código confere que a referência proposta existe e é única. O que ele propõe só vale por esta conferência
        if (catalogoDoVidro.length > 0) {
            const opcoes: OpcaoDoCatalogo[] = []
            for (const i of catalogoDoVidro) { const ref = referenciaDo(i); if (ref && (i.descricao ?? '').trim() !== '' && !opcoes.some((o) => o.referencia === ref)) opcoes.push({ referencia: ref, descricao: String(i.descricao).trim() }) }
            const palavras = new Set<string>()
            for (const it of Array.isArray(dadosDaMensagem.proposta.itens) ? dadosDaMensagem.proposta.itens : []) {
                const v = (it as { vidro?: unknown }).vidro
                if (typeof v === 'string' && v.trim() !== '') { const p = vidroPodado(v, textoDoVidro); if (p) palavras.add(p) }
            }
            if (vidroDeTodosDito) { const p = vidroPodado(String((dadosDaMensagem.proposta as { vidro_de_todos: string }).vidro_de_todos).trim(), textoDoVidro); if (p) palavras.add(p) }
            const semResolver = [...palavras].filter((p) => !duploSemComposicao(p) && procurarNoDicionario('VIDRO', p, linhasDoDicionario, c.tenantId) === null && !('descricao' in resolverVidroDito(p, catalogoDoVidro, padroesDoVidroDaConta))).slice(0, 4)
            await Promise.all(semResolver.map(async (p) => {
                const ref = await proporReferencia(process.env.ANTHROPIC_API_KEY, p, opcoes, historico)
                if (ref) viaModelo.set(normalizarExpressao(p), ref)
            }))
        }
        const semFornecedorInventado = (itens: unknown, comImagem = false) => (Array.isArray(itens) ? itens.map((i) => {
            if (!i || typeof i !== 'object') return i
            const item = { ...(i as Record<string, unknown>) }
            for (const k of ['fornecedor', 'familia']) if (k in item && !ditoNaMensagem(item[k], c.texto)) item[k] = undefined
            // o dicionario antes da lista: a cor e a tipologia que o vendedor escreveu viram a referencia do catalogo (a da empresa, depois a geral)
            for (const [campo, tipoDoDicionario] of [['cor_perfil', 'COR'], ['tipologia', 'TIPOLOGIA']] as const) {
                const dito = item[campo]
                if (typeof dito !== 'string' || dito.trim() === '') continue
                // 0134: a cor da PORTA INTERNA é a da lista da família dela, e vem ANTES do dicionário do PVC ("preto liso" é PRETO; o "preto" do dicionário
                // do PVC não vale para porta)
                if (campo === 'cor_perfil') {
                    const listaDaPorta = listaDaCorDoItem(item)
                    if (listaDaPorta !== coresCanonicas) {
                        const daPorta = resolverCorDaPorta(dito, listaDaPorta)
                        if (daPorta.ok) { if (daPorta.cor !== dito) entendidos.push(fraseDoQueEntendi(dito, daPorta.cor)); item.cor_perfil = daPorta.cor; continue }
                    }
                    // a cor que é da EMPRESA e o fornecedor de PVC não tem (21/12/2026): fica como a empresa a escreve, sem dicionário, leitor nem modelo
                    const daEmpresa = corDaEmpresaForaDoFornecedor(dito)
                    if (daEmpresa !== null) { item.cor_perfil = daEmpresa; continue }
                }
                const achado = procurarNoDicionario(tipoDoDicionario, dito, linhasDoDicionario, c.tenantId)
                if (achado !== null && achado.referencia !== dito) { entendidos.push(fraseDoQueEntendi(dito, achado.referencia)); item[campo] = achado.referencia }
                // 0076: a cor que o dicionário não resolveu passa pelo LEITOR (as palavras ditas num nome canônico só) e pelo MODELO conferido; texto livre de cor nunca é gravado
                const listaDoItem = listaDaCorDoItem(item)
                if (campo === 'cor_perfil' && achado === null && coresCanonicas.length > 0 && !listaDoItem.some((x) => x === dito)) {
                    const lida = resolverCorCanonica(dito, listaDoItem)
                    const viaModelo = 'motivo' in lida && lida.motivo === 'NENHUMA' ? (corViaModelo.get(normalizarExpressao(dito)) ?? null) : null
                    const canonica = 'cor' in lida ? lida.cor : viaModelo
                    if (canonica !== null && canonica !== undefined) {
                        entendidos.push(fraseDoQueEntendi(dito, canonica)); item.cor_perfil = canonica
                        corAprendida.set(normalizarExpressao(dito), `${dito.trim()}\u0000${canonica}`)
                    } else if ('motivo' in lida && lida.motivo === 'AMBIGUA') {
                        // "preto" serve para PRETO LISO e PRETO TEXTURADO: a cor não é gravada, a conversa pergunta com as candidatas
                        // TODA DÚVIDA ANTES DO ARQUIVO (dono do produto, 08/12/2026): a cor dita FICA no item como cor "fora da lista" — a predominante não a substitui
                        // e a conversa pergunta qual das candidatas é, sem gerar o arquivo (o caso do levantamento 42: "AMADEIRADO" virou arquivo com a pergunta depois)
                        coresAmbiguas.set(normalizarExpressao(dito), { dito: dito.trim(), candidatas: lida.candidatas })
                    }
                }
            }
            // a tipologia ESCRITA (na mensagem ou na foto) fica marcada: retida, ela continua sendo do vendedor no turno seguinte (pedido 0028)
            if (typeof item.tipologia === 'string' && origemDaTipologiaProposta(item.tipologia, textoComImagem) === 'dito') item.tipologia_dita = true
            if (item.vidro !== undefined && item.vidro !== null) {
                // O VIDRO DA FOTO É DO VENDEDOR (dono do produto, 25/11/2026; pedido 0027 — o levantamento 28: a tabela de vidros veio numa foto com a
                // legenda "Alterar orçamento", e os 10 vidros caíram como "não ditos"): com a foto, a poda é contra o texto da mensagem MAIS o lido
                // da foto. A exceção é a de 18/11/2026: quando o NOME veio só da foto, o que só a foto diz espera o "sim" curto (`comImagem`)
                const contra = comImagem || fotoDoVendedor ? textoComImagem : c.texto
                const podado = vidroPodado(item.vidro, contra)
                if (comImagem) item.vidro = podado ?? undefined
                else if (podado === null) { item.vidro = undefined; rastro.vidrosNaoDitos += 1 }
                else if (podado !== String(item.vidro).trim()) { item.vidro = podado; rastro.vidrosPodados += 1 }
                if (typeof item.vidro === 'string' && item.vidro.trim() !== '') item.vidro = vidroDoCatalogo(item.vidro, item.ordem)
            }
            return item
        }) : itens)
        // AS ESQUADRIAS RETIDAS NUNCA SE PERDEM (03/11/2026): as da pergunta em aberto MAIS as desta mensagem; a reenviada idêntica conta uma vez
        const retidas: EsquadriaProposta[] = aberta?.p.itens ?? []
        /** Onde o código da tipologia conta como DITO: a mensagem, a foto dela, e os códigos que as retidas trouxeram escritos (pedido 0028). */
        const textoDosCodigos = [textoComImagem, ...retidas.filter((r) => r.tipologia_dita === true && typeof r.tipologia === 'string').map((r) => String(r.tipologia))].join('\n')
        // o complemento (a tabela "item → vidro") vai ao item de mesmo número da mesma mensagem (pedido 0029)
        const complementos = juntarComplementos(semFornecedorInventado(dadosDaMensagem.proposta.itens))
        rastro.complementos = complementos.juntados
        rastro.tipologiasDoModeloNoComplemento = complementos.tipologiasDescartadas
        const daMensagemBrutas = complementos.itens
        // o item que o modelo devolve SEM nenhum campo da esquadria (05/11/2026) não entra em lugar nenhum — e a linha [IA] passa a dizer quantos
        rastro.itensSemCampos = Array.isArray(daMensagemBrutas) ? daMensagemBrutas.filter((i) => !!i && typeof i === 'object' && esquadriasDaProposta({ itens: [i] }).length === 0).length : 0
        // a intenção dita viaja com as esquadrias desta mensagem, para o caso de elas ficarem retidas (o achado da 0016)
        const daMensagemMarcadas = Array.isArray(daMensagemBrutas) && intencaoDita !== null
            ? daMensagemBrutas.map((i) => (i && typeof i === 'object' ? { ...(i as Record<string, unknown>), intencao: intencaoDita } : i)) : daMensagemBrutas
        const juncao = juntarEsquadrias(retidas, Array.isArray(daMensagemMarcadas) ? daMensagemMarcadas : [])
        // a intenção EFETIVA: a desta mensagem; senão a das retidas, quando todas dizem a mesma
        const intencaoDasRetidas = retidas.length > 0 && retidas.every((r) => r.intencao === retidas[0].intencao) ? (retidas[0].intencao as IntencaoNoLevantamento | undefined) ?? null : null
        let intencao: IntencaoNoLevantamento | null = intencaoDita ?? intencaoDasRetidas
        rastro.reenviadas = juncao.reenviadas
        const daPergunta = retidas.length > 0
        const emEspera: EsquadriaProposta[] = esquadriasDaProposta({ itens: juncao.itens })
        /**
         * As esquadrias COM o vidro lido só da imagem — só para a confirmação da imagem; e os vidros que só a imagem deu, para a pergunta dizê-los.
         * Calculadas só quando o nome veio só da imagem: no resto da conversa o vidro da foto continua podado pelo texto, como antes.
         */
        const comImagem = nomeDaImagem === null ? null : (() => {
            const brutas = juntarComplementos(semFornecedorInventado(dadosDaMensagem.proposta.itens, true)).itens
            const itens = esquadriasDaProposta({ itens: juntarEsquadrias(retidas, Array.isArray(brutas) ? brutas : []).itens })
            const doTexto = new Set(emEspera.map((e) => e.vidro).filter((v): v is string => typeof v === 'string'))
            const vidros = [...new Set(itens.map((e) => e.vidro).filter((v): v is string => typeof v === 'string' && !doTexto.has(v)))]
            return { itens, vidros }
        })()
        {
            // ETAPA 1 (06/11/2026): o que veio da conversa — as esquadrias desta mensagem e as retidas, quantos campos disseram, e o que
            // ainda não foi dito (a quantidade não dita é 1 e não conta como falta)
            const daMensagem = esquadriasDaProposta({ itens: Array.isArray(daMensagemBrutas) ? daMensagemBrutas : [] })
            const ditos = (e: EsquadriaProposta) => CAMPOS_DA_ESQUADRIA.filter((k) => e[k] !== null && e[k] !== undefined)
            const naoDitos = emEspera.flatMap((e, i) => CAMPOS_DA_ESQUADRIA.filter((k) => k !== 'quantidade' && (e[k] === null || e[k] === undefined)).map((k) => `e${i + 1}:${campoNoLog(k)}`))
            rastro.etapas.coletar = `historico=${rastro.historico} retidas=${retidas.length} esquadrias=${daMensagem.length} campos=${daMensagem.reduce((t, e) => t + ditos(e).length, 0)} linhas_msg=${linhasDaMensagem} lidas=${Array.isArray(proposta.itens) ? proposta.itens.length : 0}`
                + ` itens_sem_campos=${rastro.itensSemCampos} faltou=${listaNoLog(naoDitos)}`
        }
        const efetiva = { ...proposta, itens: juncao.itens }
        /**
         * A MENSAGEM QUE TROUXE ITENS E NADA VALEU (dono do produto, 25/11/2026; pedido 0027: "A etapa 1 não pode propor zero e seguir para o cálculo
         * com os dados velhos"): o modelo leu campos de esquadria nesta mensagem (antes da poda) e nenhum sobrou. Não é pedido de orçamento, e nada se
         * calcula nem se grava com o que estava antes: a resposta diz quantos itens foram lidos e que nada foi alterado. O item que só diz a família
         * ou o fornecedor (a resposta de "de qual família?") não é isso: ele não trazia campo de esquadria
         */
        const lidosComCampos = esquadriasDaProposta({ itens: Array.isArray(dadosDaMensagem.proposta.itens) ? dadosDaMensagem.proposta.itens : [] }).length
        const leuItensSemNada = lidosComCampos > 0 && emEspera.length === 0
        /**
         * R2 em TODO caminho que pergunta: guarda a pergunta (com o que espera resposta) e, se ela é a MESMA
         * que estava em aberto, a resposta diz que não registrou — nunca a mesma pergunta como se nada fosse.
         */
        const perguntar = async (p: PerguntaEmAberto, textoDaPergunta: string, desfecho: DesfechoDaIa): Promise<DesfechoDaIa> => {
            // UM ENVIO, UMA RESPOSTA, TAMBÉM PARA A IMAGEM (dono do produto, 25/11/2026; pedido 0028 — o levantamento 28: a foto dos 11 itens e a foto
            // da tabela de vidros, 0,6 s uma da outra, cada uma num request, cada uma com o seu "Qual é o cliente desta imagem?", e a segunda gravou
            // a pergunta por cima da primeira — os vidros se perderam). A imagem que vai perguntar o MESMO que a outra imagem da rajada perguntou
            // depois de esta ler a conversa: as retidas das duas se juntam (o item que só completa vai ao de mesmo número), e, se a outra já foi
            // respondida, esta não manda nada
            if (c.midia && guardaPergunta && (p.pergunta === 'SEM_NOME' || p.pergunta === 'CONFIRMAR_DA_IMAGEM')) {
                const agora = await lerPerguntaEmAberto(c.tenantId, c.remetenteId).catch((): null => null)
                if (agora && typeof agora === 'object' && agora.pergunta === p.pergunta && agora.itens.length > 0) {
                    p = { ...p, itens: esquadriasDaProposta({ itens: juntarEsquadrias(agora.itens, p.itens).itens }) }
                    const outra = await outraEntradaRespondida(c.tenantId, c.conversaId, c.entrada).catch((): false => false)
                    if (outra === true) {
                        await gravarPerguntaEmAberto(c.tenantId, c.remetenteId, p)
                        return fim('retida-na-rajada', `retidas=${p.itens.length}`)
                    }
                }
            }
            // a QUAL_ORCAMENTO que o banco ainda não aceita (a 20261118000002 pendente): a lista vai, sem ficar guardada — e o log diz
            if (guardaPergunta && !(await gravarPerguntaEmAberto(c.tenantId, c.remetenteId, p)) && p.pergunta === 'QUAL_ORCAMENTO') rastro.qualOrcamento = 'sem_migracao'
            const repetida = aberta !== null && aberta.texto === textoDaPergunta
            if (!repetida) return await falar(textoDaPergunta, desfecho)
            // a pergunta repetida vai em OUTRAS palavras — nunca "Não consegui registrar a sua resposta" (dono do produto, 03/11/2026)
            if (p.pergunta === 'SEM_NOME') return await falar(outraPergunta(OUTRAS_PERGUNTAS_DO_NOME, c.texto), 'nao-avancou')
            if (p.pergunta === 'NOME_PARECIDO' && p.nome && aberta) return await falar(fraseDoResgateEmOutrasPalavras(p.nome, aberta.citados), 'nao-avancou')
            if (p.pergunta === 'CONFIRMAR_DA_IMAGEM' && p.nome) return await falar(fraseDeConfirmarDaImagemEmOutrasPalavras(p.nome, p.dadosDaImagem ?? {}), 'nao-avancou')
            if (p.pergunta === 'QUAL_ORCAMENTO' && p.nome && aberta?.orcamentos) return await falar(fraseDeQualOrcamentoEmOutrasPalavras(p.nome, aberta.orcamentos), 'nao-avancou')
            if (p.pergunta === 'CONFIRMAR_ACRESCIMO' && aberta?.citados[0]) {
                return await falar(p.nome !== null ? fraseDeConfirmarResgateEmOutrasPalavras(aberta.citados[0])
                    : soAcrescentar(p.itens) ? fraseDeConfirmarAcrescimoEmOutrasPalavras(aberta.citados[0].nome) : fraseDeAlterarOuAcrescentarEmOutrasPalavras(aberta.citados[0].nome), 'nao-avancou')
            }
            return await falar(fraseDeNaoRegistrei(textoDaPergunta), 'nao-avancou')
        }
        // O ARQUIVO DO ORÇAMENTO PEDIDO (18/11/2026): o que existe, mandado de novo pelo MESMO caminho do "sim" sem mudança (`reenviarOArquivo`) —
        // ao dono do levantamento; chegando a quem pediu, a conversa cala (só o arquivo). Sem arquivo gerado, a frase diz, com o número
        /**
         * Manda o arquivo de um orçamento — ou de VÁRIOS, quando o pedido é do levantamento inteiro e ele tem um orçamento por família
         * (23/11/2026): os de antes vão primeiro, e o que não chegou a quem pediu é dito junto da resposta do último, nunca calado.
         */
        const mandarOrcamento = async (o: OpcaoDoOrcamento, alteracaoPendente = false, antes: readonly OpcaoDoOrcamento[] = []): Promise<DesfechoDaIa> => {
            rastro.rota = 'ORCAMENTO'
            rastro.levantamento = o.levantamentoId
            // a alteração que espera o "sim" não se perde: a pergunta dela fica em aberto (19/11/2026)
            if (temLinha && !alteracaoPendente) await apagarPerguntaEmAberto(c.tenantId, c.remetenteId)
            const deps = dependenciasDoServidor((telefone, nomeDoArquivo, pdf) =>
                enviarAoPrimeiroQueAceitar(destinosDoWhatsApp(telefone, c.telefone), (destino) => enviarDocumento(c.wuzapiToken, destino, nomeDoArquivo, pdf)))
            const avisos: string[] = []
            const rastros: string[] = []
            // 0117: ATUALIZAR refaz a cadeia inteira; o orçamento PARCIAL também (a falta pode já ter preço) — nunca o PDF de um cálculo velho. Só o
            // COMPLETO pedido sem a palavra "atualizar" é a fotografia que se reenvia
            const atualizar = pedidoDeAtualizar(c.texto)
            const enviarOuAtualizar = async (x: { id: string; numero: number; nome: string }): Promise<Awaited<ReturnType<typeof reenviarOArquivo>> & { questionamentos?: string }> => {
                const parcial = atualizar ? true : await faltaDoParcial(c.tenantId, x.id).then((f) => f.parcial, () => false)
                if (!parcial) return await reenviarOArquivo(c.tenantId, x, deps)
                const n = await numeroExibidoDoOrcamento(c.tenantId, x.id).catch(() => String(x.numero))
                return await atualizarPeloPedido(c.tenantId, x, (id) => etapaDoPreco(c.tenantId, id, deps), n)
            }
            for (const a of antes) {
                const ra = await enviarOuAtualizar({ id: a.orcamentoId, numero: a.numero, nome: a.nome })
                if (ra.questionamentos) avisos.push(ra.questionamentos)
                rastros.push(`orcamento=${a.numero} ${ra.rastro}`)
                if (ra.semArquivo) avisos.push(fraseDoOrcamentoSemArquivo(a.numeroExibido, a.nome))
                else if (!(ra.enviadoPara && telefonesCasam(ra.enviadoPara, c.telefone))) avisos.push(ra.paraOVendedor ?? fraseDoOrcamentoSemArquivo(a.numeroExibido, a.nome))
            }
            const r = await enviarOuAtualizar({ id: o.orcamentoId, numero: o.numero, nome: o.nome })
            rastro.etapas.calcular = [...rastros, `orcamento=${o.numero} ${r.rastro}`].join(' | ')
            const comAvisos = (t: string | null) => [...avisos, ...(t ? [t] : [])].join('\n\n')
            if (r.semArquivo) return await falar(comAvisos(fraseDoOrcamentoSemArquivo(o.numeroExibido, o.nome)), 'orcamento-sem-arquivo')
            if (r.enviadoPara && telefonesCasam(r.enviadoPara, c.telefone)) {
                // 0117: o arquivo com falta ou valor aproximado NUNCA vai calado — a resposta traz o que mudou, as faltas e os aproximados
                if (r.questionamentos) return await responder(comAvisos(r.questionamentos), 'orcamento-reenviado', alteracaoPendente ? 'alteracao_pendente=sim' : '', false)
                if (alteracaoPendente) return await responder(comAvisos(FRASE_ALTERACAO_FORA_DO_ORCAMENTO), 'orcamento-reenviado', 'alteracao_pendente=sim', false)
                if (avisos.length) return await responder(comAvisos(null), 'orcamento-reenviado', '')
                await gravar(SAIDA_SO_O_ARQUIVO, r.idDoEnvio ?? SEM_ID_DO_ARQUIVO)
                rastro.enviou = true
                return fim('orcamento-reenviado', 'so_arquivo=sim')
            }
            const texto = r.paraOVendedor ?? fraseDoOrcamentoSemArquivo(o.numeroExibido, o.nome)
            return await responder(comAvisos(alteracaoPendente ? `${texto}\n\n${FRASE_ALTERACAO_FORA_DO_ORCAMENTO}` : texto), 'orcamento-reenviado', alteracaoPendente ? 'alteracao_pendente=sim' : '')
        }

        // ── a rota ──
        let alvo: { id: string; nome: string; estado: string; donoId: string; vendedor: string | null; itens: ItemGravado[] } | null = null
        let nome: string
        if (emMontagem && !saiDaMontagem) {
            rastro.rota = 'MONTAGEM'
            alvo = { id: emMontagem.id, nome: emMontagem.nome, estado: emMontagem.estado, donoId: c.remetenteId, vendedor: null, itens: itensDaMontagem }
            nome = emMontagem.nome
        } else {
            const noTexto = nomeDaMensagem(proposta.nome, textoDoNome)
            const naPergunta = noTexto === null && aberta ? nomeDaPergunta(proposta.nome, aberta) : null
            // RETOMADO DA CONVERSA (16/11/2026): o nome que está nas mensagens recentes, quando esta não o traz e não há pergunta que o dê
            const retomado = noTexto === null && naPergunta === null ? nomeDitoOuRetomado(proposta.nome, c.texto, naConversa) : null
            // sem nome dito, o do CLIENTE que está no texto (03/11/2026): "Cliente: Geronimo Silva" é "Levantamento Geronimo Silva"
            const doCliente = noTexto === null && naPergunta === null && retomado === null ? nomeDoCliente(proposta, c.texto) : null
            rastro.nome = marcaDoNome(proposta.nome, noTexto, naPergunta, retomado, doCliente)
            let lido = noTexto ?? naPergunta ?? retomado ?? doCliente
            // O APANHADO espera o "sim": a resposta sem nome — ou com o nome dele — é sobre o levantamento que ele
            // citou, achado pelo id, de qualquer vendedor. "sim" ou "não" confirmam; o resto ("a largura é 1500") é
            // alteração DELE, e entra no apanhado. O admin que alterou o de outro também passa por aqui (26/10/2026)
            const doApanhado = aberta?.p.pergunta === 'CONFIRMAR_APANHADO' ? aberta.doApanhado : undefined
            // a foto de OUTRO cliente, com o apanhado esperando o "sim", não é alteração dele (18/11/2026)
            const lidoOuDaImagem = lido ?? nomeDaImagem
            if (doApanhado && (lidoOuDaImagem === null || formaComparavel(lidoOuDaImagem) === formaComparavel(doApanhado.nome_normalizado))) {
                if (lido === null) rastro.nome = 'da_pergunta'
                rastro.levantamento = doApanhado.id
                const deOutro = doApanhado.remetente_id !== c.remetenteId
                if (deOutro) {
                    // a permissão é conferida de novo: quem deixou de ser admin não alcança o levantamento do outro
                    rastro.admin = await permissaoDoRemetente(c.tenantId, c.remetenteId)
                    if ('motivo' in rastro.admin) { rastro.rota = 'NAO_ENCONTRADO'; return await falar(fraseDeNaoEncontrei(doApanhado.nome), 'nao-encontrado') }
                }
                rastro.rota = deOutro ? 'ALTERACAO_ADMIN' : 'ALTERACAO'
                if (lido === null && confirma === false) return await falar(fraseDoApanhadoNaoConfirmado(doApanhado.nome), 'nao-confirmou')
                const vendedor = deOutro ? (await nomesDosVendedores(c.tenantId, [doApanhado.remetente_id])).get(doApanhado.remetente_id) ?? VENDEDOR_SEM_NOME : null
                // o PEDIDO DE ORÇAMENTO com o arquivo esperando o "sim" (19/11/2026, o caso da Daiane Pilger): pedir orçamento traz o ORÇAMENTO — o que
                // existe (o mais recente), ou o feito agora do levantamento; nunca o arquivo do levantamento de novo para conferir
                if (lido !== null && proposta.novo !== true && emEspera.length === 0 && !leuItensSemNada && pedidoDoResgate(c.texto) === 'orcamento') {
                    const orcamentos = ordemDoOrcamento(await lerOrcamentosDosLevantamentos(c.tenantId, [doApanhado]))
                    rastro.qualOrcamento = String(orcamentos.length)
                    // UM ORÇAMENTO POR FAMÍLIA (23/11/2026): o levantamento é um só, e o orçamento dele são TODOS os das famílias — vão todos, na
                    // ordem da lista, e a confirmação da alteração continua em aberto (19/11/2026); nunca só o mais recente, em silêncio
                    if (orcamentos.length > 0) return await mandarOrcamento(orcamentos[orcamentos.length - 1], true, orcamentos.slice(0, -1))
                    pedidoDoOrcamento = new Set([doApanhado.id])
                }
                alvo = { id: doApanhado.id, nome: doApanhado.nome, estado: doApanhado.estado, donoId: doApanhado.remetente_id, vendedor, itens: await lerItens(c.tenantId, doApanhado.id) }
                nome = doApanhado.nome
            } else {
                // O LIDO SÓ DA IMAGEM (dono do produto, 18/11/2026): "o que vier só da imagem (nome, cidade, vidro) vale COM CONFIRMAÇÃO CURTA antes de
                // gravar — 'é do Alfredo Soares, de Barão?' — e segue no sim." A confirmação em aberto é respondida primeiro: "sim" (ou o mesmo nome) segue
                // com o nome, a cidade e as esquadrias guardadas; "não" guarda as esquadrias e pergunta de quem é; o resto pergunta de novo, em outras palavras
                const daImagemAberta = aberta?.p.pergunta === 'CONFIRMAR_DA_IMAGEM' && aberta.p.nome ? aberta : null
                const mesmoDaImagem = (n: string | null) => n !== null && daImagemAberta !== null && formaComparavel(n) === formaComparavel(daImagemAberta.p.nome as string)
                if (daImagemAberta && (lido === null || mesmoDaImagem(lido)) && (nomeDaImagem === null || mesmoDaImagem(nomeDaImagem)) && proposta.novo !== true) {
                    const nomeAberto = daImagemAberta.p.nome as string
                    const dadosAbertos = daImagemAberta.p.dadosDaImagem ?? {}
                    if (lido === null && confirma === false) {
                        rastro.rota = 'SEM_NOME'
                        rastro.daImagem = 'recusou'
                        if (guardaPergunta) await gravarPerguntaEmAberto(c.tenantId, c.remetenteId, { pergunta: 'SEM_NOME', nome: null, levantamentos: [], itens: emEspera })
                        return await falar(fraseDaImagemRecusada(nomeAberto), 'sem-nome')
                    }
                    if (lido === null && confirma !== true) {
                        rastro.rota = 'DA_IMAGEM'
                        rastro.daImagem = 'perguntou'
                        return await perguntar({ pergunta: 'CONFIRMAR_DA_IMAGEM', nome: nomeAberto, levantamentos: [], itens: emEspera, dadosDaImagem: dadosAbertos },
                            fraseDeConfirmarDaImagem(nomeAberto, dadosAbertos), 'confirmar-da-imagem')
                    }
                    // o "sim": o nome da foto vale, e a cidade dela entra no cliente (a dita nesta mensagem vence)
                    lido = nomeAberto
                    rastro.nome = 'da_imagem'
                    rastro.daImagem = 'confirmou'
                    if (dadosAbertos.endereco && dadosDaMensagem.cliente.endereco === undefined) dadosDaMensagem.cliente.endereco = dadosAbertos.endereco
                } else if (lido === null && nomeDaImagem !== null && comImagem !== null) {
                    const nomeLido = nomeSemPrefixo(nomeDaImagem)
                    // O ROTEIRO DA FICHA, PASSO 1 (dono do produto, 20/12/2026: "existindo deve perguntar se é atualização, não existindo deve criar
                    // questionando sobre a predominância dos perfis"): a FICHA (duas linhas de item ou mais) de um cliente sem levantamento é criada sem
                    // pergunta; com levantamento do mesmo nome, a pergunta é se ela o atualiza. A foto que não é ficha segue com a confirmação curta
                    const fichaDaFoto = linhasDeItemDaFicha(textoDaImagem) >= 2
                    const doNomeLido = fichaDaFoto ? compararNome(nomeLido, doRemetente ?? await lerLevantamentos(c.tenantId, c.remetenteId, false)) : null
                    if (doNomeLido?.tipo === 'NOVO') {
                        lido = nomeLido
                        rastro.nome = 'da_imagem'
                        rastro.daImagem = 'ficha_nova'
                        rastro.roteiro = 'passo1:novo'
                    } else {
                        const endereco = dadosDaMensagem.cliente.endereco ?? lerDadosDaMensagem(proposta, textoComImagem).cliente.endereco
                        const dados = { ...(endereco ? { endereco } : {}), ...(comImagem.vidros.length ? { vidros: comImagem.vidros } : {}), ...(textoDaImagem ? { texto: textoDaImagem } : {}) }
                        const p: PerguntaEmAberto = { pergunta: 'CONFIRMAR_DA_IMAGEM', nome: nomeLido, levantamentos: [], itens: comImagem.itens, dadosDaImagem: dados }
                        // sem a 20261118000004 a pergunta não fica guardada: a conversa segue como antes (pergunta de quem é), e o log diz
                        if (guardaPergunta && await gravarPerguntaEmAberto(c.tenantId, c.remetenteId, p)) {
                            rastro.rota = 'DA_IMAGEM'
                            rastro.nome = 'da_imagem'
                            rastro.daImagem = 'perguntou'
                            if (doNomeLido?.tipo === 'IGUAL') { rastro.roteiro = 'passo1:existe'; return await falar(fraseDaFichaDeLevantamentoExistente(doNomeLido.existente.nome), 'confirmar-da-imagem') }
                            const frase = fraseDeConfirmarDaImagem(nomeLido, dados)
                            return await falar(aberta?.texto === frase ? fraseDeConfirmarDaImagemEmOutrasPalavras(nomeLido, dados) : frase, aberta?.texto === frase ? 'nao-avancou' : 'confirmar-da-imagem')
                        }
                        rastro.daImagem = 'sem_migracao'
                    }
                }
                // O PEDIDO DE ORÇAMENTO (dono do produto, 18/11/2026: "são DOIS PEDIDOS DIFERENTES"): a lista dos orçamentos em aberto e a escolha
                // por `opcao` manda o arquivo dele; o nome dito com a palavra "orçamento" e nenhum item busca os ORÇAMENTOS — um, o arquivo; mais de
                // um, a lista; nenhum, segue o caminho do levantamento pelo nome (o que existe, ou o novo)
                const qualOrcamento = aberta?.p.pergunta === 'QUAL_ORCAMENTO' && aberta.orcamentos ? aberta : null
                if (qualOrcamento && proposta.novo !== true) {
                    const lista = qualOrcamento.orcamentos as OpcaoDoOrcamento[]
                    const escolhido = opcaoDaLista(proposta.opcao, lista)
                    if (escolhido) { rastro.nome = 'da_pergunta'; return await mandarOrcamento(escolhido) }
                    if (lido === null || formaComparavel(lido) === formaComparavel(qualOrcamento.p.nome ?? '')) {
                        rastro.rota = 'QUAL_ORCAMENTO'
                        return await perguntar({ pergunta: 'QUAL_ORCAMENTO', nome: qualOrcamento.p.nome, levantamentos: lista.map((o) => o.levantamentoId), itens: [] },
                            fraseDeQualOrcamento(qualOrcamento.p.nome ?? '', lista), 'qual-orcamento')
                    }
                }
                if (lido !== null && proposta.novo !== true && emEspera.length === 0 && !leuItensSemNada && pedidoDoResgate(c.texto) === 'orcamento') {
                    const doNome = compararNome(lido, doRemetente ?? await lerLevantamentos(c.tenantId, c.remetenteId, false))
                    const levantamentosDoNome = 'existente' in doNome ? [doNome.existente] : 'existentes' in doNome ? doNome.existentes : []
                    const orcamentos = ordemDoOrcamento(await lerOrcamentosDosLevantamentos(c.tenantId, levantamentosDoNome))
                    rastro.qualOrcamento = String(orcamentos.length)
                    if (orcamentos.length === 1) return await mandarOrcamento(orcamentos[0])
                    // nenhum orçamento: o orçamento sai do levantamento do nome, sem lista e sem "confere?" (a confirmação só se pede do que falta)
                    if (orcamentos.length === 0 && levantamentosDoNome.length > 0) pedidoDoOrcamento = new Set(levantamentosDoNome.map((l) => l.id))
                    if (orcamentos.length > 1) {
                        rastro.rota = 'QUAL_ORCAMENTO'
                        const nomeDito = nomeSemPrefixo(lido)
                        return await perguntar({ pergunta: 'QUAL_ORCAMENTO', nome: nomeDito, levantamentos: orcamentos.map((o) => o.levantamentoId), itens: [] },
                            fraseDeQualOrcamento(nomeDito, orcamentos), 'qual-orcamento')
                    }
                }
                // O RESGATE (03/11/2026): a lista está em aberto, e a escolha veio por `opcao` ("o primeiro", "é o do Geronimo", "o de ontem")
                // ou a confirmação dela está em aberto. A escolha vale sobre um nome PARECIDO que a IA também tenha lido; "novo" vence tudo.
                const resgate = aberta && ehResgate(aberta.p) ? aberta : null
                if (resgate && proposta.novo !== true) {
                    const lista = resgate.p.pergunta === 'NOME_PARECIDO' ? resgate.citados : opcoesDeResgate(resgate.citados)
                    const escolhidoAntes = resgate.p.pergunta === 'CONFIRMAR_ACRESCIMO' ? resgate.citados[0] : null
                    const porOpcao = opcaoDaLista(proposta.opcao, lista)
                    const igualAoLido = lido !== null ? lista.find((l) => formaComparavel(l.nome_normalizado) === formaComparavel(lido as string)) ?? null : null
                    const confirmaOEscolhido = escolhidoAntes !== null && lido === null && confirma === true
                    if (confirmaOEscolhido) {
                        lido = escolhidoAntes.nome
                        rastro.nome = 'da_pergunta'
                    } else if (porOpcao && (!igualAoLido || igualAoLido.id !== porOpcao.id)) {
                        // a escolha de UM da lista: confirma antes de seguir — a não ser que ele escolheu de novo o que já esperava o "sim"
                        if (escolhidoAntes && porOpcao.id === escolhidoAntes.id && confirma !== false) {
                            lido = escolhidoAntes.nome
                            rastro.nome = 'da_pergunta'
                        } else {
                            rastro.nome = 'da_pergunta'
                            rastro.rota = 'RESGATE'
                            return await perguntar(
                                { pergunta: 'CONFIRMAR_ACRESCIMO', nome: resgate.p.nome, levantamentos: [porOpcao.id, ...lista.filter((l) => l.id !== porOpcao.id).map((l) => l.id)], itens: emEspera },
                                fraseDeConfirmarResgate(porOpcao), 'confirmar-resgate',
                            )
                        }
                    } else if (resgate.p.pergunta === 'NOME_PARECIDO' && lido === null && resgate.p.nome !== null) {
                        // a resposta que não apontou nenhum nem trouxe nome: a lista de novo — em outras palavras, pelo R2 de `perguntar`
                        rastro.rota = 'PARECIDO'
                        return await perguntar(
                            { pergunta: 'NOME_PARECIDO', nome: resgate.p.nome, levantamentos: lista.map((l) => l.id), itens: emEspera },
                            fraseDoNomeParecido(resgate.p.nome, lista), 'nome-parecido',
                        )
                    } else if (escolhidoAntes && lido === null && confirma === null) {
                        // nem sim, nem não, nem outro da lista: a mesma confirmação — em outras palavras, pelo R2 de `perguntar`
                        rastro.rota = 'RESGATE'
                        return await perguntar(
                            { pergunta: 'CONFIRMAR_ACRESCIMO', nome: resgate.p.nome, levantamentos: resgate.p.levantamentos, itens: emEspera },
                            fraseDeConfirmarResgate(escolhidoAntes), 'confirmar-resgate',
                        )
                    } else if (escolhidoAntes && lido === null && confirma === false) {
                        // "não" à confirmação: a lista volta, sem o recusado; sem sobrar nenhum, o cliente novo
                        const outras = lista.filter((l) => l.id !== escolhidoAntes.id)
                        rastro.rota = 'PARECIDO'
                        const p: PerguntaEmAberto = outras.length
                            ? { pergunta: 'NOME_PARECIDO', nome: resgate.p.nome, levantamentos: outras.map((l) => l.id), itens: emEspera }
                            : { pergunta: 'SEM_NOME', nome: null, levantamentos: [], itens: emEspera }
                        return await perguntar(p, fraseDoResgateRecusado(escolhidoAntes, outras), outras.length ? 'nome-parecido' : 'sem-nome')
                    }
                }
                // "sim" ou "não" à confirmação do acréscimo, sem nome: é sobre o levantamento que ela citou
                if (lido === null && aberta?.p.pergunta === 'CONFIRMAR_ACRESCIMO' && aberta.p.nome === null && confirma !== null) {
                    const citado = aberta.citados[0]
                    if (confirma) lido = citado.nome
                    else {
                        rastro.rota = 'SEM_NOME'
                        if (guardaPergunta) await gravarPerguntaEmAberto(c.tenantId, c.remetenteId, { pergunta: 'SEM_NOME', nome: null, levantamentos: [], itens: emEspera })
                        return await falar(fraseDoAcrescimoRecusado(citado.nome), 'nao-acrescentou')
                    }
                }
                // o "sim" ou o "não" SOLTO: nenhuma pergunta em aberto, nenhum nome, nenhuma esquadria — não há o que confirmar, e não se escolhe um.
                // O 2º TURNO NÃO SE PERDE (21/12/2026, o caso 07 da avaliação, 1 em 3 rodadas): a CORREÇÃO com conteúdo ("Série 40, exceto item 5 e 10…")
                // que o modelo marcou como `confirma` não é um sim solto — com o levantamento que a conversa acabou de tratar, ela segue ao contexto, abaixo.
                // Só a confirmação curta de verdade ("sim", "ok") ou a conversa sem levantamento no contexto caem aqui
                if (lido === null && confirma !== null && aberta === null && emEspera.length === 0 && (contextoDoTurno === null || ehConfirmacaoCurta(c.texto) || /^\s*n[aã]o\b/i.test(c.texto))) {
                    rastro.rota = 'SEM_NOME'
                    return await falar(FRASE_RESPOSTA_SEM_PERGUNTA, 'nao-avancou')
                }
                // O NOME JÁ RESOLVIDO NO FIO (tarefa 0016, dono do produto, 15/11/2026: "LEIA A CONVERSA INTEIRA [...] PERGUNTE UMA VEZ SÓ, E SÓ O QUE
                // FALTA"): a ALTERAÇÃO sem nome, logo depois de a conversa ter tratado um levantamento do remetente (a última saída o gravou — o
                // contexto do turno, 20261118000005), é sobre ELE. O cliente não se pergunta de novo; só o "novo" (outro cliente) ou um nome dito mudam
                // o alvo. O contexto vale só para o levantamento do PRÓPRIO remetente, e nunca acha um que a conversa não tratou (o caso Alfredo × Daiane)
                if (lido === null && (intencao !== null || (esquadriasDaProposta(proposta).length === 0 && !(typeof proposta.nome === 'string' && proposta.nome.trim() !== ''))) && proposta.novo !== true && contextoDoTurno !== null) {
                    const doContexto = (doRemetente ?? await lerLevantamentos(c.tenantId, c.remetenteId, false)).find((l) => l.id === contextoDoTurno)
                    if (doContexto) { lido = doContexto.nome; rastro.nome = 'do_contexto' }
                }
                if (lido === null) {
                    rastro.rota = 'SEM_NOME'
                    return await perguntar({ pergunta: 'SEM_NOME', nome: null, levantamentos: [], itens: emEspera }, FRASE_SEM_NOME, 'sem-nome')
                }
                const comparacao = compararNome(lido, doRemetente ?? await lerLevantamentos(c.tenantId, c.remetenteId, false))
                // 0137: "complemento N" que acha o levantamento N decide o levantamento — o `novo` do modelo não vale e nunca cai em NOME_EXISTE
                const novo = proposta.novo === true && !(citado !== null && numeroDoComplemento(c.texto) !== null)
                if ('existente' in comparacao) {
                    rastro.levantamento = comparacao.existente.id
                    if (novo) { rastro.rota = 'NOME_EXISTE'; return await falar(fraseDoNomeQueJaExiste(comparacao.existente.nome), 'nome-existe') }
                    rastro.rota = 'ALTERACAO'
                    alvo = { id: comparacao.existente.id, nome: comparacao.existente.nome, estado: comparacao.existente.estado, donoId: c.remetenteId, vendedor: null, itens: await lerItens(c.tenantId, comparacao.existente.id) }
                    nome = comparacao.existente.nome
                } else if ('existentes' in comparacao && !novo) {
                    // O RESGATE (03/11/2026): até 3, do mais recente ao mais antigo, com data e estado; a ordem gravada é a numeração
                    rastro.rota = 'PARECIDO'
                    const opcoes = await comDesempate(c.tenantId, opcoesDeResgate(comparacao.existentes))
                    return await perguntar(
                        { pergunta: 'NOME_PARECIDO', nome: lido, levantamentos: opcoes.map((l) => l.id), itens: emEspera },
                        fraseDoNomeParecido(lido, opcoes), 'nome-parecido',
                    )
                } else if (intencao !== null && !novo) {
                    // pedido de alteração de um nome que não é do remetente: só o admin vai além
                    rastro.admin = await permissaoDoRemetente(c.tenantId, c.remetenteId)
                    if ('motivo' in rastro.admin) { rastro.rota = 'NAO_ENCONTRADO'; return await falar(fraseDeNaoEncontrei(lido), 'nao-encontrado') }
                    const daEmpresa = await lerLevantamentosDaEmpresaPeloNome(c.tenantId, lido)
                    if (daEmpresa.length === 0) { rastro.rota = 'NAO_ENCONTRADO'; return await falar(fraseDeNaoEncontreiNaEmpresa(lido), 'nao-encontrado') }
                    const nomes = await nomesDosVendedores(c.tenantId, [...new Set(daEmpresa.map((l) => l.remetente_id))])
                    // o vendedor dito só vale se estiver no texto, e casa pelo nome inteiro, sem caixa e sem acento
                    const vendedorLido = nomeDaMensagem(proposta.vendedor, c.texto)
                    const doVendedor = vendedorLido === null ? daEmpresa
                        : daEmpresa.filter((l) => normalizarNome(nomes.get(l.remetente_id) ?? '') === normalizarNome(vendedorLido))
                    // um vendedor dito que não é dono de nenhum também pergunta: não se cai no único que existe
                    if (doVendedor.length !== 1 && (daEmpresa.length > 1 || vendedorLido !== null)) {
                        rastro.rota = 'QUAL_VENDEDOR'
                        return await falar(fraseDeQualVendedor(lido, daEmpresa.map((l) => nomes.get(l.remetente_id) ?? VENDEDOR_SEM_NOME)), 'qual-vendedor')
                    }
                    const escolhido = doVendedor.length === 1 ? doVendedor[0] : daEmpresa[0]
                    rastro.rota = 'ALTERACAO_ADMIN'
                    alvo = { id: escolhido.id, nome: escolhido.nome, estado: escolhido.estado, donoId: escolhido.remetente_id, vendedor: nomes.get(escolhido.remetente_id) ?? VENDEDOR_SEM_NOME, itens: await lerItens(c.tenantId, escolhido.id) }
                    nome = escolhido.nome
                } else {
                    rastro.rota = 'NOVO'
                    // o prefixo "Levantamento" não se grava mais (03/11/2026): o nome é o do cliente, puro
                    nome = nomeSemPrefixo(lido)
                }
            }
        }
        if (alvo) rastro.levantamento = alvo.id

        // ── ALTERAR OU ACRESCENTAR (dono do produto, 21/11/2026): num levantamento que JÁ EXISTE e não está em montagem, a esquadria da proposta só
        // entra com a intenção dita — "alterar" (o item dito, ou o único) ou "acrescentar" (sempre um item novo). O "sim" à confirmação do
        // acréscimo é "acrescentar". Sem intenção, a conversa PERGUNTA, com as esquadrias retidas — nunca decide sozinha
        const confirmouAcrescimo = confirma === true && aberta?.p.pergunta === 'CONFIRMAR_ACRESCIMO' && alvo !== null && alvo.id === aberta.citados[0]?.id
        // o "sim" à confirmação de ACRESCENTAR acrescenta; o "sim" a "É para atualizar o orçamento?" (pedido 0028) atualiza: cada retida vai ao
        // item que lhe corresponde, e a que não corresponde a nenhum entra somada
        const confirmouAtualizar = confirmouAcrescimo && !soAcrescentar(retidas)
        if (intencao === null && confirmouAcrescimo && !confirmouAtualizar) intencao = 'acrescentar'
        // "altera o item 2", em resposta à pergunta: o número dito sem esquadria vai para a única retida
        if (intencaoDita === 'alterar' && retidas.length === 1 && Array.isArray(daMensagemBrutas)) {
            const numero = daMensagemBrutas.map((i) => (i && typeof i === 'object' ? (i as Record<string, unknown>).ordem : undefined)).find((o): o is number => typeof o === 'number' && Number.isInteger(o) && o > 0)
            const k = juncao.itens.findIndex((i) => !!i && typeof i === 'object' && esquadriasDaProposta({ itens: [i] }).length > 0)
            if (numero !== undefined && k >= 0) juncao.itens[k] = { ...(juncao.itens[k] as Record<string, unknown>), ordem: numero, intencao: 'alterar' }
        }
        // a esquadria IGUAL a uma gravada (a mesma, reenviada: a regra de 06/11/2026 — a quantidade dita substitui, nunca soma) não tem o que decidir
        // O que JÁ DIZ que é alteração, sem perguntar: o número de um item que existe ("o 1: são 2 unidades") e a correção de campo de uma esquadria
        // que não está inteira ("a largura é 1500", "muda a cor"). Só a esquadria INTEIRA (a tipologia, ou as duas medidas), sem número e diferente das
        // gravadas, pode ser outra — e é dela que a frase precisa dizer se é nova
        const ordensDitas = new Set((Array.isArray(daMensagemBrutas) ? daMensagemBrutas : []).map((i) => (i && typeof i === 'object' ? (i as Record<string, unknown>).ordem : undefined)).filter((o): o is number => typeof o === 'number'))
        const inteira = esquadriaInteira
        const algumaNova = alvo !== null && !(alvo.itens.some((i) => ordensDitas.has(i.ordem)))
            && emEspera.some((e) => inteira(e) && !alvo!.itens.some((i) => esquadriasEquivalentes(e, i as unknown as EsquadriaProposta)))
        // A LISTA INTEIRA SUBSTITUI, SEM PERGUNTA (dono do produto, 25/11/2026; pedido 0026): duas ou mais esquadrias inteiras para um levantamento que
        // JÁ EXISTE não se mesclam item a item — o conteúdo passa a ser exatamente o da lista. Fora disso fica como era: a montagem em curso (a mensagem
        // completa o que está sendo montado) e a intenção dita ("acrescenta", "altera o item 2"). A lista REENVIADA igual segue a mesma regra: o
        // conteúdo fica exatamente o dela, nada muda, e a resposta segue como se a mensagem tivesse vindo uma vez (06/11/2026)
        // "ALTERAR" COM A LISTA INTEIRA (25/11/2026, pedido 0027 — o levantamento 28: "Alterar orçamento" com a tabela nova): a reformulação é uma
        // alteração do antigo e SUBSTITUI. O "altera" com poucas esquadrias continua a alteração por item: é lista de reformulação a que traz três ou
        // mais esquadrias inteiras, ou tantas quantas o levantamento tem
        const inteirasDaLista = emEspera.filter(esquadriaInteira).length
        // A LISTA COMPLETA (dono do produto, 25/11/2026; pedido 0028: "Lista completa reenviada (o levantamento inteiro de novo): substitui o
        // conteúdo inteiro"; e "item sem correspondência entra somado"): sem a intenção dita, a lista substitui quando é o levantamento de novo — os
        // itens dela correspondem a todos os que existem menos um, no máximo, ou ela tem três ou mais esquadrias e o tamanho do levantamento (menos
        // um). Duas esquadrias novas para um levantamento que não as tem são acréscimo, não substituição
        const listaCompleta = alvo !== null && (() => {
            const destinos = distinguirItens(emEspera, alvo.itens)
            const correspondentes = destinos === null ? 0 : destinos.filter((d) => d.tipo === 'alterar' || (d.tipo === 'ambiguo' && d.ordem !== null)).length
            return correspondentes >= Math.max(2, alvo.itens.length - 1) || (inteirasDaLista >= 3 && inteirasDaLista >= alvo.itens.length - 1)
        })()
        // ALTERAÇÃO POR NÚMERO NUNCA É LISTA NOVA (dono do produto, 27/11/2026; pedido 0046 — o levantamento 31: "Item 2 …; Item 3 …; Item 4 …" foi lido
        // como a lista inteira, SUBSTITUIU os onze itens por dez e o agente respondeu que nada foi gravado): a mensagem que cita um levantamento que
        // existe e traz TODOS os itens pelo número que eles têm lá é alteração, aplicada item a item sobre o que já existe; o que ela não cita, não muda. A TABELA DA FOTO (a lista inteira reenviada, com a numeração dela) segue a regra de 25/11: substitui
        // PARCIAL (cita menos que o levantamento tem, menos um) ou a ALTERAÇÃO DITA ("ajusta", "alteração, não é lista nova") por quem escreveu a mensagem agora.
        // A lista que traz o levantamento de novo (todos, ou todos menos um) SEM o "alterar" dito, ou as esquadrias RETIDAS de uma tabela da foto, continuam
        // a lista inteira (25/11/2026): substitui
        const porNumero = alvo !== null && alvo.itens.length > 0 && emEspera.length > 0 && emEspera.every((e) => {
            const n = numeroDoItem(e)
            return n !== null && alvo.itens.some((i) => i.ordem === n)
        }) && (new Set(emEspera.map((e) => numeroDoItem(e))).size < alvo.itens.length - 1 || (intencao === 'alterar' && retidas.length === 0))
        // A TIPOLOGIA QUE O VENDEDOR NÃO ESCREVEU não troca a do item (0046 — o 31: a porta de correr com persiana DP-69 virou DP-71, e a de giro DP-155 virou
        // DP-151, porque o modelo escolheu pela descrição): na alteração por número, o código que o modelo propõe para o item que o vendedor REAPRESENTA com as mesmas medidas, e que NÃO está escrito na mensagem, não vale. ("troca para maxim-ar", sem as medidas, continua trocando)
        if (porNumero && alvo !== null) {
            const escrito = c.texto.toUpperCase().replace(/\s+/g, '')
            const naoEscrita = (e: Record<string, unknown>) => {
                const n = numeroDoItem(e)
                const doItem = n === null ? undefined : alvo.itens.find((i) => i.ordem === n)
                return typeof e.tipologia === 'string' && e.tipologia !== '' && doItem?.tipologia && e.tipologia !== doItem.tipologia && e.largura_mm === doItem.largura_mm && e.altura_mm === doItem.altura_mm && !escrito.includes(e.tipologia.toUpperCase().replace(/\s+/g, ''))
            }
            for (const raw of juncao.itens) if (raw && typeof raw === 'object' && naoEscrita(raw as Record<string, unknown>)) delete (raw as Record<string, unknown>).tipologia
        }
        // O ÁUDIO NUNCA REFAZ O LEVANTAMENTO DESCARTANDO O QUE JÁ FOI INFORMADO (0121 — o 39: o áudio das 20:06 refez o levantamento pela descrição, trocou DP-169→168,
        // DP-88→72, DP-12→09… e pôs o vidro padrão). O item que o áudio reapresenta com a MESMA ordem e as MESMAS medidas de um item gravado guarda a tipologia e o
        // vidro gravados, salvo código escrito no que foi dito; um vidro dito vale
        if (alvo !== null && !porNumero && alvo.itens.length > 0 && (c.midia?.tipo === 'audio' || midiasDaRajada.some((m) => m.tipo === 'audio'))) {
            const escritoNoAudio = c.texto.toUpperCase().replace(/\s+/g, '')
            for (const raw of juncao.itens) {
                if (!raw || typeof raw !== 'object') continue
                const r = raw as Record<string, unknown>
                const n = numeroDoItem(r)
                const doItem = n === null ? undefined : alvo.itens.find((i) => i.ordem === n)
                if (!doItem || r.largura_mm !== doItem.largura_mm || r.altura_mm !== doItem.altura_mm) continue
                if (doItem.tipologia && !(typeof r.tipologia === 'string' && escritoNoAudio.includes(r.tipologia.toUpperCase().replace(/\s+/g, '')))) { r.tipologia = doItem.tipologia; r.tipologia_dita = true }
                if (doItem.vidro && (r.vidro === undefined || r.vidro === null)) r.vidro = doItem.vidro
            }
        }
        // 0137: a lista que só repete itens que JÁ ESTÃO no levantamento (e não é o levantamento inteiro de novo) não substitui nem acrescenta: o que está fora dela fica, e nada é gravado
        if (alvo !== null && intencao === null && !porNumero && alvo.itens.length > emEspera.length && emEspera.length > 0 && !confirmouAcrescimo && !daPergunta) {
            const livres = [...alvo.itens]
            if (emEspera.every((e) => igualAUmGravado(e, livres))) { rastro.jaEstavam = emEspera.length; return await falar(fraseDoQueJaEstaNoLevantamento(alvo.nome, emEspera.length), 'ja-no-levantamento') }
        }
        const reformulacao = !porNumero && ((intencao === null && listaCompleta) || (intencao === 'alterar' && alvo !== null && (inteirasDaLista >= 3 || inteirasDaLista >= alvo.itens.length)))
        if (alvo !== null && rastro.rota !== 'MONTAGEM' && alvo.itens.length > 0 && reformulacao && ehListaInteira(emEspera)) intencao = 'substituir'
        // em MONTAGEM, a mensagem completa a esquadria que está sendo montada (a regra de sempre); a esquadria RETIDA, que esperava o levantamento,
        // pergunta também ali
        // ACRÉSCIMO OU ALTERAÇÃO, ITEM A ITEM (dono do produto, 25/11/2026; pedido 0028): sem a intenção dita, o AGENTE distingue — a esquadria que
        // corresponde a um item que já existe o altera (e o refaz, quando é inteira: nada do antigo daquele item sobra), a que não corresponde a
        // nenhum entra somada, e as duas coisas valem na mesma mensagem. Só a que não se decide pergunta: UMA pergunta curta, sem a lista. A resposta
        // ("substitui" ou "é mais um") decide as ambíguas; as outras seguem com o destino delas
        let distinguido: { alterados: number; acrescentados: number } | null = null
        const refazer = new Set<number>()
        let itensDistinguidos: unknown[] | null = null
        const resolverAmbiguas = daPergunta && aberta?.p.pergunta === 'CONFIRMAR_ACRESCIMO' && alvo !== null && alvo.id === aberta.citados[0]?.id
            && (intencaoDita === 'alterar' || intencaoDita === 'acrescentar') ? intencaoDita : null
        if (alvo !== null && (alvo.estado !== EM_MONTAGEM || daPergunta) && alvo.itens.length > 0 && (intencao === null || resolverAmbiguas !== null) && emEspera.length > 0 && (algumaNova || resolverAmbiguas !== null || confirmouAtualizar || emEspera.some((e) => numeroDoItem(e) !== null)) && emEspera.some(esquadriaInteira)) {
            const destinos = distinguirItens(emEspera, alvo.itens)
            if (destinos === null) {
                if (intencao === null && algumaNova) {
                    rastro.intencao = 'perguntou'
                    return await perguntar({ pergunta: 'CONFIRMAR_ACRESCIMO', nome: null, levantamentos: [alvo.id], itens: emEspera },
                        fraseDaCorrespondenciaAmbigua(alvo.nome, emEspera.map((): null => null)), 'alterar-ou-acrescentar')
                }
            } else {
                const ambiguas = destinos.filter((d): d is Extract<DestinoDoItem, { tipo: 'ambiguo' }> => d.tipo === 'ambiguo')
                if (ambiguas.length > 0 && resolverAmbiguas === null) {
                    rastro.intencao = 'perguntou'
                    return await perguntar({ pergunta: 'CONFIRMAR_ACRESCIMO', nome: null, levantamentos: [alvo.id], itens: emEspera },
                        fraseDaCorrespondenciaAmbigua(alvo.nome, ambiguas.map((d) => d.ordem)), 'alterar-ou-acrescentar')
                }
                // "substitui" para a ambígua sem item candidato (a mesma esquadria em dois itens) não diz qual: fica com a regra de sempre (o número do modelo)
                if (resolverAmbiguas === 'alterar' && ambiguas.some((d) => d.ordem === null)) intencao = 'alterar'
                else {
                    const finais: DestinoDoItem[] = destinos.map((d) => (d.tipo !== 'ambiguo' ? d
                        : resolverAmbiguas === 'alterar' && d.ordem !== null ? { tipo: 'alterar', ordem: d.ordem, inteira: true } : { tipo: 'acrescentar' }))
                    let proxima = Math.max(0, ...alvo.itens.map((i) => i.ordem))
                    let k = 0
                    itensDistinguidos = juncao.itens.map((raw) => {
                        if (!raw || typeof raw !== 'object' || esquadriasDaProposta({ itens: [raw] }).length === 0) return raw
                        const d = finais[k++]
                        const semIntencao = { ...(raw as Record<string, unknown>) }
                        delete semIntencao.intencao
                        if (d.tipo === 'alterar') { if (d.inteira) refazer.add(d.ordem); return { ...semIntencao, ordem: d.ordem } }
                        proxima += 1
                        return { ...semIntencao, ordem: proxima }
                    })
                    distinguido = { alterados: finais.filter((d) => d.tipo === 'alterar').length, acrescentados: finais.filter((d) => d.tipo === 'acrescentar').length }
                    intencao = null
                    rastro.intencao = `distinguiu:alterados=${distinguido.alterados},acrescentados=${distinguido.acrescentados}`
                }
            }
        }
        if (intencao !== null) rastro.intencao = intencao
        const acrescentar = alvo !== null && intencao === 'acrescentar'

        if (leuItensSemNada && confirma !== true) return await responder(motivosDoVidroNaoResolvido.length > 0 ? fraseDoVidroQueNaoResolveu(motivosDoVidroNaoResolvido) : fraseDosItensSemNada(lidosComCampos), 'nao-avancou')
        // ── a proposta, validada ──
        // SUBSTITUIR (25/11/2026): a lista entra num levantamento VAZIO — nada do que estava gravado é mesclado (nem tipologia nova com medida velha),
        // e as linhas que não voltam saem na gravação (`gravarLevantamento`: o DELETE conferido das que sumiram)
        const substituir = alvo !== null && intencao === 'substituir'
        // o item que a esquadria INTEIRA altera é refeito (pedido 0028): nada do antigo daquele item sobra — nem o vidro, nem as escolhas
        // o item REFEITO, na alteração POR NÚMERO, leva a cor do perfil e o vidro que já tinha: a mensagem de alteração não os repete (pedido 0046 — o levantamento 31 voltou
        // BRANCO em todos os itens porque a cor da conversa, o PRETO LISO, não estava escrita na linha do item). O que ela disser, vale
        const atuais = alvo && !substituir ? alvo.itens.map((i) => (refazer.has(i.ordem) ? (porNumero ? { ...itemVazio(i.ordem), cor_perfil: i.cor_perfil, vidro: i.vidro } : itemVazio(i.ordem)) : i)) : [itemVazio(1)]
        if (itensDistinguidos !== null) efetiva.itens = itensDistinguidos
        // A AUTORIZAÇÃO DA MEDIDA FORA DO LIMITE (dono do produto, 18/11/2026, decisão 1): o pedido e a liberação gravados nos itens do levantamento
        const limites: Map<number, LimiteDoItem> | 'sem_migracao' = !alvo ? await limitesDisponiveis(c.tenantId)
            : emMontagem && alvo.id === emMontagem.id ? limitesDaMontagem : await lerLimites(c.tenantId, alvo.id)
        if (limites === 'sem_migracao') rastro.limite = 'sem_migracao'
        const limiteDe = (ordem: number) => (limites === 'sem_migracao' ? undefined : limites.get(ordem))
        const marcasDoLimite: string[] = []
        const ordemPadrao = rastro.rota === 'MONTAGEM' ? pendenciaAberta?.ordem ?? (atuais.length === 1 ? atuais[0].ordem : null)
            : atuais.length === 1 ? atuais[0].ordem : null
        // A LINHA PADRÃO NA ESCOLHA DO MODELO (dono do produto, 19/11/2026): a tipologia nova que o modelo escolheu (o código não está na mensagem)
        // fora da EUROPA 60, com a mesma tipologia na 60 e a medida cabendo nela, vira a da 60 ANTES da validação — as escolhas e os limites são
        // conferidos contra ela. A tipologia que o vendedor disse, e a que já estava gravada, não mudam
        const tipologiaGravada = new Map(atuais.map((i) => [i.ordem, i.tipologia]))
        const naLinhaPadrao = efetiva.itens.map((raw) => {
            if (typeof raw !== 'object' || raw === null) return raw
            const r = raw as Record<string, unknown>
            if (typeof r.tipologia !== 'string' || origemDaTipologiaProposta(r.tipologia, textoDosCodigos) !== 'escolha_do_modelo') return raw
            const ordem = typeof r.ordem === 'number' ? r.ordem : null
            const atual = ordem !== null ? atuais.find((i) => i.ordem === ordem) : undefined
            if (atual && tipologiaGravada.get(atual.ordem) === r.tipologia) return raw
            const medidas = { largura_mm: numeroOuNulo(r.largura_mm) ?? atual?.largura_mm ?? null, altura_mm: numeroOuNulo(r.altura_mm) ?? atual?.altura_mm ?? null }
            // A ORDEM DETERMINANTE (20/11/2026): o texto em que o vendedor PEDIU as variações para esta esquadria — as da linha dela (ligada pela medida); sem a
            // linha, as da mensagem inteira (um conjunto MAIOR: só sai a variação que ninguém citou em lugar nenhum)
            const daEsquadria = filtro.lidos.filter((t) => linhaDaEsquadria(t, medidas))
            // a linha desta mensagem que cita o item pelo número também pede (21/12/2026: "item 11 é porta de giro com travessa" voltava sem a travessa)
            const citadas = ordem !== null ? c.texto.split('\n').filter((l) => itemCitado(l) === ordem) : []
            const pedidas = [...(daEsquadria.length ? daEsquadria.map((t) => t.texto) : [c.texto]), ...citadas].join(' ')
            let principal = tipologiaPrincipal(r.tipologia, tabela.candidatos, medidas, pedidas)
            // o par que só a travessa separa (L30-PG100ST / L30-PG101CT) não se resolve pela ordem: a travessa dita decide (21/12/2026)
            const travessa = principal !== null && principal !== r.tipologia ? travessaDasCandidatas([r.tipologia, principal], tabela.candidatos) : null
            if (travessa !== null) principal = /\bcom\s+travessa\b/i.test(pedidas.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) ? (travessa.ct.includes(r.tipologia) ? r.tipologia : travessa.ct[0]) : travessa.st
            if (principal === null) return raw
            rastro.linhaPadrao += 1
            return { ...r, tipologia: principal }
        })
        // A DÚVIDA ABERTA NÃO SE RESOLVE SOZINHA (dono do produto, 25/11/2026; pedido 0026: "Ele não pode fazer um levantamento com dúvida"; "código de
        // tipologia escrito pelo vendedor é dito, nunca substituível por escolha do modelo. Se a tipologia dita não couber, pergunta-se; não se escolhe
        // outra"). O item com PEDIDO DE AUTORIZAÇÃO em aberto só sai dele pelo vendedor: o "sim", o "não", a medida corrigida, ou OUTRO código que ele
        // escreva. A tipologia que o MODELO escolheu (o código não está na mensagem) para esse item não entra — nem a que vem sem número de item
        // enquanto houver pedido em aberto (ela cairia no primeiro item sem tipologia, que é o do pedido)
        const pedidosAbertos = new Map(atuais.flatMap((i): Array<[number, LimiteDoItem]> => { const l = limiteDe(i.ordem); return l && pedidoEmAberto(l, i) ? [[i.ordem, l]] : [] }))
        const semTrocaPeloModelo = pedidosAbertos.size === 0 ? naLinhaPadrao : naLinhaPadrao.map((raw) => {
            if (typeof raw !== 'object' || raw === null) return raw
            const r = raw as Record<string, unknown>
            if (typeof r.tipologia !== 'string' || origemDaTipologiaProposta(r.tipologia, textoDosCodigos) !== 'escolha_do_modelo') return raw
            const ordem = typeof r.ordem === 'number' ? r.ordem : null
            if (ordem !== null && !pedidosAbertos.has(ordem)) return raw
            // a MESMA tipologia do pedido (com a medida corrigida) é a resposta dele, não uma troca
            const dosPedidos = ordem !== null ? [pedidosAbertos.get(ordem)?.tipologia] : [...pedidosAbertos.values()].map((l) => l.tipologia)
            if (dosPedidos.includes(r.tipologia)) return raw
            rastro.tipologiasDoModeloRecusadas += 1
            const semTipologia = { ...r }
            delete semTipologia.tipologia
            return semTipologia
        })
        // 0137 (PO, 05/12/2026): "complemento 39 — 4 portas brancas e 2 pretas" quando o 39 JÁ TEM exatamente essas portas não acrescenta nada: o item igual (tipologia,
        // família quando dita, medidas, cor e quantidade) a um que já existe é descartado, e a resposta diz que já está. Cada item existente casa uma vez só
        let itensDaProposta: unknown[] = semTrocaPeloModelo
        if (acrescentar && alvo !== null) {
            const livres = [...alvo.itens]
            const novos = semTrocaPeloModelo.filter((raw) => !igualAUmGravado(raw, livres))
            const jaEstavam = semTrocaPeloModelo.length - novos.length
            if (jaEstavam > 0) {
                rastro.jaEstavam = jaEstavam
                if (esquadriasDaProposta({ itens: novos }).length === 0) return await falar(fraseDoQueJaEstaNoLevantamento(alvo.nome, jaEstavam), 'ja-no-levantamento')
                itensDaProposta = novos
            }
        }
        // A ETAPA 1 NÃO CONFERE LIMITE (dono do produto, 16/12/2026: "o critério do motor, de medida mínima, máxima ou as outras coisas serão
        // aplicadas somente depois da confirmação do vendedor"): no turno da FICHA, a tipologia entendida fica, caiba ou não na medida
        // A FICHA QUE ATUALIZA O LEVANTAMENTO QUE JÁ EXISTE (o roteiro, passo 1, dono do produto, 20/12/2026): o "sim" à pergunta "A ficha é
        // atualização dele?" traz a ficha guardada — e ela segue o MESMO roteiro da ficha nova (a série, um item por vez, o arquivo, os limites só
        // depois do "sim"). Antes, ela caía no caminho antigo e mandava tudo junto, inclusive o limite (20/12/2026, o levantamento 43)
        const textoDaFicha = textoDaImagem ?? (rastro.daImagem === 'confirmou' && linhasDeItemDaFicha(textoDaFotoGuardado) >= 2 ? textoDaFotoGuardado : null)
        const ehFicha = (!!c.midia && linhasDeItemDaFicha(textoDaImagem) >= 2) || (textoDaImagem === null && textoDaFicha !== null)
        if (textoDaImagem === null && textoDaFicha !== null) rastro.roteiro = 'passo1:atualiza'
        // A RESPOSTA À PERGUNTA DA SÉRIE (16/12/2026) ainda é a ETAPA 1: a série dita fecha os itens em dúvida, e o turno entrega o levantamento.
        // A resposta é lida pelo CÓDIGO ("40 para tudo, menos o 3 e o 5"), nunca pelo modelo
        // A ETAPA VEM DAS SAÍDAS GRAVADAS, NÃO SÓ DA ÚLTIMA (dono do produto, 17/12/2026, o caso Anderson: "Se corrige o levantamento, se gera um novo
        // arquivo. Caso tenha alteração, gera mais um levantamento. Somente depois da confirmação [...] o motor vai aplicar as restrições de medida"):
        // a saída sem marca (um "não consegui", a segunda resposta a dois áudios) não apaga a etapa — `etapaDasSaidas`
        const etapaLida = ehFicha ? null : etapaDasSaidas(saidas)
        const respondeASerie = etapaLida?.etapa === 'responde-a-etapa-um'
        // O LEVANTAMENTO SÓ FECHA NO "SIM" (dono do produto, 17/12/2026): a resposta ao arquivo que NÃO é o sim (uma correção, por texto ou áudio)
        // continua na etapa 1 — a correção entra e o arquivo volta atualizado, sem os limites do motor
        const respondeAoLevantamentoLido = etapaLida?.etapa === 'aguarda-o-sim'
        // na pergunta dos limites (a etapa 2), o sim autoriza e o não pede a medida; o que traz outra coisa ("item 5 é Belíssima 65") é CORREÇÃO do
        // levantamento: volta à etapa 1, e o arquivo novo sai antes de qualquer limite
        const nega = /^\s*n[aã]o\b/i.test(c.texto)
        const corrigeNosLimites = etapaLida?.etapa === 'limites' && !ehConfirmacaoCurta(c.texto) && !nega
        const corrigeOLevantamentoLido = (respondeAoLevantamentoLido && !ehConfirmacaoCurta(c.texto)) || corrigeNosLimites
        const etapaUm = ehFicha || respondeASerie || corrigeOLevantamentoLido
        naEtapaDaFicha = ehFicha || etapaLida !== null
        if (etapaLida) rastro.etapaLida = `${etapaLida.etapa}${corrigeOLevantamentoLido ? ':correcao' : ''}`
        // as séries que a pergunta ofereceu ("considero a série 40 ou 65?"): é entre elas que a resposta escolhe; na correção, as séries do motor
        const seriesDoMotor = [...new Set(tabela.candidatos.map((x) => (x.caminho ? serieDoCaminho(x.caminho) : null)).filter((x): x is string => x !== null && /^\d+$/.test(x)))]
        // A SÉRIE DITA NA RESPOSTA A OUTRA PERGUNTA (22/12/2026, o levantamento 43 do Felipe: "item 3 é simples / item 5 e 10 fazer na linha/série 65"
        // respondia à pergunta do item 3, que não oferecia série; a lista ficava vazia e o 65 se perdia): sem série na pergunta, valem as do motor,
        // quando a mensagem fala de série ou de linha — como na correção
        const seriesDaUltimaPergunta = respondeASerie ? seriesDaPergunta(etapaLida!.saida) : []
        const seriesPerguntadas = seriesDaUltimaPergunta.length || !respondeASerie || !falaDeSerie(c.texto, tabela.candidatos) ? seriesDaUltimaPergunta : seriesDoMotor
        // A SÉRIE NA CORREÇÃO É LIDA COMO NA RESPOSTA (17/12/2026: "Item 5 é belissima 65 / item 10 é belissima 65" não trocava nada — faltava a
        // palavra "série" — e "o 5 e o 10 são 65" ia para a 40): por item e geral, entre as séries do motor, quando a mensagem fala de série ou de linha
        // O APLICADOR (dono do produto, 21/12/2026: "o código vai ler o que ele receber do agente"): a correção que veio EM CAMPOS (a série de todos,
        // a série, a abertura e a persiana de cada item citado) é aplicada pela irmã no motor; a leitura da frase por expressão regular fica só para
        // a correção que veio sem campos
        const pedidosDoAplicador = (respondeASerie || corrigeOLevantamentoLido) && !ehFicha
            ? pedidosDoAplicadorDaMensagem(dadosDaMensagem.proposta, c.texto, seriesDoMotor, atuais.map((i) => i.ordem)) : new Map<number, PedidoDoItem>()
        const daResposta = pedidosDoAplicador.size ? null : respondeASerie ? seriesDaResposta(c.texto, seriesPerguntadas)
            : corrigeOLevantamentoLido && falaDeSerie(c.texto, tabela.candidatos) ? seriesDaResposta(c.texto, seriesDoMotor) : null
        // as dúvidas de série deste turno: com elas, a etapa 1 pergunta a série no lugar de entregar o arquivo
        const duvidasDaSerie: Array<{ ordem: number; linha: string; series: string[] }> = []
        // os itens que a etapa 1 não fechou, com o motivo do decisor (para o log): o levantamento não sai com item sem tipologia — pergunta-se antes
        const semTipoNaEtapaUm = new Map<number, { motivo: string; opcoes?: string[] }>()
        // a linha da ficha do item (a desta foto, ou a gravada) que não diz tipo nem porta/janela — e que o vendedor não respondeu pelo número agora
        const tiposDoMotor = [...new Set(tabela.candidatos.map((x) => x.tipo).filter((t): t is string => typeof t === 'string' && t.trim() !== ''))]
        // os funcionamentos que a linha do item diz, quando são de dois a quatro: a pergunta nomeia a dúvida ("é de giro ou pivotante?")
        const funcionamentosDitos = (item: { ordem: number; largura_mm: number | null; altura_mm: number | null }): string[] => {
            const ditos = funcionamentosDaLinha((textoDaFicha !== null ? pedidoDaLinha(textoDaFicha, item) : pedidosGuardados.get(item.ordem)) ?? '')
            return ditos.length >= 2 && ditos.length <= 4 ? ditos : []
        }
        const linhaSemTipo = (item: { ordem: number; largura_mm: number | null; altura_mm: number | null }): boolean => {
            const pedido = textoDaFicha !== null ? pedidoDaLinha(textoDaFicha, item) : pedidosGuardados.get(item.ordem) ?? null
            if (pedido === null || linhaDizOTipo(pedido, tiposDoMotor)) return false
            // a resposta é dele: citado pelo número, ou o único item da pergunta ("Item 11 (…): é lambri duplo 100, 155 ou 210 mm?" — "155")
            return !((respondeASerie || corrigeOLevantamentoLido) && (new RegExp(`(^|\\D)${item.ordem}(\\D|$)`).test(c.texto) || itensDaPergunta(etapaLida?.saida ?? '').join() === String(item.ordem)))
        }
        // NA ETAPA 1, SÓ O ITEM CITADO MUDA DE TIPOLOGIA (dono do produto, 17/12/2026, o caso Anderson: na correção "40 em tudo, menos o 5 e o 10", o
        // modelo reescreveu os itens 1 e 2 — janelas com persiana — como janela de correr sem persiana, e o 3 como outra porta): a tipologia que o
        // MODELO propõe para um item que a mensagem não cita sai, e o item fica com a que tinha (a troca de série é do código)
        if ((respondeASerie || corrigeOLevantamentoLido) && !ehFicha) {
            const citado = (o: number) => new RegExp(`(^|\\D)${o}(\\D|$)`).test(c.texto)
            // A COR TAMBÉM (22/12/2026, o caso 07: o "preto" da legenda antiga, no histórico, pintava os 14 itens na resposta à série): a cor que o
            // modelo propõe só entra se a mensagem a diz — alguma palavra dela, de quatro letras ou mais, está no texto
            const palavrasDaMensagem = new Set(normalizarExpressao(c.texto).split(/[^a-z0-9]+/))
            const corDita = (cor: string) => normalizarExpressao(cor).split(/[^a-z0-9]+/).some((w) => w.length >= 4 && w !== 'pintura' && palavrasDaMensagem.has(w))
            itensDaProposta = itensDaProposta.map((raw) => {
                if (typeof raw !== 'object' || raw === null) return raw
                if (typeof (raw as Record<string, unknown>).cor_perfil === 'string' && !corDita((raw as Record<string, unknown>).cor_perfil as string)) {
                    const semCor = { ...(raw as Record<string, unknown>) }
                    delete semCor.cor_perfil
                    raw = semCor
                }
                const r = raw as Record<string, unknown>
                if (typeof r.tipologia !== 'string' || typeof r.ordem !== 'number' || citado(r.ordem) || origemDaTipologiaProposta(r.tipologia, textoDosCodigos) === 'dito') return raw
                rastro.tipologiasDoModeloRecusadas += 1
                const semTipologia = { ...r }
                delete semTipologia.tipologia
                return semTipologia
            })
        }
        const proposta_ = aplicarProposta(atuais, { ...efetiva, itens: itensDaProposta }, {
            candidatos: tabela.candidatos, aberturaDaMensagem, aberturasDitas: palavrasDeAbertura(c.texto), cores, mensagem: c.texto, ordemPadrao, definicao, familiasDoCodigo: doCodigo, acrescentar,
            limiteAutorizado: (i) => autorizacaoVale(limiteDe(i.ordem), i), semLimites: etapaUm,
        })
        // A TROCA DE SÉRIE É DO CÓDIGO (16/12/2026, o caso Anderson): "série 40" no levantamento que já existe troca cada item pela irmã da série dita,
        // por cima do que o modelo propôs (que trocou só as portas). O que não tem irmã fica, e a resposta diz
        // NA FICHA, QUEM DECIDE A TIPOLOGIA É O CÓDIGO (dono do produto, 17/12/2026, o caso Anderson: "os 3 primeiros [...] eram persiana. O agente fez
        // o levantamento com uma de correr"): a tipologia que o MODELO propôs, ou que ficou de uma leitura anterior, sai — a linha da ficha é lida
        // pelo decisor (persiana, medida, série). Só fica o código que o vendedor escreveu
        if (ehFicha) {
            for (const it of proposta_.itens) {
                if (it.tipologia === null || origemDaTipologiaProposta(it.tipologia, textoDosCodigos) === 'dito') continue
                it.tipologia = null
                rastro.tipologiasDoModeloRecusadas += 1
            }
        }
        // a resposta à pergunta da série vale para TODOS os itens com série, também os que já têm tipologia (17/12/2026); fora dela, "série 40" dito
        // o item cuja tipologia mudou NESTE turno (o vendedor disse o que ele é: "o 11 é porta pivotante") não é levado pela série geral — só pela dele
        const mudadosNoTurno = new Set(proposta_.itens.filter((i) => i.tipologia !== null && i.tipologia !== atuais.find((a) => a.ordem === i.ordem)?.tipologia).map((i) => i.ordem))
        // com a correção em campos, a troca é do aplicador (abaixo): a "mais parecida" por expressão regular não roda — ela trocava o fixo por janela
        const trocaDeSerie = alvo && !pedidosDoAplicador.size ? (daResposta ? trocarParaSeries(proposta_.itens, tabela.candidatos, daResposta, mudadosNoTurno)
            : corrigeOLevantamentoLido ? null : trocarSerie(proposta_.itens, tabela.candidatos, c.texto)) : null
        for (const t of [...(trocaDeSerie?.trocados ?? []), ...(trocaDeSerie?.aproximados ?? [])]) {
            const it = proposta_.itens.find((i) => i.ordem === t.ordem)
            if (it) it.tipologia = t.para
            for (let k = proposta_.recusas.length - 1; k >= 0; k--) if (proposta_.recusas[k].ordem === t.ordem) proposta_.recusas.splice(k, 1)
        }
        if (trocaDeSerie?.trocados.length || trocaDeSerie?.aproximados.length) proposta_.semEsquadria = false
        // a correção em campos, item por item: a irmã pedida no motor; sem irmã, o item fica como estava e o log diz
        if (pedidosDoAplicador.size) {
            let aplicados = 0
            const semIrma: number[] = []
            for (const it of proposta_.itens) {
                const pedido = pedidosDoAplicador.get(it.ordem)
                if (!pedido || it.tipologia === null) continue
                const r = irmaPedida(it.tipologia, tabela.candidatos, pedido, it)
                if ('para' in r) {
                    if (r.para !== it.tipologia) { it.tipologia = r.para; aplicados += 1 }
                    for (let k = proposta_.recusas.length - 1; k >= 0; k--) if (proposta_.recusas[k].ordem === it.ordem) proposta_.recusas.splice(k, 1)
                } else semIrma.push(it.ordem)
            }
            rastro.aplicador = `${pedidosDoAplicador.size}/${aplicados}${semIrma.length ? ` sem_irma=${semIrma.join(',')}` : ''}`
            if (aplicados) proposta_.semEsquadria = false
        }
        // DEPOIS DO "SIM" AO LEVANTAMENTO DA FICHA, OS LIMITES NÃO SE CONFEREM MAIS (dono do produto, 22/12/2026: "Quero remover as limitações de máximo
        // e mínimo do agente [...] Após a confirmação do levantamento, não será mais aplicado o filtro e parâmetros, evoluindo direto à precificação").
        // Até 22/12/2026, aqui o item que não cabia perdia a tipologia e virava "Posso manter assim e precificar?" (16/12/2026). O aviso LIMITE do cálculo
        // continua, porque é aviso e não trava
        // o vidro dito que não resolveu no catálogo (pedido 0056): o item fica SEM vidro — nem o texto livre, nem o antigo — e a conversa pergunta
        for (const ordem of ordensComVidroNaoResolvido) { const it = proposta_.itens.find((i) => i.ordem === ordem); if (it) it.vidro = null }
        // AS INSTRUÇÕES DA MENSAGEM, CADA UMA POR CONTA PRÓPRIA (dono do produto, 28/11/2026, pedido 0059): "todos incolor 6 mm / excluir item 5" — a exclusão
        // vale mesmo se o vidro falhar, e a resposta diz o que foi feito e o que não foi, por item. 1º a exclusão, depois o vidro DE TODOS nos que ficaram sem vidro
        const feitos: string[] = []
        const naoFeitos: string[] = []
        const paraRemover = [...new Set((Array.isArray((dadosDaMensagem.proposta as { remover?: unknown }).remover) ? (dadosDaMensagem.proposta as { remover: unknown[] }).remover : []).filter((n): n is number => Number.isInteger(n)))]
        const removidos: number[] = []
        for (const ordem of paraRemover) {
            const i = proposta_.itens.findIndex((x) => x.ordem === ordem)
            if (i < 0) { naoFeitos.push(`o item ${ordem} não existe`); continue }
            proposta_.itens.splice(i, 1); removidos.push(ordem)
        }
        if (removidos.length) { feitos.push(`${removidos.length === 1 ? `o item ${removidos[0]} foi excluído` : `os itens ${removidos.join(', ')} foram excluídos`}`); rastro.itensRemovidos = removidos.length }
        if (vidroDeTodosDito) {
            const bruto = String((dadosDaMensagem.proposta as { vidro_de_todos: string }).vidro_de_todos).trim()
            // o vidro de todos lido da FOTO é do vendedor como o do item (25/11/2026; 16/12/2026, o caso Anderson: "6T" no rodapé da ficha caía na poda
            // contra a legenda e nenhum item ficava com vidro): a poda é contra a legenda mais o texto da foto, com a mesma exceção do nome só da foto
            const podado = vidroPodado(bruto, textoDoVidro)
            const faltam = proposta_.itens.filter((i) => (i.vidro === null || i.vidro === undefined) && !ordensComVidroNaoResolvido.has(i.ordem))
            if (podado === null) naoFeitos.push(`o vidro “${bruto}” não está na sua mensagem`)
            else if (faltam.length === 0) naoFeitos.push('nenhum item está sem vidro')
            else {
                const antes = motivosDoVidroNaoResolvido.length
                const descricao = vidroDoCatalogo(podado, undefined)
                if (descricao === undefined) naoFeitos.push(`o vidro dos itens ${faltam.map((i) => i.ordem).join(', ')} não foi alterado: ${motivosDoVidroNaoResolvido.slice(antes).join('; ') || 'não achei esse vidro'}`)
                else {
                    for (const i of faltam) i.vidro = descricao
                    feitos.push(`${faltam.length === 1 ? 'o item' : 'os itens'} ${faltam.map((i) => i.ordem).join(', ')} ${faltam.length === 1 ? 'ficou' : 'ficaram'} com o vidro ${descricao}`)
                    rastro.vidrosDeTodos = faltam.length
                }
            }
        }
        for (const [ordem, motivo] of relatoDoVidroDoItem) {
            if (removidos.includes(ordem)) continue
            naoFeitos.push(`o vidro do item ${ordem} não foi alterado: ${motivo}`)
        }
        for (const deObra of duplosSemComposicao) naoFeitos.push(`o vidro ficou em aberto: ${deObra}`)
        for (const v of corAprendida.values()) { const [expressao, referencia] = v.split('\u0000'); await aprenderNoDicionario(c.tenantId, 'COR', expressao, referencia) }
        // 0085: palheta de PVC pedida em esquadria que não é branca: não se grava calada
        for (const o of proposta_.palhetasPvcRecusadas ?? []) naoFeitos.push(`${proposta_.itens.length > 1 ? `item ${o}: ` : ''}${FRASE_DA_PALHETA_DE_PVC_SO_EM_BRANCO}`)
        // 0073: o que o agente aprendeu neste turno vira linha NOVA no dicionário da empresa ("aprendida"); falha nunca derruba a conversa
        for (const v of aprendidos.values()) { const [expressao, referencia] = v.split('\u0000'); await aprenderNoDicionario(c.tenantId, 'VIDRO', expressao, referencia) }
        if (trocaDeSerie) {
            const porSerie = new Map<string, number[]>()
            for (const t of trocaDeSerie.trocados) porSerie.set(t.serie, [...(porSerie.get(t.serie) ?? []), t.ordem])
            for (const [serie, ordens] of porSerie) feitos.push(`${ordens.length === 1 ? 'o item' : 'os itens'} ${ordens.join(', ')} ${ordens.length === 1 ? 'passou' : 'passaram'} para a série ${serie}`)
            for (const x of trocaDeSerie.aproximados) feitos.push(`o item ${x.ordem} não existe igual na série ${x.serie}: usei a mais parecida, “${x.descricao}”`)
            // o item que não tem a série dita fica como estava, e a resposta diz qual (dono do produto, 17/12/2026: "Tal item não foi porque não tinha")
            for (const x of trocaDeSerie.semIrma) feitos.push(`o item ${x.ordem} não tem na série ${x.serie} e continua como estava`)
        }
        // o "entendi X é Y" saiu de TODA resposta (dono do produto, 17/12/2026: "Remover da resposta do agente" e "Tirar de tudo"; substitui a parte
        // do pedido 0073 em que o agente dizia o que entendeu). O que ele aprendeu continua indo ao dicionário, e o log diz quantas leituras foram
        if (entendidos.length) rastro.entendidos = [...new Set(entendidos)].length
        if (feitos.length || naoFeitos.length) relatoDoTurno = `${feitos.length ? `Feito: ${feitos.join('; ')}.` : ''}${feitos.length && naoFeitos.length ? ' ' : ''}${naoFeitos.length ? `Não consegui: ${naoFeitos.join('; ')}.` : ''}`
        // OS PADRÕES DO CÓDIGO (dono do produto, 05/11/2026), na esquadria que diz alguma coisa: a TIPOLOGIA padrão — de correr, 2 folhas, lisa —
        // quando o acumulado não indica nada fora do padrão (`tipologia-padrao.ts`); e a COR não dita = a predominante da base
        const dizAlgo = (i: ItemDoLevantamento) => (['tipologia', 'largura_mm', 'altura_mm', 'vidro'] as const).some((k) => i[k] !== null && i[k] !== undefined)
        const tipologiasDoPadrao: string[] = []
        // O RASTRO DOS ATRIBUTOS (dono do produto, 12/11/2026): cada atributo que entrou por padrão, com o valor e a origem — nunca deduzido depois
        const assumidos = new Map<number, AtributoAssumido[]>()
        const assumir = (ordem: number, xs: readonly AtributoAssumido[]) => { if (xs.length > 0) assumidos.set(ordem, [...(assumidos.get(ordem) ?? []), ...xs]) }
        // a tipologia que o MODELO pôs nesta mensagem (nova, ou trocada): dita só se o código está na mensagem; senão, escolha do modelo — a
        // origem sem regra por trás, e por isso nomeada (dono do produto, 12/11/2026)
        const tipologiaAntes = new Map(atuais.map((i) => [i.ordem, i.tipologia]))
        // A PERSIANA DA LINHA (dono do produto, 16/12/2026, o caso Anderson): a tipologia que o MODELO escolheu agora, sem o código dito, e que
        // contradiz a persiana da linha da esquadria ("Persiana + vidros de correr" → a porta de correr SEM persiana) sai: o padrão do código decide,
        // com a persiana e a medida (a janela ou a porta integrada)
        for (const item of proposta_.itens) {
            if (item.tipologia === null || item.tipologia === tipologiaAntes.get(item.ordem) || origemDaTipologiaProposta(item.tipologia, textoDosCodigos) === 'dito') continue
            const escolhida = tabela.candidatos.find((x) => x.tipologia === item.tipologia)
            if (escolhida && persianaContrariada(escolhida, filtro.lidos.filter((t) => linhaDaEsquadria(t, item)).map((t) => t.texto))) {
                item.tipologia = null; rastro.persianaContrariada += 1
            }
        }
        // A CORREÇÃO QUE REDIZ O TIPO DO ITEM GRAVADO (dono do produto, 21/12/2026, o levantamento 43: "item 11 é porta de giro sem travessa",
        // respondido ao arquivo, voltava "Não consegui aplicar" duas vezes — a portinhola gravada ficava, porque o decisor só decide o item SEM
        // tipologia, e o modelo só repetia o código que tinha). O item citado pelo número, com um tipo ou a abertura na linha, perde a tipologia
        // gravada e o código decide de novo pelo que foi dito. A tipologia NOVA que o modelo propôs, ou o código escrito, ficam
        const reditos = corrigeOLevantamentoLido && !ehFicha ? itensComTipoDito(c.texto, tiposDoMotor) : new Set<number>()
        for (const item of proposta_.itens) {
            if (!reditos.has(item.ordem) || item.tipologia === null || item.tipologia !== tipologiaAntes.get(item.ordem)) continue
            if (origemDaTipologiaProposta(item.tipologia, textoDosCodigos) === 'dito') continue
            item.tipologia = null
            item.escolhas = null
        }
        // a linha da ficha do item redito, com a medida e a correção (21/12/2026: com a montagem expirada, o pedido guardado não era lido, e o "6T" da
        // ficha não chegava ao decisor — a porta de giro voltava entre a de vidro, a com travessa e a de ripado)
        const levantamentoDaCorrecao = alvo?.id ?? emMontagem?.id ?? null
        const pedidosDaCorrecao = reditos.size === 0 || levantamentoDaCorrecao === null ? new Map<number, string>()
            : pedidosGuardados.size > 0 ? pedidosGuardados : await lerPedidos(c.tenantId, levantamentoDaCorrecao)
        const linhaDaCorrecao = (item: ItemDoLevantamento): string[] => {
            const pedido = reditos.has(item.ordem) ? pedidosDaCorrecao.get(item.ordem) : undefined
            if (!pedido) return []
            const ditas = linhasDoItem(c.texto, item.ordem).join(' ')
            if (ditas.trim()) respostasDoItem.set(item.ordem, { pedido, frase: ditas })
            // o tipo dito agora prevalece sobre a coluna da ficha ("Item 11 é pivotante" na linha da coluna "Porta externa giro")
            return [linhaComOEscritoPrevalecendo(linhaDoPedido(item, `${pedido} | ${ditas}`))]
        }
        for (const item of proposta_.itens) {
            if (item.tipologia !== null && item.tipologia !== tipologiaAntes.get(item.ordem)) {
                assumir(item.ordem, [{ atributo: 'tipologia', valor: item.tipologia, origem: origemDaTipologiaProposta(item.tipologia, textoDosCodigos) }])
            }
        }
        // O "SIM" AO PEDIDO DE AUTORIZAÇÃO (18/11/2026): o item cujo pedido está em aberto, com a mesma medida, recebe a tipologia pedida e a
        // liberação é gravada depois do levantamento, com quem e quando; o "não" pede a medida certa. Sem resposta, o item fica sem tipologia — não calcula
        const autorizados: number[] = []
        const negados: number[] = []
        // a correção feita na pergunta dos limites não é o sim nem o não a ela (17/12/2026): o item que esperava a autorização volta à etapa 1 com
        // a tipologia entendida (a do pedido), e assim nem o sim nem o não abaixo o alcançam — o limite se pergunta de novo depois do sim ao arquivo novo
        if (corrigeOLevantamentoLido) {
            for (const item of proposta_.itens) {
                const l = limiteDe(item.ordem)
                if (item.tipologia === null && l && pedidoEmAberto(l, item)) item.tipologia = l.tipologia
            }
        }
        if (confirma !== null) {
            for (const item of proposta_.itens) {
                const l = limiteDe(item.ordem)
                if (!l || !pedidoEmAberto(l, item)) continue
                if (confirma) { item.tipologia = l.tipologia; autorizados.push(item.ordem); assumir(item.ordem, [{ atributo: 'tipologia', valor: l.tipologia, origem: 'autorizado_fora_do_limite' }]) }
                else negados.push(item.ordem)
            }
        }
        // o que o padrão NÃO resolve e se diz (11/11/2026): a linha sem padrão, as descrições que nada separa, a modulação da bandeira, a lacuna
        // do motor — por esquadria, nunca "sem padrão" mudo
        const faltasDoPadrao: Array<{ ordem: number; frase: string; motivo: string }> = []
        // A DÚVIDA QUE SOBRA NÃO TRAVA (dono do produto, 30/12/2026: "Remova o bloqueio, mantenha o que já deu certo"): o item cujas candidatas nada
        // separa recebe a principal (`tipologiaAssumida`), e a resposta diz qual foi, pelo código da ficha — nunca a lista do catálogo
        const assumidas: string[] = []
        // a RESPOSTA CURTA do vendedor (0100, 02/12/2026): o texto do turno sem nenhuma medida — "linha 30" à pergunta da linha. A lista com medidas fala de outros itens
        const respostaCurta = c.texto.split('\n').some((l) => medidasDaLinha(l).length > 0) ? '' : c.texto
        // os pedidos de autorização desta mensagem: ordem -> a tipologia pedida (gravados depois do levantamento)
        const pedir = new Map<number, string>()
        // as variáveis da candidata (a aba Variáveis do motor da família dela): é por elas que o dito que confere com a tipologia se absorve (13/11/2026)
        const variaveisDaCandidata = (c: { tipologia: string; familia: string }) => definicao({ tipologia: c.tipologia, familia: c.familia })?.variaveis.map((v) => v.variavel) ?? null
        let vidrosDaConta: VidrosPadraoDaConta | null = null
        for (const item of proposta_.itens) {
            if (!dizAlgo(item)) continue
            // o item com PEDIDO EM ABERTO e sem resposta (25/11/2026): nem o padrão do código põe outra tipologia nele — o pedido se repete, para a
            // MESMA tipologia, e o item continua sem ela (a dúvida aberta bloqueia a entrega)
            const pedidoDoItem = pedidosAbertos.get(item.ordem)
            // o pedido em aberto cuja tipologia contradiz a persiana da linha (16/12/2026, o caso Anderson: a ficha refeita diz "Persiana + vidros de
            // correr", e o pedido antigo era da porta sem persiana) não se repete: o padrão decide de novo, com a persiana e a medida
            const pedidoContrariado = pedidoDoItem !== undefined && persianaContrariada(
                tabela.candidatos.find((x) => x.tipologia === pedidoDoItem.tipologia) ?? { descricao: null, tipo: null, linha: null },
                filtro.lidos.filter((t) => linhaDaEsquadria(t, item)).map((t) => t.texto))
            if (item.tipologia === null && pedidoDoItem && !pedidoContrariado && pedidoEmAberto(pedidoDoItem, item) && !negados.includes(item.ordem)) {
                const doPedido = tabela.candidatos.filter((x) => x.tipologia === pedidoDoItem.tipologia).slice(0, 1)
                if (doPedido.length) faltasDoPadrao.push({ ordem: item.ordem, frase: fraseDoPedidoDeAutorizacao(item, doPedido, doPedido[0]), motivo: 'LIMITES' })
                pedir.set(item.ordem, pedidoDoItem.tipologia)
            } else if (item.tipologia === null && limites !== 'sem_migracao' && proposta_.recusas.some((r) => r.ordem === item.ordem && r.motivo === 'LIMITES' && origemDaTipologiaProposta(r.tipologia, textoDosCodigos) === 'dito')) {
                // A TIPOLOGIA QUE O VENDEDOR ESCREVEU E NÃO COUBE (25/11/2026, pedido 0026: "Se a tipologia dita não couber, pergunta-se; não se escolhe
                // outra"): o padrão do código não põe outra no lugar — o pedido de autorização para ELA sai adiante (`pedir`, pelas recusas)
            } else if (item.tipologia === null && etapaUm && linhaSemTipo(item)) {
                // A LINHA DA FICHA NÃO DIZ O TIPO (16/12/2026): nada se presume — o item é perguntado antes do arquivo, curto, pelo número e pela medida
                // dois funcionamentos na linha (a marca entre duas colunas) nomeiam a dúvida também aqui: "é de giro ou pivotante?"
                semTipoNaEtapaUm.set(item.ordem, { motivo: 'LINHA_SEM_TIPO', opcoes: funcionamentosDitos(item) })
            } else if (item.tipologia === null) {
                // a série dada na resposta à pergunta da série: a do item pelo número, e a de todos
                // e a série pedida em campos (o aplicador): a do item, que já leva a de todos
                const serieDoAplicador = pedidosDoAplicador.get(item.ordem)?.serie
                const seriesDoItem = daResposta ? { doItem: daResposta.porItem.get(item.ordem) ?? null, geral: daResposta.geral }
                    : serieDoAplicador ? { doItem: serieDoAplicador, geral: null } : undefined
                const corrigida = linhaDaCorrecao(item)
                const lidosDoItem = corrigida.length ? filtrarPeloAcumulado(tabela.candidatos, [...acumulado, ...textosDaFoto, ...corrigida]).lidos : filtro.lidos
                let decidido = padraoDaEsquadria(item, proposta_.aberturas[item.ordem] ?? null, lidosDoItem, tabela.candidatos, variaveisDaCandidata, respostaCurta,
                    // o pedido inteiro (15/12/2026): "em alumínio Belíssima 65" vale para os itens que não dizem outra linha — a foto também é o vendedor escrevendo
                    [...acumulado, ...textosDaFoto, ...corrigida], seriesDoItem)
                // A LINHA DO PRÓPRIO ITEM, QUANDO O CONTEXTO INTEIRO NÃO FECHA (dono do produto, 16/12/2026, o caso Anderson: os fixos 12 e 14, iguais ao 13,
                // e o maxim-ar do 4 saíram sem tipologia — o histórico da conversa, com áudios e mensagens de outras fichas, atrapalhou a leitura do item):
                // na etapa 1, o item que não fechou é decidido de novo só pelo que a ficha diz DELE (a linha dele) e pelas linhas gerais da ficha
                const fechou = (d: typeof decidido) => 'tipologia' in d.decisao || d.decisao.motivo === 'SERIE' || (d.decisao.motivo === 'LIMITES' && d.paraAutorizar !== null)
                if (etapaUm && !fechou(decidido)) {
                    const pedidoProprio = textoDaFicha !== null ? pedidoDaLinha(textoDaFicha, item) : pedidosGuardados.get(item.ordem) ?? null
                    if (pedidoProprio) {
                        // A RESPOSTA É DO ITEM PERGUNTADO (dono do produto, 18/12/2026, o item 11 do caso Anderson: "O item 11 (1.000 x 2.300): como ele é na
                        // obra?" — "Giro"): com um item só na pergunta, ou citado pelo número na resposta, a resposta entra na linha DELE
                        const doItem = respondeASerie && (itensDaPergunta(etapaLida!.saida).join() === String(item.ordem) || new RegExp(`(^|\\D)${item.ordem}(\\D|$)`).test(c.texto))
                        // só as frases da resposta que citam o item (21/12/2026): a maxim-ar do item 4 não entra na linha do 11; e o funcionamento dito por
                        // último na linha (a resposta, depois o escrito à mão) prevalece sobre a coluna
                        const daResposta_ = doItem ? frasesDoItem(c.texto, item.ordem) : ''
                        if (daResposta_.trim()) respostasDoItem.set(item.ordem, { pedido: pedidoProprio, frase: daResposta_ })
                        const propria = linhaComOEscritoPrevalecendo(linhaDoPedido(item, daResposta_ ? `${pedidoProprio} | ${daResposta_}` : pedidoProprio))
                        const daFicha = [propria, ...(respondeASerie ? [c.texto] : [])]
                        const deNovo = padraoDaEsquadria(item, null, filtrarPeloAcumulado(tabela.candidatos, daFicha).lidos, tabela.candidatos, variaveisDaCandidata, respostaCurta,
                            [...daFicha, ...(textoDaFicha !== null ? [textoDaFicha] : textosDaFoto)], seriesDoItem)
                        if (fechou(deNovo)) { decidido = deNovo; rastro.pelaLinhaDoItem = `${rastro.pelaLinhaDoItem}${rastro.pelaLinhaDoItem ? ',' : ''}e${item.ordem}` }
                    }
                }
                if (etapaUm && !fechou(decidido)) {
                    // sem candidatas a oferecer, a pergunta nomeia os funcionamentos que a linha do item diz, quando são dois ou mais (22/12/2026, o item 11:
                    // "é de giro ou pivotante?", não "como ele é na obra?" — a dúvida é a da linha, e o vendedor responde com uma palavra)
                    const doMotor = opcoesDoItem(decidido.decisao, tabela.candidatos)
                    semTipoNaEtapaUm.set(item.ordem, { motivo: 'motivo' in decidido.decisao ? decidido.decisao.motivo : '-', opcoes: doMotor.length ? doMotor : funcionamentosDitos(item) })
                }
                const { decisao: padrao, atributos, impedimento, avisoTecnico, paraAutorizar } = decidido
                // A ETAPA 1 USA A MEDIDA PARA ENTENDER, NÃO PARA BARRAR (dono do produto, 16/12/2026: "a altura ultrapassa o padrão? Então ela se torna uma
                // porta-janela [...] Esse critério tem que ser utilizado para definir a tipologia"): a medida escolhe a tipologia; a que ainda não cabe fica
                // como a entendida, e o limite se pergunta depois do "sim" (a etapa 2)
                if (avisoTecnico !== null) rastro.semModelo = `${rastro.semModelo}${rastro.semModelo ? ' | ' : ''}e${item.ordem}:${avisoTecnico}`
                const entendida = etapaUm && 'motivo' in padrao && padrao.motivo === 'LIMITES' ? (paraAutorizar as { tipologia: string } | null)?.tipologia ?? null : null
                // A DÚVIDA DE "LINHA" QUE É SÓ DE SÉRIE (dono do produto, 20/12/2026, o item 3 do levantamento 43: "Falta de configuração — a linha de
                // produto padrão [...] VEZA | BELÍSSIMA 40 e VEZA | BELÍSSIMA 65"): as candidatas estão na mesma linha do organograma e só a série as
                // separa — entra na pergunta única da série, nunca como falta de configuração
                const serieDaLinha = etapaUm && 'motivo' in padrao && padrao.motivo === 'LINHA' ? seriesDasCandidatas(padrao.candidatas, tabela.candidatos) : null
                if (serieDaLinha !== null) duvidasDaSerie.push({ ordem: item.ordem, ...serieDaLinha })
                else if (etapaUm && 'motivo' in padrao && padrao.motivo === 'SERIE') duvidasDaSerie.push({ ordem: item.ordem, linha: padrao.linha, series: padrao.series })
                else if (entendida !== null) { item.tipologia = entendida; rastro.tipologiasPadrao += 1; tipologiasDoPadrao.push(`e${item.ordem}:${entendida}`) }
                else if ('tipologia' in padrao) {
                    item.tipologia = padrao.tipologia; rastro.tipologiasPadrao += 1; tipologiasDoPadrao.push(`e${item.ordem}:${padrao.tipologia}`)
                    assumir(item.ordem, atributos)
                }
                // na etapa 1, a dúvida que a pergunta NOMEIA (até quatro opções em palavras de obra: o tamanho do lambri, simples ou dupla — 18/12/2026,
                // 22/12/2026) continua sendo a pergunta de um item por vez: é o que já deu certo. Assume-se a que viraria a lista do catálogo
                // a LINHA que nada separa (30/12/2026: "o agente começa sempre da linha MENOR para a MAIOR") é assumida também na etapa 1: a linha não se
                // pergunta nem é falta de configuração — a menor do organograma, dita na resposta
                else if ((('motivo' in padrao && padrao.motivo === 'LINHA') || !(etapaUm && opcoesDoItem(padrao, tabela.candidatos).length > 0))
                    && tipologiaAssumida(padrao, tabela.candidatos, item) !== null) {
                    const assumida = tipologiaAssumida(padrao, tabela.candidatos, item) as { tipologia: string; nome: string }
                    item.tipologia = assumida.tipologia; rastro.tipologiasPadrao += 1; tipologiasDoPadrao.push(`e${item.ordem}:${assumida.tipologia}:assumida`)
                    assumir(item.ordem, [{ atributo: 'tipologia', valor: assumida.tipologia, origem: 'padrao_da_tipologia' }])
                    // o código da ficha: o começo da linha da mensagem (ou da ficha lida) cuja medida é a do item
                    const codigo = [c.texto, textoDaFicha ?? '', ...textosDaFoto].flatMap((t) => t.split('\n'))
                        .filter((l) => medidasDaLinha(l).some((m) => m.largura_mm === item.largura_mm && m.altura_mm === item.altura_mm))
                        .map(codigoDaFicha).find((x): x is string => x !== null)
                    assumidas.push(fraseDaTipologiaAssumida(codigo ?? `Item ${item.ordem}`, assumida.nome))
                }
                else {
                    // O QUE IMPEDE O ITEM, DITO (18/11/2026): o motivo que o CÓDIGO conhece melhor que o modelo (dois tipos ditos, os módulos, a falta
                    // no motor, o limite, a linha, a modulação) vai com a frase dele, item por item — nunca a pergunta genérica no lugar dela. O que é só
                    // FALTA DE INFORMAÇÃO (a abertura, o tipo, a descrição do item) segue para a pergunta da tipologia, que pergunta isso mesmo, e a
                    // reformulação do modelo continua valendo nela (03/11/2026)
                    // a medida fora do limite (18/11/2026): com a migração, vira PEDIDO DE AUTORIZAÇÃO, gravado no item — menos quando o vendedor
                    // acabou de dizer "não" a ele, e aí a frase pede a medida certa
                    // o pedido ANTERIOR lembra a tipologia (a que o modelo propôs não volta pelo padrão): a medida nova que ainda não cabe nela é
                    // um pedido novo para ela, com a medida nova — nunca a pergunta genérica da tipologia
                    const anterior = limiteDe(item.ordem)
                    const doAnterior = anterior && !paraAutorizar && !negados.includes(item.ordem)
                        ? tabela.candidatos.filter((x) => x.tipologia === anterior.tipologia).slice(0, 1) : []
                    if (paraAutorizar && limites !== 'sem_migracao' && !negados.includes(item.ordem)) {
                        faltasDoPadrao.push({ ordem: item.ordem, frase: paraAutorizar.frase, motivo: padrao.motivo })
                        pedir.set(item.ordem, paraAutorizar.tipologia)
                    } else if (anterior && doAnterior.length && !doAnterior.some((x) => cabeNosLimites(x, item))) {
                        faltasDoPadrao.push({ ordem: item.ordem, frase: fraseDoPedidoDeAutorizacao(item, doAnterior, doAnterior[0]), motivo: 'LIMITES' })
                        pedir.set(item.ordem, anterior.tipologia)
                    } else if (impedimento !== null && !SO_FALTA_INFORMACAO.has(padrao.motivo)) faltasDoPadrao.push({ ordem: item.ordem, frase: impedimento, motivo: padrao.motivo })
                }
            }
            // a predominante é da cor NÃO DITA (08/11/2026): a cor dita que a empresa não tem fica vazia, e a conversa pergunta nomeando-a
            const ditaForaDaLista = proposta_.coresForaDaLista.some((x) => x.ordem === item.ordem)
            if (item.cor_perfil === null && corPredominante !== null && !ditaForaDaLista) {
                item.cor_perfil = corPredominante; rastro.coresPadrao += 1
                assumir(item.ordem, [{ atributo: 'cor', valor: corPredominante, origem: 'base_de_conhecimento' }])
            }
        }
        // o que foi assumido vai na frente da resposta do turno, como o relato do que foi feito
        if (assumidas.length) relatoDoTurno = [relatoDoTurno, ...assumidas].filter((x): x is string => typeof x === 'string' && x !== '').join('\n')
        // PORTA INTERNA TEM MEDIDA PADRÃO (REGRA INVIOLÁVEL, dono do produto, 04/12/2026, reafirmada em 05/12/2026): 800 x 2100, marco padrão, sem adicional, gravada com a
        // obs "medida padrão (confirmar na medição)". NUNCA se pergunta a medida da porta interna; o que o vendedor disse vale, e só o lado que falta recebe o padrão
        for (const item of proposta_.itens) {
            if (item.tipologia === null || !item.tipologia.startsWith('PI-') || (item.largura_mm !== null && item.altura_mm !== null)) continue
            const donas = doCodigo(item.tipologia)
            const dona = typeof item.familia === 'string' ? donas.filter((o) => o.familia === item.familia) : donas
            if (dona.length === 0 || !dona.every((o) => o.formato === 'REVENDA')) continue
            if (item.largura_mm === null) { item.largura_mm = MEDIDA_PADRAO_DA_PORTA_INTERNA.largura_mm; assumir(item.ordem, [{ atributo: 'largura_mm', valor: String(item.largura_mm), origem: 'padrao_da_tipologia' }]) }
            if (item.altura_mm === null) { item.altura_mm = MEDIDA_PADRAO_DA_PORTA_INTERNA.altura_mm; assumir(item.ordem, [{ atributo: 'altura_mm', valor: String(item.altura_mm), origem: 'padrao_da_tipologia' }]) }
            item.obs = [item.obs, MEDIDA_PADRAO_DA_PORTA_INTERNA.obs].filter((x): x is string => typeof x === 'string' && x.trim() !== '' && !x.includes(MEDIDA_PADRAO_DA_PORTA_INTERNA.obs)).concat(MEDIDA_PADRAO_DA_PORTA_INTERNA.obs).join(' · ')
        }
        // O VIDRO PADRÃO POR GRUPO DE TIPOLOGIA (dono do produto, 13/11/2026; `vidro-padrao.ts`): a esquadria COM tipologia e SEM vidro dito recebe o
        // CÓDIGO da base de conhecimento (a exceção da tipologia, senão o grupo — o par exato); sem padrão, fica sem vidro, e a conversa pergunta.
        // A leitura é pelo service_role, uma vez por turno, só quando há esquadria com tipologia
        if (proposta_.itens.some((i) => i.tipologia !== null)) vidrosDaConta = await lerVidrosPadraoDaConta(c.tenantId)
        if (vidrosDaConta && 'motivo' in vidrosDaConta) rastro.vidroPadraoLeitura = vidrosDaConta.motivo
        // 0074: a tipologia SEM vidro no motor (n_vidros = 0) não tem vidro — nem o do padrão, nem o que o modelo ou o vendedor disseram: vidro e vidro_codigo
        // nulos (ausente, nunca default); o "não vai vidro, é lambri" é só o motivo, e a conversa não o pergunta
        for (const item of proposta_.itens) {
            if (tipologiaSemVidro(item, tabela.candidatos)) item.vidro = null
        }
        for (const item of proposta_.itens) {
            if (item.tipologia === null || item.vidro !== null || !vidrosDaConta) continue
            // O PADRÃO NUNCA SUBSTITUI O VIDRO DITO (dono do produto, 08/12/2026): o item cujo vidro dito DIZ algo e não resolveu fica sem vidro, e a conversa
            // pergunta; o texto que não diz vidro nenhum ("Não especificado") é ausente, e o padrão entra
            if (relatoDoVidroDoItem.has(item.ordem)) continue
            if (vidroDitoNaLinhaDaMedida(c.texto, item.largura_mm, item.altura_mm)) { rastro.vidrosPadraoRecusados += 1; continue }
            // nem o vidro do CABEÇALHO do bloco: só o "vidro simples" deixa o padrão entrar, e só o padrão que também é simples (o dito que confere)
            const doBloco = vidroDoBlocoDaMedida(c.texto, item.largura_mm, item.altura_mm)
            if (doBloco !== null && (doBloco === 'AMBIGUO' || doBloco.tipo !== 'SIMPLES')) { rastro.vidrosPadraoRecusados += 1; continue }
            const aplicado = vidroPadraoDaEsquadria(vidrosDaConta, item, tabela.candidatos)
            if (aplicado === null) continue
            if (doBloco !== null && (/\b(DUPLO|INSULADO)\b|\d+\s*\/\s*\d+(?:[.,]\d+)?\s*\/\s*\d+/i.test(aplicado.texto))) { rastro.vidrosPadraoRecusados += 1; continue }
            item.vidro = aplicado.texto; rastro.vidrosPadrao += 1
            if (!aplicado.noPrincipal) rastro.vidrosForaDaTabela += 1
            assumir(item.ordem, [{ atributo: 'vidro', valor: aplicado.codigo, origem: 'base_de_conhecimento' }])
        }
        // a quantidade não dita, que a montagem pôs (12/11/2026: nomeada no rastro, com a origem)
        for (const ordem of proposta_.quantidadesPadrao) assumir(ordem, [{ atributo: 'quantidade', valor: '1', origem: 'padrao_do_apanhado' }])
        // a família e o motor de cada esquadria, como ficam gravados: a resolvida e o motor do cálculo dela HOJE (PR D); e o AGRUPAMENTO
        // (03/11/2026): os itens completos e iguais viram um, com as unidades somadas
        // A QUANTIDADE DITA SUBSTITUI, NUNCA SOMA (06/11/2026): a esquadria da mensagem igual a uma GRAVADA é ela mesma — o agrupamento sabe quais já
        // estavam gravadas e quais levam o 1 do padrão, e diz o caminho de cada uma no log
        // A PEÇA QUE NINGUÉM PEDIU (dono do produto, 19/11/2026): a travessa não entra pelo padrão do motor — a opção que não a acrescenta é
        // gravada nas escolhas do item, e fica no rastro; a tipologia que já diz travessa no nome fica com ela
        const resolvidos = resolverFamilias(proposta_.itens, doCodigo).map((item) => {
            const def = item.tipologia !== null ? definicao(item) : null
            if (!def || item.tipologia === null) return item
            const acrescentadas = semAsPecasNaoPedidas(def, item.escolhas, detalhe(item.tipologia, item.familia ?? null)?.descricao ?? null)
            if (Object.keys(acrescentadas).length > 0) {
                rastro.pecasNaoPedidas += 1
                assumir(item.ordem, Object.entries(acrescentadas).map(([atributo, valor]) => ({ atributo, valor: String(valor), origem: 'padrao_da_tipologia' as const })))
            }
            // A QUANTIDADE DE MÓDULOS QUE NINGUÉM DISSE É UMA, E É GRAVADA (dono do produto, 24/11/2026; pedido 0023): "o agente grava em escolhas
            // todas as variáveis que decidiu, N entre elas, inclusive quando usa o padrão" — a descrição que o vendedor lê sai do que está gravado
            // O NÚMERO ESCRITO NA DESCRIÇÃO VIRA VARIÁVEL GRAVADA (dono do produto, 25/11/2026; pedido 0026): "05 módulos verticais" é V=5, não o
            // padrão. A variável é a do SENTIDO na aba Variáveis desta tipologia; sem ela (o sentido é fixo na descrição), nada é gravado
            const escritos: Record<string, number> = {}
            for (const sentido of ['horizontais', 'verticais'] as const) {
                const quantos = proposta_.modulosDitos[item.ordem]?.[sentido]
                const variavel = quantos !== undefined ? variavelDeModulos(def, sentido) : null
                if (variavel !== null && quantos !== undefined) escritos[variavel] = quantos
            }
            // O PUXADOR ESCRITO (21/12/2026, o item 11 do caso 07): "puxador de 1000 mm" na linha da ficha, na obs ou na frase do item é a TPX
            if (item.escolhas?.TPX === undefined) {
                const pedidoDoItem = textoDaFicha !== null ? pedidoDaLinha(textoDaFicha, item) : pedidosGuardados.get(item.ordem) ?? null
                Object.assign(escritos, puxadorDito([item.obs ?? '', pedidoDoItem ?? '', frasesDoItem(c.texto, item.ordem)].join(' | '), def))
            }
            if (Object.keys(escritos).length > 0) assumir(item.ordem, Object.entries(escritos).map(([atributo, valor]) => ({ atributo, valor: String(valor), origem: 'dito' as const })))
            const modulos = modulosNaoDitos(def, { ...(item.escolhas ?? {}), ...escritos })
            if (Object.keys(modulos).length > 0) assumir(item.ordem, Object.entries(modulos).map(([atributo, valor]) => ({ atributo, valor: String(valor), origem: 'padrao_do_apanhado' as const })))
            if (Object.keys(acrescentadas).length === 0 && Object.keys(modulos).length === 0 && Object.keys(escritos).length === 0) return item
            return { ...item, escolhas: { ...(item.escolhas ?? {}), ...acrescentadas, ...escritos, ...modulos } }
        })
        // 0134: a COR É VALIDADA PELA TABELA DA FAMÍLIA do item resolvido (MJ: BRANCO, PRETO, FREIJÓ; NV: BRANCO, PRETO, AMADEIRADO). A cor que a família
        // não tem não é gravada: o item volta a perguntar a cor, e o log diz qual caiu
        const coresForaDaFamilia: string[] = []
        for (const item of resolvidos) {
            const lista = item.familia !== null ? coresDaPorta.get(item.familia) : undefined
            if (!lista || item.cor_perfil === null || item.cor_perfil === undefined) continue
            if (lista.some((x) => normalizarNome(x) === normalizarNome(String(item.cor_perfil)))) continue
            coresForaDaFamilia.push(`e${item.ordem}:${item.familia}:${item.cor_perfil}`)
            item.cor_perfil = null
        }
        if (coresForaDaFamilia.length > 0) rastro.identificacao = `${rastro.identificacao ?? ''} cor_fora_da_familia=${coresForaDaFamilia.join(',')}`.trim()
        const agrupamento = agruparIguais(resolvidos, {
            gravadas: new Set(alvo ? alvo.itens.map((i) => i.ordem) : []), quantidadePadrao: new Set(proposta_.quantidadesPadrao),
        })
        const aplicada = { ...proposta_, itens: agrupamento.itens }
        rastro.fundidos = agrupamento.fundidos
        rastro.caminhos = agrupamento.caminhos.map((x) => `e${x.ordem}:${x.caminho}`)
        rastro.propostos = aplicada.propostos
        rastro.descartados = aplicada.descartados
        // ETAPA 2 (06/11/2026): o casamento com o catálogo e o motor — a lista enviada, o que valeu, o que o código pôs e o que descartou
        rastro.etapas.casar = `lista=${rastro.lista} trechos=${rastro.trechos} propostos=${aplicada.propostos} descartados=${aplicada.descartados}`
            + ` escolhidas=${listaNoLog(aplicada.itens.filter((i) => i.tipologia !== null).map((i) => `e${i.ordem}:${i.tipologia}`))}`
            + ` padrao=${listaNoLog(tipologiasDoPadrao)} recusadas=${listaNoLog(aplicada.recusas.map((x) => `e${x.ordem}:${x.motivo}:${x.tipologia}`))}`
            + ` sem_tipologia=${aplicada.itens.filter((i) => i.tipologia === null).length}`
            + ` assumidos=${atributosNoLog(assumidos)}`
        if (aplicada.semEsquadria && alvo) return await falar(fraseDeQualEsquadria(nome, alvo.itens.length), 'qual-esquadria')
        // AS COLUNAS DO LEVANTAMENTO que esta mensagem muda (06/11/2026): os dados do cliente e as condições ditas, e o vendedor — o dito (achado
        // no cadastro pelo nome, nunca escolhido entre dois), ou, no levantamento novo, o do remetente. Só entra o que DIFERE do gravado
        rastro.propostos += dadosDaMensagem.propostos
        rastro.descartados += dadosDaMensagem.descartados
        const doLevantamento = alvo ? await lerLevantamentoDoArquivo(c.tenantId, alvo.id) : null
        const colunas: Record<string, unknown> = { ...dadosDaMensagem.cliente, ...dadosDaMensagem.condicoes }
        // OUTRO vendedor: os percentuais vêm do cadastro DELE — os congelados do vendedor de antes saem, menos os ditos nesta mensagem. "Nunca herde
        // os percentuais do remetente para um levantamento lançado para outra pessoa: comissão é do vendedor" (dono do produto, 06/11/2026)
        const trocarVendedor = (id: string | null, nomeDoVendedor: string) => {
            colunas.vendedor_employee_id = id
            colunas.vendedor_nome = nomeDoVendedor
            for (const k of ['comissao_percentual', 'comissao_modo', 'reserva_tecnica_percentual', 'lucro_projetado_percentual'] as const) if (!(k in dadosDaMensagem.condicoes)) colunas[k] = null
        }
        // O VENDEDOR DITO (06/11/2026): só os funcionários ATIVOS da empresa, casados pelas palavras do nome. Um → é ele. Nenhum ativo → a frase do
        // inativo, ou a do não achado. Dois ativos → a conversa PERGUNTA qual é (pelo nome completo e a data do cadastro, nunca pelo cargo), e o
        // levantamento fica em montagem com o nome dito e sem o vínculo; nada os separa → recusa nomeando. Nunca escolhe um. O levantamento já gravado
        // não é tocado: quem ficou inativo depois continua com o nome congelado nele
        let homonimos: Funcionario[] = []
        let nomeDosHomonimos = ''
        if (dadosDaMensagem.vendedor !== null) {
            const { ativos, inativos } = await funcionariosPeloNome(c.tenantId, dadosDaMensagem.vendedor, normalizarNome)
            if (ativos.length === 0) {
                return await falar(inativos.length ? fraseDoVendedorInativo(dadosDaMensagem.vendedor, inativos) : fraseDoVendedorNaoAchado(dadosDaMensagem.vendedor), 'vendedor-nao-achado')
            }
            if (ativos.length > 1 && !homonimosDistinguiveis(ativos, normalizarNome)) return await falar(fraseDosHomonimosIndistinguiveis(dadosDaMensagem.vendedor, ativos.length), 'vendedor-nao-achado')
            const escolhido = ativos.length === 1 ? ativos[0] : opcaoDaLista(proposta.vendedor_opcao, ativos)
            if (escolhido) { if (escolhido.id !== doLevantamento?.vendedor_employee_id) trocarVendedor(escolhido.id, escolhido.nome) }
            // o nome DITO fica guardado até a escolha: é por ele que a pergunta em aberto refaz a mesma lista no turno seguinte
            else { homonimos = ativos; nomeDosHomonimos = dadosDaMensagem.vendedor; trocarVendedor(null, dadosDaMensagem.vendedor) }
        } else if (doLevantamento?.vendedor_nome && !doLevantamento.vendedor_employee_id) {
            // a pergunta dos homônimos em aberto: o nome guardado no levantamento, e a escolha pelo número da lista
            const achados = (await funcionariosPeloNome(c.tenantId, doLevantamento.vendedor_nome, normalizarNome)).ativos
            nomeDosHomonimos = doLevantamento.vendedor_nome
            if (achados.length > 1) {
                const escolhido = opcaoDaLista(proposta.vendedor_opcao, achados)
                if (escolhido) trocarVendedor(escolhido.id, escolhido.nome)
                else homonimos = achados
            }
        }
        const vendedorPendente = homonimos.length > 1
        // o vendedor PADRÃO (quem fez): o funcionário do remetente que é dono do levantamento, quando ainda não há nenhum
        if (!('vendedor_nome' in colunas) && !doLevantamento?.vendedor_nome) {
            const doDono = await lerVendedorDoRemetente(c.tenantId, alvo ? alvo.donoId : c.remetenteId)
            if (doDono.nome !== null) { colunas.vendedor_nome = doDono.nome; colunas.vendedor_employee_id = doDono.employeeId }
        }
        const colunasQueMudam = Object.fromEntries(Object.entries(colunas).filter(([k, v]) => !doLevantamento || (doLevantamento as unknown as Record<string, unknown>)[k] !== v))
        const nadaMudou = alvo !== null && mesmosItens(alvo.itens, aplicada.itens) && Object.keys(colunasQueMudam).length === 0
        // "Confirma antes" (dono do produto, 26/10/2026): a esquadria que esperava o vendedor dizer o levantamento
        // só entra num que JÁ EXISTE com o "sim" dele à pergunta que citou aquele levantamento
        const confirmado = confirma === true && aberta?.p.pergunta === 'CONFIRMAR_ACRESCIMO' && alvo?.id === aberta.citados[0]?.id
        // a resposta à pergunta "alterar ou acrescentar" (a intenção dita, sobre o levantamento que ela citou) já é a confirmação
        const respondeuAPergunta = intencaoDita !== null && aberta?.p.pergunta === 'CONFIRMAR_ACRESCIMO' && alvo?.id === aberta.citados[0]?.id
        if (daPergunta && alvo && !nadaMudou && !confirmado && !respondeuAPergunta && intencao !== 'alterar' && intencao !== 'substituir' && distinguido === null) {
            return await perguntar(
                { pergunta: 'CONFIRMAR_ACRESCIMO', nome: null, levantamentos: [alvo.id], itens: emEspera },
                soAcrescentar(emEspera) ? fraseDeConfirmarAcrescimo(alvo.nome, alvo.itens.length, emEspera) : fraseDeAtualizarOOrcamento(alvo.nome),
                soAcrescentar(emEspera) ? 'confirmar-acrescimo' : 'alterar-ou-acrescentar',
            )
        }
        // A COR DITA E FORA DA LISTA que não mudou nada (08/11/2026): a resposta à pergunta da cor, ou "muda para roxo" num levantamento já
        // gravado — a esquadria fica como estava, nada é gravado, e a pergunta nomeia a cor e as cores da empresa (nunca o "não apliquei")
        if (nadaMudou && aplicada.coresForaDaLista.length > 0) {
            const n = aplicada.itens.length
            const frases = aplicada.coresForaDaLista.map((x) => `${n > 1 ? `Item ${x.ordem}: ` : ''}${fraseDaCorDita(x.cor)}`)
            const resto = pendenciasAbertas.filter((p) => !(p.tipo === 'CAMPO' && p.campo === 'cor_perfil' && aplicada.coresForaDaLista.some((x) => x.ordem === p.ordem)))
            return await falar([...frases, ...(resto.length ? [perguntaDasPendencias(resto, n, null, filtro.jaDito)] : [])].join('\n'), 'perguntou')
        }
        // O PEDIDO DE AUTORIZAÇÃO SEM RESPOSTA, ou com "não" (18/11/2026): nada mudou nos itens — o "não" pede a medida certa (e o pedido sai);
        // a mensagem que não respondeu repete o pedido. Nunca a pergunta genérica da tipologia no lugar dele
        const comPedido = alvo && limites !== 'sem_migracao' ? aplicada.itens.filter((i) => pedidoEmAberto(limiteDe(i.ordem), i)) : []
        if (nadaMudou && alvo && comPedido.length > 0) {
            const n = aplicada.itens.length
            const linhas = comPedido.flatMap((i) => {
                const frase = negados.includes(i.ordem)
                    ? fraseDoForaDoLimite(i, tabela.candidatos.filter((x) => x.tipologia === limiteDe(i.ordem)?.tipologia).slice(0, 1))
                    : fraseDoPedidoGravado(limiteDe(i.ordem), i)
                return frase === null ? [] : [n > 1 ? `Item ${i.ordem}: ${frase}` : frase]
            })
            if (negados.length) {
                await gravarLimites(c.tenantId, alvo.id, negados.map((ordem) => ({ tipo: 'limpar' as const, ordem })))
                rastro.limite = negados.map((o) => `negou:e${o}`).join(',')
            }
            if (linhas.length) return await falar(linhas.join('\n'), negados.length ? 'perguntou' : 'nao-avancou')
        }
        // R2: com uma pergunta em aberto, a resposta que não mudou nada é ERRO e aparece — nunca a mesma pergunta de novo
        // o "sim" ao levantamento da ficha (a etapa 1) não é resposta que não mudou nada: as perguntas da etapa 2 saem como perguntas
        if (nadaMudou && rastro.rota === 'MONTAGEM' && pendenciaAberta && !respondeAoLevantamentoLido && !respondeASerie) {
            const n = itensDaMontagem.length
            // a TIPOLOGIA não volta igual (03/11/2026): a reformulação da IA, ou outra forma de obra — nunca o "não registrei"
            if (pendenciaAberta.tipo === 'CAMPO' && pendenciaAberta.campo === 'tipologia') {
                const fixa = perguntaDasPendencias(pendenciasAbertas, n, null, filtro.jaDito)
                const daIa = perguntaPara(pendenciasAbertas, n, proposta, filtro.jaDito)
                return await falar(daIa !== fixa ? daIa : perguntaDasPendencias(pendenciasAbertas, n, outraPergunta(perguntasDaTipologia(filtro.jaDito).slice(1), c.texto), filtro.jaDito), 'nao-avancou')
            }
            return await falar(fraseDeNaoRegistrei(perguntaDasPendencias(pendenciasAbertas, n, null, filtro.jaDito)), 'nao-avancou')
        }
        // numa alteração, o que foi proposto e não valeu também aparece; sem proposta nenhuma, a conta é refeita. O REENVIO IDÊNTICO (06/11/2026) não é
        // "não apliquei": as esquadrias eram as mesmas, e a resposta segue como se a mensagem tivesse vindo uma vez
        const reenvioIgual = (aplicada.descartados === 0 && agrupamento.caminhos.length > 0 && agrupamento.caminhos.every((x) => x.caminho === 'IGNORADA_IGUAL'))
            // a lista que SUBSTITUI e deixa tudo como estava é a mesma lista, reenviada (25/11/2026)
            || (substituir && nadaMudou)
        // NA RESPOSTA À PERGUNTA DA ETAPA 1 (o roteiro da ficha, 20/12/2026: "item 11 é giro" respondia "Não consegui aplicar [...] valor não aceito"):
        // o que o modelo propôs e não valeu não vira erro — quem decide o item é o código, e o roteiro segue para a próxima pergunta
        if (nadaMudou && aplicada.propostos > 0 && !reenvioIgual && !respondeASerie) return await falar(fraseDeNaoApliquei(nome), 'nao-avancou')

        // A CONTAGEM FINAL CONFERE COM A MENSAGEM (dono do produto, 25/11/2026; pedido 0026: "linhas lidas = itens gravados, e a soma das quantidades
        // bate. Se não bater, não entrega"). Vale para a LISTA que é o conteúdo inteiro do levantamento (o novo, ou o substituído): cada esquadria
        // lida tem de virar um item, e a soma das quantidades (a não dita é 1) tem de ser a mesma. Não fechando, NADA é gravado e a resposta diz os
        // dois números — nunca um levantamento com item a menos
        if (ehListaInteira(emEspera) && (alvo === null || substituir)) {
            const lidas = emEspera.length
            const somaLida = emEspera.reduce((s, e) => s + (typeof e.quantidade === 'number' && Number.isInteger(e.quantidade) && e.quantidade > 0 ? e.quantidade : 1), 0)
            const montados = proposta_.itens.length
            const somaMontada = aplicada.itens.filter(dizAlgo).reduce((s, i) => s + (i.quantidade ?? 0), 0)
            rastro.contagem = `lidas:${lidas}/itens:${montados} unidades:${somaLida}/${somaMontada}`
            // a esquadria que se perde leva as unidades dela: a soma que fecha é a prova de que nenhuma se perdeu (o número de itens vai ao log)
            if (somaMontada !== somaLida) return await responder(fraseDaContagemQueNaoFecha(lidas, montados, somaLida, somaMontada), 'contagem-nao-fecha')
        }
        // ── grava, e SÓ DEPOIS responde: o trajeto inteiro, a partir do que ficou doLevantamento ──
        const pendencias = pendenciasDoLevantamento(aplicada.itens, definicao, doCodigo, (i) => tipologiaSemVidro(i, tabela.candidatos))
        const pendencia = pendencias[0] ?? null
        // ETAPA 3 (06/11/2026): a montagem — a rota, as esquadrias, o que ainda falta (a mesma lista que a pergunta cobre) e o que se gravou
        const faltaNaMontagem = pendencias.map((p) => (p.tipo === 'CAMPO' ? `e${p.ordem}:${campoNoLog(p.campo)}` : p.tipo === 'FAMILIA' ? `e${p.ordem}:familia`
            : p.tipo === 'VARIAVEL' ? `e${p.ordem}:variavel:${p.variavel.variavel}` : `e${p.ordem}:escolha:${p.pendente.variavel}`))
        const montagemNoLog = (gravadas: number) => `rota=${rastro.rota} esquadrias=${aplicada.itens.length} agrupadas=${agrupamento.fundidos} caminhos=${listaNoLog(rastro.caminhos)} pendencias=${pendencias.length}`
            + ` gravadas=${gravadas} estado=${gravadas > 0 ? (pendencia ? EM_MONTAGEM : COMPLETO) : '-'} faltou=${listaNoLog(faltaNaMontagem)}`
        rastro.etapas.montar = montagemNoLog(0)
        // AS CONDIÇÕES COMERCIAIS (06/11/2026), com as esquadrias completas: o doLevantamento e o dito agora; no que falta, o cadastro do vendedor — que
        // fica CONGELADO no levantamento; cadastro nulo e nada dito → a conversa PERGUNTA, e o levantamento continua em montagem
        let faltamCondicoes: string[] = []
        let congelar: Partial<CondicoesDoLevantamento> = {}
        const vendedorDoLevantamento = (colunas.vendedor_nome as string | null | undefined) ?? doLevantamento?.vendedor_nome ?? null
        // SEM VENDEDOR NENHUM (o funcionário do remetente está inativo, e ninguém foi dito): a conversa pede o vendedor antes dos percentuais, que são dele
        // TODAS AS PERGUNTAS DE UMA VEZ (dono do produto, 26/11/2026, pedido 0035; REFERENCIA_UNICA §2.1.4): o vendedor e as condições comerciais
        // são apurados também quando falta alguma coisa nas esquadrias — a pergunta deles vai JUNTO, na mesma mensagem, e não num turno depois
        const faltaVendedor = !vendedorPendente && vendedorDoLevantamento === null
        if (!vendedorPendente && !faltaVendedor) {
            const doGravado: CondicoesDoLevantamento = {
                comissao_percentual: doLevantamento?.comissao_percentual ?? null, comissao_modo: doLevantamento?.comissao_modo ?? null,
                reserva_tecnica_percentual: doLevantamento?.reserva_tecnica_percentual ?? null, reserva_tecnica_responsavel: doLevantamento?.reserva_tecnica_responsavel ?? null,
                lucro_projetado_percentual: doLevantamento?.lucro_projetado_percentual ?? null,
            }
            const vigentes = { ...doGravado, ...Object.fromEntries(Object.entries(colunas).filter(([k]) => k in doGravado)) } as CondicoesDoLevantamento
            const funcionario = 'vendedor_employee_id' in colunas ? (colunas.vendedor_employee_id as string | null) : doLevantamento?.vendedor_employee_id ?? null
            const r = condicoesComOCadastro(vigentes, await lerPerfilDoVendedor(c.tenantId, funcionario, aplicada.itens.map((i) => i.familia ?? null)))
            faltamCondicoes = r.faltam
            // o cadastro só se congela no levantamento cujas esquadrias estão completas, como antes: a pergunta junta não muda o que se grava
            if (!pendencia) congelar = r.doCadastro
        }
        // as perguntas do vendedor e das condições, na ordem de sempre (uma só delas por vez: a de cada uma depende da anterior)
        const perguntasDoVendedor = vendedorPendente ? [fraseDosHomonimos(nomeDosHomonimos, homonimos)] : faltaVendedor ? [FRASE_FALTA_O_VENDEDOR]
            : faltamCondicoes.length ? [perguntaDasCondicoes(faltamCondicoes, vendedorDoLevantamento)] : []
        const comAsDoVendedor = (texto: string) => [texto, ...(pendencia ? perguntasDoVendedor : [])].join('\n')
        // o admin não monta levantamento de outro: com pendência, nada é doLevantamento e a resposta diz o que falta
        if ((pendencia || vendedorPendente || faltaVendedor || faltamCondicoes.length) && alvo && alvo.donoId !== c.remetenteId) {
            const falta = pendencia ? comAsDoVendedor(perguntaDasPendencias(pendencias, aplicada.itens.length, null, filtro.jaDito)) : perguntasDoVendedor[0]
            return await falar(fraseDaAlteracaoIncompleta(nome, alvo.vendedor ?? VENDEDOR_SEM_NOME, falta), 'alteracao-incompleta')
        }
        const estado = pendencia || vendedorPendente || faltaVendedor || faltamCondicoes.length ? EM_MONTAGEM : COMPLETO
        // a pergunta em aberto se resolveu: apagada ANTES de gravar — se o apagar falhar, nada foi gravado, e a
        // esquadria que ela guardava não entra depois num levantamento que não é o dela
        if (temLinha) await apagarPerguntaEmAberto(c.tenantId, c.remetenteId)
        // decisão 3: o rastro é atualizado_em — só se grava o que MUDOU
        if (!(nadaMudou && alvo && alvo.estado === estado && Object.keys(congelar).length === 0)) {
            // o código do vidro de TODO item gravado com vidro, também no turno em que o vendedor não falou de vidro (o nome, o "sim"): o catálogo é lido aqui
            if (aplicada.itens.some((i) => typeof i.vidro === 'string' && i.vidro.trim() !== '')) await lerCatalogoDoVidro()
            gravando = true
            rastro.levantamento = await gravarLevantamento(c.tenantId, alvo ? alvo.donoId : c.remetenteId, nome, alvo, aplicada.itens, estado, { ...colunasQueMudam, ...congelar },
                // O CÓDIGO DO VIDRO PADRÃO (13/11/2026): com os padrões LIDOS, o código do padrão (ou nulo, para o vidro dito); SEM a leitura, não se
                // adivinha o código — mas "nenhum turno fecha com vidro_codigo apontando para vidro que não é mais o da esquadria" (dono do produto,
                // 13/11/2026): o vidro que MUDOU neste turno grava nulo; o que não mudou fica como estava (não se apaga por falha de leitura)
                (i, anterior) => (referenciaDaDescricao(catalogoDoVidro, i.vidro) ?? (vidrosDaConta?.ok ? vidroCodigoDaEsquadria(vidrosDaConta, i, tabela.candidatos) : anterior && anterior.vidro !== i.vidro ? null : undefined)))
            gravando = false
        }
        gravado = true
        rastro.etapas.montar = montagemNoLog(aplicada.itens.length)
        // A RESPOSTA DO VENDEDOR FICA NA LINHA DO ITEM (22/12/2026): "porta de giro", "lambri 155" — o próximo turno relê a linha com ela, e não
        // pergunta de novo o que já foi respondido. Só fora do turno da ficha (lá o pedido inteiro é regravado da foto)
        if (respostasDoItem.size && textoDaFicha === null && rastro.levantamento !== '-') {
            const comResposta = new Map([...respostasDoItem].map(([o, r]): [number, string] => [o, pedidoComAResposta(r.pedido, r.frase)]).filter(([o, p]) => p !== respostasDoItem.get(o)!.pedido))
            if (comResposta.size) {
                const n = await gravarPedidos(c.tenantId, rastro.levantamento, comResposta)
                rastro.etapas.montar = `${rastro.etapas.montar} respostas_no_item=${n}`
            }
        }
        // A TERCEIRA MEDIDA DA FICHA É A PAREDE ABAIXO DA JANELA (dono do produto, 30/12/2026; `parede-abaixo.ts`): "1.60x0.90/1.20" é a janela de
        // 1.600 x 900 com 1.200 mm de parede embaixo. Lida pelo CÓDIGO da linha do item (o par L x A dele) e gravada por um UPDATE próprio, só quando
        // a mensagem a diz e ela muda; nunca liga o extra peitoril, nunca muda a tipologia, e não entra no preço. Sem a coluna, `parede=sem_migracao`
        if (rastro.levantamento !== '-') {
            const textosDaParede = [c.texto, ...(textoDaFicha !== null ? [textoDaFicha] : textosDaFoto)]
            const paredes = new Map(aplicada.itens.flatMap((i): Array<[number, number]> => {
                const p = paredeAbaixoDoItem(textosDaParede, i)
                return p !== null && p !== i.parede_abaixo_mm ? [[i.ordem, p]] : []
            }))
            if (paredes.size) {
                // o item em memória NÃO a recebe: o arquivo deste turno e o resumo do próximo a leem do banco (`comAsParedesGravadas`), e dizem o
                // mesmo (o "nada mudou", R2) — também sem a coluna, quando os dois a omitem
                const n = await gravarParedesAbaixo(c.tenantId, rastro.levantamento, paredes)
                rastro.etapas.montar = `${rastro.etapas.montar} parede=${n === 'sem_migracao' ? 'sem_migracao' : `${n}/${aplicada.itens.length}`}`
            }
        }
        // A AUTORIZAÇÃO, gravada no item DEPOIS do levantamento (18/11/2026): o "sim" com quem e quando, os pedidos novos, e o que venceu (a medida
        // ou a tipologia mudou) — pedido e liberação saem juntos. O pedido que já está em aberto, com a mesma medida, não se regrava
        for (const r of aplicada.recusas) {
            if (r.motivo !== 'LIMITES' || limites === 'sem_migracao') continue
            const item = aplicada.itens.find((i) => i.ordem === r.ordem)
            if (item && item.tipologia === null && !negados.includes(r.ordem)) pedir.set(r.ordem, r.tipologia)
        }
        if (limites !== 'sem_migracao' && rastro.levantamento !== '-') {
            const mudancas: MudancaDoLimite[] = []
            for (const item of aplicada.itens) {
                const l = limiteDe(item.ordem)
                const pedida = pedir.get(item.ordem)
                if (autorizados.includes(item.ordem) && l && l.tipologia === item.tipologia) { mudancas.push({ tipo: 'autorizar', ordem: item.ordem, por: c.remetenteId }); marcasDoLimite.push(`autorizou:e${item.ordem}`); continue }
                if (pedida !== undefined) {
                    if (l && pedidoEmAberto(l, item) && l.tipologia === pedida) continue
                    mudancas.push({ tipo: 'pedir', ordem: item.ordem, tipologia: pedida, largura_mm: item.largura_mm, altura_mm: item.altura_mm })
                    marcasDoLimite.push(`pediu:e${item.ordem}`)
                    continue
                }
                if (negados.includes(item.ordem) || limiteVencido(l, item)) { mudancas.push({ tipo: 'limpar', ordem: item.ordem }); marcasDoLimite.push(`${negados.includes(item.ordem) ? 'negou' : 'limpou'}:e${item.ordem}`) }
            }
            if (mudancas.length && (await gravarLimites(c.tenantId, rastro.levantamento, mudancas)) === 'sem_migracao') rastro.limite = 'sem_migracao'
            else if (marcasDoLimite.length) rastro.limite = marcasDoLimite.join(',')
        }
        // A ETAPA 1: A FICHA VOLTA COMO O LEVANTAMENTO (dono do produto, 16/12/2026: "Automaticamente já vem como levantamento. Daí a pessoa confirma
        // o levantamento e aí entra para a segunda etapa, que é verificar as medidas, se tem medida mínima, máxima, se tem alguma correção a ser
        // feita"). A foto ou o PDF de ficha (duas linhas de item ou mais) já foi gravado acima; a resposta deste turno é o LEVANTAMENTO e "Confere?",
        // no lugar das perguntas de limite e de tipo. Os pedidos de autorização ficam gravados, e as perguntas saem no turno seguinte (a etapa 2).
        // O LEVANTAMENTO VAI EM ARQUIVO (dono do produto, 16/12/2026: "eu proíbo escrever no corpo da mensagem o levantamento. Ele deve ser enviado em
        // arquivo"): o mesmo arquivo do levantamento de sempre, e no corpo só a frase curta
        if (etapaUm && aplicada.itens.length >= 2 && rastro.levantamento !== '-') {
            // A SÉRIE EM DÚVIDA SE PERGUNTA ANTES DO LEVANTAMENTO (dono do produto, 16/12/2026: "Se o agente tem alguma dúvida referente à série desses
            // itens, ele pergunta antes de gerar o levantamento"): o levantamento já está gravado; a resposta fecha os itens e entrega o arquivo
            // NENHUM ITEM SAI SEM TIPOLOGIA (dono do produto, 16/12/2026: "para gerar uma precificação precisa ter tipologias definidas [...] Se não tem
            // dúvida, o que vai ser colocado? Isso é grave"): o item que não fechou é perguntado, com o que falta nele, junto da série — antes do arquivo
            // o item que só espera a SÉRIE não é perguntado de novo como "como é este item" (17/12/2026, o caso Anderson: a leitura estava certa, e os
            // itens 1, 2, 6, 7 e 8 — só a série em aberto — saíram na lista dos itens sem tipo)
            const daSerie = new Set(duvidasDaSerie.map((d) => d.ordem))
            const semTipo = aplicada.itens.filter((i) => i.tipologia === null && dizAlgo(i) && !daSerie.has(i.ordem))
            const motivos = semTipo.map((i) => `e${i.ordem}:${semTipoNaEtapaUm.get(i.ordem)?.motivo ?? 'sem_decisao'}`).join(',')
            // O PEDIDO DE CADA ITEM (20261216000600): o que a linha da ficha diz dele, como foi lido — é o que o arquivo mostra e o que o motor lê
            // depois do "sim". Gravado já no turno da ficha, ANTES da pergunta (18/12/2026: a resposta "155" à pergunta do tamanho do lambri não
            // achava a linha do item, porque o pedido só era gravado junto com o arquivo). Sem a coluna, o log diz `pedido=sem_migracao`
            // no turno da resposta à série não há foto: os pedidos são os gravados no turno da ficha
            const pedidos = textoDaFicha === null ? new Map(pedidosGuardados)
                : new Map(aplicada.itens.flatMap((i): Array<[number, string]> => { const p = pedidoDaLinha(textoDaFicha, i); return p ? [[i.ordem, p]] : [] }))
            const gravados = pedidos.size && textoDaFicha !== null ? await gravarPedidos(c.tenantId, rastro.levantamento, pedidos) : 0
            rastro.daImagem = `leitura pedido=${gravados === 'sem_migracao' ? 'sem_migracao' : `${gravados}/${aplicada.itens.length}`}`
            // UMA PERGUNTA POR VEZ (o roteiro da ficha, dono do produto, 20/12/2026: "Deveria perguntar uma única vez a série, e definir como regra 1
            // pergunta por vez"): primeiro a PREDOMINÂNCIA dos perfis (a série, uma vez, para todos os itens em dúvida); respondida, os itens que não
            // fecharam, UM DE CADA VEZ, na ordem; nenhum, o arquivo (passo 4). Os limites só depois do "sim" (passo 5)
            if (duvidasDaSerie.length) {
                rastro.roteiro = 'passo2:serie'
                return await responder(fraseDaEtapaUm(duvidasDaSerie, [], vidroDaMaioria(aplicada.itens.map((i) => i.vidro ?? null))), 'pergunta-da-serie',
                    `serie_em_duvida=${duvidasDaSerie.length} sem_tipo=${motivos || '-'}`, false)
            }
            if (semTipo.length) {
                const [proximo] = semTipo
                rastro.roteiro = `passo3:item${proximo.ordem}`
                // A RESPOSTA QUE NÃO DECIDE NÃO RECEBE A MESMA FRASE (22/12/2026, o item 3 do Felipe: "Sim" e "integrada" receberam três vezes "é porta
                // integrada simples ou dupla…?"): a pergunta igual à última que saiu ganha a frase que diz que não deu para escolher; igual de novo, outra
                const pergunta = fraseDaEtapaUm([], [{ ...proximo, opcoes: semTipoNaEtapaUm.get(proximo.ordem)?.opcoes }])
                const anterior = (etapaLida?.saida ?? '').trim()
                const naoDecidiu = `Com essa resposta não deu para escolher. Só falta isto:\n${pergunta}`
                const frase = anterior === pergunta ? naoDecidiu : anterior === naoDecidiu ? `Ainda não consegui escolher. Me diga só a opção:\n${pergunta}` : pergunta
                return await responder(frase, 'pergunta-da-serie',
                    `serie_em_duvida=0 sem_tipo=${motivos || '-'}`, false)
            }
            // A TROCA DE SÉRIE QUE NÃO ALCANÇOU TODOS (dono do produto, 17/12/2026: "Tal item não foi porque não tinha, e aí a pergunta permanece, e
            // se caso for confirmado que está certo, se gera o PDF. O PDF é a última instância da primeira etapa"): o item sem a série dita, ou com a
            // mais parecida no lugar da igual, é dito (o relato do turno) e perguntado; o arquivo sai no sim
            if (trocaDeSerie && (trocaDeSerie.semIrma.length || trocaDeSerie.aproximados.length)) return await responder(FICA_ASSIM, 'pergunta-da-serie', `serie_sem_irma=${trocaDeSerie.semIrma.length} serie_aproximada=${trocaDeSerie.aproximados.length}`, false)
            const { dados, folha } = await gerarArquivoDoLevantamento({ tenantId: c.tenantId, levantamentoId: rastro.levantamento, itens: aplicada.itens, definicao, detalhe, definicaoDoDesenho,
                vidroPadrao: vidrosDaConta?.ok ? (i) => vidroNoConsiderado(vidrosDaConta!, i, tabela.candidatos) : undefined, paraConferir: { pedidos } })
            if ('recusas' in folha) return await responder(fraseDoArquivoRecusado(folha.recusas), 'arquivo-recusado')
            if (!dados) return await responder(fraseDoArquivoRecusado(['O levantamento não foi achado.']), 'arquivo-recusado')
            const envio = await enviarDocumento(c.wuzapiToken, c.telefone, folha.nomeDoArquivo, folha.pdf)
            const doArquivo = `arquivo_paginas=${folha.paginas} arquivo_enviado=${envio.ok ? 'sim' : `nao status_arquivo=${statusDoEnvio(envio)}`}`
            if (!envio.ok) return await responder(FALHA_NO_ENVIO_DO_ARQUIVO, 'arquivo-nao-enviado', doArquivo, false)
            rastro.roteiro = 'passo4:arquivo'
            return await responder(fraseDoLevantamentoEmArquivo(dados.numero, dados.cliente.nome), 'arquivo', doArquivo, false)
        }
        if (pendencia) {
            // a tipologia que o CÓDIGO descartou (03/11/2026) tem frase própria: nenhuma cabe (a medida e a faixa das que sobraram), ou a
            // palavra do vendedor contradita — antes de qualquer outra pendência, para a razão não se perder
            // TODOS OS PEDIDOS DE AUTORIZAÇÃO DE UMA VEZ (25/11/2026, pedido 0026: "perguntar tudo de uma vez → receber a resposta → só então gerar e
            // enviar"): cada item fora do limite com a frase dele, e o que mais falta nos outros itens vai junto
            const pedidosDeLimite = aplicada.recusas.filter((r) => r.motivo === 'LIMITES' && pedir.get(r.ordem) === r.tipologia && tabela.candidatos.some((x) => x.tipologia === r.tipologia))
            if (pedidosDeLimite.length > 1) {
                const n = aplicada.itens.length
                const dosPedidos = new Set(pedidosDeLimite.map((r) => r.ordem))
                const outrosSemPadrao = faltasDoPadrao.filter((x) => !dosPedidos.has(x.ordem) && aplicada.itens.some((i) => i.ordem === x.ordem && i.tipologia === null))
                const jaDitos = new Set([...dosPedidos, ...outrosSemPadrao.map((x) => x.ordem)])
                const resto = pendencias.filter((p) => !(p.tipo === 'CAMPO' && p.campo === 'tipologia' && jaDitos.has(p.ordem)))
                // a pergunta curta UMA vez, depois das medidas de cada item (dono do produto, 16/12/2026)
                // UMA FRASE PARA TODOS (dono do produto, 17/12/2026: "questionando de uma só forma uma frase. Temos alguns itens, você confirma todos os
                // itens, mesmo que ultrapassem o limite máximo ou mínimo da medida da tipologia")
                const linhas = [
                    fraseDosLimitesDeTodos(pedidosDeLimite.map((r) => r.ordem)),
                    ...outrosSemPadrao.map((x) => `${n > 1 ? `Item ${x.ordem}: ` : ''}${x.frase}`),
                    ...(resto.length ? [perguntaDasPendencias(resto, n, null, filtro.jaDito)] : []),
                ]
                if (naEtapaDaFicha) rastro.roteiro = 'passo5:limites'
                return await falar(comAsDoVendedor(linhas.join('\n')), 'nenhuma-cabe')
            }
            const recusa = aplicada.recusas[0]
            if (recusa) {
                // a recusa do item e, JUNTO, o que mais falta nos outros (e nos campos deste, fora a tipologia) e as perguntas do vendedor (pedido 0035)
                const restoDaRecusa = pendencias.filter((p) => !(p.tipo === 'CAMPO' && p.campo === 'tipologia' && p.ordem === recusa.ordem))
                const comEsquadria = (frase: string) => comAsDoVendedor([aplicada.itens.length > 1 ? `Item ${recusa.ordem}: ${frase}` : frase,
                    ...(restoDaRecusa.length ? [perguntaDasPendencias(restoDaRecusa, aplicada.itens.length, null, filtro.jaDito)] : [])].join('\n'))
                if (recusa.motivo === 'LIMITES') {
                    // com a migração, a tipologia proposta que não cabe vira PEDIDO DE AUTORIZAÇÃO para ela (18/11/2026); sem, a faixa das que sobraram
                    const doCodigoRecusado = tabela.candidatos.filter((x) => x.tipologia === recusa.tipologia).slice(0, 1)
                    if (pedir.get(recusa.ordem) === recusa.tipologia && doCodigoRecusado.length) {
                        return await falar(comEsquadria(fraseDoPedidoDeAutorizacao(recusa.medidas, doCodigoRecusado, doCodigoRecusado[0])), 'nenhuma-cabe')
                    }
                    return await falar(comEsquadria(fraseDeNenhumaTipologiaCabe(recusa.medidas, filtrarPorAbertura(tabela.candidatos, recusa.abertura), recusa.abertura)), 'nenhuma-cabe')
                }
                if (recusa.abertura !== null) return await falar(comEsquadria(fraseDaAberturaRecusada(recusa.abertura)), 'perguntou')
            }
            // sem lista de cores na base, perguntar a cor não leva a lugar nenhum: a conversa diz o que falta
            if ('campo' in pendencia && pendencia.campo === 'cor_perfil' && cores.length === 0) return await responder(FRASE_SEM_CORES, 'sem-cores')
            // o que o padrão não resolve (11/11/2026): a conversa diz, por esquadria, com a frase de cada motivo — a linha sem padrão é
            // configuração (sem-linha); as outras nomeiam a falta ou as opções (padrao-nomeado)
            const semPadrao = faltasDoPadrao.filter((x) => aplicada.itens.some((i) => i.ordem === x.ordem && i.tipologia === null))
            if (semPadrao.length > 0) {
                // e o que mais falta nos OUTROS itens (e nos campos destes, que não a tipologia) vai junto: nenhum item fica parado em silêncio
                const n = aplicada.itens.length
                const resto = pendencias.filter((p) => !(p.tipo === 'CAMPO' && p.campo === 'tipologia' && semPadrao.some((x) => x.ordem === p.ordem)))
                // a pergunta igual de vários itens (a LINHA do maxim-ar) sai UMA vez, com os números deles (0100)
                const porFrase = new Map<string, number[]>()
                for (const x of semPadrao) porFrase.set(x.frase, [...(porFrase.get(x.frase) ?? []), x.ordem])
                const dito = (frase: string, ordens: number[]) => (n <= 1 ? frase : `${ordens.length > 1 ? `Itens ${ordens.slice(0, -1).join(', ')} e ${ordens[ordens.length - 1]}` : `Item ${ordens[0]}`}: ${frase}`)
                const linhas = [...[...porFrase.entries()].map(([frase, ordens]) => dito(frase, ordens)), ...(resto.length ? [perguntaDasPendencias(resto, n, null, filtro.jaDito)] : [])]
                return await responder(comAsDoVendedor(linhas.join('\n')), semPadrao.every((x) => x.motivo === 'LINHA') ? 'sem-linha' : 'padrao-nomeado')
            }
            // A COR DITA E FORA DA LISTA (dono do produto, 08/11/2026): a pergunta nomeia a cor e as cores da empresa — e o resto do que
            // falta vai junto, na mesma resposta. A esquadria continua sem cor: nada a troca pela predominante
            const foraDaLista = proposta_.coresForaDaLista.filter((x) => aplicada.itens.some((i) => i.ordem === x.ordem && i.cor_perfil === null))
            if (foraDaLista.length > 0) {
                const frases = foraDaLista.map((x) => `${aplicada.itens.length > 1 ? `Item ${x.ordem}: ` : ''}${fraseDaCorDita(x.cor)}`)
                const resto = pendencias.filter((p) => !(p.tipo === 'CAMPO' && p.campo === 'cor_perfil' && foraDaLista.some((x) => x.ordem === p.ordem)))
                return await falar(comAsDoVendedor([...frases, ...(resto.length ? [perguntaPara(resto, aplicada.itens.length, proposta, filtro.jaDito)] : [])].join('\n')), 'perguntou')
            }
            // A LEITURA DO VIDRO PADRÃO QUE FALHOU É NOMEADA (dono do produto, 13/11/2026: "silêncio é o que a gente não aceita"): com o vidro
            // em falta, a pergunta vai com a frase fixa que diz por quê — nunca reescrita pelo modelo. A tabela ausente (sem_migracao) não muda
            if (rastro.vidroPadraoLeitura === 'falhou' && pendencias.some((p) => p.tipo === 'CAMPO' && p.campo === 'vidro')) {
                return await responder(comAsDoVendedor([FRASE_DO_VIDRO_PADRAO_QUE_NAO_FOI_LIDO, perguntaPara(pendencias, aplicada.itens.length, proposta, filtro.jaDito)].join('\n')), 'perguntou')
            }
            // UMA pergunta com TUDO o que falta (03/11/2026), redigida pelo modelo
            return await falar(comAsDoVendedor(perguntaPara(pendencias, aplicada.itens.length, proposta, filtro.jaDito)), 'perguntou')
        }
        // o vendedor dito que casa com mais de um funcionário: a pergunta de qual é, com a lista numerada
        if (vendedorPendente) {
            const pergunta = fraseDosHomonimos(nomeDosHomonimos, homonimos)
            return await falar(nadaMudou && perguntaDasCondicoesAberta === pergunta ? fraseDeNaoRegistrei(pergunta) : pergunta, nadaMudou ? 'nao-avancou' : 'perguntou')
        }
        if (faltaVendedor) {
            return await falar(nadaMudou && perguntaDasCondicoesAberta === FRASE_FALTA_O_VENDEDOR ? fraseDeNaoRegistrei(FRASE_FALTA_O_VENDEDOR) : FRASE_FALTA_O_VENDEDOR, nadaMudou ? 'nao-avancou' : 'perguntou')
        }
        // as condições comerciais que nem o cadastro nem a conversa deram: a conversa pergunta, nomeando cada uma e o vendedor (06/11/2026)
        if (faltamCondicoes.length) {
            const pergunta = perguntaDasCondicoes(faltamCondicoes, vendedorDoLevantamento)
            return await falar(nadaMudou && perguntaDasCondicoesAberta === pergunta ? fraseDeNaoRegistrei(pergunta) : pergunta, nadaMudou ? 'nao-avancou' : 'perguntou')
        }
        // O APANHADO (dono do produto, 26/10/2026): a primeira resposta é conversa, não orçamento. O levantamento
        // formal, com o preço, só sai com o "sim" do vendedor à pergunta que citou ESTE levantamento. Sem exceção:
        // o admin que altera o de outro vendedor também recebe o apanhado (dono do produto, 26/10/2026).
        // o "sim" SOZINHO ao arquivo confirma, mesmo que o modelo não marque `confirma` (21/12/2026, a ponta a ponta do caso 07: dava "não mudou nada").
        // Só aqui: a autorização do limite continua pedindo o sim do modelo ("ok" não autoriza)
        const confirmouApanhado = (confirma === true || (confirma === null && ehConfirmacaoCurta(c.texto))) && aberta?.p.pergunta === 'CONFIRMAR_APANHADO' && alvo?.id === aberta.citados[0]?.id
        // O "SIM" QUE CONTINUA VALENDO (dono do produto, 08/11/2026): o "sim" já foi dado, o cálculo recusou, e a definição gravada é a MESMA que ele
        // aprovou — só o cadastro mudou do lado de fora, ou nada mudou. O cálculo roda direto, sem arquivo novo e sem nova confirmação. A definição
        // que mudou (vidro, medida, tipologia, quantidade) cai no arquivo de novo, e pede novo "sim"
        const guardada = aberta !== null && aberta.p.pergunta === 'CONFIRMAR_APANHADO' && aberta.p.levantamentos[0] === rastro.levantamento ? aberta.p : null
        const dadosAgora = guardada && guardada.nome !== null && rastro.levantamento ? await dadosDaFolhaGravada(c.tenantId, rastro.levantamento, definicao, detalhe) : null
        const simVale = !confirmouApanhado && guardada !== null && confirmacaoVale(guardada, dadosAgora ? resumoDoArquivo(dadosAgora) : null)
        // o pedido de orçamento vale como o "sim" só para o levantamento do nome dito (a mensagem com esquadria nem chega aqui: ela vai ao arquivo)
        const pediuOrcamento = !confirmouApanhado && !simVale && pedidoDoOrcamento !== null && pedidoDoOrcamento.has(rastro.levantamento)
        if (pediuOrcamento) rastro.etapas.montar = `${rastro.etapas.montar ?? ''} orcamento_pedido=sim`.trim()
        const vaiAoOrcamento = confirmouApanhado || simVale || pediuOrcamento
        if (guardada && guardada.nome !== null) rastro.etapas.montar += ` sim_anterior=${simVale ? 'vale' : 'definicao_mudou'}`
        let semApanhado = ''
        if (!vaiAoOrcamento) {
            // O ARQUIVO DO LEVANTAMENTO (dono do produto, 06/11/2026): a folha A4 no lugar da mensagem-resumo em texto; a confirmação é sobre ELE
            const { dados, folha } = await gerarArquivoDoLevantamento({ tenantId: c.tenantId, levantamentoId: rastro.levantamento, itens: aplicada.itens, definicao, detalhe, definicaoDoDesenho,
                vidroPadrao: vidrosDaConta?.ok ? (i) => vidroNoConsiderado(vidrosDaConta!, i, tabela.candidatos) : undefined })
            if ('recusas' in folha) return await responder(fraseDoArquivoRecusado(folha.recusas), 'arquivo-recusado')
            if (!dados) return await responder(fraseDoArquivoRecusado(['O levantamento não foi achado.']), 'arquivo-recusado')
            const resumo = resumoDoArquivo(dados)
            const guardada = await gravarPerguntaEmAberto(c.tenantId, c.remetenteId, { pergunta: 'CONFIRMAR_APANHADO', nome: null, levantamentos: [rastro.levantamento], itens: [] })
            if (guardada) {
                // R2: o mesmo arquivo de novo, sem mudar nada, não se reenvia — a resposta diz que nada mudou
                if (aberta !== null && aberta.texto === resumo) return await responder(FRASE_O_ARQUIVO_NAO_MUDOU, 'nao-avancou')
                const envio = await enviarDocumento(c.wuzapiToken, c.telefone, folha.nomeDoArquivo, folha.pdf)
                const doArquivo = `arquivo_paginas=${folha.paginas} arquivo_enviado=${envio.ok ? 'sim' : `nao status_arquivo=${statusDoEnvio(envio)}`}`
                if (!envio.ok) return await responder(FALHA_NO_ENVIO_DO_ARQUIVO, 'arquivo-nao-enviado', doArquivo, false)
                // O QUE FOI FEITO, EM UMA LINHA (pedido 0028, item 4): nunca a lista — o levantamento está no arquivo
                const atualizacao = alvo === null ? null
                    : fraseDaAtualizacao(alvo.nome, { alterados: distinguido?.alterados ?? 0, acrescentados: distinguido?.acrescentados ?? 0, substituidos: substituir ? aplicada.itens.length : null })
                return await responder(`${atualizacao ? `${atualizacao}\n\n` : ''}${textoDoEnvioDoArquivo(dados.numero, dados.cliente.nome)}`, 'arquivo', doArquivo)
            }
            // sem a tabela ou sem o valor na CHECK (migração 20261026000003 pendente): o formal, como antes
            semApanhado = 'confirmacao=sem_migracao'
        }
        // A VERIFICAÇÃO É DEPOIS DO "SIM" (dono do produto, 08/11/2026 — revoga o apanhado que travava, do #240 e do #241): o arquivo sempre sai, e é
        // aqui, quando o levantamento tentaria evoluir, que a regra ÚNICA vale — se o cálculo recusa, o levantamento não evolui, com a falta curta
        const levantamento = await mensagemDoLevantamento(c.tenantId, tabela, { nome, itens: aplicada.itens })
        // o "sim" dado fica guardado com a marca da definição que ele aprovou: a mensagem seguinte sabe se ele ainda vale
        if (levantamento.desfecho === 'recusou' && vaiAoOrcamento && rastro.levantamento) {
            const dadosConfirmados = dadosAgora ?? await dadosDaFolhaGravada(c.tenantId, rastro.levantamento, definicao, detalhe)
            if (dadosConfirmados) {
                await gravarPerguntaEmAberto(c.tenantId, c.remetenteId, { pergunta: 'CONFIRMAR_APANHADO', nome: marcaDaConfirmacao(resumoDoArquivo(dadosConfirmados)), levantamentos: [rastro.levantamento], itens: [] })
            }
        }
        // ETAPA 4 (06/11/2026): o cálculo — o que foi cortado e comprado, e o que impediu (o motivo e a variável ou o código de onde nasceu)
        if (levantamento.etapa) {
            const e = levantamento.etapa
            rastro.etapas.calcular = `esquadrias=${e.esquadrias} pecas=${nuloNoLog(e.pecas)} barras=${nuloNoLog(e.barras)} codigos=${nuloNoLog(e.codigos)}`
                + ` sem_preco=${nuloNoLog(e.semPreco)} mao_de_obra=${nuloNoLog(e.maoDeObra)} desfecho=${levantamento.desfecho} faltou=${listaNoLog(e.faltou)}`
                + (e.rastro?.length ? ` rastro=${listaNoLog(e.rastro)}` : '')
        }
        // A TRAVESSIA (dono do produto, 10/11/2026): o "sim" ao levantamento COMPLETO que levantou atravessa para o orçamento do agente, pelo
        // MESMO código da ação manual. Idempotente; nunca muda a resposta ao vendedor — o resultado vai ao log da etapa do cálculo
        if (vaiAoOrcamento && levantamento.desfecho === 'levantou' && estado === COMPLETO && rastro.levantamento) {
            // a ETAPA DO PREÇO (11/11/2026): precifica, gera o PDF e o envia ao DONO do levantamento (nunca a quem disse "sim"); sem preço formado
            // não há PDF, e o texto diz o que falta. O que ela tem a dizer vai junto da resposta, e a falha do envio não desfaz nada
            // O ORÇAMENTO QUE JÁ EXISTE é ATUALIZADO com o mesmo número (13/11/2026); o "sim" SEM MUDANÇA manda o arquivo que existe (`reenviarOArquivo`)
            const deps = dependenciasDoServidor((telefone, nome, pdf) =>
                enviarAoPrimeiroQueAceitar(destinosDoWhatsApp(telefone, c.telefone), (destino) => enviarDocumento(c.wuzapiToken, destino, nome, pdf)))
            // O PEDIDO TOTAL (pedido 0034-B): só quando o VENDEDOR escreve, nesta mensagem, que quer o orçamento pelo pedido total (ou pelas
            // barras) — nunca o agente sozinho. Quem escolheu é o remetente
            // sem nada dito, o modo que o orçamento já tem (0106: a marca é do orçamento); "por aproveitamento" volta ao padrão
            const escolha = pediuPedidoTotal(c.texto) ? { modo: 'pedido_total' as const, por: c.remetenteId } : pediuAproveitamento(c.texto) ? { modo: 'consumo' as const } : null
            if (escolha) rastro.etapas.calcular = `${rastro.etapas.calcular ?? ''} modo=${escolha.modo === 'pedido_total' ? 'pela_barra_inteira' : 'pelo_consumo'}`.trim()
            const sim = await atravessarNoSim(c.tenantId, rastro.levantamento, (orcamentoId) => etapaDoPreco(c.tenantId, orcamentoId, deps),
                (orcamento) => reenviarOArquivo(c.tenantId, orcamento, deps), escolha)
            rastro.etapas.calcular = `${rastro.etapas.calcular ?? ''} travessia=${sim.rastro}`.trim()
            // DEPOIS DO "SIM", SÓ O ARQUIVO (dono do produto, 12/11/2026, 4.3): quando o PDF chegou a quem disse "sim", a conversa não repete por
            // texto o que está nele (barras, aproveitamento, mão de obra, o que o preço cobre) — o WhatsApp leva só os QUESTIONAMENTOS (as faltas)
            if (sim.enviadoPara && telefonesCasam(sim.enviadoPara, c.telefone)) {
                // o AVISO da atualização (o orçamento já atualizado; a edição manual substituída) vai junto do arquivo, por texto — nunca em silêncio
                // O RESUMO SIMPLES (07/12/2026, dono do produto): depois do PDF, o cliente, uma linha por orçamento (número, família e valor) e o total; sem a frase dos percentuais mantidos
                const doLevantamento = ordemDoOrcamento(await lerOrcamentosDosLevantamentos(c.tenantId, [{ id: rastro.levantamento, nome }]).catch((): never[] => []))
                // sem observação na conversa (dono do produto, 22/12/2026): o parcial também sai no resumo simples; o que falta fica em Atualizações
                const simples = fraseDoResumoSimples(nome, doLevantamento.map((o) => ({ numeroExibido: numeroDoResumo(o), familias: o.familias, valor: o.valor })))
                const texto = [simples, simples ? avisoSemOsPercentuaisMantidos(sim.aviso) : sim.aviso, sim.questionamentos].filter(Boolean).join('\n\n')
                if (texto) return await responder(texto, levantamento.desfecho, `${semApanhado ? `${semApanhado} ` : ''}so_arquivo=sim`, false)
                // a SAÍDA é gravada mesmo sem texto: é ela que marca a entrada como respondida (o reenvio do WUZAPI não conduz de novo) e diz ao
                // histórico o que o agente fez. O id é o do envio do arquivo
                await gravar(SAIDA_SO_O_ARQUIVO, sim.idDoEnvio ?? SEM_ID_DO_ARQUIVO)
                rastro.enviou = true
                return fim(levantamento.desfecho, `${semApanhado ? `${semApanhado} ` : ''}so_arquivo=sim`)
            }
            // O ARQUIVO QUE NÃO CHEGOU (dono do produto, 13/11/2026): o corpo NÃO vira o plano B contando o resultado — diz que o arquivo não
            // chegou, e por quê (a falta nomeada), e nada mais: nem o levantamento por texto, nem a abertura, nem os questionamentos do parcial
            // (o aviso da atualização vai junto: a edição manual substituída é dita mesmo quando o arquivo não chegou)
            return await responder([sim.paraOVendedor ?? fraseDoArquivoQueNaoChegou(null, 'o orçamento não foi gerado'), sim.aviso].filter(Boolean).join('\n\n'), levantamento.desfecho, semApanhado, false)
        }
        // PERGUNTA É TEXTO; RESULTADO É ARQUIVO (dono do produto, 13/11/2026): o levantamento que levantou sem chegar à cadeia do "sim" não manda
        // por texto o resultado (itens, medidas, barras, aproveitamento, mão de obra, o que o preço cobre) — manda a falta nomeada de por que o
        // arquivo não saiu. A recusa do cálculo já é falta nomeada (`fraseDaRecusa`), e vai como está, sem a abertura
        // Medido em 13/11/2026: aqui o levantamento está sempre gravado (`rastro.levantamento`, da gravação ou do alvo) e COMPLETO (todo caminho
        // EM_MONTAGEM pergunta e volta antes) — o único que levanta sem chegar à cadeia é o "sim" que não pôde ser registrado (`semApanhado`)
        if (levantamento.desfecho === 'levantou') return await responder(FRASE_DO_ARQUIVO_SEM_A_CONFIRMACAO, levantamento.desfecho, semApanhado, false)
        return await responder(levantamento.texto, levantamento.desfecho, semApanhado, false)
    } catch (e) {
        // Só o nome da tabela e o erro do banco — nunca a chave, o telefone ou o texto. E o vendedor sabe.
        // A falha vai sozinha: a fala da IA não abre uma frase de erro
        abertura = null
        const frase = gravando || e instanceof ErroAoGravar ? FALHA_DO_BANCO_AO_GRAVAR : gravado ? FALHA_NO_CALCULO : FALHA_DO_BANCO_ANTES
        return await responder(frase, 'erro', `motivo="${e instanceof Error ? e.message : 'desconhecido'}"`)
    }
}
