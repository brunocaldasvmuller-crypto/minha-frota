import { describe, expect, it } from 'vitest'
import { formVazio, formatarTelefone, lerForm, linkWhatsApp, mesclarComEsquema, paraForm, type CampoEsquema } from './esquema'

const esquema: CampoEsquema[] = [
  { chave: 'nome', rotulo: 'Nome', tipo: 'texto', obrigatorio: true, maiusculas: true },
  { chave: 'valor', rotulo: 'Valor', tipo: 'dinheiro' },
  { chave: 'quando', rotulo: 'Quando', tipo: 'datahora' },
  { chave: 'pontos', rotulo: 'Pontos', tipo: 'inteiro', min: 0, max: 40 },
  { chave: 'taxa', rotulo: 'Taxa', tipo: 'decimal', min: 0, max: 100 },
  { chave: 'tipo', rotulo: 'Tipo', tipo: 'selecao', opcoes: ['A', { valor: 'b', rotulo: 'Bê' }], padrao: 'A' },
  { chave: 'pago', rotulo: 'Pago', tipo: 'sim-nao' },
  { chave: 'data', rotulo: 'Pago em', tipo: 'data', obrigatorio: true, quando: (f) => f.pago === 'sim' },
  { chave: 'tel', rotulo: 'Tel', tipo: 'telefone' },
]

describe('esquema de formulário', () => {
  it('lê, converte e omite vazios', () => {
    const f = { ...formVazio(esquema), nome: ' onix ', valor: '1.234,56', pontos: '7', taxa: '2,5', tel: '+55 (11) 91234-5678', quando: '2026-10-02T14:30' }
    const r = lerForm(esquema, f)
    expect(r).toEqual({
      ok: true,
      dados: { nome: 'ONIX', valor: 123_456, pontos: 7, taxa: 2.5, tipo: 'A', pago: false, tel: '11912345678', quando: '2026-10-02T14:30' },
    })
  })

  it('valida e respeita campos condicionais', () => {
    const r = lerForm(esquema, { ...formVazio(esquema), pontos: '50', tipo: 'x', pago: 'sim', quando: '2026-10-02T25:00', tel: '1234' })
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(Object.keys(r.erros).sort()).toEqual(['data', 'nome', 'pontos', 'quando', 'tel', 'tipo'])
  })

  it('ida e volta pelo formulário, e mescla preserva o que não é do esquema', () => {
    const registro = { id: '1', anexos: [1], nome: 'ONIX', valor: 123_456, taxa: 2.5, pago: true, data: '2026-10-02' }
    const f = paraForm(esquema, registro)
    expect(f).toMatchObject({ valor: '1.234,56', taxa: '2,5', pago: 'sim', data: '2026-10-02', tipo: 'A' })
    const lido = lerForm(esquema, { ...f, valor: '' })
    if (!lido.ok) throw new Error()
    expect(mesclarComEsquema(esquema, registro, lido.dados)).toEqual({ id: '1', anexos: [1], nome: 'ONIX', taxa: 2.5, pago: true, data: '2026-10-02', tipo: 'A' })
  })

  it('telefone e WhatsApp', () => {
    expect(formatarTelefone('11912345678')).toBe('(11) 91234-5678')
    expect(linkWhatsApp('11912345678', 'Olá, tudo bem?')).toBe('https://wa.me/5511912345678?text=Ol%C3%A1%2C%20tudo%20bem%3F')
  })
})
