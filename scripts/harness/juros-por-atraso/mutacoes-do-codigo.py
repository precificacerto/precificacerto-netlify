#!/usr/bin/env python3
"""Mutações do CÓDIGO novo dos juros por atraso (29/12/2026): cada troca tem de derrubar uma das suítes do seu grupo. Restaura o arquivo depois
de cada uma; o trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar suíte (mutacao-que-nao-se-aplica.md). Roda SOZINHO,
numa worktree própria (mutacao-na-arvore-de-trabalho.md): o caminho do repositório é o da cópia deste arquivo. Uso: python3 mutacoes-do-codigo.py [K1 K2 ...]."""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
T = 'src/utils/__tests__/'
T1 = [T+'juros-por-atraso.test.ts']; T2 = [T+'juros-por-atraso-tela.test.tsx']; T3 = [T+'o-payload-da-baixa.test.ts']
JA = 'src/utils/juros-por-atraso.ts'; RT = 'src/pages/api/cash-entries/pagamento-com-juros.ts'; SV = 'src/lib/creditos/creditos-servidor.ts'
CJ = 'src/components/cashflow/campo-dos-juros.component.tsx'
M = [
 ('K1 juros vazio vai a rota', JA, T1, "if (valorDosJuros === null || !aceitaJuros(conta)) return", "if (!aceitaJuros(conta)) return"),
 ('K2 juros zero conta como juros', JA, T1, "if (!Number.isFinite(n) || n <= 0) return null", "if (!Number.isFinite(n) || n < 0) return null"),
 ('K3 a conta de juros recebe juros', JA, T1+T2, "return e.origin_type !== ORIGEM_DOS_JUROS && e.origin_type !== 'ESTORNO'", "return e.origin_type !== 'ESTORNO'"),
 ('K4 a receita recebe juros', JA, T1+T2, "if (!e || e.type !== 'EXPENSE' || e.is_active === false || e.reversed_at) return false", "if (!e || e.is_active === false || e.reversed_at) return false"),
 ('K5 os juros entram no valor da parcela', JA, T1, "valor: baixa.corrigirValor ? baixa.corrigirValor.para : null,", "valor: baixa.corrigirValor ? baixa.corrigirValor.para + valorDosJuros : null,"),
 ('K6 o vencimento recebe a data do pagamento', JA, T1, "vencimento: baixa.reagendar ? baixa.reagendar.para : null,", "vencimento: baixa.reagendar ? baixa.reagendar.para : baixa.pagoEm,"),
 ('K7 a data no futuro passa', JA, T1, "    if (c.pagoEm > hoje) return", "    if (false) return"),
 ('K8 o corpo aceita o tenant', JA, T1, "const permitidos = ['contaId', 'pagoEm', 'forma', 'valor', 'vencimento', 'juros']", "const permitidos = ['contaId', 'pagoEm', 'forma', 'valor', 'vencimento', 'juros', 'tenant_id']"),
 ('K9 meio centavo passa', JA, T1, "c.juros <= 0 || !centavos(c.juros)) {", "c.juros <= 0) {"),
 ('K10 o atraso com o sinal trocado', JA, T1+T2, "return Math.round((b - a) / 86_400_000)", "return Math.round((a - b) / 86_400_000)"),
 ('K11 outra categoria', JA, T1, "export const CATEGORIA_DOS_JUROS = CATEGORIA_JUROS", "export const CATEGORIA_DOS_JUROS = 'Juros e multas'"),
 ('K12 outro grupo', JA, T1, "export const GRUPO_DOS_JUROS = 'DESPESA_FINANCEIRA'", "export const GRUPO_DOS_JUROS = 'DESPESA_VARIAVEL'"),
 ('K13 o caminho sem juros perde o payload de sempre', JA, T1+T3, "return { caminho: 'DIRETO', payload: montarPayloadDaBaixa(baixa) }", "return { caminho: 'DIRETO', payload: { paid_date: baixa.pagoEm } }"),
 ('K14 a recusa duplicada vira 500', RT, T1, "if (codigo === '22023' || codigo === '23505') return", "if (codigo === '22023') return"),
 ('K15 sem a migracao vira 500', RT, T1, "if (codigo === 'PGRST202' || codigo === '42883') return", "if (false) return"),
 ('K16 o tenant do corpo', RT, T1, "            p_tenant: caller.tenant_id,", "            p_tenant: 'x',"),
 ('K17 o autor perdido', RT, T1, "            p_por: caller.user_id,", "            p_por: null,"),
 ('K18 a conta de juros recebe documento', SV, T1, "    if (ehLancamentoDeJuros(origem)) return", "    if (false) return"),
 ('K19 a conta de juros mostra o campo', CJ, T2, "    if (ehLancamentoDeJuros(conta)) {", "    if (false) {"),
 ('K20 os juros ja lancados somem', CJ, T2, "    if (jaLancados && jaLancados.length > 0) {", "    if (false) {"),
 ('K21 apagar o campo grava zero', CJ, T2, "onChange(v === null || v === undefined ? null : Number(v))", "onChange(v === null || v === undefined ? 0 : Number(v))"),
 ('K22 o atraso some da tela', CJ, T2, "            {atraso && <div", "            {false && <div"),
]
SO = sys.argv[1:]
lista = [m for m in M if not SO or m[0].split(' ')[0] in SO]
for nome, arq, _, de, _p in lista:
    n = (R/arq).read_text().count(de)
    if n != 1: print(f'{nome}: TRECHO APARECE {n} VEZES em {arq} — ABORTA'); sys.exit(3)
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
