import { describe, expect, it } from 'vitest'
import { formatarData, hojeSaoPaulo } from './datas'

describe('hojeSaoPaulo', () => {
  it('usa o dia de São Paulo, não o de UTC', () => {
    // 02:30 UTC de 11/12 ainda é 23:30 de 10/12 em São Paulo.
    expect(hojeSaoPaulo(new Date('2026-12-11T02:30:00Z'))).toBe('2026-12-10')
    expect(hojeSaoPaulo(new Date('2026-12-11T03:00:00Z'))).toBe('2026-12-11')
  })
})

describe('formatarData', () => {
  it('converte AAAA-MM-DD para DD/MM/AAAA', () => {
    expect(formatarData('2026-10-02')).toBe('02/10/2026')
  })
})
