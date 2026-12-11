import { describe, expect, it } from 'vitest'
import { normalizarRepositorio } from './configuracao'

describe('normalizarRepositorio', () => {
  it('aceita usuario/repo e o endereço do GitHub', () => {
    expect(normalizarRepositorio('dono/frota-dados')).toBe('dono/frota-dados')
    expect(normalizarRepositorio(' https://github.com/dono/frota-dados/ ')).toBe('dono/frota-dados')
    expect(normalizarRepositorio('https://github.com/dono/frota-dados.git')).toBe('dono/frota-dados')
  })

  it('recusa o que não é repositório', () => {
    expect(normalizarRepositorio('frota-dados')).toBeNull()
    expect(normalizarRepositorio('')).toBeNull()
    expect(normalizarRepositorio('a/b/c')).toBeNull()
  })
})
