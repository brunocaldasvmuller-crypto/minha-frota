import { describe, expect, it } from 'vitest'
import { consorciosNoPeriodo, parcelasContadas, resumoConsorcio, valorParcelaEm, type Consorcio } from './consorcios'
import { fluxoDeCaixa } from './relatoriosAmpliados'

const c: Consorcio = {
  id: 'c', criado_em: '', atualizado_em: '', registrado_por: 'Bruno', situacao: 'ok',
  nome: 'Teste', valorParcela: 80_000, parcelas: 60, primeiraParcela: '2026-08-31',
  reajustes: [{ data: '2027-01-01', valor: 90_000 }, { data: '2026-11-01', valor: 85_000 }],
}
const hoje = '2026-12-18'

describe('consórcios', () => {
  it('reajuste vale para as parcelas a partir da data, em qualquer ordem', () => {
    expect(['2026-10-31', '2026-11-30', '2027-01-31'].map((d) => valorParcelaEm(c, d))).toEqual([80_000, 85_000, 90_000])
  })

  it('conta as vencidas como pagas, ajustando o fim do mês', () => {
    expect(parcelasContadas(c).slice(0, 3).map((p) => p.data)).toEqual(['2026-08-31', '2026-09-30', '2026-10-31'])
    expect(resumoConsorcio(c, hoje)).toEqual({
      pagas: 4, totalPago: 325_000, restantes: 56, totalRestante: 85_000 + 55 * 90_000, proxima: { n: 5, data: '2026-12-31', valor: 85_000 },
    })
  })

  it('no período conta só até hoje e ignora cancelado', () => {
    expect(consorciosNoPeriodo([c], { inicio: '2026-11-01', fim: '2026-11-30' }, hoje)).toBe(85_000)
    expect(consorciosNoPeriodo([c], { inicio: '2026-12-01', fim: '2026-12-31' }, hoje)).toBe(0)
    expect(consorciosNoPeriodo([{ ...c, situacao: 'cancelado' }], { inicio: '2026-01-01', fim: '2026-12-31' }, hoje)).toBe(0)
  })

  it('para de contar a partir da contemplação e informa o que falta', () => {
    const k = { ...c, contempladoEm: '2026-10-31' }
    expect(consorciosNoPeriodo([k], { inicio: '2026-01-01', fim: '2026-12-31' }, hoje)).toBe(160_000)
    expect(resumoConsorcio(k, hoje)).toMatchObject({ pagas: 2, restantes: 58, proxima: { n: 3, data: '2026-10-31', valor: 80_000 } })
  })

  it('tem linha própria no fluxo de caixa, inclusive nos meses previstos', () => {
    const f = fluxoDeCaixa({ veiculos: [], relatorios: [], despesas: [], consorcios: [c], hoje })
    const mes = (m: string) => f.find((l) => l.mes === m)!
    expect([mes('2026-11').consorcios, mes('2026-11').saldo]).toEqual([85_000, -85_000])
    expect([mes('2027-01').consorcios, mes('2027-01').previsto]).toEqual([90_000, true])
    const contemplado = fluxoDeCaixa({ veiculos: [], relatorios: [], despesas: [], consorcios: [{ ...c, contempladoEm: '2026-12-10' }], hoje })
    expect(contemplado.filter((l) => l.mes >= '2026-12').every((l) => l.consorcios === 0)).toBe(true)
  })
})
