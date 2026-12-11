import { describe, expect, it } from 'vitest'
import { alertasCnh, cpfValido, formatarCpf, normalizarMotorista, quemEstavaComOCarro, validarMotorista, type Motorista } from './motoristas'

const base = { criado_em: '', atualizado_em: '', registrado_por: 'Bruno' as const, situacao: 'ok' as const }

describe('CPF', () => {
  it('valida dígitos e formata', () => {
    expect(cpfValido('529.982.247-25')).toBe(true)
    expect(cpfValido('529.982.247-24')).toBe(false)
    expect(cpfValido('111.111.111-11')).toBe(false)
    expect(formatarCpf('52998224725')).toBe('529.982.247-25')
  })

  it('só guarda CPF no aluguel direto', () => {
    expect(normalizarMotorista({ vinculo: 'gestora' as const, cpf: '529.982.247-25' })).toEqual({ vinculo: 'gestora' })
    expect(normalizarMotorista({ vinculo: 'direto' as const, cpf: '529.982.247-25' })).toEqual({ vinculo: 'direto', cpf: '52998224725' })
    expect(validarMotorista({ vinculo: 'direto', cpf: '123' })).toEqual({ cpf: 'CPF inválido.' })
    expect(validarMotorista({ vinculo: 'gestora', cpf: '123' })).toEqual({})
  })
})

describe('quem estava com o carro', () => {
  const ana: Motorista = { ...base, id: 'ana', nome: 'Ana', periodos: [{ veiculoId: 'v', inicio: '2026-01-01', fim: '2026-06-30' }] }
  const beto: Motorista = { ...base, id: 'beto', nome: 'Beto', periodos: [{ veiculoId: 'v', inicio: '2026-07-01' }] }
  it('pela data', () => {
    expect(quemEstavaComOCarro([ana, beto], 'v', '2026-06-30').map((m) => m.id)).toEqual(['ana'])
    expect(quemEstavaComOCarro([ana, beto], 'v', '2026-12-01').map((m) => m.id)).toEqual(['beto'])
    expect(quemEstavaComOCarro([ana, beto], 'outro', '2026-12-01')).toEqual([])
  })

  it('alerta da CNH', () => {
    expect(alertasCnh([{ ...ana, cnhValidade: '2026-12-20' }, { ...beto, cnhValidade: '2026-12-20', ativo: 'inativo' }], '2026-12-10')).toEqual([
      { nivel: 'atencao', texto: 'CNH de Ana: vence em 10 dias', rota: 'motoristas/ana', data: '2026-12-20' },
    ])
  })
})
