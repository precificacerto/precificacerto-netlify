#!/usr/bin/env python3
"""Mutações do CÓDIGO novo do teste até 28/02/2027 (30/12/2026): cada troca tem de derrubar uma das suítes do seu grupo. Restaura o arquivo depois de
cada uma; o trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar suíte (mutacao-que-nao-se-aplica.md). Roda SOZINHO, numa
worktree própria (mutacao-na-arvore-de-trabalho.md): o caminho do repositório é o da cópia deste arquivo. Uso: python3 mutacoes-do-codigo.py [C1 ...]."""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
T = 'src/utils/__tests__/'
TT = [T+'teste-ate-fevereiro-2027.test.tsx']; TA = TT + [T+'creditos-das-despesas.test.ts', T+'creditos-das-despesas-tela.test.tsx']
TR = 'src/utils/creditos/teste-da-reforma.ts'; CD = 'src/utils/creditos/credito-da-despesa.ts'; NA = 'src/utils/creditos/creditos-das-notas-antigas.ts'
CI = 'src/page-parts/creditos/creditos-de-impostos.component.tsx'; SC = 'src/components/creditos/secao-creditos.component.tsx'
CM = 'src/components/cashflow/campo-da-multa.component.tsx'; PV = 'src/utils/estoque/previa-da-nota.ts'
TF = [T+'teste-fora-da-dre-e-do-hub.test.ts']; CP = 'src/utils/custo-produtos-no-dre.ts'; DR = 'src/utils/dre-ano-entradas.ts'; HE = 'src/utils/hub-engine.ts'
DF = 'src/pages/dfc/index.tsx'; LD = 'src/utils/creditos/creditos-do-livro-na-dre.ts'; CS = 'src/lib/creditos/creditos-servidor.ts'
M = [
 ('C1 o fim inclui o inicio da cobranca', TR, TA, "    return dia >= INICIO_DO_TESTE_DA_REFORMA && dia < INICIO_DA_COBRANCA_DA_REFORMA", "    return dia >= INICIO_DO_TESTE_DA_REFORMA && dia <= INICIO_DA_COBRANCA_DA_REFORMA"),
 ('C2 sem o inicio do teste', TR, TA, "    return dia >= INICIO_DO_TESTE_DA_REFORMA && dia < INICIO_DA_COBRANCA_DA_REFORMA", "    return dia < INICIO_DA_COBRANCA_DA_REFORMA"),
 ('C3 o inicio exclusivo', TR, TA, "    return dia >= INICIO_DO_TESTE_DA_REFORMA && dia < INICIO_DA_COBRANCA_DA_REFORMA", "    return dia > INICIO_DO_TESTE_DA_REFORMA && dia < INICIO_DA_COBRANCA_DA_REFORMA"),
 ('C4 o fim no ano de 2026', TR, TA, "    return dia >= INICIO_DO_TESTE_DA_REFORMA && dia < INICIO_DA_COBRANCA_DA_REFORMA", "    return dia >= INICIO_DO_TESTE_DA_REFORMA && dia < '2027-01-01'"),
 ('C5 a vespera vira o proprio dia', TR, TA, "    d.setUTCDate(d.getUTCDate() - 1)\n", "\n"),
 ('C6 o formato nao conferido', TR, TA, "    if (!data || !/^\\d{4}-\\d{2}-\\d{2}/.test(data)) return false", "    if (!data) return false"),
 ('C7 a secao volta ao ano', CD, TA, "    return (tributo === 'CBS' || tributo === 'IBS') && dentroDoTesteDaReforma(emitidaEm)", "    return (tributo === 'CBS' || tributo === 'IBS') && !!emitidaEm && emitidaEm.slice(0, 4) === '2026'"),
 ('C8 a secao marca o ICMS', CD, TA, "    return (tributo === 'CBS' || tributo === 'IBS') && dentroDoTesteDaReforma(emitidaEm)", "    return dentroDoTesteDaReforma(emitidaEm)"),
 ('C9 as notas antigas voltam ao ano', NA, TA, "anoTeste: NA_LIQUIDACAO.has(tributo) && dentroDoTesteDaReforma(c.vencimento),", "anoTeste: NA_LIQUIDACAO.has(tributo) && c.vencimento.slice(0, 4) === '2026',"),
 ('C11 o quadro volta ao ano', CI, TA, "quadro.linhas.some((l) => dentroDoTesteDaReforma(`${l.mes}-01`))", "quadro.linhas.some((l) => l.mes.startsWith('2026'))"),
 ('C12 o quadro sempre avisa', CI, TA, "quadro.linhas.some((l) => dentroDoTesteDaReforma(`${l.mes}-01`))", "quadro.linhas.length > 0"),
 ('C13 o aviso do quadro volta a 2026', CI, TA, "message={`O CBS e o IBS estão em teste até ${FIM_DO_TESTE_DA_REFORMA_NA_TELA}", "message={`2026 é o ano de teste ${FIM_DO_TESTE_DA_REFORMA_NA_TELA}"),
 ('C14 a secao com o prefixo 2026', SC, TA, '<Tag key="t" color="gold">{ROTULO_ANO_DE_TESTE}</Tag>', '<Tag key="t" color="gold">2026: {ROTULO_ANO_DE_TESTE}</Tag>'),
 ('C15 o resumo diz 2026', CM, TA, "CBS/IBS em teste desta parcela: {formatBRL(resumo.anoDeTeste)} (teste até {FIM_DO_TESTE_DA_REFORMA_NA_TELA}", "CBS/IBS de 2026 desta parcela: {formatBRL(resumo.anoDeTeste)} (teste até {FIM_DO_TESTE_DA_REFORMA_NA_TELA}"),
 ('C16 o aviso da nota diz 2026', PV, TA, "(até ${FIM_DO_TESTE_DA_REFORMA_NA_TELA}, em teste, sem efeito)", "(em 2026, ano de teste, sem efeito)"),
 ('C17 o rotulo sem a data', CD, TA, "export const ROTULO_ANO_DE_TESTE = `teste até ${FIM_DO_TESTE_DA_REFORMA_NA_TELA}, sem efeito`", "export const ROTULO_ANO_DE_TESTE = 'ano de teste, sem efeito'"),
 # rodada 2 (30/12/2026, "Tirar da DRE e Hub"): o CBS/IBS em teste não abate custo em lugar nenhum
 ('D1 o teste abate (a funcao)', CP, TF, "  if (!dentroDoTesteDaReforma(vencimento)) return tributos\n", "  return tributos\n"),
 ('D2 o teste zera tambem o ICMS', CP, TF, "  return { ...tributos, cbs: tributos.cbs == null ? tributos.cbs : 0, ibs: tributos.ibs == null ? tributos.ibs : 0 }", "  return { ...tributos, icms: 0, cbs: tributos.cbs == null ? tributos.cbs : 0, ibs: tributos.ibs == null ? tributos.ibs : 0 }"),
 ('D3 o teste so zera o CBS', CP, TF, "  return { ...tributos, cbs: tributos.cbs == null ? tributos.cbs : 0, ibs: tributos.ibs == null ? tributos.ibs : 0 }", "  return { ...tributos, cbs: tributos.cbs == null ? tributos.cbs : 0 }"),
 ('D4 a DRE sem a regra', DR, TF, "      }, entry.due_date)\n", "      }, null)\n"),
 ('D5 o Hub do periodo sem a regra', HE, TF, "o Hub do período\n            const tributos: TributosDaCompra = semCbsIbsEmTeste({\n              icms: entry.valor_icms, pis: entry.valor_pis, cofins: entry.valor_cofins,\n              ipi: entry.valor_ipi, cbs: entry.valor_cbs, ibs: entry.valor_ibs,\n            }, vencimento)", "o Hub do período\n            const tributos: TributosDaCompra = semCbsIbsEmTeste({\n              icms: entry.valor_icms, pis: entry.valor_pis, cofins: entry.valor_cofins,\n              ipi: entry.valor_ipi, cbs: entry.valor_cbs, ibs: entry.valor_ibs,\n            }, null)"),
 ('D6 o Hub do mes anterior sem a regra', HE, TF, "o Hub do mês anterior\n            const tributos: TributosDaCompra = semCbsIbsEmTeste({\n              icms: entry.valor_icms, pis: entry.valor_pis, cofins: entry.valor_cofins,\n              ipi: entry.valor_ipi, cbs: entry.valor_cbs, ibs: entry.valor_ibs,\n            }, vencimento)", "o Hub do mês anterior\n            const tributos: TributosDaCompra = semCbsIbsEmTeste({\n              icms: entry.valor_icms, pis: entry.valor_pis, cofins: entry.valor_cofins,\n              ipi: entry.valor_ipi, cbs: entry.valor_cbs, ibs: entry.valor_ibs,\n            }, null)"),
 ('D7 a Analise Financeira sem a regra', DF, TF, "semCbsIbsEmTeste({ cbs: entry.valor_cbs, ibs: entry.valor_ibs }, entry.due_date)", "semCbsIbsEmTeste({ cbs: entry.valor_cbs, ibs: entry.valor_ibs }, null)"),
 ('D8 a Analise Financeira: o por fora sem a regra', DF, TF, "(Number(entry.valor_ipi) || 0) + (Number(cbsReal) || 0) + (Number(ibsReal) || 0)\n      }", "(Number(entry.valor_ipi) || 0) + (Number(entry.valor_cbs) || 0) + (Number(entry.valor_ibs) || 0)\n      }"),
 ('D9 o livro ignora a marca', LD, TF, "    if (l.anoTeste) return null\n", "\n"),
 ('D10 a rota nao le a marca', CS, TF, "select('id, tributo, valor, status, competencia, cash_entry_id, ano_teste')", "select('id, tributo, valor, status, competencia, cash_entry_id')"),
 ('D11 a rota inventa a marca', CS, TF, "            anoTeste: x.ano_teste === true,\n", "            anoTeste: false,\n"),
]
SO = sys.argv[1:]
faltas = [(nome, arq, (R/arq).read_text().count(de)) for nome, arq, _, de, _p in M if (R/arq).read_text().count(de) != 1]
if faltas:
    for nome, arq, n in faltas: print(f'{nome}: TRECHO APARECE {n} VEZES em {arq} — ABORTA')
    sys.exit(3)
lista = [m for m in M if not SO or m[0].split(' ')[0] in SO]
vivas = []
for nome, arq, suites, de, para in lista:
    alvo = R/arq; original = alvo.read_text()
    try:
        alvo.write_text(original.replace(de, para))
        r = subprocess.run(['npx', 'jest', '--silent', *suites], cwd=R, capture_output=True, text=True)
        estado = 'MORTA' if r.returncode else 'SOBREVIVEU'
    finally:
        alvo.write_text(original)
    print(f'{nome}: {estado}', flush=True)
    if not r.returncode: vivas.append(nome)
print('SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
