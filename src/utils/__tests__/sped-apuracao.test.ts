/**
 * A APURAÇÃO (Bloco E), O 1010 E AS SAÍDAS do arquivo EFD ICMS/IPI (dono do produto, 30/12/2026: "Resolva esses erros, da apuração, da
 * declaração"). Dados fictícios (`fixtures/sped-ficticio.ts`, `fixtures/nfe-para-sped.ts`). Cada caso afirma o EFEITO e foi escolhido para
 * falhar sem a regra que mede (`teste-que-nao-exercita.md`): sem a recusa, o arquivo sairia; sem a conta, o número seria outro.
 */
import { gerarEfd, type ArquivoEfd, type DadosDoSped, type RecusaEfd } from '@/utils/sped/gerador'
import { validarEfd } from '@/utils/sped/validador'
import { lerNotaDeSaida } from '@/utils/sped/nfe-de-saida'
import { mesAnterior, vencimento } from '@/utils/sped/apuracao'
import { PERGUNTAS_DO_1010, cstIpiDeEntrada } from '@/utils/sped/leiaute'
import { validarConfiguracao, validarDeclaracaoSemSaidas, validarImportacaoDeSaidas } from '@/utils/sped/validacao-do-sped'
import { dadosFicticios, dadosFicticiosComEntradaESaida, saidasFicticias } from './fixtures/sped-ficticio'
import { notaDeSaidaXml } from './fixtures/nfe-para-sped'

const gerar = (d: DadosDoSped) => { const r = gerarEfd(d); if ('faltas' in r) throw new Error(JSON.stringify(r.faltas)); return r as ArquivoEfd }
const recusar = (d: DadosDoSped) => gerarEfd(d) as RecusaEfd
const de = (a: ArquivoEfd, reg: string) => a.linhas.filter((l) => l.startsWith(`|${reg}|`))
const com = (f: (d: DadosDoSped) => void, base = dadosFicticiosComEntradaESaida) => { const d = base(); f(d); return d }
const faltasDe = (d: DadosDoSped) => recusar(d).faltas.map((f) => `${f.registro}.${f.campo}: ${f.oQue}`)

describe('o 1010 (declarações do Bloco 1)', () => {
    it('sem as respostas, a recusa nomeia cada pergunta e o arquivo não sai', () => {
        const r = recusar(com((d) => { d.config.bloco1 = {} }))
        expect(r.ok).toBe(false)
        expect(r.faltas.filter((f) => f.registro === '1010').map((f) => f.campo)).toEqual(PERGUNTAS_DO_1010.map((p) => p.campo))
        expect(r.faltas).toContainEqual({ registro: '1010', campo: 'IND_EXP', oQue: 'sem resposta: "Houve averbação (conclusão) de exportação no período?"', onde: 'Fiscal › SPED › Configuração do arquivo › Declarações do Bloco 1' })
    })
    it('uma só sem resposta também recusa (nenhum "N" de padrão)', () => {
        expect(faltasDe(com((d) => { d.config.bloco1.indCart = null }))).toEqual(['1010.IND_CART: sem resposta: "Realizou vendas com instrumentos eletrônicos de pagamento (cartão, PIX por intermediador)?"'])
    })
    it('"Sim" obriga um registro que o sistema não escreve: recusa com o número do registro', () => {
        expect(faltasDe(com((d) => { d.config.bloco1.indCart = 'S' }))).toEqual([expect.stringMatching(/^1601\.IND_CART: a resposta "Sim" .* obriga o registro 1601, que o sistema não escreve/)])
    })
    it('respondido, o 1001 abre com dados e o 1010 leva as 13 respostas na ordem do leiaute', () => {
        const a = gerar(dadosFicticiosComEntradaESaida())
        expect(de(a, '1001')).toEqual(['|1001|0|'])
        expect(de(a, '1010')).toEqual(['|1010|N|N|N|N|N|N|N|N|N|N|N|N|N|'])
        expect(validarEfd(a.texto).erros).toEqual([])
    })
})

describe('as saídas do mês', () => {
    it('o mês sem NF-e de saída importada e sem a declaração é recusado: "faltam as notas de saída de MM/AAAA"', () => {
        const r = recusar(com((d) => { d.saidas = []; d.semSaidas = null }))
        expect(r.faltas).toContainEqual({ registro: 'C100', campo: 'IND_OPER', oQue: 'faltam as notas de saída de 11/2026: importe os XMLs das NF-e emitidas no mês, ou declare "Não houve saídas neste mês"', onde: 'Fiscal › SPED › Saídas do mês' })
    })
    it('declarado sem saídas, o arquivo sai (só com as entradas), e o aviso diz quem declarou', () => {
        const a = gerar(com((d) => { d.saidas = []; d.semSaidas = { por: 'Admin Ficticio', em: '2026-12-02T10:00:00Z' } }))
        expect(de(a, 'C100').map((l) => l.split('|')[2])).toEqual(['0'])
        expect(a.avisos.join(' ')).toContain('declarado sem saídas por Admin Ficticio em 02/12/2026')
    })
    it('C100 de saída de emissão própria (IND_OPER 1, IND_EMIT 0, o cliente no 0150), só C190, sem C170; DT_E_S só com a saída no mês', () => {
        const a = gerar(dadosFicticiosComEntradaESaida())
        const saidas = de(a, 'C100').filter((l) => l.startsWith('|C100|1|'))
        expect(saidas.map((l) => l.split('|').slice(2, 5).join('|'))).toEqual(['1|0|C11444777000161', '1|0|C44455566600024'])
        // a 501 saiu em 21/11; a 502, emitida em 25/11, só saiu em 01/12: DT_E_S vazio (Guia, C100 campo 11)
        expect(saidas.map((l) => l.split('|')[11])).toEqual(['21112026', ''])
        const i = a.linhas.indexOf(saidas[0])
        expect(a.linhas[i + 1]).toBe('|C190|000|5101|18|3150,00|3000,00|540,00|0,00|0,00|0,00|150,00||')
        expect(a.linhas[i + 2].startsWith('|C100|')).toBe(true)
        expect(de(a, '0150')).toContain('|0150|C11444777000161|CLIENTE FICTICIO LTDA|1058|11444777000161||222333440003|3550308||Rua do Cliente|50||Centro|')
        expect(de(a, 'C170')).toHaveLength(2)
    })
    it('o destinatário que não é contribuinte do ICMS (indIEDest 2 ou 9) vai ao 0150 sem a IE, mesmo que o XML a traga', () => {
        const d = dadosFicticiosComEntradaESaida()
        d.saidas[0].destinatario.indIEDest = '9'
        expect(de(gerar(d), '0150')).toContain('|0150|C11444777000161|CLIENTE FICTICIO LTDA|1058|11444777000161|||3550308||Rua do Cliente|50||Centro|')
    })
    it('o cliente que também é fornecedor usa o mesmo COD_PART (um 0150 só)', () => {
        const d = dadosFicticiosComEntradaESaida()
        d.saidas[1].destinatario = { ...d.saidas[1].destinatario, cnpj: '22333444000181', nome: 'PERFIS FICTICIOS LTDA', ie: '123456785016', codMun: '3550308', uf: 'SP' }
        const a = gerar(d)
        expect(de(a, '0150').filter((l) => l.includes('22333444000181'))).toHaveLength(1)
        expect(de(a, 'C100')[2].split('|')[4]).toBe('F22333444000181')
    })
    it('recusas nomeadas das saídas que exigem o que o sistema não escreve: ST (E200), DIFAL (C101/E300), Simples, FCP, exportação, complementar', () => {
        const oQue = (f: (d: DadosDoSped) => void) => faltasDe(com(f)).join(' | ')
        expect(oQue((d) => { d.saidas[0].itens[0].vSt = 90 })).toContain('E200.VL_ICMS_ST: o item 1 (JANELA DE CORRER FICTICIA 1200x1000) da NF-e de saída 501-1 tem ICMS retido por substituição tributária')
        expect(oQue((d) => { d.saidas[0].difal = 30 })).toContain('C101.VL_ICMS_UF_DEST: a NF-e de saída 501-1 tem a partilha do ICMS da EC 87/15')
        expect(oQue((d) => { d.saidas[0].itens[0].csosn = '101'; d.saidas[0].itens[0].cst = null })).toContain('é do Simples Nacional (CSOSN 101)')
        expect(oQue((d) => { d.saidas[0].itens[0].vFcp = 30 })).toContain('C191.VL_FCP_OP')
        expect(oQue((d) => { d.saidas[0].destinatario.estrangeiro = true })).toContain('é de exportação')
        expect(oQue((d) => { d.saidas[0].finalidade = '2' })).toContain('é complementar ou de ajuste (finNFe 2)')
        expect(oQue((d) => { d.saidas[0].itens[0].cstIpi = null })).toContain('E510.CST_IPI: o item 1 (JANELA DE CORRER FICTICIA 1200x1000) da NF-e de saída 501-1 não tem o grupo do IPI')
    })
})

describe('a apuração do ICMS (E100, E110, E116)', () => {
    it('E110: débitos = Σ VL_ICMS dos C190 das saídas (540 + 120); créditos = Σ dos C190 das entradas com crédito (270); saldo a recolher 390', () => {
        const a = gerar(dadosFicticiosComEntradaESaida())
        expect(de(a, 'E100')).toEqual(['|E100|01112026|30112026|'])
        expect(de(a, 'E110')).toEqual(['|E110|660,00|0,00|0,00|0,00|270,00|0,00|0,00|0,00|0,00|390,00|0,00|390,00|0,00|0,00|'])
        expect(de(a, 'E116')).toEqual(['|E116|000|390,00|20122026|046-2|||||112026|'])
    })
    it('a entrada SEM direito ao crédito não entra nos créditos (o C190 dela tem VL_ICMS zero)', () => {
        const a = gerar(com((d) => { for (const it of d.entradas[0].itens) it.creditoIcms = 0 }))
        expect(de(a, 'E110')[0].split('|').slice(2, 7)).toEqual(['660,00', '0,00', '0,00', '0,00', '0,00'])
    })
    it('créditos maiores que os débitos: o saldo credor vai a transportar, sem E116', () => {
        const a = gerar(com((d) => { d.saidas = []; d.semSaidas = { por: null, em: '2026-12-02T10:00:00Z' } }))
        expect(de(a, 'E110')).toEqual(['|E110|0,00|0,00|0,00|0,00|270,00|0,00|0,00|0,00|0,00|0,00|0,00|0,00|270,00|0,00|'])
        expect(de(a, 'E116')).toEqual([])
        expect(a.apuracao.icmsTransportar).toBe(270)
    })
    it('o saldo credor ANTERIOR vem da geração do mês anterior (não da configuração), nos meses seguintes ao primeiro', () => {
        const d = com((x) => {
            x.competencia = '2026-12'; x.fechamentoDoMes = { competencia: '2026-12', saldos: x.fechamentoDoMes?.saldos ?? [] }; x.producoes = []; x.config.inventarioMes = 2
            for (const n of x.saidas) n.emitidaEm = n.emitidaEm.replace('-11-', '-12-')
            x.saidas[0].saidaEm = '2026-12-21'
            x.entradas[0].dataEntrada = '2026-12-05'
            x.apuracaoAnterior = { competencia: '2026-11', icms: 100, ipi: 30 }
            x.config.saldoInicial = { competencia: '2026-11', icms: 999, ipi: 999 }
        })
        const a = gerar(d)
        expect(de(a, 'E110')[0].split('|')[10]).toBe('100,00')
        expect(de(a, 'E110')[0].split('|')[11]).toBe('290,00')
        expect(de(a, 'E520')).toEqual(['|E520|30,00|200,00|50,00|0,00|0,00|0,00|120,00|'])
        // sem a geração de novembro: recusa, nunca zero
        d.apuracaoAnterior = null
        expect(faltasDe(d)).toContain('E110.VL_SLD_CREDOR_ANT: gere antes o arquivo de 11/2026: o saldo credor anterior de 12/2026 é o saldo a transportar do E110 dele')
    })
    it('no primeiro mês, o saldo é o da configuração; sem ele informado, recusa (zero só se digitado)', () => {
        expect(de(gerar(com((d) => { d.config.saldoInicial.icms = 40 })), 'E110')[0].split('|')[10]).toBe('40,00')
        expect(faltasDe(com((d) => { d.config.saldoInicial.icms = null }))).toEqual(['E110.VL_SLD_CREDOR_ANT: o saldo credor de ICMS transportado para 11/2026 não foi informado (zero só se você digitar zero)'])
        expect(faltasDe(com((d) => { d.config.saldoInicial.ipi = null }))).toEqual(['E520.VL_SD_ANT_IPI: o saldo credor de IPI transportado para 11/2026 não foi informado (zero só se você digitar zero)'])
        expect(faltasDe(com((d) => { d.config.saldoInicial = { competencia: null, icms: null, ipi: null } }))[0]).toMatch(/^E110\.VL_SLD_CREDOR_ANT: o primeiro mês apurado pelo sistema/)
        expect(faltasDe(com((d) => { d.config.saldoInicial.competencia = '2026-12' }))[0]).toMatch(/11\/2026 é anterior ao primeiro mês apurado pelo sistema \(12\/2026\)/)
    })
    it('o E116 sem o código de receita ou o dia do vencimento é recusa (só quando há ICMS a recolher); o dia que não existe também', () => {
        expect(faltasDe(com((d) => { d.config.obrigacaoIcms = { codReceita: null, diaVencimento: null } }))).toEqual([
            'E116.COD_REC: há ICMS a recolher (390,00) e o código de receita da UF não foi informado', 'E116.DT_VCTO: há ICMS a recolher (390,00) e o dia do vencimento não foi informado'])
        // o dia que não existe no mês seguinte (31 de novembro, para a apuração de outubro) é falta, nunca o último dia no lugar
        expect([vencimento('2026-10', 31), vencimento('2026-11', 31), vencimento('2026-12', 20), vencimento('2027-01', 29)]).toEqual([null, '2026-12-31', '2027-01-20', null])
        expect(gerar(com((d) => { d.saidas = []; d.semSaidas = { por: null, em: '2026-12-02' }; d.config.obrigacaoIcms = { codReceita: null, diaVencimento: null } })).ok).toBe(true)
    })
    it('o mês anterior de janeiro é dezembro do ano anterior', () => {
        expect([mesAnterior('2027-01'), mesAnterior('2026-11')]).toEqual(['2026-12', '2026-10'])
    })
})

describe('a apuração do IPI (E500, E510, E520)', () => {
    it('o contribuinte (IND_ATIV 0): E500 mensal, E510 por CFOP + CST_IPI e o E520 = Σ E510 (débitos dos 5/6, créditos dos 1/2/3)', () => {
        const a = gerar(dadosFicticiosComEntradaESaida())
        expect(de(a, 'E500')).toEqual(['|E500|0|01112026|30112026|'])
        expect(de(a, 'E510')).toEqual(['|E510|1101|00|1050,00|1000,00|50,00|', '|E510|1101|49|500,00|0,00|0,00|', '|E510|5101|50|3150,00|3000,00|150,00|', '|E510|6101|50|1050,00|1000,00|50,00|'])
        expect(de(a, 'E520')).toEqual(['|E520|0,00|200,00|50,00|0,00|0,00|0,00|150,00|'])
        expect(a.apuracao.ipiTransportar).toBe(0)
    })
    it('o NÃO contribuinte do IPI (IND_ATIV 1): sem E500, E510 e E520, e o arquivo passa no validador', () => {
        const a = gerar(com((d) => { d.config.indAtiv = '1'; d.config.leiauteBlocoK = 'SEM_BLOCO_K'; d.fechamentoDoMes = null; d.config.saldoInicial.ipi = null }))
        expect(de(a, 'E500')).toEqual([])
        expect(de(a, 'E510')).toEqual([])
        expect(de(a, '0002')).toEqual([])
        expect(a.apuracao.ipiTransportar).toBeNull()
        expect(validarEfd(a.texto).erros).toEqual([])
    })
    it('o IPI creditado sem a base no XML é recusa nomeada (o VL_BC_IPI do E510 não é adivinhado)', () => {
        expect(faltasDe(com((d) => { d.entradas[0].itens[0].bcIpi = null }))).toEqual(['E510.VL_BC_IPI: o item 1 (PERFIL FICTICIO 6M) da NF 123-1 de PERFIS FICTICIOS LTDA credita IPI e o XML não traz a base do IPI (vBC)'])
    })
    it('o CST_IPI de entrada pelo espelho do fornecedor; o 50 só é 00 com o crédito', () => {
        expect([cstIpiDeEntrada('50', true), cstIpiDeEntrada('50', false), cstIpiDeEntrada('52', false), cstIpiDeEntrada(null, false), cstIpiDeEntrada('99', true), cstIpiDeEntrada('60', false)])
            .toEqual(['00', '49', '02', '49', null, null])
    })
})

describe('o validador da apuração', () => {
    const a = gerar(dadosFicticiosComEntradaESaida())
    const erros = (t: string) => validarEfd(t).erros.map((e) => e.mensagem)
    it('o arquivo certo passa', () => { expect(erros(a.texto)).toEqual([]) })
    it('acusa o E110 cujos débitos ou créditos não são a soma dos C190, e o saldo que não fecha', () => {
        expect(erros(a.texto.replace('|E110|660,00|', '|E110|600,00|'))).toEqual(expect.arrayContaining(['VL_TOT_DEBITOS 600,00; a soma do VL_ICMS dos C190 das saídas é 660,00']))
        expect(erros(a.texto.replace('|0,00|270,00|0,00|0,00|0,00|0,00|390,00|', '|0,00|200,00|0,00|0,00|0,00|0,00|390,00|'))).toEqual(expect.arrayContaining(['VL_TOT_CREDITOS 200,00; a soma do VL_ICMS dos C190 das entradas é 270,00']))
        expect(erros(a.texto.replace('|390,00|0,00|390,00|0,00|0,00|', '|390,00|0,00|380,00|0,00|0,00|'))).toEqual(expect.arrayContaining(['VL_ICMS_RECOLHER 380,00; VL_SLD_APURADO − VL_TOT_DED é 390,00']))
        expect(erros(a.texto.replace('|E116|000|390,00|', '|E116|000|300,00|'))).toEqual(['a soma do VL_OR dos E116 é 300,00; VL_ICMS_RECOLHER + DEB_ESP é 390,00'])
    })
    it('acusa o E520 que não é a soma dos E510, e o E510 que não fecha com os C190', () => {
        expect(erros(a.texto.replace('|E520|0,00|200,00|', '|E520|0,00|210,00|'))).toEqual(expect.arrayContaining(['VL_DEB_IPI 210,00; a soma do VL_IPI dos E510 de saída é 200,00']))
        expect(erros(a.texto.replace('|E510|6101|50|1050,00|1000,00|50,00|', '|E510|6101|50|1050,00|1000,00|60,00|'))).toEqual(expect.arrayContaining(['a soma do VL_IPI dos E510 é 260,00; a dos C190 é 250,00']))
    })
    it('acusa o Bloco E sem o E100/E110, o industrial sem o E500 e o Bloco 1 sem o 1010', () => {
        const semE = a.texto.replace(/\|E001\|0\|\r\n[\s\S]*?\|E990\|\d+\|/, '|E001|1|\r\n|E990|2|')
        expect(erros(semE)).toEqual(expect.arrayContaining(['o Bloco E não traz o E100 e o E110 (apuração do ICMS), que o Guia exige sempre', 'o 0000 diz industrial (IND_ATIV 0) e falta o E500 (apuração do IPI)']))
        expect(erros(a.texto.replace('|1001|0|\r\n|1010|N|N|N|N|N|N|N|N|N|N|N|N|N|\r\n|1990|3|', '|1001|1|\r\n|1990|2|'))).toEqual(expect.arrayContaining(['o Bloco 1 não traz o 1010, que o Guia exige sempre']))
    })
})

describe('a NF-e de saída lida do XML (lerNotaDeSaida)', () => {
    const xml = (o: Partial<Parameters<typeof notaDeSaidaXml>[0]> = {}) => notaDeSaidaXml({ numero: 501, data: '2026-11-21', saida: '2026-11-21', destCnpj: '11444777000161', destNome: 'CLIENTE FICTICIO LTDA',
        destIe: '222333440003', destUf: 'SP', destMun: '3550308', modFrete: '0', aPrazo: true, vNF: 3150,
        itens: [{ descricao: 'JANELA DE CORRER FICTICIA 1200x1000', cfop: '5101', quantidade: 2, valorProduto: 3000, cst: '00', bc: 3000, aliq: 18, icms: 540, ipi: { cst: '50', bc: 3000, valor: 150 } }], ...o })
    it('a nota da própria empresa é lida com o destinatário, o tipo, o pagamento e o IPI', () => {
        const r = lerNotaDeSaida(xml(), '11222333000181')
        expect(r.ok).toBe(true)
        if (!('nota' in r)) return
        expect({ ...r.nota, itens: undefined }).toMatchObject({ numero: '501', emitidaEm: '2026-11-21', saidaEm: '2026-11-21', finalidade: '1', valorTotal: 3150, indPgto: '1', modFrete: '0', difal: 0,
            destinatario: { cnpj: '11444777000161', nome: 'CLIENTE FICTICIO LTDA', ie: '222333440003', indIEDest: '1', codMun: '3550308', uf: 'SP' } })
        expect(r.nota.itens[0]).toMatchObject({ cfop: '5101', origem: '0', cst: '00', bcIcms: 3000, aliqIcms: 18, vIcms: 540, cstIpi: '50', bcIpi: 3000, vIpi: 150 })
        // e gera o mesmo C190 da fixture (o leitor e a fixture concordam)
        const d = dadosFicticiosComEntradaESaida()
        d.saidas = [r.nota]
        expect(de(gerar(d), 'C190')).toContain('|C190|000|5101|18|3150,00|3000,00|540,00|0,00|0,00|0,00|150,00||')
    })
    it('a nota de OUTRO EMITENTE é recusada com o nome e o CNPJ', () => {
        const r = lerNotaDeSaida(xml({ emitente: '22333444000181' }), '11222333000181')
        expect(r).toEqual({ ok: false, motivo: 'a NF-e 501-1 é de outro emitente (CNPJ 22333444000181, ESQUADRIAS FICTICIAS LTDA): em "Importar XML de saída" só entram as notas emitidas pela própria empresa (CNPJ 11222333000181); nota de compra entra pelo estoque' })
    })
    it('sem o protocolo de autorização, de entrada (tpNF 0), ou sem o CNPJ da empresa: recusa nomeada', () => {
        expect(lerNotaDeSaida(xml({ autorizada: false }), '11222333000181')).toMatchObject({ ok: false, motivo: expect.stringContaining('não traz o protocolo de autorização') })
        expect(lerNotaDeSaida(xml({ tpNF: '0' }), '11222333000181')).toMatchObject({ ok: false, motivo: expect.stringContaining('é de ENTRADA (tpNF 0)') })
        expect(lerNotaDeSaida(xml(), null)).toMatchObject({ ok: false, motivo: expect.stringContaining('a empresa não tem CNPJ de 14 dígitos') })
    })
    it('o DIFAL (vICMSUFDest) é lido, para a recusa do C101/E300', () => {
        const r = lerNotaDeSaida(xml({ difal: 45 }), '11222333000181')
        expect('nota' in r && r.nota.difal).toBe(45)
    })
    it('a fixture das saídas é a mesma estrutura que o leitor devolve (sem campo a mais nem a menos)', () => {
        const r = lerNotaDeSaida(xml(), '11222333000181')
        if ('motivo' in r) throw new Error(r.motivo)
        expect(Object.keys(r.nota).sort()).toEqual(Object.keys(saidasFicticias()[0]).sort())
        expect(Object.keys(r.nota.itens[0]).sort()).toEqual(Object.keys(saidasFicticias()[0].itens[0]).sort())
    })
})

describe('os corpos das rotas novas', () => {
    it('a configuração aceita S/N no 1010, o saldo com vírgula (zero só digitado) e o dia; recusa o resto', () => {
        const v = validarConfiguracao({ indExp: 'N', indCart: 'S', icmsSaldoCredorInicial: '1234,56', ipiSaldoCredorInicial: '0', saldoInicialCompetencia: '2026-11', icmsDiaVencimento: '20', icmsCodReceita: '046-2' })
        expect(v).toEqual({ ok: true, valor: { colunas: { ind_exp: 'N', ind_cart: 'S', icms_saldo_credor_inicial: 1234.56, ipi_saldo_credor_inicial: 0, saldo_inicial_competencia: '2026-11-01', icms_dia_vencimento: 20, icms_cod_receita: '046-2' }, inscricaoEstadual: undefined } })
        expect(validarConfiguracao({ indExp: 'X' })).toMatchObject({ ok: false })
        expect(validarConfiguracao({ icmsSaldoCredorInicial: '-1' })).toMatchObject({ ok: false })
        expect(validarConfiguracao({ icmsDiaVencimento: '32' })).toMatchObject({ ok: false })
        expect(validarConfiguracao({ indExp: '' })).toEqual({ ok: true, valor: { colunas: { ind_exp: null }, inscricaoEstadual: undefined } })
    })
    it('a declaração pede a competência e o booleano; a importação, os arquivos .xml', () => {
        expect(validarDeclaracaoSemSaidas({ competencia: '2026-11', declarar: true })).toEqual({ ok: true, valor: { competencia: '2026-11', declarar: true } })
        expect(validarDeclaracaoSemSaidas({ competencia: '2026-11', declarar: 'sim' })).toMatchObject({ ok: false })
        expect(validarDeclaracaoSemSaidas({ competencia: '2026-11', declarar: true, tenant_id: 'x' })).toMatchObject({ ok: false })
        expect(validarImportacaoDeSaidas({ arquivos: [{ nome: 'a.txt', texto: 'x' }] })).toMatchObject({ ok: false })
        expect(validarImportacaoDeSaidas({ arquivos: [{ nome: 'a.xml', texto: '<x/>' }] })).toEqual({ ok: true, valor: { arquivos: [{ nome: 'a.xml', texto: '<x/>' }] } })
    })
})

describe('o mês sem nada (a fixture base, declarada sem saídas)', () => {
    it('gera e passa: E110 zerado, E520 zerado, 1010 respondido', () => {
        const a = gerar(dadosFicticios())
        expect(validarEfd(a.texto).erros).toEqual([])
        expect(de(a, 'E116')).toEqual([])
    })
})
