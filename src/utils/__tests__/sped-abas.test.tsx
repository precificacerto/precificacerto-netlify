/**
 * AS ABAS DE Fiscal › SPED (dono do produto, 31/12/2026: "dentro do menu fiscal nós vamos ter o SPED, e aí ele vai ter abas que vão apresentar" o
 * resultado de cada bloco). Cada aba renderiza os números do ARQUIVO que o gerador escreveu para um mês fictício completo (novembro/2026: uma
 * entrada, duas saídas, a obra VD-0001, o K completo, o E110 a recolher, o E520) — e o esperado é lido do TEXTO do arquivo pela posição do campo,
 * não pela função da tela. Também: a pendência aparece na aba do bloco dela, sem arquivo nenhum zero aparece, o Bloco H fora do mês configurado
 * mostra a mensagem, e o usuário sem o módulo `fiscal` não acessa nem lê. Dados fictícios (`fixtures/sped-ficticio.ts`).
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { TelaDoSped, type AbaDoSped, type EstadoDoSped } from '@/page-parts/fiscal/sped.component'
import { gerarEfd, type ArquivoEfd, type DadosDoSped, type Falta } from '@/utils/sped/gerador'
import { lerArquivo, lerRegistro, somaDoCampo, valorDoCampo } from '@/utils/sped/leitura-do-arquivo'
import { quantidadeDoCampo, reaisDoCampo } from '@/page-parts/fiscal/sped-abas.component'
import { dadosFicticios, dadosFicticiosComEntradaESaida, PERFIL, VIDRO, PRODUTO } from './fixtures/sped-ficticio'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })

const BRL = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
/** O campo `i` (1 = o primeiro depois do REG) das linhas do registro `reg`, lido do texto do arquivo. */
const campos = (texto: string, reg: string) => texto.split('\r\n').filter((l) => l.startsWith(`|${reg}|`)).map((l) => l.split('|').slice(1, -1))
const num = (v: string) => Number(v.replace(',', '.'))

function gerar(d: DadosDoSped): ArquivoEfd {
    const r = gerarEfd(d)
    if ('faltas' in r) throw new Error(`a fixture deveria gerar: ${JSON.stringify(r.faltas)}`)
    return r
}
const NOVEMBRO = gerar(dadosFicticiosComEntradaESaida())

const configuracao: EstadoDoSped['configuracao'] = {
    perfil: 'A', leiauteBlocoK: '1', indAtiv: '0', clasEstabInd: '00', codMun: '3550308', fantasia: 'Esquadrias Ficticias', inscricaoMunicipal: null, inscricaoEstadual: '110042490114',
    inventarioMes: 2, inventarioMotivo: '01', contaContabilEstoque: '1.1.3.01',
    contador: { nome: 'Contadora Ficticia', cpf: '52998224725', crc: 'SP1', cnpj: null, cep: null, endereco: null, numero: null, complemento: null, bairro: null, fone: null, email: 'c@exemplo.com.br', codMun: '3550308' },
}
const estado = (arquivo: ArquivoEfd | null, o: Partial<EstadoDoSped> = {}, faltas: Falta[] = []): EstadoDoSped => ({
    competencia: '2026-11', configuracao, fechamentos: [], historico: [], podeReabrir: false,
    pendencias: { faltas, avisos: arquivo?.avisos ?? [], itens: [], arquivo: arquivo ? arquivo.linhas : null, errosDoValidador: [] }, ...o,
})
async function montar(el: React.ReactElement) {
    const host = document.createElement('div'); document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => { root.render(el) })
    return host
}
const nada = (): void => undefined
const props = { erro: null as string | null, podeEditar: true, ocupado: false, competencia: '2026-11', onCompetencia: nada, onGerar: nada, onFechar: nada, onReabrir: nada, onSalvarConfiguracao: nada, onItem: nada }
const aba = (e: EstadoDoSped, abaInicial: AbaDoSped, competencia = '2026-11') => montar(<TelaDoSped {...props} competencia={competencia} abaInicial={abaInicial} estado={e} />)
const folha = (host: HTMLElement, chave: AbaDoSped) => host.querySelector(`[data-folha="${chave}"]`) as HTMLElement
const clicar = async (el: Element) => {
    // eslint-disable-next-line testing-library/no-unnecessary-act -- clique fora da Testing Library
    await act(async () => { (el as HTMLElement).click() })
}

describe('as abas do SPED leem o arquivo do gerador (um mês fictício completo)', () => {
    it('Bloco 0: a empresa, o contador, os participantes, as unidades, os itens e os fatores do arquivo', async () => {
        const host = await aba(estado(NOVEMBRO), 'bloco0')
        const t = folha(host, 'bloco0').textContent ?? ''
        const r0000 = campos(NOVEMBRO.texto, '0000')[0]
        expect(t).toContain(r0000[5]) // NOME
        expect(t).toContain(r0000[6]) // CNPJ
        expect(t).toContain(campos(NOVEMBRO.texto, '0100')[0][1]) // o contador
        const participantes = campos(NOVEMBRO.texto, '0150')
        expect(t).toContain(`Participantes (0150): ${participantes.length}`)
        for (const p of participantes) expect(t).toContain(p[2])
        expect(t).toContain(`Itens (0200) e fatores de conversão (0220): ${campos(NOVEMBRO.texto, '0200').length}`)
        expect(t).toContain('JANELA DE CORRER FICTICIA 1200x1000')
        expect(t).toContain('1 PC = 6 BR') // 0220 do perfil
        expect(t).toContain('Metro quadrado') // 0190
    })

    it('Bloco C: as notas do mês, os itens das entradas e o total do C190 = a soma do arquivo; o filtro separa as saídas', async () => {
        const host = await aba(estado(NOVEMBRO), 'blocoC')
        const c100 = campos(NOVEMBRO.texto, 'C100')
        const c190 = campos(NOVEMBRO.texto, 'C190')
        const somaIcms = c190.reduce((s, x) => s + Math.round(num(x[6]) * 100), 0) / 100
        const somaOpr = c190.reduce((s, x) => s + Math.round(num(x[4]) * 100), 0) / 100
        let t = folha(host, 'blocoC')
        expect(t.querySelector('[data-c100]')?.textContent).toContain(`Notas do mês (C100): ${c100.length}`)
        expect(t.querySelector('[data-total="VL_ICMS"]')?.textContent).toBe(BRL(somaIcms))
        expect(t.querySelector('[data-total="VL_OPR"]')?.textContent).toBe(BRL(somaOpr))
        expect(t.textContent).toContain('CLIENTE FICTICIO LTDA')
        expect(t.textContent).toContain(BRL(num(c100[0][11]))) // VL_DOC da entrada
        // o filtro: só as saídas (IND_OPER 1); o ICMS delas é o débito do E110 do arquivo
        const radioSaidas = [...t.querySelectorAll('label')].find((l) => l.textContent === 'Saídas') as HTMLElement
        await clicar(radioSaidas.querySelector('input') as HTMLElement)
        t = folha(host, 'blocoC')
        expect(t.querySelector('[data-c100]')?.textContent).toContain(`Notas do mês (C100): ${c100.filter((x) => x[1] === '1').length}`)
        expect(t.querySelector('[data-total="VL_ICMS"]')?.textContent).toBe(BRL(num(campos(NOVEMBRO.texto, 'E110')[0][1])))
        // a importação das saídas e "não houve saídas" moram aqui
        expect(t.querySelector('[data-saidas-do-mes]')).not.toBeNull()
    })

    it('Bloco E: cada número do E110 e do E520 é o do arquivo, e clicar nos débitos mostra os C190 das saídas que os somam', async () => {
        const host = await aba(estado(NOVEMBRO), 'blocoE')
        const t = folha(host, 'blocoE')
        const e110 = campos(NOVEMBRO.texto, 'E110')[0]
        const nomes = ['VL_TOT_DEBITOS', 'VL_AJ_DEBITOS', 'VL_TOT_AJ_DEBITOS', 'VL_ESTORNOS_CRED', 'VL_TOT_CREDITOS', 'VL_AJ_CREDITOS', 'VL_TOT_AJ_CREDITOS', 'VL_ESTORNOS_DEB', 'VL_SLD_CREDOR_ANT', 'VL_SLD_APURADO', 'VL_TOT_DED', 'VL_ICMS_RECOLHER', 'VL_SLD_CREDOR_TRANSPORTAR', 'DEB_ESP']
        nomes.forEach((n, i) => expect(t.querySelector(`[data-registro="E110"] [data-campo="${n}"]`)?.textContent).toBe(BRL(num(e110[i + 1]))))
        expect(t.querySelector('[data-campo="VL_ICMS_RECOLHER"]')?.textContent).toBe('R$\u00a0390,00') // o exemplo validado no PVA (docs/sped)
        const e520 = campos(NOVEMBRO.texto, 'E520')[0]
        expect(t.querySelector('[data-registro="E520"] [data-campo="VL_SD_IPI"]')?.textContent).toBe(BRL(num(e520[7])))
        expect(t.querySelector('[data-registro="E520"] [data-campo="VL_DEB_IPI"]')?.textContent).toBe(BRL(num(e520[2])))
        const e116 = campos(NOVEMBRO.texto, 'E116')[0]
        expect(t.textContent).toContain(e116[4]) // COD_REC
        expect(t.querySelector('[data-origem-aberta]')).toBeNull()
        await clicar(t.querySelector('[data-origem="VL_TOT_DEBITOS"]') as Element)
        const origem = folha(host, 'blocoE').querySelector('[data-origem-aberta]') as HTMLElement
        expect(origem.textContent).toContain('Débitos: o ICMS dos C190 das saídas')
        expect(origem.textContent).toContain('NF 501-001')
        expect(origem.textContent).toContain('NF 502-001')
        expect(origem.textContent).not.toContain('NF 123-001') // a entrada não soma o débito
        expect(origem.querySelector('[data-soma-da-origem]')?.textContent).toBe(BRL(num(e110[1])))
    })

    it('Bloco K: o K200 de cada item, a obra (K230) e o consumo dela (K235) são os do arquivo', async () => {
        const host = await aba(estado(NOVEMBRO), 'blocoK')
        const t = folha(host, 'blocoK')
        const qtd = (v: string) => num(v).toLocaleString('pt-BR', { maximumFractionDigits: 6 })
        const k200 = campos(NOVEMBRO.texto, 'K200')
        expect(k200.map((x) => x[2])).toEqual([PERFIL, VIDRO])
        for (const x of k200) expect(t.querySelector(`[data-k200="${x[2]}"]`)?.textContent).toBe(qtd(x[3]))
        expect(t.querySelector(`[data-k200="${VIDRO}"]`)?.textContent).toBe('7,5')
        const k230 = campos(NOVEMBRO.texto, 'K230')[0]
        expect(t.textContent).toContain(k230[3]) // VD-0001
        expect(k230[4]).toBe(PRODUTO)
        expect(t.textContent).toContain('JANELA DE CORRER FICTICIA 1200x1000')
        for (const x of campos(NOVEMBRO.texto, 'K235')) expect(t.querySelector(`[data-k235="${x[2]}"]`)?.textContent).toBe(qtd(x[3]))
        expect(t.textContent).toContain('1 – Completo (K200, K230 e K235)')
    })

    it('Bloco 1: as 13 respostas do 1010 são as do arquivo', async () => {
        const host = await aba(estado(NOVEMBRO), 'bloco1')
        const r1010 = campos(NOVEMBRO.texto, '1010')[0].slice(1)
        const exibidas = [...folha(host, 'bloco1').querySelectorAll('[data-1010]')].map((x) => x.textContent)
        expect(exibidas).toEqual(r1010.map((v) => (v === 'S' ? 'Sim' : 'Não')))
        expect(exibidas).toHaveLength(13)
    })

    it('Resumo: o ICMS a recolher e o saldo a transportar são os do arquivo, e o número de linhas é o do arquivo', async () => {
        const host = await aba(estado(NOVEMBRO), 'resumo')
        const t = folha(host, 'resumo').querySelector('[data-resumo-do-arquivo]') as HTMLElement
        const e110 = campos(NOVEMBRO.texto, 'E110')[0]
        expect(t.querySelector('[data-campo="VL_ICMS_RECOLHER"]')?.textContent).toBe(BRL(num(e110[12])))
        expect(t.querySelector('[data-campo="VL_SLD_CREDOR_TRANSPORTAR"]')?.textContent).toBe(BRL(num(e110[13])))
        expect(t.textContent).toContain(`Linhas do arquivo${NOVEMBRO.linhas.length}`)
        expect(t.textContent).toContain('1 entrada(s) · 2 saída(s)')
    })
})

describe('o Bloco H, só no mês configurado', () => {
    /** Dezembro/2026 com o inventário configurado para dezembro: o H005 com o fechamento de 31/12. */
    function dezembro(): ArquivoEfd {
        const d = dadosFicticios()
        d.competencia = '2026-12'
        d.config.inventarioMes = 12
        d.config.saldoInicial = { competencia: '2026-12', icms: 0, ipi: 0 }
        d.semSaidas = { por: 'Admin Ficticio', em: '2027-01-02T10:00:00Z' }
        d.fechamentoDoMes = { competencia: '2026-12', saldos: [{ codigo: PERFIL, quantidade: 14, valor: 1540 }, { codigo: VIDRO, quantidade: 7.5, valor: 937.5 }] }
        d.fechamentoDoInventario = d.fechamentoDoMes
        d.producoes = []
        return gerar(d)
    }

    it('no mês configurado, o H005 e os H010 são os do arquivo, e o total = o VL_INV', async () => {
        const arq = dezembro()
        const host = await aba(estado(arq, { competencia: '2026-12', configuracao: { ...configuracao, inventarioMes: 12 } }), 'blocoH', '2026-12')
        const t = folha(host, 'blocoH')
        const h005 = campos(arq.texto, 'H005')[0]
        expect(h005[1]).toBe('31122026')
        expect(t.querySelector('[data-campo="VL_INV"]')?.textContent).toBe(BRL(num(h005[2])))
        expect(t.querySelector('[data-campo="VL_INV"]')?.textContent).toBe('R$\u00a02.477,50')
        expect(t.textContent).toContain(`Itens do inventário (H010): ${campos(arq.texto, 'H010').length}`)
        for (const x of campos(arq.texto, 'H010')) expect(t.textContent).toContain(BRL(num(x[5])))
        expect(t.querySelector('[data-inventario-fora-do-mes]')).toBeNull()
    })

    it('fora do mês configurado, a mensagem diz em que mês ele entra, e nada do inventário aparece', async () => {
        const host = await aba(estado(NOVEMBRO), 'blocoH')
        const t = folha(host, 'blocoH')
        expect(campos(NOVEMBRO.texto, 'H001')[0][1]).toBe('1')
        expect(t.querySelector('[data-inventario-fora-do-mes]')?.textContent).toContain('O inventário (Bloco H) não entra em 11/2026.')
        expect(t.querySelector('[data-inventario-fora-do-mes]')?.textContent).toContain('Ele entra só no arquivo de fevereiro (o mês configurado)')
        expect(t.textContent).not.toContain('Itens do inventário (H010)')
    })

    it('sem o mês do inventário configurado, a mensagem manda configurar', async () => {
        const host = await aba(estado(null, { configuracao: { ...configuracao, inventarioMes: null } }, [{ registro: 'H005', campo: 'DT_INV', oQue: 'mês de entrega do inventário de 31/12 (dezembro, janeiro ou fevereiro) não informado', onde: 'Fiscal › SPED › Configuração do arquivo' }]), 'blocoH')
        const t = folha(host, 'blocoH')
        expect(t.querySelector('[data-inventario-fora-do-mes]')?.textContent).toContain('O mês de entrega do inventário de 31/12 não está configurado.')
        expect(t.querySelector('[data-pendencias-do-bloco]')?.textContent).toContain('mês de entrega do inventário de 31/12 (dezembro, janeiro ou fevereiro) não informado')
    })
})

describe('a pendência aparece na aba do bloco dela, e sem arquivo nenhum número é inventado', () => {
    const k200: Falta = { registro: 'K200', campo: 'QTD', oQue: 'o mês 11/2026 não está fechado: o K200 é o saldo congelado no fechamento', onde: 'Fiscal › SPED › Fechar o mês' }
    const r1010: Falta = { registro: '1010', campo: 'IND_CART', oQue: 'sem resposta: responda a pergunta', onde: 'Fiscal › SPED › Configuração do arquivo' }
    const comFaltas = () => estado(null, {}, [k200, r1010])

    it('a falta do K200 aparece no Bloco K (com o lugar de preencher), e não no Bloco E', async () => {
        const hk = await aba(comFaltas(), 'blocoK')
        const k = folha(hk, 'blocoK').querySelector('[data-pendencias-do-bloco]') as HTMLElement
        expect(k.textContent).toContain(k200.oQue)
        expect(k.textContent).toContain(k200.onde)
        expect(k.textContent).not.toContain(r1010.oQue)
        const he = await aba(comFaltas(), 'blocoE')
        expect(folha(he, 'blocoE').querySelector('[data-pendencias-do-bloco]')).toBeNull()
        expect(folha(he, 'blocoE').querySelector('[data-sem-arquivo]')).not.toBeNull()
        const h1 = await aba(comFaltas(), 'bloco1')
        expect(folha(h1, 'bloco1').querySelector('[data-pendencias-do-bloco]')?.textContent).toContain(r1010.oQue)
    })

    it('o rótulo de cada aba conta as pendências dela; o Resumo conta todas', async () => {
        const host = await aba(comFaltas(), 'resumo')
        const contagem = (chave: string) => host.querySelector(`[data-aba="${chave}"] [data-contagem-de-pendencias]`)?.textContent ?? null
        expect(contagem('blocoK')).toBe('1')
        expect(contagem('bloco1')).toBe('1')
        expect(contagem('blocoE')).toBeNull()
        expect(contagem('resumo')).toBe('2')
        expect(folha(host, 'resumo').querySelector('[data-pendencias-do-mes]')?.textContent).toContain(k200.oQue)
    })

    it('sem o arquivo, as abas dos blocos não mostram R$ 0,00 nem número algum', async () => {
        for (const chave of ['bloco0', 'blocoC', 'blocoE', 'blocoK', 'bloco1'] as AbaDoSped[]) {
            const host = await aba(comFaltas(), chave)
            const t = folha(host, chave).textContent ?? ''
            expect(t).not.toContain('R$')
            expect(folha(host, chave).querySelector('[data-campo], [data-k200], [data-1010], [data-total]')).toBeNull()
        }
    })
})

describe('a leitura do arquivo: campo vazio é ausente, nunca zero', () => {
    it('valorDoCampo("") e a soma de campos todos vazios são nulos; a tela mostra "—"', () => {
        expect(valorDoCampo('')).toBeNull()
        expect(valorDoCampo('0,00')).toBe(0)
        expect(valorDoCampo('1550,5')).toBe(1550.5)
        const vazio = lerRegistro('|C190|000|1101|18|||||||||', 1)
        expect(somaDoCampo([vazio, vazio], 'VL_ICMS')).toBeNull()
        // em centavos: 0,01 + 0,14 = 0,15 (em ponto flutuante, 0,14 × 100 = 14,000…002, e a soma daria 0,15000000000000002)
        expect(somaDoCampo([vazio, lerRegistro('|C190|000|1101|18|10,10||0,01||||||', 2), lerRegistro('|C190|000|1101|18|10,10||0,14||||||', 3)], 'VL_ICMS')).toBe(0.15)
        expect(reaisDoCampo('')).toBe('—')
        expect(quantidadeDoCampo('')).toBe('—')
    })

    it('cada C170 e C190 fica sob a nota (C100) que o precede no arquivo', () => {
        const a = lerArquivo(NOVEMBRO.linhas)
        const c100 = campos(NOVEMBRO.texto, 'C100')
        expect(a.documentos.map((d) => d.c100.campos.NUM_DOC)).toEqual(c100.map((x) => x[7]))
        expect(a.documentos.map((d) => d.c170.length)).toEqual([2, 0, 0]) // a entrada 123 tem os 2 itens; as saídas, só o C190 (Guia, Exceção 2)
        expect(a.documentos.map((d) => d.c190.length)).toEqual([1, 1, 1])
        expect(a.documentos[0].c170.map((r) => r.campos.COD_ITEM)).toEqual([PERFIL, VIDRO])
    })

    it('o nome de cada campo vem do leiaute, na posição do arquivo', () => {
        const r = lerRegistro(NOVEMBRO.linhas.find((l) => l.startsWith('|E110|')) as string, 7)
        expect(r.reg).toBe('E110')
        expect(r.campos.VL_TOT_DEBITOS).toBe('660,00')
        expect(r.campos.VL_ICMS_RECOLHER).toBe('390,00')
        expect(r.numeroDaLinha).toBe(7)
    })
})
