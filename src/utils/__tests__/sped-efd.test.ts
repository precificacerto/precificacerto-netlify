/**
 * O GERADOR E O VALIDADOR DA EFD ICMS/IPI (dono do produto, 29/12/2026). Dados fictícios (`fixtures/sped-ficticio.ts`). Cada caso afirma o
 * EFEITO (a linha que sai, o campo, a contagem) e foi escolhido para falhar sem a regra que ele mede (`teste-que-nao-exercita.md`).
 */
import { gerarEfd, fecharArquivo, dataDoInventario, type ArquivoEfd, type DadosDoSped, type RecusaEfd } from '@/utils/sped/gerador'
import { validarEfd } from '@/utils/sped/validador'
import { codigoDaVersao, REGISTROS } from '@/utils/sped/leiaute'
import { numero, dinheiro, texto } from '@/utils/sped/formato'
import { cnpjValido, cpfValido } from '@/utils/sped/documentos'
import { dadosFicticios, dadosFicticiosComEntradaESaida, PERFIL, VIDRO, PRODUTO } from './fixtures/sped-ficticio'
import type { ItemDaEntrada, NotaDeEntrada } from '@/utils/sped/bloco-c'

const gerar = (d: DadosDoSped) => gerarEfd(d) as ArquivoEfd
const recusar = (d: DadosDoSped) => gerarEfd(d) as RecusaEfd
const linhasDe = (a: ArquivoEfd, reg: string) => a.linhas.filter((l) => l.startsWith(`|${reg}|`))
const comMudanca = (f: (d: DadosDoSped) => void) => { const d = dadosFicticios(); f(d); return d }

describe('o arquivo de novembro/2026 (indústria, Lucro Real, perfil A, Bloco K completo)', () => {
    const a = gerar(dadosFicticios())

    it('gera e passa no validador estrutural, sem erro', () => {
        expect(a.ok).toBe(true)
        const v = validarEfd(a.texto)
        expect(v.erros).toEqual([])
        expect(v.ok).toBe(true)
    })

    it('0000: leiaute 020 (2026), período 01 a 30/11, CNPJ só dígitos, IE sem pontuação, município IBGE, perfil A e industrial', () => {
        expect(a.linhas[0]).toBe('|0000|020|0|01112026|30112026|Esquadrias Ficticias Ltda|11222333000181||SP|110042490114|3550308|||A|0|')
    })

    it('0002 com a classificação industrial (IND_ATIV = 0), e o 0005 e o 0100 do contador', () => {
        expect(linhasDe(a, '0002')).toEqual(['|0002|00|'])
        expect(linhasDe(a, '0005')).toEqual(['|0005|Esquadrias Ficticias|01310100|Avenida Exemplo|1000|Sala 1|Centro|1133334444||fiscal@exemplo.com.br|'])
        expect(linhasDe(a, '0100')).toEqual(['|0100|Contadora Ficticia|52998224725|SP123456O8||01310100|Rua da Contabilidade|10||Centro|1155556666||contadora@exemplo.com.br|3550308|'])
    })

    it('0190 com as unidades usadas (estoque e a comercial do 0220), 0200 de cada item com o tipo e o NCM, 0220 só da unidade diferente', () => {
        expect(linhasDe(a, '0190')).toEqual(['|0190|BR|Barra|', '|0190|M2|Metro quadrado|', '|0190|PC|Peça|', '|0190|UN|Unidade|'])
        expect(linhasDe(a, '0200')).toEqual([
            `|0200|${PERFIL}|PERFIL FICTICIO SUCUPIRA 6M|||BR|01|76042910||||||`,
            `|0200|${VIDRO}|VIDRO FICTICIO INCOLOR 6MM|||M2|01|70052900||||||`,
            `|0200|${PRODUTO}|JANELA DE CORRER FICTICIA 1200x1000|||UN|04|76101000||||||`,
        ])
        // a conversão PC → BR (6) do perfil logo abaixo do 0200 dele; a do vidro (M2 → M2) não entra
        const i = a.linhas.indexOf(`|0200|${PERFIL}|PERFIL FICTICIO SUCUPIRA 6M|||BR|01|76042910||||||`)
        expect(a.linhas[i + 1]).toBe('|0220|PC|6||')
        expect(linhasDe(a, '0220')).toHaveLength(1)
    })

    it('K010 com o leiaute escolhido (1 completo), K100 do mês, K200 do fechamento (só a quantidade, na data final)', () => {
        expect(linhasDe(a, 'K010')).toEqual(['|K010|1|'])
        expect(linhasDe(a, 'K100')).toEqual(['|K100|01112026|30112026|'])
        expect(linhasDe(a, 'K200')).toEqual([`|K200|30112026|${PERFIL}|14|0||`, `|K200|30112026|${VIDRO}|7,5|0||`])
    })

    it('K230 da obra (OP = código da venda, iniciada e concluída na finalização) e K235 do consumo logo abaixo', () => {
        const i = a.linhas.indexOf(`|K230|20112026|20112026|VD-0001|${PRODUTO}|2|`)
        expect(i).toBeGreaterThan(-1)
        expect(a.linhas.slice(i + 1, i + 3)).toEqual([`|K235|20112026|${PERFIL}|6||`, `|K235|20112026|${VIDRO}|2,4||`])
    })

    it('os blocos B, C, D e G abertos SEM DADOS, o H sem inventário (novembro não é o mês dele); o E com a apuração zerada e o 1 com o 1010', () => {
        for (const b of ['B', 'C', 'D', 'G', 'H']) {
            expect(linhasDe(a, `${b}001`)).toEqual([`|${b}001|1|`])
            expect(linhasDe(a, `${b}990`)).toEqual([`|${b}990|2|`])
        }
        // o mês declarado sem saídas e sem entradas: a apuração zerada (o Guia: "inclusive nos períodos sem movimento"), o IPI do industrial
        expect(linhasDe(a, 'E001')).toEqual(['|E001|0|'])
        expect(linhasDe(a, 'E110')).toEqual(['|E110|0,00|0,00|0,00|0,00|0,00|0,00|0,00|0,00|0,00|0,00|0,00|0,00|0,00|0,00|'])
        expect(linhasDe(a, 'E520')).toEqual(['|E520|0,00|0,00|0,00|0,00|0,00|0,00|0,00|'])
        expect(linhasDe(a, '1001')).toEqual(['|1001|0|'])
        expect(linhasDe(a, '1010')).toEqual(['|1010|N|N|N|N|N|N|N|N|N|N|N|N|N|'])
        expect(a.avisos.join(' ')).toMatch(/declarado sem saídas por Admin Ficticio em 02\/12\/2026/)
    })

    it('9900 com a contagem real de cada registro (e de si mesmo), 9990 e 9999 fechando', () => {
        const contados: Record<string, number> = {}
        for (const l of a.linhas) { const r = l.split('|')[1]; contados[r] = (contados[r] ?? 0) + 1 }
        const n9900 = linhasDe(a, '9900')
        expect(n9900).toHaveLength(Object.keys(contados).length)
        for (const l of n9900) { const [, , reg, qtd] = l.split('|'); expect(Number(qtd)).toBe(contados[reg]) }
        expect(linhasDe(a, '9990')).toEqual([`|9990|${n9900.length + 3}|`])
        expect(a.linhas[a.linhas.length - 1]).toBe(`|9999|${a.linhas.length}|`)
        expect(linhasDe(a, '0990')).toEqual([`|0990|${a.linhas.filter((l) => l.startsWith('|0')).length}|`])
        expect(linhasDe(a, 'K990')).toEqual([`|K990|${a.linhas.filter((l) => l.startsWith('|K')).length}|`])
    })

    it('o texto termina cada linha em CR LF e todo caractere cabe no ISO-8859-1 (o "Peça" vira um byte)', () => {
        expect(a.texto.split('\r\n')).toHaveLength(a.linhas.length + 1)
        expect(a.texto).not.toMatch(/[^\r]\n/)
        const bytes = Buffer.from(a.texto, 'latin1')
        expect(bytes.length).toBe(a.texto.length)
        expect(bytes.includes(Buffer.from([0x50, 0x65, 0xe7, 0x61]))).toBe(true)
    })
})

describe('o leiaute escolhido muda o Bloco K', () => {
    it('simplificado (0): K230 sem K235', () => {
        const a = gerar(comMudanca((d) => { d.config.leiauteBlocoK = '0' }))
        expect(linhasDe(a, 'K010')).toEqual(['|K010|0|'])
        expect(linhasDe(a, 'K230')).toHaveLength(1)
        expect(linhasDe(a, 'K235')).toEqual([])
        expect(validarEfd(a.texto).erros).toEqual([])
    })
    it('restrito aos saldos (2): só o K200', () => {
        const a = gerar(comMudanca((d) => { d.config.leiauteBlocoK = '2' }))
        expect(linhasDe(a, 'K200')).toHaveLength(2)
        expect(linhasDe(a, 'K230')).toEqual([])
        // o produto só aparecia pela produção: sem K230 ele sai do 0200 (o Guia: 0200 só de item referenciado)
        expect(a.linhas.some((l) => l.includes(PRODUTO))).toBe(false)
    })
    it('sem Bloco K: K001 sem dados, e o mês não precisa estar fechado', () => {
        const a = gerar(comMudanca((d) => { d.config.leiauteBlocoK = 'SEM_BLOCO_K'; d.fechamentoDoMes = null }))
        expect(linhasDe(a, 'K001')).toEqual(['|K001|1|'])
        expect(a.ok).toBe(true)
    })
    it('Simples Nacional: dispensado do Bloco K mesmo com o leiaute escolhido, e com o aviso da Resolução CGSN 94/2011', () => {
        const a = gerar(comMudanca((d) => { d.regime = 'SIMPLES_NACIONAL'; d.config.indAtiv = '1' }))
        expect(linhasDe(a, 'K001')).toEqual(['|K001|1|'])
        expect(a.avisos.join(' ')).toMatch(/CGSN 94\/2011/)
    })
})

describe('as recusas nomeadas (nunca um padrão no lugar do dado)', () => {
    const campos = (r: RecusaEfd) => r.faltas.map((f) => `${f.registro}.${f.campo}`)

    it('o mês não fechado recusa o K200 com o nome do mês e onde fechar', () => {
        const r = recusar(comMudanca((d) => { d.fechamentoDoMes = null }))
        expect(r.ok).toBe(false)
        expect(r.faltas).toContainEqual({ registro: 'K200', campo: 'QTD', oQue: 'o mês 11/2026 não está fechado: o K200 é o saldo congelado no fechamento', onde: 'Fiscal › SPED › Fechar o mês' })
    })

    it('no mês do inventário (fevereiro), dezembro não fechado recusa o H010', () => {
        const r = recusar(comMudanca((d) => { d.competencia = '2027-02'; d.config.saldoInicial.competencia = '2027-02'; d.fechamentoDoMes = { competencia: '2027-02', saldos: [] }; d.producoes = [] }))
        expect(r.faltas).toContainEqual({ registro: 'H010', campo: 'QTD', oQue: 'dezembro/2026 não está fechado: o inventário de 31/12 é o saldo congelado no fechamento', onde: 'Fiscal › SPED › Fechar o mês' })
    })

    it('cada campo obrigatório que falta vira uma linha da lista, com o lugar de preencher', () => {
        const r = recusar(comMudanca((d) => {
            d.empresa.ie = null; d.config.codMun = null; d.config.contador.crc = null; d.config.perfil = null; d.config.fantasia = '  '; d.itens[0].tipo = null; d.itens[1].ncm = null
        }))
        expect(campos(r)).toEqual(expect.arrayContaining(['0000.IE', '0000.COD_MUN', '0000.IND_PERFIL', '0100.CRC', '0005.FANTASIA', '0200.TIPO_ITEM', '0200.COD_NCM']))
        expect(r.faltas.find((f) => f.campo === 'TIPO_ITEM')).toMatchObject({ oQue: expect.stringContaining('PERFIL FICTICIO SUCUPIRA 6M'), onde: 'Fiscal › SPED › Pendências' })
        expect(r.faltas.find((f) => f.campo === 'IE')?.onde).toBe('Configurações › Fiscal')
    })

    it('o município de outra UF, o CPF do contador com dígito errado e o industrial no Simples são recusados', () => {
        const r = recusar(comMudanca((d) => { d.config.codMun = '3304557'; d.config.contador.cpf = '52998224724'; d.regime = 'SIMPLES_NACIONAL' }))
        expect(r.faltas.map((f) => f.oQue)).toEqual(expect.arrayContaining([
            'o município 3304557 não é da UF SP (os dois primeiros dígitos deveriam ser 35)',
            'CPF do contador inválido (52998224724)',
            expect.stringContaining('optante pelo Simples Nacional informa 1'),
        ]))
    })

    it('o perfil C dispensa o 0100 quando o contador não foi informado (e o A exige)', () => {
        const semContador = (perfil: 'A' | 'C') => comMudanca((d) => { d.config.perfil = perfil; d.config.contador = { ...d.config.contador, nome: null, cpf: null, crc: null, email: null, codMun: null } })
        expect(gerar(semContador('C')).ok).toBe(true)
        expect(linhasDe(gerar(semContador('C')), '0100')).toEqual([])
        expect(campos(recusar(semContador('A')))).toEqual(expect.arrayContaining(['0100.NOME', '0100.CPF', '0100.CRC', '0100.EMAIL', '0100.COD_MUN']))
    })

    it('o NCM só é exigido do industrial (IND_ATIV 0) e não do material de uso e consumo', () => {
        const semNcm = (indAtiv: '0' | '1', tipo: string) => comMudanca((d) => { d.config.indAtiv = indAtiv; d.itens[0].ncm = null; d.itens[0].tipo = tipo })
        expect(campos(recusar(semNcm('0', '01')))).toContain('0200.COD_NCM')
        expect(gerar(semNcm('1', '01')).ok).toBe(true)
        // o 07 não entra no K200 nem no K235 do completo: no simplificado (sem K235), o item 07 sem NCM não é exigido
        const r = gerarEfd(comMudanca((d) => { d.config.leiauteBlocoK = '0'; d.itens[0].ncm = null; d.itens[0].tipo = '07' }))
        expect(r.ok).toBe(true)
    })

    it('saldo negativo no fechamento é recusado com o item e a quantidade', () => {
        const r = recusar(comMudanca((d) => { d.fechamentoDoMes!.saldos[1].quantidade = -2 }))
        expect(r.faltas.map((f) => f.oQue)).toContain('o item "VIDRO FICTICIO INCOLOR 6MM" fecha o mês com saldo negativo (-2); lance a entrada ou o ajuste que falta')
    })

    it('a obra com dois produtos no leiaute completo é recusada (a baixa é da obra inteira, e o K235 é por produto)', () => {
        const r = recusar(comMudanca((d) => { d.producoes[0].produtos.push({ codigo: VIDRO, quantidade: 1 }) }))
        expect(r.faltas.map((f) => f.oQue).join(' ')).toMatch(/a obra VD-0001 tem 2 produtos/)
    })

    it('o impedimento da coleta (nota de entrada sem o Bloco C) entra na lista e o arquivo não sai', () => {
        const r = recusar(comMudanca((d) => { d.impedimentos.push({ registro: 'C100', campo: 'CHV_NFE', oQue: 'o mês tem 2 nota(s) de entrada', onde: 'próxima entrega' }) }))
        expect(r.ok).toBe(false)
        expect(campos(r)).toEqual(['C100.CHV_NFE'])
    })

    it('o mesmo item com a mesma unidade comercial em dois fatores é recusado (o Guia não admite)', () => {
        const r = recusar(comMudanca((d) => { d.conversoes.push({ codigo: PERFIL, unidade: 'PC', fator: 5 }) }))
        expect(campos(r)).toContain('0220.FAT_CONV')
    })

    it('texto fora do ISO-8859-1 é recusado com o campo, e a pontuação comum é trocada', () => {
        const r = recusar(comMudanca((d) => { d.itens[0].descricao = 'PERFIL ✓ NOVO' }))
        expect(r.faltas.find((f) => f.campo === 'DESCR_ITEM')?.oQue).toContain('✓')
        const a = gerar(comMudanca((d) => { d.itens[0].descricao = 'PERFIL — “NOVO” | 6M' }))
        expect(linhasDe(a, '0200')[0]).toContain('|PERFIL - "NOVO" 6M|')
    })

    it('ano sem leiaute conferido é recusado com o nome (nenhum COD_VER adivinhado)', () => {
        const r = recusar(comMudanca((d) => { d.competencia = '2028-01' }))
        expect(r.faltas.find((f) => f.campo === 'COD_VER')?.oQue).toMatch(/2028 não foi conferido/)
    })
})

describe('o inventário (Bloco H) no mês configurado', () => {
    const fevereiro = () => comMudanca((d) => {
        d.competencia = '2027-02'
        d.config.saldoInicial.competencia = '2027-02'
        d.fechamentoDoMes = { competencia: '2027-02', saldos: [{ codigo: PERFIL, quantidade: 3, valor: 330 }] }
        d.fechamentoDoInventario = { competencia: '2026-12', saldos: [{ codigo: PERFIL, quantidade: 10, valor: 1000 }, { codigo: VIDRO, quantidade: 4, valor: 500.5 }] }
        d.producoes = []
    })
    it('fevereiro de 2027: leiaute 021, H005 de 31/12/2026 com o total, H010 de cada item com a conta contábil', () => {
        const a = gerar(fevereiro())
        expect(a.linhas[0].split('|')[2]).toBe('021')
        expect(linhasDe(a, 'H005')).toEqual(['|H005|31122026|1500,50|01|'])
        expect(linhasDe(a, 'H010')).toEqual([`|H010|${PERFIL}|BR|10|100|1000,00|0|||1.1.3.01||`, `|H010|${VIDRO}|M2|4|125,125|500,50|0|||1.1.3.01||`])
        expect(validarEfd(a.texto).erros).toEqual([])
    })
    it('o motivo 02 a 06 pede o H020/H030 e é recusado; perfil A sem a conta contábil também', () => {
        const r = recusar(comMudanca((d) => { Object.assign(d, fevereiro()); d.config.inventarioMotivo = '02'; d.config.contaContabilEstoque = null }))
        expect(r.faltas.map((f) => `${f.registro}.${f.campo}`)).toEqual(expect.arrayContaining(['H005.MOT_INV', 'H010.COD_CTA']))
    })
    it('a data do inventário: dezembro do mesmo ano; janeiro e fevereiro, do anterior; outro mês, nenhum', () => {
        expect(dataDoInventario('2026-12', 12)).toBe('2026-12-31')
        expect(dataDoInventario('2027-01', 1)).toBe('2026-12-31')
        expect(dataDoInventario('2027-02', 2)).toBe('2026-12-31')
        expect(dataDoInventario('2027-03', 2)).toBeNull()
    })
})

describe('o validador estrutural (o PVA não roda aqui)', () => {
    const base = () => gerar(dadosFicticios())
    const trocar = (texto: string, de: string, para: string) => { expect(texto).toContain(de); return texto.replace(de, para) }

    it('acusa o 9900 que não bate com a contagem real', () => {
        const a = base()
        const errado = trocar(a.texto, '|9900|K235|2|', '|9900|K235|3|')
        expect(validarEfd(errado).erros.map((e) => e.mensagem)).toContain('K235: 3 declarados; o arquivo tem 2')
    })
    it('acusa o registro com campo a menos', () => {
        const errado = trocar(base().texto, '|K100|01112026|30112026|', '|K100|01112026|')
        expect(validarEfd(errado).erros.map((e) => e.mensagem)).toContain('2 campos; o leiaute pede 3')
    })
    it('acusa o filho sem o pai (K235 depois de um K200)', () => {
        const a = base()
        const k230 = a.linhas.find((l) => l.startsWith('|K230|')) as string
        const errado = a.texto.replace(`${k230}\r\n`, '')
        const msgs = validarEfd(errado).erros.map((e) => e.mensagem)
        expect(msgs).toContain('o K235 (nível 4) vem sem o pai K230 logo acima')
    })
    it('acusa data fora do período', () => {
        const errado = trocar(base().texto, `|K235|20112026|${PERFIL}|6||`, `|K235|20122026|${PERFIL}|6||`)
        expect(validarEfd(errado).erros.map((e) => e.mensagem)).toContain('DT_SAIDA 20122026 fora do período do arquivo')
    })
    it('acusa o X990 errado e o 9999 errado', () => {
        const a = base()
        const k990 = linhasDe(a, 'K990')[0]
        let errado = a.texto.replace(k990, '|K990|99|')
        errado = errado.replace(/\|9999\|\d+\|\r\n$/, '|9999|1|\r\n')
        const msgs = validarEfd(errado).erros.map((e) => e.mensagem)
        expect(msgs).toEqual(expect.arrayContaining([expect.stringMatching(/^99 linhas declaradas; o bloco tem \d+$/), expect.stringMatching(/^QTD_LIN 1; o arquivo tem \d+ linhas$/)]))
    })
    it('acusa o número com ponto decimal e o bloco fora da ordem', () => {
        const a = base()
        expect(validarEfd(trocar(a.texto, `|${VIDRO}|7,5|0||`, `|${VIDRO}|7.5|0||`)).erros.map((e) => e.mensagem)).toContain('QTD "7.5" não é número no formato da EFD (sem milhar, vírgula decimal)')
        const semH = a.texto.replace('|H001|1|\r\n|H990|2|\r\n', '')
        const comHnoFim = semH.replace('|1001|0|', '|H001|1|\r\n|H990|2|\r\n|1001|0|')
        expect(validarEfd(comHnoFim).erros.map((e) => e.mensagem)).toContain('o bloco H está fora da ordem (0, B, C, D, E, G, H, K, 1, 9)')
    })
    it('acusa o C001 "sem dados" com C100 dentro, e o C190 que não fecha com a soma dos C170 (CST + CFOP + alíquota)', () => {
        const c170 = (n: number, bc: string, icms: string) => `|C170|${n}|${PERFIL}||10|BR|${bc}||0|000|1101||${bc}|18|${icms}||||||||||||||||||||||||`
        const notas = ['|C100|0|1|F1|55|00|001|123|35261111222333000181550010000001231000001230|10112026|10112026|200,00|1||0|200,00|0|0|0|0|200,00|36,00|0|0|0|||||',
            c170(1, '100,00', '18,00'), c170(2, '100,00', '18,00'), '|C190|000|1101|18|200,00|200,00|30,00|0|0|0|0||'].join('\r\n')
        const a = base()
        let t = a.texto.replace('|C001|1|\r\n|C990|2|', `|C001|1|\r\n${notas}\r\n|C990|6|`)
        t = t.replace('|0190|BR|Barra|', '|0150|F1|Fornecedor Ficticio|1058|11222333000181||||||||\r\n|0190|BR|Barra|')
        const msgs = validarEfd(t).erros.map((e) => e.mensagem)
        expect(msgs).toContain('o C001 diz "sem dados" e o bloco tem 4 registro(s) de dados')
        expect(msgs).toContain('VL_ICMS 30,00; a soma dos C170 da combinação é 36,00')
        expect(msgs).toContain('VL_ICMS 36,00; a soma dos C190 é 30,00')
        // o C190 certo (36,00) tira as duas acusações de soma
        const certo = validarEfd(t.replace('|200,00|200,00|30,00|', '|200,00|200,00|36,00|')).erros.map((e) => e.mensagem)
        expect(certo.filter((m) => m.startsWith('VL_ICMS'))).toEqual([])
    })
    it('acusa o H005 que não é a soma dos H010', () => {
        const d = comMudanca((x) => {
            x.competencia = '2027-02'; x.config.saldoInicial.competencia = '2027-02'; x.fechamentoDoMes = { competencia: '2027-02', saldos: [] }; x.producoes = []
            x.fechamentoDoInventario = { competencia: '2026-12', saldos: [{ codigo: PERFIL, quantidade: 10, valor: 1000 }] }
        })
        const t = gerar(d).texto.replace('|H005|31122026|1000,00|01|', '|H005|31122026|999,00|01|')
        expect(validarEfd(t).erros.map((e) => e.mensagem)).toContain('VL_INV 999,00; a soma dos H010 é 1000,00')
    })
    it('acusa caractere fora do ISO-8859-1 e o fim de linha que não é CR LF', () => {
        const a = base()
        const msgs = validarEfd(a.texto.replace('Barra', 'Barra✓').replace('|0001|0|\r\n', '|0001|0|\n')).erros.map((e) => e.mensagem)
        expect(msgs).toEqual(expect.arrayContaining([expect.stringMatching(/^caractere fora do ISO-8859-1/), 'fim de linha que não é CR LF']))
    })
})

describe('o formato e o leiaute', () => {
    it('número com vírgula, sem milhar, sem zeros sobrando; dinheiro com duas casas', () => {
        expect(numero(1129998.99, 2)).toBe('1129998,99')
        expect(numero(7.5, 3)).toBe('7,5')
        expect(numero(10000, 2)).toBe('10000')
        expect(numero(0.0104, 3)).toBe('0,01')
        expect(dinheiro(1500.5)).toBe('1500,50')
        expect(dinheiro(-0.001)).toBe('0,00')
    })
    it('texto: tira pipe e controle, junta espaço, corta no tamanho', () => {
        expect(texto(' A|B\tC  D ', 255).valor).toBe('A B C D')
        expect(texto('ABCDEFGH', 5).valor).toBe('ABCDE')
    })
    it('a versão do leiaute pela data final: 020 em 2026, 021 em 2027, recusa fora', () => {
        expect(codigoDaVersao('2026-12-31')).toEqual({ ok: true, codVer: '020' })
        expect(codigoDaVersao('2027-01-31')).toEqual({ ok: true, codVer: '021' })
        expect(codigoDaVersao('2025-12-31').ok).toBe(false)
    })
    it('os campos dos registros conferidos no Guia 3.2.5 (contagem)', () => {
        const n = (r: string) => REGISTROS[r].campos.length
        expect([n('0000'), n('0005'), n('0100'), n('0150'), n('0200'), n('0220'), n('C100'), n('C170'), n('C190'), n('H005'), n('H010'), n('K200'), n('K230'), n('K235')])
            .toEqual([15, 10, 14, 13, 13, 4, 29, 38, 12, 4, 11, 6, 6, 5])
    })
    it('o dígito do CPF e do CNPJ', () => {
        expect(cpfValido('529.982.247-25')).toBe(true)
        expect(cpfValido('529.982.247-24')).toBe(false)
        expect(cpfValido('111.111.111-11')).toBe(false)
        expect(cnpjValido('11.222.333/0001-81')).toBe(true)
        expect(cnpjValido('11.222.333/0001-82')).toBe(false)
    })
    it('o fecharArquivo recusa registro com campos a mais (erro de programação, nunca um arquivo torto)', () => {
        expect(() => fecharArquivo([['0000', 'x']])).toThrow('o 0000 tem 2 campos e o leiaute pede 15')
    })
})

describe('a lista do que falta', () => {
    it('vem inteira de uma vez e sem repetir o mesmo campo', () => {
        const d = dadosFicticios()
        d.config.fantasia = null; d.empresa.bairro = null; d.config.contador.crc = null
        const r = gerarEfd(d) as RecusaEfd
        const chaves = r.faltas.map((f) => `${f.registro}.${f.campo}`)
        expect(chaves.filter((k) => k === '0005.FANTASIA')).toHaveLength(1)
        expect(chaves.filter((k) => k === '0100.CRC')).toHaveLength(1)
        expect(chaves).toEqual(expect.arrayContaining(['0005.FANTASIA', '0005.BAIRRO', '0100.CRC']))
    })
})

describe('o arquivo de exemplo em docs/sped (dados fictícios)', () => {
    it('é exatamente o que o gerador escreve para os dados fictícios, em ISO-8859-1, e passa no validador', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const fs = require('fs') as typeof import('fs')
        const bytes = fs.readFileSync(require.resolve('../../../docs/sped/exemplo-efd-icms-ipi-2026-11-ficticio.txt'))
        const a = gerar(dadosFicticiosComEntradaESaida())
        // a entrada (C100/C170/C190) e as duas saídas de emissão própria (C100/C190), com a apuração do ICMS e do IPI
        expect(a.linhas.filter((l) => l.startsWith('|C100|')).map((l) => l.split('|').slice(2, 4).join(''))).toEqual(['01', '10', '10'])
        expect(a.linhas.filter((l) => /^\|E(110|116|520)\|/.test(l))).toEqual([
            '|E110|660,00|0,00|0,00|0,00|270,00|0,00|0,00|0,00|0,00|390,00|0,00|390,00|0,00|0,00|', '|E116|000|390,00|20122026|046-2|||||112026|',
            '|E520|0,00|200,00|50,00|0,00|0,00|0,00|150,00|'])
        expect(bytes.equals(Buffer.from(a.texto, 'latin1'))).toBe(true)
        expect(validarEfd(bytes.toString('latin1')).erros).toEqual([])
    })
})

describe('o Bloco C das entradas (montarBlocoC, pelo gerador)', () => {
    const item = (o: Partial<ItemDaEntrada> = {}): ItemDaEntrada => ({
        numero: 1, codigoItem: PERFIL, tipoDoItem: '01', unidadeDoItem: 'BR', descricao: 'PERFIL FICTICIO', quantidade: 10, unidade: 'BR', valorProduto: 1000,
        desconto: null, frete: null, seguro: null, outras: null, cfop: '5101', origem: '0', cst: '00', csosn: null, bcIcms: 1000, aliqIcms: 18, vIcms: 180,
        vSt: null, cstIpi: null, bcIpi: null, vIpi: null, creditoIcms: 180, creditoIpi: 0, ...o })
    const nota = (itens: ItemDaEntrada[]): NotaDeEntrada => ({
        rotulo: 'NF 1-1 de FORNECEDOR FICTICIO', chave: '35261122333444000181550010000000011000000014', numero: '1', serie: '1', emitidaEm: '2026-11-03', dataEntrada: '2026-11-04',
        valorTotal: 1000, indPgto: '1', modFrete: '9',
        participante: { cnpj: '22333444000181', nome: 'FORNECEDOR FICTICIO', ie: 'ISENTO', codMun: '3550308', logradouro: 'Rua X', numero: '1', complemento: null, bairro: 'Centro' }, itens })
    const comNota = (itens: ItemDaEntrada[], f?: (d: DadosDoSped) => void) => comMudanca((d) => { d.entradas = [nota(itens)]; f?.(d) })
    const de = (a: ArquivoEfd, reg: string) => a.linhas.filter((l) => l.startsWith(`|${reg}|`))

    it('C001 com dados, o 0150 do fornecedor (IE ISENTO vai vazia) e o arquivo passa no validador', () => {
        const a = gerar(comNota([item()]))
        expect(de(a, 'C001')).toEqual(['|C001|0|'])
        expect(de(a, '0150')).toEqual(['|0150|F22333444000181|FORNECEDOR FICTICIO|1058|22333444000181|||3550308||Rua X|1||Centro|'])
        expect(validarEfd(a.texto).erros).toEqual([])
    })
    it('sem direito ao crédito do ICMS, base, alíquota e valor ficam vazios no C170 e zerados no C190', () => {
        const a = gerar(comNota([item({ creditoIcms: 0 })]))
        expect(de(a, 'C170')[0].split('|').slice(13, 16)).toEqual(['', '', ''])
        expect(de(a, 'C190')).toEqual(['|C190|000|1101||1000,00|0,00|0,00|0,00|0,00|0,00|0,00||'])
    })
    it('o ICMS-ST e o IPI sem crédito somam ao VL_ITEM; o IPI com crédito vai ao VL_IPI e fica fora do VL_ITEM', () => {
        const sem = gerar(comNota([item({ vSt: 30, vIpi: 50, cstIpi: '50' })]))
        expect(de(sem, 'C170')[0].split('|')[7]).toBe('1080,00')
        const com = gerar(comNota([item({ vIpi: 50, cstIpi: '50', bcIpi: 1000, creditoIpi: 50 })]))
        const campos = de(com, 'C170')[0].split('|')
        expect([campos[7], campos[24]]).toEqual(['1000,00', '50,00'])
        expect(de(com, 'C190')[0]).toBe('|C190|000|1101|18|1050,00|1000,00|180,00|0,00|0,00|0,00|50,00||')
    })
    it('o CST_IPI da entrada com crédito é 00 (entrada com recuperação de crédito), nunca o 50 de saída do fornecedor (PVA 6.2.1)', () => {
        // O PVA recusou o 50 copiado do XML: "Para as operações de entrada, CFOP iniciando por 1, 2 ou 3, o CST_IPI deve ser menor que 50".
        const com = gerar(comNota([item({ vIpi: 50, cstIpi: '50', bcIpi: 1000, creditoIpi: 50 })]))
        expect(de(com, 'C170')[0].split('|')[20]).toBe('00')
        // o contribuinte do IPI (IND_ATIV 0) sempre informa o CST_IPI (Guia, C170 campo 20): sem o crédito, o espelho de entrada do fornecedor
        const sem = gerar(comNota([item({ vIpi: 50, cstIpi: '50' })]))
        expect(de(sem, 'C170')[0].split('|')[20]).toBe('49')
        expect(de(gerar(comNota([item({ cstIpi: '53' })])), 'C170')[0].split('|')[20]).toBe('03')
        expect(de(gerar(comNota([item({ cstIpi: null })])), 'C170')[0].split('|')[20]).toBe('49')
        // o não contribuinte (IND_ATIV 1) só o informa com o crédito, como antes
        const comercio = gerar(comNota([item({ vIpi: 50, cstIpi: '50' })], (d) => { d.config.indAtiv = '1'; d.config.leiauteBlocoK = 'SEM_BLOCO_K'; d.fechamentoDoMes = null }))
        expect(de(comercio, 'C170')[0].split('|')[20]).toBe('')
        expect(de(comercio, 'E500')).toEqual([])
        // e, com o crédito apropriado, o 00 (nunca o 50 do fornecedor), também para o não contribuinte
        const comCredito = gerar(comNota([item({ vIpi: 50, cstIpi: '50', bcIpi: 1000, creditoIpi: 50 })], (d) => { d.config.indAtiv = '1'; d.config.leiauteBlocoK = 'SEM_BLOCO_K'; d.fechamentoDoMes = null }))
        expect(de(comCredito, 'C170')[0].split('|')[20]).toBe('00')
    })
    it('o crédito de IPI com o CST do fornecedor que não é 50 (saída tributada) é recusado com o nome, nenhum CST de entrada adivinhado', () => {
        const r = recusar(comNota([item({ vIpi: 50, cstIpi: '99', creditoIpi: 50 })]))
        expect(r.faltas).toContainEqual({ registro: 'C170', campo: 'CST_IPI',
            oQue: 'o item 1 (PERFIL FICTICIO) da NF 1-1 de FORNECEDOR FICTICIO credita IPI e o XML traz o CST 99, que não é de saída tributada (50): o CST de entrada é decisão da contabilidade',
            onde: 'a contabilidade (escrituração desta entrada)' })
    })
    it('o CFOP de entrada pela destinação: revenda 1102; com ST 1403; uso e consumo (tipo 07) 1556; de fora do estado 2101', () => {
        const cfop = (o: Partial<ItemDaEntrada>, f?: (d: DadosDoSped) => void) => de(gerar(comNota([item(o)], f)), 'C170')[0].split('|')[11]
        expect(cfop({}, (d) => { d.segmento = 'REVENDA' })).toBe('1102')
        expect(cfop({ cfop: '5405' }, (d) => { d.segmento = 'REVENDA' })).toBe('1403')
        expect(cfop({ tipoDoItem: '07' }, (d) => { d.config.leiauteBlocoK = 'SEM_BLOCO_K'; d.fechamentoDoMes = null })).toBe('1556')
        expect(cfop({ cfop: '6101' })).toBe('2101')
    })
    it('CST 20 com crédito: o VL_RED_BC é a parte da operação fora da base', () => {
        const a = gerar(comNota([item({ cst: '20', bcIcms: 600, vIcms: 108, creditoIcms: 108 })]))
        expect(de(a, 'C190')[0]).toBe('|C190|020|1101|18|1000,00|600,00|108,00|0,00|0,00|400,00|0,00||')
    })
    it('recusas nomeadas: emitente do Simples (CSOSN), CFOP que não é de compra, item sem lote, frete sem modalidade, segmento sem destinação', () => {
        const oQue = (itens: ItemDaEntrada[], f?: (d: DadosDoSped) => void) => (recusar(comNota(itens, f)).faltas.map((x) => x.oQue)).join(' | ')
        expect(oQue([item({ csosn: '102', cst: null })])).toContain('vem de emitente do Simples (CSOSN 102)')
        expect(oQue([item({ cfop: '5915' })])).toContain('tem o CFOP 5915, que não é de compra')
        expect(oQue([item({ codigoItem: null })])).toContain('não tem lote no estoque')
        expect(oQue([item()], (d) => { d.entradas[0].modFrete = null })).toContain('não tem a modalidade do frete')
        expect(oQue([item()], (d) => { d.segmento = 'SERVICO' })).toContain('o segmento da empresa não diz a destinação')
    })
    it('a unidade comercial diferente da do estoque sem o fator (0220) é recusada', () => {
        const r = recusar(comNota([item({ unidade: 'CX' })]))
        expect(r.faltas.map((f) => `${f.registro}.${f.campo}`)).toContain('0220.UNID_CONV')
        expect(gerar(comNota([item({ unidade: 'PC' })])).ok).toBe(true)
    })
})
