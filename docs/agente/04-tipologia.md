# Tipologia e padrões

> Skill do agente orçamentista. Gerada de uma fonte única com `docs/mapa-do-agente.png`. Índice: `docs/agente/README.md`.

## Papel
Escolher a tipologia certa sem o vendedor precisar falar em código.

## Quem executa
Dicionário e leitor do código primeiro; a IA escolhe só da lista; o código confere.

## Regras
- Código informado pelo vendedor prevalece.
- A palavra decide janela ou porta; a altura não decide.
- Silêncio é a forma natural: correr, 2 folhas em 2 trilhos; o resto, 1 folha ou 1 módulo.
- Medida fora do limite descarta a tipologia; nenhuma cabe, não escolher a mais próxima.
- A família dita na linha restringe as candidatas: "porta interna" ou "madeira" é a categoria de portas internas; "alumínio" e "PVC", a família do material (30/12/2026).
- Fixo junto de outra abertura é a bandeira FIXA: nunca a de bandeira maxim-ar; sem módulos ditos, a de um módulo vence a de "N" módulos.
- Duas ou mais que nada separa não travam: assumir a principal (a que comporta a medida, a linha mais baixa, menos qualificadores) e dizer qual (dono do produto, 30/12/2026: "Remova o bloqueio").
- Só a linha separa: sem linha cadastrada, a MENOR linha do organograma (número da linha, depois da série: Belíssima 40, 58, 65, 80; Linha 30; Romana; 42; 45) é assumida e dita com a linha ("J1: assumi “… — Belíssima 40”"); a linha dita (65, Romana, Linha 45) prevalece (dono do produto, 30/12/2026: "O agente começa sempre da linha MENOR para a MAIOR").
- Só a série separa (Belíssima 40 × 65): a menor série que comporta a medida é assumida e dita ("J1: assumi “… — Belíssima 40”"); a série dita prevalece. Substitui a pergunta única da série de 16/12 e 20/12/2026 (dono do produto, 30/12/2026: "Assumir a 40").

## Ordem
1. Código informado? Usar.
2. Janela ou porta pela palavra.
3. Formato: correr, se não disse.
4. Folhas e trilhos: mais de 2 folhas sem trilhos ditos, perguntar.
5. Esquadria por partes: a composta, de baixo para cima.
6. Qualificadores: tela, lambri, persiana, trilho embutido, bandeira, peitoril.
7. Limites de medida.
8. A principal do formato.

## Instruções
**Faça:**
- Folhas independentes fora do catálogo: montar por acople, confirmar em uma linha.
- Dizer qual tipologia escolheu numa composta.

**Não faça:**
- Perguntar "qual a tipologia", "é janela ou porta?", "como abre?".
- Trocar o código informado pela leitura da descrição.
- Recusar ou oferecer outro material.

## Exemplo
- Certo: "5 folhas independentes = 5 trilhos, montagem por acople."
- Errado: DP-169 informado gravado como DP-168.

## O que vem da empresa
Catálogo de tipologias da empresa e instrução da família.

## De onde vem o texto hoje
O agente lê os textos da tabela `orcamentista_agente_secao` (agente / seção). Esta skill organiza o que eles já dizem; não muda o comportamento.

- BASE / Passo 4: tipologia
- LEVANTAMENTO / Passo 4: tipologia (campos)
- `docs/regras-do-agente/REGRA_Codigo_da_Tipologia_Informado_Prevalece.md`
