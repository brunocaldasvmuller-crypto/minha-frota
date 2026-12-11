import { describe, expect, it } from 'vitest'
import { diferencasVistorias, fotosFeitas, type Vistoria } from './vistorias'

const base = { criado_em: '', atualizado_em: '', registrado_por: 'Bruno' as const, situacao: 'ok' as const, veiculoId: 'v', tipo: 'periodica' as const }

describe('vistorias', () => {
  it('conta as fotos e compara duas vistorias na ordem das datas', () => {
    const a: Vistoria = { ...base, id: 'a', data: '2026-10-01', km: 10_000, pneus: 'Bom', fotos: { frente: 'x', painel: 'y' } }
    const b: Vistoria = { ...base, id: 'b', data: '2026-12-01', km: 15_500, pneus: 'Regular', avarias: 'risco porta traseira' }
    expect(fotosFeitas(a)).toBe(2)
    expect(diferencasVistorias(b, a)).toEqual([
      { campo: 'Km', antes: '10.000', depois: '15.500' },
      { campo: 'Pneus', antes: 'Bom', depois: 'Regular' },
      { campo: 'Avarias', antes: '—', depois: 'risco porta traseira' },
    ])
  })
})
