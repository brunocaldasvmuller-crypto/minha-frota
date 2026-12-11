import { describe, expect, it } from 'vitest'
import { mesclarPorId, mesmoConteudo } from './mesclagem'
import type { RegistroBase } from './tipos'

interface RegistroTeste extends RegistroBase {
  texto: string
}

function reg(id: string, texto: string, atualizado_em = '2026-12-11T12:00:00.000Z'): RegistroTeste {
  return { id, texto, criado_em: '2026-12-11T12:00:00.000Z', atualizado_em, registrado_por: 'Marcio' }
}

describe('mesclarPorId', () => {
  it('registros novos dos dois lados entram', () => {
    const base = [reg('1', 'um')]
    const local = [...base, reg('L', 'do Marcio')]
    const remoto = [...base, reg('R', 'do Bruno')]
    const { itens, conflitos } = mesclarPorId(base, local, remoto)
    expect(itens.map((r) => r.id)).toEqual(['1', 'R', 'L'])
    expect(conflitos).toEqual([])
  })

  it('alteração feita só de um lado prevalece, sem conflito', () => {
    const base = [reg('1', 'um'), reg('2', 'dois')]
    const local = [reg('1', 'um editado', '2026-12-11T13:00:00.000Z'), reg('2', 'dois')]
    const remoto = [reg('1', 'um'), reg('2', 'dois editado', '2026-12-11T12:30:00.000Z')]
    const { itens, conflitos } = mesclarPorId(base, local, remoto)
    expect(itens.map((r) => r.texto)).toEqual(['um editado', 'dois editado'])
    expect(conflitos).toEqual([])
  })

  it('mesmo registro editado dos dois lados: vale o mais recente e avisa', () => {
    const base = [reg('1', 'um')]
    const local = [reg('1', 'versão do Marcio', '2026-12-11T13:00:00.000Z')]
    const remoto = [reg('1', 'versão do Bruno', '2026-12-11T13:05:00.000Z')]
    const r1 = mesclarPorId(base, local, remoto)
    expect(r1.itens[0]?.texto).toBe('versão do Bruno')
    expect(r1.conflitos).toEqual([{ id: '1', vencedor: 'remoto' }])

    const localMaisNovo = [reg('1', 'versão do Marcio', '2026-12-11T13:10:00.000Z')]
    const r2 = mesclarPorId(base, localMaisNovo, remoto)
    expect(r2.itens[0]?.texto).toBe('versão do Marcio')
    expect(r2.conflitos).toEqual([{ id: '1', vencedor: 'local' }])
  })

  it('os dois fizeram a mesma alteração: sem conflito', () => {
    const base = [reg('1', 'um')]
    const igual = [reg('1', 'igual', '2026-12-11T13:00:00.000Z')]
    expect(mesclarPorId(base, igual, igual).conflitos).toEqual([])
  })

  it('registro que sumiu de um lado não é apagado', () => {
    const base = [reg('1', 'um')]
    const { itens } = mesclarPorId(base, [reg('1', 'um')], [])
    expect(itens.map((r) => r.id)).toEqual(['1'])
  })

  it('arquivo ainda não existia: base vazia', () => {
    const { itens, conflitos } = mesclarPorId([], [reg('L', 'meu')], [reg('R', 'dele')])
    expect(itens.map((r) => r.id)).toEqual(['R', 'L'])
    expect(conflitos).toEqual([])
  })
})

describe('mesmoConteudo', () => {
  it('ignora a ordem das chaves', () => {
    expect(mesmoConteudo({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 })).toBe(true)
    expect(mesmoConteudo({ a: 1 }, { a: 2 })).toBe(false)
  })
})
