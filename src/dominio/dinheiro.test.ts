import { describe, expect, it } from 'vitest'
import { centavosParaTexto, formatarReais, lerReais } from './dinheiro'

describe('formatarReais', () => {
  it('formata em reais', () => {
    expect(formatarReais(166000)).toBe('R$ 1.660,00')
    expect(formatarReais(46429)).toBe('R$ 464,29')
    expect(centavosParaTexto(123456)).toBe('1.234,56')
  })
})

describe('lerReais', () => {
  it.each([
    ['650', 65000],
    ['650,00', 65000],
    ['R$ 1.660,00', 166000],
    ['1.660', 166000],
    ['1660,5', 166050],
    ['240.5', 24050],
    ['0,99', 99],
    ['12.345.678,90', 1234567890],
    ['-10,00', -1000],
  ])('%s → %i centavos', (texto, centavos) => {
    expect(lerReais(texto)).toBe(centavos)
  })

  it.each(['', 'abc', '1,2,3', '1.23.4', '10,999', '1.2345'])('recusa "%s"', (texto) => {
    expect(lerReais(texto)).toBeNull()
  })
})
