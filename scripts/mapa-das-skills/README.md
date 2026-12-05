# Gerador das skills e dos mapas mentais

Fonte única de duas coisas:

| Fonte | O que gera |
|---|---|
| `dados.py` | a seção "Resumo" de cada skill `.claude/skills/construcao-*` e `docs/mapa-das-skills.{html,png}` |
| `agente.py` | as skills do agente em `docs/agente/` e `docs/mapa-do-agente.{html,png}` |

Para mudar: edite `dados.py` ou `agente.py` e rode `bash scripts/mapa-das-skills/gerar.sh`. Nunca edite as saídas à mão.
Precisa de Python 3 e do Playwright com o Chromium (as imagens).

O texto que o agente lê no atendimento mora no banco (`orcamentista_agente_secao`), não aqui: `agente.py` descreve esse
texto por passo. Mudou um, mude o outro.
