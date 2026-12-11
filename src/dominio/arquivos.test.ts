import { describe, expect, it } from 'vitest'
import { caminhoArquivo, comExtensao, dimensoesReduzidas, nomeSeguro } from './arquivos'

describe('dimensoesReduzidas', () => {
  it('lado maior até 1600 px, mantendo a proporção', () => {
    expect(dimensoesReduzidas(4000, 3000)).toEqual({ largura: 1600, altura: 1200 })
    expect(dimensoesReduzidas(3000, 4000)).toEqual({ largura: 1200, altura: 1600 })
    expect(dimensoesReduzidas(800, 600)).toEqual({ largura: 800, altura: 600 })
  })
})

describe('nomes de arquivo', () => {
  it('limpa acentos e símbolos', () => {
    expect(nomeSeguro('Nota Fiscal Ônix (1).PDF')).toBe('nota-fiscal-onix-1.pdf')
    expect(nomeSeguro('???.jpg')).toBe('arquivo.jpg')
    expect(comExtensao('IMG_0001.HEIC', 'jpg')).toBe('IMG_0001.jpg')
  })

  it('monta o caminho no repositório de dados', () => {
    expect(caminhoArquivo('veiculos', 'abc', 'CRLV 2026.pdf', new Date('2026-12-11T15:04:05Z'))).toBe(
      'arquivos/veiculos/abc/20261211-150405-crlv-2026.pdf',
    )
  })
})
