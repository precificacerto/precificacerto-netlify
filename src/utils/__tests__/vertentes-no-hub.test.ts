import { vertentesNoHub, ROTULO_PADRAO_DA_PRINCIPAL, type MaoDeObraProdutiva } from '@/utils/maos-de-obra-produtivas'

const linha = (p: Partial<MaoDeObraProdutiva>): MaoDeObraProdutiva => ({
  id: 'x', tenant_id: 't', nome: 'X', principal: false, ordem: 1,
  funcionarios: 1, horas_mensais_por_funcionario: 100, arquivada_em: null, ...p,
})

describe('as vertentes no Hub', () => {
  it('só a principal (sem cadastro e sem lançamento de outra): o grupo não se divide', () => {
    expect(vertentesNoHub([{ maoDeObraId: null, values: { '2026-11': 5000 }, averageRS: 5000 }], [])).toEqual([])
  })

  it('a principal primeiro, depois a secundária com o custo por minuto = média ÷ funcionários × horas × 60', () => {
    const r = vertentesNoHub(
      [
        { maoDeObraId: 'a', values: { '2026-11': 6000 }, averageRS: 6000 },
        { maoDeObraId: null, values: { '2026-11': 9000 }, averageRS: 9000 },
      ],
      [linha({ id: 'a', nome: 'Alumínio', funcionarios: 2, horas_mensais_por_funcionario: 200 })],
    )
    expect(r.map((v) => v.rotulo)).toEqual([ROTULO_PADRAO_DA_PRINCIPAL, 'Alumínio'])
    expect(r[0]).toMatchObject({ id: null, mediaMensal: 9000, custoPorMinuto: null })
    // 6000 ÷ (2 × 200 × 60 = 24000) = 0,25
    expect(r[1]).toMatchObject({ id: 'a', mediaMensal: 6000, custoPorMinuto: 0.25 })
  })

  it('vertente cadastrada sem lançamento aparece com média zero (os minutos existem, o custo ainda não)', () => {
    const r = vertentesNoHub([{ maoDeObraId: null, values: {}, averageRS: 100 }], [linha({ id: 'v', nome: 'Vidro' })])
    expect(r[1]).toMatchObject({ id: 'v', rotulo: 'Vidro', mediaMensal: 0, custoPorMinuto: 0 })
  })

  it('lançamento numa vertente que não está mais na lista ativa aparece, com o rótulo que se anuncia', () => {
    const r = vertentesNoHub(
      [{ maoDeObraId: 's', values: { '2026-10': 300 }, averageRS: 300 }],
      [linha({ id: 's', nome: 'Serralheria', arquivada_em: '2026-12-01' })],
    )
    expect(r.map((v) => v.rotulo)).toEqual([ROTULO_PADRAO_DA_PRINCIPAL, 'Serralheria (arquivada)'])
  })
})
