# Avaliação do agente orçamentista

Roda o agente atual (`conduzirMensagem`, o mesmo da rota do WhatsApp) contra casos reais anonimizados e pontua o levantamento
gravado contra um gabarito. Serve de **linha de base**: cada etapa do plano (raciocínio maior, ciclo com ferramentas, foto/PDF no
ciclo, liberação por empresa) é medida contra ela.

```bash
npm run avaliacao:agente
```

- **Variáveis:** `CHAVE_ANTHROPIC_AVALIACAO` (a chave do modelo, obrigatória) e a chave do banco: ou a variável `SUPABASE_LEITURA_AVALIACAO`, ou um segredo de rede do
  ambiente para o host do banco com os cabeçalhos `Authorization: Bearer <chave>` e `apikey: <chave>`. Sem a chave do modelo, o
  teste é pulado. Opcionais: `AVALIACAO_ROTULO` (nome da rodada) e `AVALIACAO_CASOS` (ids separados por vírgula).
- **Texto de migração ainda não aplicada:** `AVALIACAO_CROQUI_DA_MIGRACAO=<caminho da migração>` mede o texto novo do agente CROQUI sem
  escrever em produção: o banco híbrido troca, só na leitura e em memória, o texto da seção CROQUI/UNICO pelo bloco `$t$…$t$` da migração
  (`Sobreposicao`). O caso em que a seção não foi lida sai com erro, e o relatório diz qual migração foi sobreposta.
- **Produção só é lida.** O banco é o híbrido (`src/lib/atendimentos-ia/avaliacao/banco-hibrido.ts`): conversa, levantamento e
  orçamento em memória; toda escrita e todo `rpc` fora deles é recusado antes da rede e contado no relatório. O WhatsApp é
  interceptado: nada é enviado.
- **Casos:** `casos/*.json` — os turnos do vendedor, o arquivo (quando há) e o gabarito. Nomes de clientes e cidades trocados; o
  croqui tem nomes, documentos, endereço e carimbo cobertos. `observacoes` registra o que o dono do produto ainda confere.
- **Placar:** `src/lib/atendimentos-ia/avaliacao/placar.ts`. Cada esquadria do gabarito vale 1 (achada pela largura e altura) +
  1 por campo preenchido no gabarito (tipologia, quantidade, cor, vidro); cada esquadria inventada é uma checagem falha; o cliente
  vale 1. Campo nulo no gabarito não é conferido.
- **Proxy da nuvem:** o script liga `NODE_USE_ENV_PROXY=1`. Sem isso o `fetch` do Node não passa pelo proxy da sessão, o segredo de
  rede do banco não é injetado e todo caso falha com `Invalid API key`.
- **Sem gasto (dono do produto, 21/12/2026):** cada resposta do modelo é gravada em `gravacoes/`, pela pergunta exata (o corpo do pedido, com ids,
  datas e horas trocados por marcas). A mesma pergunta repete a resposta gravada, sem chamar a Anthropic; só a pergunta nova (outro texto do agente,
  outro modelo, código que muda o pedido) chama de verdade e é gravada. `AVALIACAO_GRAVACAO=so-gravado` garante custo zero (pergunta nova é erro);
  `AVALIACAO_GRAVACAO=nova` chama sempre e regrava. `AVALIACAO_TETO_DE_CHAMADAS` (padrão 60) limita as chamadas reais por rodada. O relatório diz
  quantas foram reais e quantas repetidas. Os testes do sistema (`npm test`) nunca chamam a Anthropic: a rede fica fechada neles.
- **Relatório:** `docs/agente/avaliacao/<data>-<rótulo>.md` e `.json`.
