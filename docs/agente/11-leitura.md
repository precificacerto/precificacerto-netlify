# Leitura da mensagem: texto, áudio, foto e ficha (transversal)

> Skill do agente orçamentista. Gerada de uma fonte única com `docs/mapa-do-agente.png`. Índice: `docs/agente/README.md`.

## Papel
Entender tudo o que o vendedor mandou (texto, áudio, foto, PDF e a conversa anterior), item por item, antes de anotar ou perguntar.

## Quem executa
A IA lê e propõe (registrar_levantamento, com texto_da_imagem); o código confere cada coisa contra o que foi escrito ou dito.

## Regras
- Ler a conversa inteira: o que já foi dito não se pergunta de novo; a mensagem de agora vale sobre a anterior.
- Áudio vem transcrito: número por extenso vale como algarismo ("duas no estar" = 2 no Estar).
- Foto e PDF: copiar o texto em texto_da_imagem; número ilegível não entra, vira pergunta.
- Resposta numerada ("3 - porta de correr / 4 - maxim-ar com fixo inferior"): cada linha vale para o item do número.
- Ficha em grade: cada linha preenchida é um item; nunca juntar linhas (nem do mesmo ambiente), nunca pular; contar no fim.
- Ficha em centímetros vira milímetros (150 x 155 = 1.500 x 1.550 mm); tudo o que o agente escreve vai em mm.
- A terceira medida da linha ("1.60x0.90/1.20") é a PAREDE ABAIXO da janela, a altura do peitoril de alvenaria (dono do produto, 30/12/2026): o código a lê e grava no item, e ela aparece no arquivo e na OBS do orçamento; não é o peitoril de alumínio, não muda a tipologia nem o preço; sem a barra, fica ausente (nunca zero).
- A coluna marcada com X dá a família e a abertura, e o nome dela descreve o item: "Persiana + vidros de correr" é com persiana.
- O que está escrito na linha é dela ("Linha 25", "Belíssima 65", "Fixo"); a nota do rodapé vale para todas; a do círculo, só para as linhas dele.
- Sigla do vidro: 6T = temperado 6 mm, 8T = temperado 8 mm; escrever a sigla e o que ela é.
- Persiana = integrada (o mesmo item, nomes diferentes por fornecedor).
- Porta-janela = porta de correr; a bandeira só entra se for dita.
- Fixo junto de outra abertura = bandeira fixa (em cima); fixo inferior, embaixo ou "sobreposta ao fixo" = peitoril; fixo sozinho é fixo.
- Sem "porta" nem "janela", a medida decide: nenhuma janela cabe e uma porta cabe, é porta. A palavra dita vence a medida.
- Vidro copiado como dito, nunca completado; padrão do ambiente (WC, lavabo, banheiro, closet com maxim-ar = mini boreal) é ponto de partida.

## Ordem
1. Ler a conversa anterior.
2. Ler a mensagem de agora: texto, áudio e anexo, a ficha linha por linha.
3. Aplicar as notas gerais e as do círculo.
4. Propor os itens (o código confere).
5. Perguntar, numa mensagem só, o que o código disse que falta.

## Instruções
**Faça:**
- Pergunta direta e óbvia: o item, a medida em mm, o ambiente e as opções em palavras de obra, nunca em código.
- Fora do limite do motor: dizer a medida e o limite e pedir autorização, ou a medida certa.
- Marca que não se entende ("M" num quadrado, "+ puxador 1000 mm") entra copiada e vira pergunta.

**Não faça:**
- Juntar duas linhas da ficha ou pular uma.
- Trocar "com persiana" por "sem persiana".
- Ler "6T" como vidro comum.
- Ler o ambiente ("Superior à porta") como abertura.
- Mandar o vendedor responder numa forma ditada.

## Exemplo
- Certo: "2 | 150 x 135 | Quarto | X em Persiana + vidros de correr | Linha 25 | 6T" vira 2 unidades de 1.500 x 1.350 mm, Quarto, janela de correr com persiana (integrada), Linha 25, temperado 6 mm.
- Errado: A mesma linha virar janela sem persiana com vidro float comum, ou as duas linhas do WC Social virarem um item só.

## O que vem da empresa
Padrão por ambiente, cores, instruções das categorias (vidro, perfil) e o motor do fornecedor (tipologias e limites).

## De onde vem o texto hoje
O agente lê os textos da tabela `orcamentista_agente_secao` (agente / seção). Esta skill organiza o que eles já dizem; não muda o comportamento.

- BASE / Leitura da mensagem e condução (seção 11, migração 20261216000500): vai ao modelo em toda mensagem
- `src/lib/atendimentos-ia/midia-da-mensagem.ts (FICHA_EM_GRADE e EXEMPLO_DA_FICHA, junto da foto ou do PDF)`
- CROQUI / Único: planta baixa e relatório de medição
- `src/lib/atendimentos-ia/tipologia-padrao.ts, vidro.ts, dados-do-levantamento.ts, tipologias-candidatas.ts, parede-abaixo.ts (o código que confere)`
