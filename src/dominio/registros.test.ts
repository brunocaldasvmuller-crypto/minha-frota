import { describe, expect, it } from 'vitest'
import { alterarRegistro, aplicarAlteracoes, criarRegistro } from './registros'

describe('criarRegistro', () => {
  it('preenche id, datas e autor', () => {
    const r = criarRegistro({ texto: 'oi' }, 'Bruno', new Date('2026-12-11T12:00:00Z'))
    expect(r.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(r.criado_em).toBe('2026-12-11T12:00:00.000Z')
    expect(r.atualizado_em).toBe(r.criado_em)
    expect(r.registrado_por).toBe('Bruno')
    expect(r.texto).toBe('oi')
  })
})

describe('alterarRegistro', () => {
  it('muda o conteúdo e atualiza atualizado_em, mantendo criado_em', () => {
    const r = criarRegistro({ texto: 'oi' }, 'Bruno', new Date('2026-12-11T12:00:00Z'))
    const r2 = alterarRegistro(r, { texto: 'olá' }, 'Marcio', new Date('2026-12-11T13:00:00Z'))
    expect(r2.texto).toBe('olá')
    expect(r2.criado_em).toBe(r.criado_em)
    expect(r2.atualizado_em).toBe('2026-12-11T13:00:00.000Z')
    expect(r2.registrado_por).toBe('Marcio')
  })
})

describe('aplicarAlteracoes', () => {
  it('substitui pelo id e acrescenta os novos', () => {
    const a = criarRegistro({ texto: 'a' }, 'Bruno')
    const b = criarRegistro({ texto: 'b' }, 'Bruno')
    const a2 = { ...a, texto: 'a2' }
    const resultado = aplicarAlteracoes([a], [a2, b])
    expect(resultado.map((r) => r.texto)).toEqual(['a2', 'b'])
  })
})
