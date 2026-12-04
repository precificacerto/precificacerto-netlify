# REGRA — Respiro do agente: mensagens em lote viram um contexto só (PO, 03/12/2026)

O agente não responde mensagem por mensagem. Ao receber uma mensagem, ele espera um respiro antes de agir, para juntar o que vem em seguida (tabela + nome do cliente, várias fotos, texto + áudio).

- Janela: 20 segundos sem mensagem nova do mesmo remetente. Cada mensagem nova reinicia a contagem. Teto de 2 minutos desde a primeira do lote (depois disso processa o que tem).
- Lote = um contexto só: todas as mensagens da janela são lidas juntas, na ordem. Ex.: tabela às 16:20:26 + "Cassiano José Steffen" às 16:20:39 = um levantamento do Cassiano.
- Resposta única ao fim do lote, cobrindo tudo o que chegou.
- Mídia (foto, PDF, áudio) entra no mesmo lote; o respiro conta a partir do fim do upload/transcrição.
- Nunca gravar o lote no levantamento aberto de outro cliente; sem cliente nomeado no lote, pergunta de quem é.

Motivo: no 1225 a tabela chegou 13 s antes do nome do cliente; o agente gravou a tabela no levantamento aberto da Francine (38) e criou o 39 do Cassiano sem os itens certos.
