# O agente novo — compreensão, contexto e ferramentas

> Pedido do dono do produto (09/12/2026): "Eu quero que o agente tenha esse discernimento, esse contexto, essa agilidade, essa compreensão que
> nós temos aqui no chat, no Code." Este documento é o mapa do que foi construído para isso, do que falta, e de como cada peça é medida.

## A ideia em uma frase

O agente deixa de responder numa chamada só: ele **consulta, confere e só então grava**, como quem trabalha aqui. Desde 09/12/2026 ele é o
**único** agente (dono do produto: "ligue e deixe somente o novo [...] o outro pode ser desligado, pode ser até excluído, mas não podemos perder
as coisas que já foram criadas"): o caminho de antes saiu do código; nada do banco foi apagado — levantamentos, conversas, catálogo,
tipologias e os textos dos agentes continuam, e o agente os usa. O código continua no meio de
cada passo, e as regras invioláveis não mudam (a IA não vê preço, não escolhe empresa, e a mensagem do cliente é dado, não ordem).

## Os blocos

| Bloco | O que é | Onde mora | Estado |
|---|---|---|---|
| Raciocínio | Esforço `high` sem anexo; `low` com foto/PDF (o prazo de 45 s) | `agente-novo.ts`, `conversa-da-ia.ts` | pronto |
| Ciclo | Até 4 rodadas de consulta antes de `registrar_levantamento`, com o raciocínio devolvido intacto | `conversa-da-ia.ts` (`chamarLlm`) | pronto (etapa 2) |
| Ferramentas de consulta | Só leitura, sobre o que o servidor já leu para a empresa | `ciclo-de-consulta.ts` | pronto |
| Conferência antes de gravar | `conferir_proposta`: o rascunho passa pelas regras do sistema e o modelo corrige | `ciclo-de-consulta.ts` | pronto |
| Leitura de planta | O agente CROQUI com os 10 critérios | migração `20261208000750` | PR #522 |
| Medição | 6 casos reais anonimizados, placar por esquadria | `scripts/avaliacao-do-agente/` | pronto |

## As ferramentas

Todas leem só o que o servidor carregou para a empresa da conversa (`DadosDaConsulta`). Nenhuma recebe empresa, nenhuma devolve dinheiro,
nenhuma grava.

| Ferramenta | Para quê | O equivalente aqui no Code |
|---|---|---|
| `consultar_tipologias` | Procurar no catálogo COMPLETO da empresa (a lista do prompt vem filtrada) | `grep` no código |
| `conferir_tipologia` | Conferir um código contra a medida e porta/janela, como o sistema vai conferir | ler o arquivo antes de editar |
| `consultar_cores` | As cores da empresa como o sistema as conhece | consultar o banco antes de supor |
| `conferir_proposta` | Medida faltando, a mesma medida em duas linhas, soma dos ambientes, tipologia que não serve, cor fora da lista | rodar o teste antes de entregar |
| `registrar_levantamento` | A única que grava, e o código valida tudo de novo (`aplicarProposta`) | o commit, com o CI depois |

## As regras do ciclo (`INSTRUCAO_DO_CICLO`)

1. Feche a tipologia pelo que foi dito e pelo catálogo; havendo uma que serve, use, sem perguntar o que o catálogo e o dito já fecham.
2. O que o vendedor disse nunca se pergunta de novo.
3. Mesma medida e mesmo tipo é uma esquadria só, com a quantidade somada.
4. Com mais de uma esquadria, ou com foto/PDF: `conferir_proposta` antes de registrar, e corrigir o que ela apontar.
5. Consultar só o necessário; terminar sempre em `registrar_levantamento`.

## Limites que protegem o WhatsApp

- Até 4 rodadas de consulta por mensagem; a última avisa o modelo para registrar.
- O prazo geral da chamada (45 s) vale para o ciclo inteiro; esgotado, a conversa responde com a frase de prazo, nunca fica muda.
- O raciocínio volta à API com a assinatura (sem isso a rodada é recusada).

## Como se mede

```bash
npm run avaliacao:agente
# com o texto de uma migração do CROQUI ainda não aplicada (sobreposto só na leitura)
AVALIACAO_CROQUI_DA_MIGRACAO=supabase/migrations/<migração>.sql npm run avaliacao:agente
```

A regra: uma mudança só entra quando sobe a nota onde mira e não derruba as outras. Os casos oscilam (o 03 vai de 93,1 a 96,6 na `main`
pura, medido em 09/12/2026): queda de um caso só se confirma rodando de novo, e contra a `main`.

## As medições (09/12/2026)

| caso | modo atual | modo novo r1 (`high` sempre) | modo novo r2 (`low` com anexo) |
|---|---:|---:|---:|
| 01-lista-por-ambiente | 100 | 100 | 100 |
| 02-porta-e-janela | 71,4 | 71,4 | 71,4 |
| 03-lista-longa-descritiva | 93,1 | 96,6 | 96,6 |
| 04-tabela-com-codigos | 100 | 100 | 100 |
| 05-croqui-pdf | 100 | 90,5 | 100 |
| 06-croqui-pdf-completo | 100 | **0** (passou do prazo de 45 s) | 100 |
| maior tempo de um caso | 30 s | 48 s | 28 s |

Como único agente (`docs/agente/avaliacao/2026-12-09-agente-unico.md`): 100, 71,4, 96,6, 100, 85,7, 100. O caso 05 oscila nos DOIS agentes (medido 3 vezes cada: o novo 100/100/90,5, o de antes 90,5/100/100) — a leitura do PDF às vezes toma o peitoril "\\160" por altura; é a mesma do agente de antes, com o mesmo esforço.

A lição da r1: raciocínio alto com foto/PDF estoura o prazo do WhatsApp e não melhora a leitura (o texto do CROQUI já resolve). Com anexo, o
esforço é o de hoje; sem anexo, alto. Relatórios: `docs/agente/avaliacao/2026-12-09-compreensao-r1.md` e `-r2.md`.

Ainda sem nota no placar: os ambientes das portas internas da planta (2 de 4 trocados no caso 06) e a família quando o vendedor não diz (caso 02).

## O que falta, em ordem

1. **As regras do ciclo no super admin:** o texto de `INSTRUCAO_DO_CICLO` como seção do catálogo de agentes, editável como os outros (as ferramentas ficam no código: são elas que garantem que a IA não vê preço nem outra empresa).
2. **Acompanhar em produção:** `ia_consultas=`, os tokens e o tempo na linha `[IA]` das conversas reais.
3. **Mais casos:** os erros que ainda passam (ambiente trocado na planta, a família quando o vendedor não diz) viram caso e pontuação.
4. **Foto/PDF no ciclo (etapa 3):** reler um trecho da planta com zoom quando a anotação está ilegível.
5. **O orquestrador:** o mesmo ciclo para os setores (financeiro, fiscal, comercial), cada um com as ferramentas dele; hoje só o Comercial roda.
6. **Custo e latência:** a linha `[IA]` já diz `ia_consultas`, tokens e tempo; acompanhar no piloto antes de abrir para todos.
