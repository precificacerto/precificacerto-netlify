/**
 * A TELA Fiscal › SPED (dono do produto, 29/12/2026): as pendências do mês aparecem com o lugar de preencher e travam o "Gerar arquivo"; o mês
 * fechado mostra quem fechou e o "Reabrir" só se habilita para o administrador; o aviso diz que as saídas e a apuração são da contabilidade.
 * Dados fictícios.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { TelaDoSped, type EstadoDoSped } from '@/page-parts/fiscal/sped.component'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })

const configuracao: EstadoDoSped['configuracao'] = {
    perfil: 'A', leiauteBlocoK: '1', indAtiv: '0', clasEstabInd: '00', codMun: '3550308', fantasia: 'Ficticia', inscricaoMunicipal: null, inscricaoEstadual: '110042490114',
    inventarioMes: 2, inventarioMotivo: '01', contaContabilEstoque: '1.1.3.01',
    contador: { nome: 'Contadora Ficticia', cpf: '52998224725', crc: 'SP1', cnpj: null, cep: null, endereco: null, numero: null, complemento: null, bairro: null, fone: null, email: 'c@exemplo.com.br', codMun: '3550308' },
}
const estado = (o: Partial<EstadoDoSped>): EstadoDoSped => ({
    competencia: '2026-11', configuracao, fechamentos: [], historico: [], podeReabrir: false,
    pendencias: { faltas: [], avisos: [], itens: [{ id: 'i1', descricao: 'PERFIL FICTICIO', unidade: 'BR', tipo: null, ncm: null }] }, ...o,
})
async function montar(el: React.ReactElement) {
    const host = document.createElement('div'); document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => { root.render(el) })
    return { host, root }
}
const nada = (): void => undefined
const props = { erro: null as string | null, podeEditar: true, ocupado: false, competencia: '2026-11', onCompetencia: nada, onGerar: jest.fn(), onFechar: jest.fn(), onReabrir: nada, onSalvarConfiguracao: nada, onItem: nada }
const botao = (host: HTMLElement, texto: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === texto) as HTMLButtonElement

describe('a tela do SPED', () => {
    it('as pendências aparecem com o lugar de preencher e o "Gerar arquivo" fica desabilitado', async () => {
        const falta = { registro: 'K200', campo: 'QTD', oQue: 'o mês 11/2026 não está fechado: o K200 é o saldo congelado no fechamento', onde: 'Fiscal › SPED › Fechar o mês' }
        const { host } = await montar(<TelaDoSped {...props} estado={estado({ pendencias: { faltas: [falta], avisos: [], itens: [] } })} />)
        expect(host.textContent).toContain(falta.oQue)
        expect(host.textContent).toContain(falta.onde)
        expect(host.textContent).toContain('1 pendência(s): o arquivo não sai até resolver')
        expect(botao(host, 'Gerar arquivo').disabled).toBe(true)
    })

    it('sem pendência, gera com a finalidade escolhida (0 original)', async () => {
        const onGerar = jest.fn()
        const { host } = await montar(<TelaDoSped {...props} onGerar={onGerar} estado={estado({})} />)
        expect(host.textContent).toContain('Nada falta: o arquivo pode ser gerado.')
        // eslint-disable-next-line testing-library/no-unnecessary-act -- clique fora da Testing Library
        await act(async () => { botao(host, 'Gerar arquivo').click() })
        expect(onGerar).toHaveBeenCalledWith('0')
    })

    it('o mês fechado mostra quem fechou; o "Reabrir" só se habilita para o administrador', async () => {
        const fechado: EstadoDoSped['fechamentos'][number] = { id: 'f1', competencia: '2026-11', fechadoEm: '2026-12-02T13:00:00Z', fechadoPor: 'Admin Ficticio', reabertoEm: null, reabertoPor: null, motivo: null, itens: 2 }
        const comum = await montar(<TelaDoSped {...props} estado={estado({ fechamentos: [fechado], podeReabrir: false })} />)
        expect(comum.host.textContent).toContain('por Admin Ficticio · 2 item(ns) congelado(s)')
        expect(botao(comum.host, 'Reabrir o mês').disabled).toBe(true)
        expect(comum.host.textContent).toContain('Só o administrador da empresa reabre.')
        const admin = await montar(<TelaDoSped {...props} estado={estado({ fechamentos: [fechado], podeReabrir: true })} />)
        expect(botao(admin.host, 'Reabrir o mês').disabled).toBe(false)
    })

    it('o mês aberto oferece "Fechar o mês"', async () => {
        const onFechar = jest.fn()
        const { host } = await montar(<TelaDoSped {...props} onFechar={onFechar} estado={estado({})} />)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- clique fora da Testing Library
        await act(async () => { botao(host, 'Fechar o mês').click() })
        expect(onFechar).toHaveBeenCalledTimes(1)
    })

    it('o aviso diz que o sistema não emite NF-e de saída e que a apuração é da contabilidade', async () => {
        const { host } = await montar(<TelaDoSped {...props} estado={estado({})} />)
        expect(host.textContent).toContain('não emite NF-e de saída')
        expect(host.textContent).toContain('o PVA exige o E100/E110')
    })
})
