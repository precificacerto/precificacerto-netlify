#!/usr/bin/env python3
"""Mutações da VIGÊNCIA DA REFORMA EM 01/03/2027 (Nota Conjunta RFB/CGIBS de 23/12/2026) e do PIS/COFINS sem data de fim (dono do
produto, 30/12/2026): o eixo de vigência e `colocacaoNaData` (matriz-fiscal.ts) e o IS na base do ICMS complementar (absorption.ts).
Cada mutação troca um trecho; as suítes dela têm de ficar vermelhas. Roda SOZINHA ou numa worktree (mutacao-na-arvore-de-trabalho.md).
Uso: python3 -B scripts/mutacoes/vigencia-da-reforma-1-de-marco.py  (os arquivos voltam ao original no fim, sempre)."""
import os, subprocess, sys

MAT, ABS = 'src/utils/matriz-fiscal.ts', 'src/utils/mrm-engine-v17/absorption.ts'
T = 'src/utils/__tests__/'
VIG = [T + 'vigencia-da-reforma-1-de-marco.test.ts', T + 'concordancia-da-matriz.test.ts']

# (nome, arquivo, de, para, suítes)
M = [
 ('V1 a cobrança volta a 01/01/2027', MAT, "export const INICIO_DA_COBRANCA_DA_REFORMA = '2027-03-01'", "export const INICIO_DA_COBRANCA_DA_REFORMA = '2027-01-01'", VIG),
 ('V2 o PIS/COFINS volta a terminar em 2026', MAT, "  PIS_COFINS: { ini: null, fim: null },", "  PIS_COFINS: { ini: null, fim: '2026-12-31' },", VIG),
 ('V3 o PIS/COFINS termina em 28/02/2027', MAT, "  PIS_COFINS: { ini: null, fim: null },", "  PIS_COFINS: { ini: null, fim: '2027-02-28' },", VIG),
 ('V4 o IS começa com a vigência antiga', MAT, "  IS: { ini: INICIO_DA_COBRANCA_DA_REFORMA, fim: null },", "  IS: { ini: '2027-01-01', fim: null },", VIG),
 ('V5 a CBS cobrada desde 2026', MAT, "  CBS: { ini: '2026-01-01', fim: null, cobranca: INICIO_DA_COBRANCA_DA_REFORMA },", "  CBS: { ini: '2026-01-01', fim: null },", VIG),
 ('V6 o IBS cobrado desde 2026', MAT, "  IBS: { ini: '2026-01-01', fim: null, cobranca: INICIO_DA_COBRANCA_DA_REFORMA },", "  IBS: { ini: '2026-01-01', fim: null },", VIG),
 ('V7 a célula perde a cobrança', MAT, "        cobrancaInicio: vig?.cobranca ?? null,", "        cobrancaInicio: null,", VIG),
 ('V8 a data não é conferida', MAT, "  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(data)) {", "  if (false) {", VIG),
 ('V9 o início da vigência não corta', MAT, "  if (c.vigenciaInicio !== null && data < c.vigenciaInicio) return 'INEXISTENTE'\n", "", VIG),
 ('V10 o início da vigência corta no próprio dia', MAT, "  if (c.vigenciaInicio !== null && data < c.vigenciaInicio) return 'INEXISTENTE'", "  if (c.vigenciaInicio !== null && data <= c.vigenciaInicio) return 'INEXISTENTE'", VIG),
 ('V11 o fim da vigência não corta', MAT, "  if (c.vigenciaFim !== null && data > c.vigenciaFim) return 'INEXISTENTE'\n", "", VIG),
 ('V12 o fim da vigência corta no próprio dia', MAT, "  if (c.vigenciaFim !== null && data > c.vigenciaFim) return 'INEXISTENTE'", "  if (c.vigenciaFim !== null && data >= c.vigenciaFim) return 'INEXISTENTE'", VIG),
 ('V13 o inexistente vira só destaque', MAT, "  if (colocacao !== 'INEXISTENTE' && c.cobrancaInicio !== null && data < c.cobrancaInicio) return 'SO_DESTAQUE'", "  if (c.cobrancaInicio !== null && data < c.cobrancaInicio) return 'SO_DESTAQUE'", VIG),
 ('V14 o dia da cobrança ainda é teste', MAT, "  if (colocacao !== 'INEXISTENTE' && c.cobrancaInicio !== null && data < c.cobrancaInicio) return 'SO_DESTAQUE'", "  if (colocacao !== 'INEXISTENTE' && c.cobrancaInicio !== null && data <= c.cobrancaInicio) return 'SO_DESTAQUE'", VIG),
 ('V15 nunca é só destaque', MAT, "  if (colocacao !== 'INEXISTENTE' && c.cobrancaInicio !== null && data < c.cobrancaInicio) return 'SO_DESTAQUE'\n", "", VIG),
 ('A1 o IS na base pela data antiga', ABS, "  const isVigente = (input.effective_date ?? '') >= INICIO_DA_COBRANCA_DA_REFORMA", "  const isVigente = (input.effective_date ?? '') >= '2027-01-01'", VIG),
 ('A2 o IS na base só depois do dia', ABS, "  const isVigente = (input.effective_date ?? '') >= INICIO_DA_COBRANCA_DA_REFORMA", "  const isVigente = (input.effective_date ?? '') > INICIO_DA_COBRANCA_DA_REFORMA", VIG),
 ('A3 o IS nunca na base', ABS, "  const isVigente = (input.effective_date ?? '') >= INICIO_DA_COBRANCA_DA_REFORMA", "  const isVigente = false", VIG),
]

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'harness'))
from trecho_unico import exigir_trecho_unico  # a mutação que não se aplica aborta com o código 3 (mutacao-que-nao-se-aplica.md)

orig = {a: open(a, encoding='utf-8').read() for a in {m[1] for m in M}}
exigir_trecho_unico((nome, [(arq, orig[arq], de, para)]) for nome, arq, de, para, _ in M)
jest = lambda suites: subprocess.run(['npx', 'jest', '--ci', *suites], capture_output=True, text=True)
vivas = []
try:
    for nome, arq, de, para, suites in M:
        open(arq, 'w', encoding='utf-8').write(orig[arq].replace(de, para))
        morta = jest(suites).returncode != 0
        open(arq, 'w', encoding='utf-8').write(orig[arq])
        print(f"{'morta' if morta else 'VIVA '}  {nome}", flush=True)
        if not morta: vivas.append(nome)
finally:
    for a, t in orig.items(): open(a, 'w', encoding='utf-8').write(t)
controle = jest(VIG).returncode == 0
print('controle (sem mutação):', 'verde' if controle else 'VERMELHO')
print(f'{len(M) - len(vivas)} de {len(M)} mortas' + (f'; vivas: {vivas}' if vivas else ''))
sys.exit(1 if vivas or not controle else 0)
