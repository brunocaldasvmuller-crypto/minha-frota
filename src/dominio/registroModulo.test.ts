import { describe, expect, it } from 'vitest'
import { cancelarRegistro, despesaDaOrigem, reativarRegistro, sincronizarDespesa, type DespesaDesejada, type RegistroModulo } from './registroModulo'

const desejada: DespesaDesejada = {
  veiculoId: 'v', data: '2026-10-02', dataPagamento: '2026-10-05', valor: 19_523, categoria: 'Multa', descricao: 'Multa AB123', origem: 'multa', origemId: 'm1',
}
const agora = new Date('2026-10-10T12:00:00Z')

describe('sincronizarDespesa', () => {
  it('cria, deixa igual, altera e cancela', () => {
    const criada = sincronizarDespesa(undefined, desejada, 'Bruno', 'x', agora)!
    expect(criada).toMatchObject({ ...desejada, mesesRateio: 1, situacao: 'ok', registrado_por: 'Bruno' })
    expect(sincronizarDespesa(criada, desejada, 'Bruno', 'x', agora)).toBeNull()
    const alterada = sincronizarDespesa(criada, { ...desejada, valor: 20_000, dataPagamento: undefined }, 'Marcio', 'x', agora)!
    expect(alterada).toMatchObject({ id: criada.id, valor: 20_000, registrado_por: 'Marcio' })
    expect(alterada.dataPagamento).toBeUndefined()
    const cancelada = sincronizarDespesa(alterada, null, 'Bruno', 'Multa repassada à gestora', agora)!
    expect(cancelada).toMatchObject({ situacao: 'cancelada', motivoCancelamento: 'Multa repassada à gestora' })
    expect(sincronizarDespesa(cancelada, null, 'Bruno', 'x', agora)).toBeNull()
    // voltou a ser paga por nós: nova despesa
    const nova = sincronizarDespesa(cancelada, desejada, 'Bruno', 'x', agora)!
    expect(nova.id).not.toBe(criada.id)
    expect(despesaDaOrigem([cancelada, nova], 'multa', 'm1')?.id).toBe(nova.id)
  })
})

describe('cancelar e reativar', () => {
  it('exige motivo e volta ao normal', () => {
    const r: RegistroModulo = { id: '1', criado_em: '', atualizado_em: '', registrado_por: 'Bruno', situacao: 'ok' }
    expect(() => cancelarRegistro(r, ' ', 'Bruno')).toThrow()
    const c = cancelarRegistro(r, 'lançado em dobro', 'Marcio', agora)
    expect(c).toMatchObject({ situacao: 'cancelado', motivoCancelamento: 'lançado em dobro', registrado_por: 'Marcio' })
    expect(reativarRegistro(c, 'Bruno', agora)).toEqual({ ...r, atualizado_em: c.atualizado_em, registrado_por: 'Bruno' })
  })
})
