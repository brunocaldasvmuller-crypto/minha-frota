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

import { adicionarMeses, dataValida, nomeMes } from './datas'

describe('adicionarMeses', () => {
  it('soma meses e ajusta o fim do mês', () => {
    expect(adicionarMeses('2026-01-10', 1)).toBe('2026-02-10')
    expect(adicionarMeses('2026-01-31', 1)).toBe('2026-02-28')
    expect(adicionarMeses('2028-01-31', 1)).toBe('2028-02-29')
    expect(adicionarMeses('2026-11-15', 3)).toBe('2027-02-15')
    expect(adicionarMeses('2026-03-31', -1)).toBe('2026-02-28')
  })
})

describe('dataValida', () => {
  it('confere o calendário', () => {
    expect(dataValida('2026-02-28')).toBe(true)
    expect(dataValida('2026-02-29')).toBe(false)
    expect(dataValida('2026-13-01')).toBe(false)
    expect(dataValida('02/10/2026')).toBe(false)
  })
})

describe('nomeMes', () => {
  it('escreve o mês por extenso', () => {
    expect(nomeMes('2026-12')).toBe('dezembro de 2026')
  })
})

import { adicionarDias, dataComDia, diaDaSemana, ultimaSexta } from './datas'

describe('semana', () => {
  it('dia da semana e última sexta', () => {
    expect(diaDaSemana('2026-10-02')).toBe(5)
    expect(ultimaSexta('2026-10-02')).toBe('2026-10-02')
    expect(ultimaSexta('2026-10-03')).toBe('2026-10-02')
    expect(ultimaSexta('2026-10-08')).toBe('2026-10-02')
    expect(ultimaSexta('2026-12-11')).toBe('2026-12-11')
    expect(adicionarDias('2026-12-30', 3)).toBe('2027-01-02')
    expect(dataComDia('2026-10-02')).toBe('sexta 02/10/2026')
  })
})
