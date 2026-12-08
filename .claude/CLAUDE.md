# Precifica Certo — instruções do projeto

- **Idioma:** português, com acentuação correta, em código, commits, PRs e respostas.
- **Regras:**
  - `.claude/rules/indice.md` é carregado sempre e tem uma linha por classe.
  - O texto de cada classe mora em `docs/regras/`, e é lido quando a classe se aplica, ou em `.claude/rules/` com `paths:`, e então carrega ao editar o código do domínio.
  - O que não vale mais está em `docs/regras/arquivo/`.
  - O teste `paridade-regras-e-indice` mantém as três coisas alinhadas.
- **Portões antes de empurrar — regime graduado (dono do produto, 04/11/2026).** Classifique a mudança
  e use só o rigor daquele nível; diga no começo de cada PR qual nível escolheu e por quê. Na dúvida
  entre dois níveis, suba. O CI do GitHub roda os portões completos de qualquer jeito: ele é a rede de
  segurança; o que muda é o que se roda localmente antes de abrir o PR.
  - **Nível 1** — texto, prompt, frase, rótulo, regra em `.md`: só as suítes dos arquivos tocados + `npm run check-tsc`.
    Sem mutações, sem harness, sem lint comparado, sem build.
  - **Nível 2** — código sem migração e sem tocar em preço, imposto ou gravação: suítes dos módulos
    afetados + `check-tsc` + lint dos arquivos tocados. Mutações só do trecho novo. Sem suíte completa.
  - **Nível 3** — migração, dinheiro (preço, custo, crédito, imposto), gravação de dado de conta, ou
    mudança que apaga algo. Localmente:
    - as suítes dos módulos afetados (e as que leem os mesmos textos ou fixtures);
    - `npm run check-tsc`, `npm run check-pricing-engine` e `npm run check-edge-imports`;
    - `next lint` dos arquivos tocados, comparado com a main por arquivo + regra + nível (`docs/regras/baseline-measurement.md`);
    - mutações do código novo e harness da migração.
    A suíte completa (`test:ci`, quatro fatias) e o `npm run build` ficam com o CI, que os roda e bloqueia o merge
    (dono do produto, 08/12/2026: acelerar a construção). CI vermelho se corrige antes do merge.
- **Commits:** convencionais (`feat:`, `fix:`, `test:`, `docs:`, `chore:`). Quando o comando pedir, o teste vermelho é commitado antes da correção.
- **Push** ao fim de cada etapa (`docs/regras/trabalho-que-vive-no-container.md`).
- **PR e merge:** o dono do produto deu autorização permanente (06/12/2026): o assistente liga o merge automático (squash) no PR que abre, em qualquer nível, e o merge entra quando o CI está verde. CI vermelho se corrige antes. A linha `-- AUTORIZADO-PO` das migrações destrutivas continua sendo só do dono do produto.
- **Banco de produção:** o assistente só lê. A migração entra pelo repositório e é aplicada pelo pipeline do GitHub Actions depois do merge com os portões verdes (decisão do dono do produto, 01/12/2026); `DROP`, `TRUNCATE`, `DELETE` e `ALTER ... DROP` exigem a linha `-- AUTORIZADO-PO` escrita por ele. O PR nomeia a migração (`.claude/rules/migracao.md`).
- **Estado externo** (schema, PR, deploy) é consultado na fonte antes de virar premissa.
- **O framework AIOS não é usado neste projeto:** agentes `@dev`/`@qa`, stories, `*comandos`, constitution. O texto antigo deste arquivo está em `docs/regras/arquivo/CLAUDE-aios.md`.
