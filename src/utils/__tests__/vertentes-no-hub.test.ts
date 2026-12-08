import {
  vertentesNoHub,
  maoDeObraDoLancamento,
  ESCOLHA_DA_PRINCIPAL,
  ROTULO_PADRAO_DA_PRINCIPAL,
  type MaoDeObraProdutiva,
} from '@/utils/maos-de-obra-produtivas'
import { espelhoDoEstorno } from '@/utils/serie-e-estorno'

const linha = (p: Partial<MaoDeObraProdutiva>): MaoDeObraProdutiva => ({
  id: 'x', tenant_id: 't', nome: 'X', principal: false, ordem: 1,
  funcionarios: 1, horas_mensais_por_funcionario: 100, arquivada_em: null, ...p,
})

describe('as vertentes no Hub', () => {
  it('só a principal (sem cadastro e sem lançamento de outra): o grupo não se divide', () => {
    expect(vertentesNoHub([{ maoDeObraId: null, values: { '2026-11': 5000 }, averageRS: 5000 }], [])).toEqual([])
  })

  it('a principal primeiro, depois a secundária, cada uma só com o valor dela (o Hub não divide por minutos)', () => {
    const r = vertentesNoHub(
      [
        { maoDeObraId: 'a', values: { '2026-11': 6000 }, averageRS: 6000 },
        { maoDeObraId: null, values: { '2026-11': 9000 }, averageRS: 9000 },
      ],
      [linha({ id: 'a', nome: 'Alumínio', funcionarios: 2, horas_mensais_por_funcionario: 200 })],
    )
    expect(r.map((v) => v.rotulo)).toEqual([ROTULO_PADRAO_DA_PRINCIPAL, 'Alumínio'])
    expect(r[0]).toEqual({ id: null, rotulo: ROTULO_PADRAO_DA_PRINCIPAL, values: { '2026-11': 9000 }, mediaMensal: 9000 })
    expect(r[1]).toEqual({ id: 'a', rotulo: 'Alumínio', values: { '2026-11': 6000 }, mediaMensal: 6000 })
  })

  it('vertente cadastrada sem lançamento aparece com média zero', () => {
    const r = vertentesNoHub([{ maoDeObraId: null, values: {}, averageRS: 100 }], [linha({ id: 'v', nome: 'Vidro' })])
    expect(r[1]).toMatchObject({ id: 'v', rotulo: 'Vidro', mediaMensal: 0 })
  })

  it('lançamento numa vertente que não está mais na lista ativa aparece, com o rótulo que se anuncia', () => {
    const r = vertentesNoHub(
      [{ maoDeObraId: 's', values: { '2026-10': 300 }, averageRS: 300 }],
      [linha({ id: 's', nome: 'Serralheria', arquivada_em: '2026-12-01' })],
    )
    expect(r.map((v) => v.rotulo)).toEqual([ROTULO_PADRAO_DA_PRINCIPAL, 'Serralheria (arquivada)'])
  })
})

describe('a vertente que o lançamento grava', () => {
  it('no grupo de MO produtiva, a vertente escolhida', () => expect(maoDeObraDoLancamento('MAO_DE_OBRA_PRODUTIVA', 'a')).toBe('a'))
  it('a principal e "sem escolha" gravam nulo', () => {
    expect(maoDeObraDoLancamento('MAO_DE_OBRA_PRODUTIVA', ESCOLHA_DA_PRINCIPAL)).toBeNull()
    expect(maoDeObraDoLancamento('MAO_DE_OBRA_PRODUTIVA', undefined)).toBeNull()
  })
  it('escolha que sobrou de outra categoria não vai para outro grupo', () => expect(maoDeObraDoLancamento('DESPESA_FIXA', 'a')).toBeNull())
})

describe('o estorno fica na vertente do original', () => {
  const original = { id: 'e1', tenant_id: 't', type: 'EXPENSE' as const, amount: 100, expense_group: 'MAO_DE_OBRA_PRODUTIVA' }
  it('com vertente, o espelho leva a mesma', () => expect(espelhoDoEstorno({ ...original, mao_de_obra_id: 'a' }, '2026-12-08').mao_de_obra_id).toBe('a'))
  it('sem vertente (a principal), o espelho grava nulo', () => expect(espelhoDoEstorno(original, '2026-12-08').mao_de_obra_id).toBeNull())
})
