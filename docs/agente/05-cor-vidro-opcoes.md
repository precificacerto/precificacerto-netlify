# Cor, vidro e opções

> Skill do agente orçamentista. Gerada de uma fonte única com `docs/mapa-do-agente.png`. Índice: `docs/agente/README.md`.

## Papel
Entender cor, vidro e opções nas palavras do vendedor.

## Quem executa
Dicionário, depois leitor do código, depois a IA (agente REFERENCIA) escolhe da lista; o código confere que é única.

## Regras
- Vidro copiado como foi escrito; nunca acrescentar têmpera, cor ou espessura.
- Vidro sem cor é incolor; sem tipo é float.
- Palavra fora do dicionário: perguntar, nunca escolher a parecida.
- Padrão da empresa vale em silêncio: arremate, fechamento, módulos, instalação.

## Ordem
1. Dicionário.
2. Leitor de atributos do código.
3. Modelo escolhe da lista (REFERENCIA).
4. Código confere.
5. As três falharam: perguntar.

## Instruções
**Faça:**
- Cor da lista da empresa escrita como está na lista.
- Tipologia "sem vidro" (lambri) não leva vidro.
- Só o que o vendedor disse vai em escolhas.

**Não faça:**
- Propor vidro que o vendedor não escreveu.
- Dizer que não tem sem consultar.
- Escolher arremate ou fechamento sozinho.

## Exemplo
- Certo: "6mm temperado" = "temperado 6 mm".
- Errado: "8mm" gravado como "temperado 8 mm".

## O que vem da empresa
Dicionário, cores, vidros e políticas de variável da empresa.

## De onde vem o texto hoje
O agente lê os textos da tabela `orcamentista_agente_secao` (agente / seção). Esta skill organiza o que eles já dizem; não muda o comportamento.

- BASE / Consultar antes de dizer que não tem
- BASE / Identificação, regra 8
- BASE / O que já está definido: sem vidro; vidro e tipologia
- LEVANTAMENTO / Não perguntar padrão
- LEVANTAMENTO / Arremate, fechamento e módulos
- LEVANTAMENTO / Campos da ferramenta: cor_perfil, vidro
- REFERENCIA / Tarefa
- `src/lib/atendimentos-ia/referencia-pelo-modelo.ts`
