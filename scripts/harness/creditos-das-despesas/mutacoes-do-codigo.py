#!/usr/bin/env python3
"""Mutações do CÓDIGO novo da seção Créditos das despesas e da tela Créditos de impostos (28/12/2026): cada troca tem de derrubar uma das
suítes do seu grupo. Restaura o arquivo depois de cada uma; o trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar
suíte (mutacao-que-nao-se-aplica.md). Roda SOZINHO, numa worktree própria (mutacao-na-arvore-de-trabalho.md): o caminho do repositório é o da
cópia deste arquivo. Uso: python3 mutacoes-do-codigo.py [C1 C2 ...]."""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
T = 'src/utils/__tests__/'
T1 = [T+'creditos-das-despesas.test.ts']; T2 = [T+'creditos-das-despesas-tela.test.tsx']
CD = 'src/utils/creditos/credito-da-despesa.ts'; VD = 'src/utils/creditos/validacao-dos-creditos.ts'; DX = 'src/utils/creditos/documento-do-xml.ts'
DU = 'src/utils/creditos/duplicidade.ts'; QD = 'src/utils/creditos/quadro-de-creditos.ts'; SV = 'src/lib/creditos/creditos-servidor.ts'
PT = 'src/lib/creditos/porta-dos-creditos.ts'; DS = 'src/utils/creditos/documento-da-secao.ts'; SC = 'src/components/creditos/secao-creditos.component.tsx'
CI = 'src/page-parts/creditos/creditos-de-impostos.component.tsx'; AD = 'src/components/creditos/aviso-de-duplicidade.component.tsx'
CP = 'src/utils/estoque/condicao-de-pagamento.ts'
M = [
 ('C1 o CBS na entrada', CD, T1, "COFINS: 'ENTRADA', CBS: 'LIQUIDACAO', IBS: 'LIQUIDACAO' }", "COFINS: 'ENTRADA', CBS: 'ENTRADA', IBS: 'LIQUIDACAO' }"),
 ('C2 o ICMS de 2026 vira teste', CD, T1+T2, "return (tributo === 'CBS' || tributo === 'IBS') && !!emitidaEm", "return !!emitidaEm"),
 ('C3 o PIS lido na bandeira do ICMS', CD, T1, "PIS: 'PIS_COFINS', COFINS: 'PIS_COFINS'", "PIS: 'ICMS', COFINS: 'PIS_COFINS'"),
 ('C4 o vedado nao e recusado', CD, T1, "    if (vedados.length) return", "    if (false) return"),
 ('C5 a previa sem a sobra na ultima', CD, T1+T2, "const f = i === parcelas.length - 1 ?", "const f = false ?"),
 ('C6 o IS sem a recusa nomeada', VD, T1, "    if ('IS' in v) return { ok: false, erro: RECUSA_DO_IS }\n", "\n"),
 ('C7 o corpo aceita o tenant', VD, T1, "campos(corpo, ['contaId', 'documento', 'estoqueNotaId', 'anexo'], 'corpo')", "campos(corpo, ['contaId', 'documento', 'estoqueNotaId', 'anexo', 'tenant_id'], 'corpo')"),
 ('C8 o anexo pelo nome', VD, T1, "    const extensao = extensaoDoAnexo(bytes)\n", "    const extensao = extensaoDoAnexo(bytes) ?? 'pdf'\n"),
 ('C9 a entrada no futuro passa', VD, T1, "    if (dataEntrada > hoje) return", "    if (false) return"),
 ('C10 o NF3e sem o nome', DX, T1, "    if (outro) return", "    if (false) return"),
 ('C11 o ICMS do CST 60 sugerido', DX, T1, "const icmsOk = t.icmsCst ? cstIcmsGeraCredito(t.icmsCst) !== false : true", "const icmsOk = true"),
 ('C12 o mesmo CNPJ nao pesa', DU, T1+T2, "if (ident.cnpj && c.referencia?.cnpj === ident.cnpj)", "if (false)"),
 ('C13 o numero vazio casa tudo', CP, T1, "const numero = semZeros ? new RegExp(`(^|[^0-9])0*${semZeros}([^0-9]|$)`) : null", "const numero = new RegExp(`(^|[^0-9])0*${semZeros}([^0-9]|$)`)"),
 ('C14 o saldo nao acumula', QD, T1, "            saldo = disponivel\n", "            saldo = inicial\n"),
 ('C15 o estornado sem mes', QD, T1, "l.status === 'ESTORNADO' && l.competencia?.slice(0, 7) === mes).reduce", "l.status === 'ESTORNADO').reduce"),
 ('C16 a matriz nao confere no servidor', SV, T1, "        if ('recusa' in conferido) return", "        if (false) return"),
 ('C17 o XML de outra empresa passa', SV, T1, "if (d.destinatarioCnpj && cnpjDaEmpresa && d.destinatarioCnpj !== cnpjDaEmpresa) {", "if (false) {"),
 ('C18 o anexo fica orfao', SV, T1, "        if (anexo) await supabaseAdmin.storage.from(BUCKET_DOS_ANEXOS).remove([anexo])\n", "\n"),
 ('C19 a gravacao so pede ver', PT, T1, "const pode = acesso === 'ver' ?", "const pode = acesso !== 'nada' ?"),
 ('C20 a ligada aparece sem documento', SV, T1, "return l.filter((x) => !comDocumento.has(String(x.id))).map", "return l.filter(() => true).map"),
 ('C21 a nota de compra antiga aparece sem documento', SV, T1, ".is('reversal_of_entry_id', null).is('purchase_invoice_id', null)", ".is('reversal_of_entry_id', null)"),
 ('C22 a conta de outra empresa e lida', SV, T1, ".eq('tenant_id', tenantId).eq('id', contaId).eq('type', 'EXPENSE')", ".eq('id', contaId).eq('type', 'EXPENSE')"),
 ('C23 sem documento abre as linhas', DS, T2, "export const linhasHabilitadas = (d: DocumentoDaSecao) => d.modo === 'MANUAL' || d.modo === 'XML'", "export const linhasHabilitadas = (d: DocumentoDaSecao) => !!d"),
 ('C24 o vedado fica aberto', SC, T2, "const desabilitada = !habilitadas || l.vedado", "const desabilitada = !habilitadas"),
 ('C25 o aviso some', SC, T2, "type=\"warning\" showIcon message={AVISO_SEM_DOCUMENTO} description={AVISO_DEVERIA_HAVER_NOTA}", "type=\"warning\" showIcon message=\"\" description={AVISO_DEVERIA_HAVER_NOTA}"),
 ('C26 2026 sem a marca na tela', CI, T2, "const tem2026 = quadro.anoTesteNoPeriodo.length > 0", "const tem2026 = false && quadro.anoTesteNoPeriodo.length > 0"),
 ('C27 o clique nao mostra a origem', CI, T2, "linhas={aberto.map((id) => porId.get(id)).filter((l): l is LinhaComOrigem => !!l)}", "linhas={[]}"),
 ('C28 o vinculo esquece que ja tem documento', AD, T2, "jaTemDocumento: !!alvo.referencia })", "jaTemDocumento: false })"),
]
vivas = []
SO = sys.argv[1:]
lista = [m for m in M if not SO or m[0].split(' ')[0] in SO]
for nome, arq, testes, de, para in lista:
    n = (R/arq).read_text().count(de)
    if n != 1: print(f'{nome}: TRECHO APARECE {n} VEZES — ABORTA'); sys.exit(3)
for nome, arq, testes, de, para in lista:
    p = R/arq; orig = p.read_text()
    p.write_text(orig.replace(de, para))
    try:
        r = subprocess.run(['npx', 'jest', '--silent', *testes], cwd=R, capture_output=True, text=True).returncode
    finally:
        p.write_text(orig)
    print(f"{nome}: {'MORTA' if r else 'SOBREVIVEU'}", flush=True)
    if not r: vivas.append(nome)
print('SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
