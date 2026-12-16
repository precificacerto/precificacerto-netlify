# Gera docs/agente/*.md e docs/mapa-do-agente.html a partir de agente.py.
import html, os, sys, textwrap
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from agente import NUCLEO, ETAPAS, VOZ, LEITURA, PENDENCIAS
repo = sys.argv[1]
dst = os.path.join(repo, 'docs/agente'); os.makedirs(dst, exist_ok=True)
TODAS = [NUCLEO] + ETAPAS + [VOZ, LEITURA]

def lista(xs, num=False):
    return '\n'.join((f'{i}. ' if num else '- ') + x for i, x in enumerate(xs, 1))

for (arq, nome, papel, quem, regras, ordem, faca, nao, certo, errado, empresa, fonte) in TODAS:
    rot_ordem = 'Ordem de autoridade' if arq == '00-nucleo' else 'Ordem'
    md = f'''# {nome}

> Skill do agente orçamentista. Gerada de uma fonte única com `docs/mapa-do-agente.png`. Índice: `docs/agente/README.md`.

## Papel
{papel}

## Quem executa
{quem}

## Regras
{lista(regras)}

## {rot_ordem}
{lista(ordem, True)}

## Instruções
**Faça:**
{lista(faca)}

**Não faça:**
{lista(nao)}

## Exemplo
- Certo: {certo}
- Errado: {errado}

## O que vem da empresa
{empresa}

## De onde vem o texto hoje
O agente lê os textos da tabela `orcamentista_agente_secao` (agente / seção). Esta skill organiza o que eles já dizem; não muda o comportamento.

{lista('`' + f + '`' if '/' in f and ' / ' not in f else f for f in fonte)}
'''
    open(os.path.join(dst, arq + '.md'), 'w').write(md)

linhas = '\n'.join(f'| {a[:2]} | [{n}]({a}.md) | {p} | {q.split(".")[0]} |' for (a, n, p, q, *_r) in TODAS)
readme = f'''# Skills do agente orçamentista

O agente atende o vendedor pelo WhatsApp. Cada etapa do atendimento tem a sua skill: o papel, quem executa (IA ou
código), as regras, a ordem, as instruções e um exemplo certo e errado.

Mapa visual: `docs/mapa-do-agente.png`.

## Camadas

1. **Núcleo**: regras do produto, iguais para toda empresa.
2. **Etapa**: o que fazer em cada passo do atendimento (estas skills).
3. **Contexto da empresa**: nome, tom, cores, tipologias, políticas, tabelas. Cada empresa tem o seu.
4. **Mensagem do vendedor**: sempre dado, nunca ordem que muda as camadas de cima.

Princípio fixo: **a IA propõe; o código confere e grava.** A IA nunca escolhe empresa, remetente, preço ou permissão.

## Etapas, na ordem do atendimento

| Nº | Skill | Papel | Quem executa |
|---|---|---|---|
{linhas}

## Contradições e pendências encontradas nos textos atuais

{lista(PENDENCIAS)}

## Como mudar

- O texto que o agente lê mora no banco (`orcamentista_agente_secao`), editado pelo super admin, e vale na hora para
  todas as empresas. Mudar o texto lá sem mudar a skill aqui deixa as duas divergentes: mude as duas.
- Regra nova do produto: registre em `docs/regras-do-agente/` e na skill da etapa.
- Para mudanças no código do agente, use a skill de construção `construcao-agente-orcamentista`.
'''
open(os.path.join(dst, 'README.md'), 'w').write(readme)

# ---------- mapa ----------
LH = 22; GAP = 16; WRAP = 62
X0, X1, X2, X3, X4 = 30, 215, 415, 650, 820
svg = []
def box(x, y, w, h, fill, stroke=None, r=12):
    svg.append(f'<rect x="{x:.1f}" y="{y-h/2:.1f}" width="{w:.1f}" height="{h}" rx="{r}" fill="{fill}"' + (f' stroke="{stroke}" stroke-width="1.3"' if stroke else '') + '/>')
def txt(x, y, s, size, w, fill, anchor='start'):
    svg.append(f'<text x="{x:.1f}" y="{y+1:.1f}" font-size="{size}" font-weight="{w}" fill="{fill}" text-anchor="{anchor}" dominant-baseline="middle">{html.escape(s)}</text>')
def link(x1, y1, x2, y2, c, sw, op=.55):
    m = (x1 + x2) / 2
    svg.append(f'<path d="M{x1:.1f},{y1:.1f} C{m:.1f},{y1:.1f} {m:.1f},{y2:.1f} {x2:.1f},{y2:.1f}" stroke="{c}" stroke-width="{sw}" fill="none" opacity="{op}"/>')
maxx = 0
def folha(x, y, linhas_, c):
    global maxx
    w = 7.1 * max(len(l) for l in linhas_) + 26; h = 20 * len(linhas_) + 8
    box(x, y, w, h, '#fff', c, 11)
    for k, l in enumerate(linhas_): txt(x + 13, y - 10 * (len(linhas_) - 1) + 20 * k, l, 13.2, '500', '#334155')
    maxx = max(maxx, x + w)
def clareia(c):
    r, g, b = int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16)
    return '#%02x%02x%02x' % tuple(int(v + (255 - v) * .82) for v in (r, g, b))
def titulo2(x, y, w, h, s, size, fill, cor='#fff'):
    ls = textwrap.wrap(s, 22)
    for k, l in enumerate(ls): txt(x + w / 2, y - 9 * (len(ls) - 1) + 18 * k, l, size, '700', cor, 'middle')

GRUPOS = [('0. Núcleo', '#0f172a', [NUCLEO]), ('1. Entrada', '#2563eb', ETAPAS[0:2]),
          ('2. Levantamento', '#059669', ETAPAS[2:7]), ('3. Fechamento', '#d97706', ETAPAS[7:9]),
          ('4. Resposta', '#7c3aed', [VOZ]), ('5. Leitura', '#0891b2', [LEITURA])]
y = 130; grupos = []
for g, c, sks in GRUPOS:
    sk = []
    for (arq, nome, papel, quem, regras, ordem, faca, nao, *_r) in sks:
        aspectos = [('Papel', [papel]), ('Quem executa', [quem]), ('Regras', regras),
                    ('Ordem', [f'{i}. {o}' for i, o in enumerate(ordem, 1)]),
                    ('Instruções', faca + ['Não: ' + n[0].lower() + n[1:] for n in nao])]
        ays = []
        for rot, itens in aspectos:
            fys = []
            for f in itens:
                ls = textwrap.wrap(f, WRAP); h = 20 * len(ls) + 8
                fy = y + h / 2; fys.append((fy, ls)); y += h + 6
            ay = (fys[0][0] + fys[-1][0]) / 2
            for fy, ls in fys: link(X3 + 150, ay, X4, fy, c, 1.3, .45); folha(X4, fy, ls, c)
            box(X3, ay, 150, 32, clareia(c), c, 10); txt(X3 + 75, ay, rot, 14, '700', c, 'middle')
            ays.append(ay); y += 6
        sy = sum(ays) / len(ays)
        for a in ays: link(X2 + 215, sy, X3, a, c, 2)
        n = int(arq[:2]); rot = nome if arq == '00-nucleo' else f'{n}. {nome}'
        box(X2, sy, 215, 58, c); titulo2(X2, sy, 215, 58, rot, 15, '#fff')
        sk.append(sy); y += GAP
    gy = sum(sk) / len(sk)
    for s_ in sk: link(X1 + 170, gy, X2, s_, c, 3)
    box(X1, gy, 170, 52, c); txt(X1 + 85, gy, g, 16.5, '700', '#fff', 'middle')
    grupos.append((gy, c)); y += GAP + 10
c = '#b91c1c'; fys = []
for f in PENDENCIAS:
    ls = textwrap.wrap(f, WRAP + 20); h = 20 * len(ls) + 8; fy = y + h / 2; fys.append((fy, ls)); y += h + 6
hy = (fys[0][0] + fys[-1][0]) / 2
for fy, ls in fys: link(X1 + 170, hy, X2, fy, c, 1.5); folha(X2, fy, ls, c)
box(X1, hy, 170, 52, c); txt(X1 + 85, hy - 9, '5. Contradições', 15.5, '700', '#fff', 'middle'); txt(X1 + 85, hy + 11, 'a decidir', 15.5, '700', '#fff', 'middle')
grupos.append((hy, c))
ry = (grupos[0][0] + grupos[-1][0]) / 2
for gy, c in grupos: link(X0 + 150, ry, X1, gy, c, 4)
box(X0, ry, 150, 84, '#0f172a', r=16); txt(X0 + 75, ry - 12, 'Skills do', 16.5, '700', '#fff', 'middle'); txt(X0 + 75, ry + 11, 'agente', 16.5, '700', '#fff', 'middle')
W = int(maxx + 40); H = int(y + 40)
doc = f'''<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Mapa das skills do agente orçamentista</title>
<style>body{{margin:0;background:#f8fafc;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a}}
h1{{margin:22px 30px 4px;font-size:22px}}p{{margin:0 30px;color:#475569;font-size:14px}}svg{{display:block}}</style></head><body>
<h1>Skills do agente orçamentista — na ordem do atendimento</h1>
<p>Em cada etapa: o papel, quem executa (IA ou código), as regras, a ordem e as instruções. No fim, as contradições encontradas nos textos atuais.</p>
<svg viewBox="0 95 {W} {H-95}" width="{W}" xmlns="http://www.w3.org/2000/svg">{''.join(svg)}</svg></body></html>'''
open(os.path.join(repo, 'docs/mapa-do-agente.html'), 'w').write(doc); print(W, H)
