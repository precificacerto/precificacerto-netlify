#!/bin/bash
# Gera, de uma fonte única, as skills e os mapas mentais:
#   dados.py  -> seção "Resumo" das skills .claude/skills/construcao-*  + docs/mapa-das-skills.{html,png}
#   agente.py -> docs/agente/*.md                                       + docs/mapa-do-agente.{html,png}
# Mude o texto em dados.py ou agente.py e rode este script; nunca edite as saídas à mão.
set -e
S=$(cd "$(dirname "$0")" && pwd); R=$(cd "$S/../.." && pwd)
python3 "$S/resumo.py" "$R" "$S"
W=$(python3 "$S/mapa_das_skills.py" "$R/docs/mapa-das-skills.html" "$S" | cut -d' ' -f1); node "$S/foto.js" "$R/docs/mapa-das-skills.html" "$R/docs/mapa-das-skills.png" "$W"
W=$(python3 "$S/agente_gera.py" "$R" | cut -d' ' -f1); node "$S/foto.js" "$R/docs/mapa-do-agente.html" "$R/docs/mapa-do-agente.png" "$W"
echo "gerado: skills de construção, docs/agente e os dois mapas"
