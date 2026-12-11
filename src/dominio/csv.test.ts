import { describe, expect, it } from 'vitest'
import { gerarCsv, percentualCsv, reaisCsv } from './csv'

describe('gerarCsv', () => {
  it('usa ; e BOM, e põe aspas quando precisa', () => {
    expect(gerarCsv(['Carro', 'Valor'], [['Onix; preto', reaisCsv(123_456)], ['Argo "D"', null]])).toBe(
      '﻿Carro;Valor\r\n"Onix; preto";1234,56\r\n"Argo ""D""";\r\n',
    )
  })

  it('formata reais e percentuais', () => {
    expect(reaisCsv(-41_000.4)).toBe('-410,00')
    expect(percentualCsv(5 / 7)).toBe('71,4')
    expect(percentualCsv(null)).toBe('')
  })
})
