import { describe, expect, it } from 'vitest'
import { lerRelatorio, montarLinhas, separarMarcaModelo } from './leituraPdf'
import { conferirRelatorio, formParaRelatorio, lidoParaForm } from './relatorios'

/** Texto do CLAUDE.md (dados do proprietário e placas trocados). */
export const TEXTO_EXEMPLO = `Relatório de Proprietário, Veículos e Manutenções — Pagamento: sexta 02/10/2026
ID Nome Proprietário CPF Telefone
113 NOME DO PROPRIETARIO 00000000000 900000000
ID Nº Diárias Valor Semanal Veículos Status Veículo Status Locação
314 1 7 R$ 650,00 FIAT ARGO AAA1A11 Disponível Locado
239 2 7 R$ 600,00 FIAT ARGO DRIVE BBB2B22 Disponível Locado
237 3 7 R$ 650,00 GM ONIX PLUS CCC3C33 Disponível Locado
Manutenções do veículo: FIAT ARGO - Placa: AAA1A11 VL Semanal: R$ 650,00 | (7 dias)
ID Nº Vencimento Pagamento Descrição Valor R$ Obs.
Nenhuma manutenção registrada para este veículo
Subtotal: R$ 0,00 Semanal Líquido: R$ 650,00
Manutenções do veículo: FIAT ARGO DRIVE - Placa: BBB2B22 VL Semanal: R$ 600,00 | (7 dias)
ID Nº Vencimento Pagamento Descrição Valor R$ Obs.
Nenhuma manutenção registrada para este veículo
Subtotal: R$ 0,00 Semanal Líquido: R$ 600,00
Manutenções do veículo: GM ONIX PLUS - Placa: CCC3C33 VL Semanal: R$ 650,00 | (7 dias)
ID Nº Vencimento Pagamento Descrição Valor R$ Obs.
237 1 28/09/2026 02/10/2026 TROCA DA BATERIA R$ 240,00
Subtotal: R$ 240,00 Semanal Líquido: R$ 410,00
Total Geral Manutenções: R$ 240,00
Total Geral Semanal Líquido: R$ 1.660,00`

const frota = [
  { id: 'argo', placa: 'AAA1A11', situacao: 'ativo' as const, administracao: 'gestora' as const },
  { id: 'drive', placa: 'BBB2B22', situacao: 'ativo' as const, administracao: 'gestora' as const },
  { id: 'onix', placa: 'CCC3C33', situacao: 'ativo' as const, administracao: 'gestora' as const },
]

describe('lerRelatorio com o texto do CLAUDE.md', () => {
  const lido = lerRelatorio(TEXTO_EXEMPLO.split('\n'))

  it('3 itens; Onix com 1 manutenção de R$ 240,00 e líquido de R$ 410,00; total líquido de R$ 1.660,00', () => {
    expect(lido.dataPagamento).toBe('2026-10-02')
    expect(lido.itens.map((i) => i.placa)).toEqual(['AAA1A11', 'BBB2B22', 'CCC3C33'])
    const onix = lido.itens[2]!
    expect(onix.descricaoVeiculo).toBe('GM ONIX PLUS')
    expect(onix.idGestora).toBe('237')
    expect(onix.statusVeiculo).toBe('Disponível')
    expect(onix.statusLocacao).toBe('Locado')
    expect(onix.secao?.manutencoes).toEqual([
      { idGestora: '237', numero: '1', vencimento: '2026-09-28', pagamento: '2026-10-02', descricao: 'TROCA DA BATERIA', valor: 24_000 },
    ])
    expect(onix.secao?.subtotal).toBe(24_000)
    expect(onix.secao?.liquido).toBe(41_000)
    expect(lido.totalManutencoes).toBe(24_000)
    expect(lido.totalLiquido).toBe(166_000)
    expect(lido.avisos).toEqual([])
  })

  it('não guarda CPF, telefone nem nome do proprietário', () => {
    const json = JSON.stringify(lido)
    expect(json).not.toContain('00000000000')
    expect(json).not.toContain('900000000')
    expect(json).not.toContain('PROPRIETARIO')
  })

  it('vira um formulário que confere sem alertas', () => {
    const form = lidoParaForm(lido, frota)
    expect(form.itens.map((i) => i.veiculoId)).toEqual(['argo', 'drive', 'onix'])
    const r = formParaRelatorio(form)
    if (!r.ok) throw new Error(JSON.stringify(r.erros))
    expect(r.dados.totalLiquido).toBe(166_000)
    expect(conferirRelatorio(r.dados, frota, [])).toEqual([])
  })

  it('placa desconhecida fica sem carro, com a placa do PDF guardada', () => {
    const form = lidoParaForm(lido, frota.slice(0, 2))
    expect(form.itens[2]).toMatchObject({ veiculoId: '', placaPdf: 'CCC3C33', descricaoPdf: 'GM ONIX PLUS' })
  })
})

describe('semana com menos dias (a gestora informa o valor considerado na seção do carro)', () => {
  const texto = TEXTO_EXEMPLO.replace(
    'Manutenções do veículo: FIAT ARGO - Placa: AAA1A11 VL Semanal: R$ 650,00 | (7 dias)',
    'Manutenções do veículo: FIAT ARGO - Placa: AAA1A11 VL Semanal: R$ 435,71 | (5 dias)',
  )
    .replace('Subtotal: R$ 0,00 Semanal Líquido: R$ 650,00', 'Subtotal: R$ 0,00 Semanal Líquido: R$ 435,71')
    .replace('Total Geral Semanal Líquido: R$ 1.660,00', 'Total Geral Semanal Líquido: R$ 1.445,71')
  const lido = lerRelatorio(texto.split('\n'))

  it('usa os dias e o valor da seção e avisa a diferença com a tabela', () => {
    expect(lido.itens[0]?.secao).toMatchObject({ valorConsiderado: 43_571, dias: 5, liquido: 43_571 })
    expect(lido.avisos).toEqual(['AAA1A11: a tabela diz 7 diária(s), mas a seção do carro diz 5 dia(s). Usei 5.'])
    const r = formParaRelatorio(lidoParaForm(lido, frota))
    if (!r.ok) throw new Error(JSON.stringify(r.erros))
    expect(r.dados.itens[0]).toMatchObject({ diarias: 5, valorSemanal: 65_000, valorConsiderado: 43_571, liquido: 43_571 })
    expect(conferirRelatorio(r.dados, frota, []).map((a) => a.texto)).toEqual([
      'AAA1A11: 5 diária(s). A gestora considerou R$ 435,71 (semanal cheio R$ 650,00; proporcional seria R$ 464,29).',
    ])
  })
})

describe('montarLinhas', () => {
  it('agrupa por altura e ordena por posição, mesmo fora de ordem', () => {
    const linhas = montarLinhas([
      { texto: 'Locado', x: 680, y: 377, pagina: 1 },
      { texto: '314', x: 24, y: 377, pagina: 1 },
      { texto: 'Total Geral Semanal Líquido:', x: 10, y: 700, pagina: 2 },
      { texto: 'R$ 650,00', x: 152, y: 377.5, pagina: 1 },
      { texto: 'Pagamento: sexta 02/10/2026', x: 525, y: 489, pagina: 1 },
      { texto: ' ', x: 300, y: 377, pagina: 1 },
    ])
    expect(linhas).toEqual(['Pagamento: sexta 02/10/2026', '314\tR$ 650,00\tLocado', 'Total Geral Semanal Líquido:'])
  })

  it('com células, separa status de várias palavras e observação da manutenção', () => {
    const lido = lerRelatorio([
      'Pagamento: sexta 02/10/2026',
      '314\t1\t6\tR$ 650,00\tFIAT ARGO AAA1A11\tEm manutenção\tNão locado',
      'Manutenções do veículo: FIAT ARGO - Placa: AAA1A11 VL Semanal: R$ 650,00\t|\t(6 dias)',
      '314\t1\t28/09/2026\t02/10/2026\tFREIO DIANTEIRO\tR$ 300,00\tparcela 1/2',
      'Subtotal:\tR$ 300,00\tSemanal Líquido: R$ 350,00',
      'Total Geral Manutenções:\tR$ 300,00',
      'Total Geral Semanal Líquido:\tR$ 350,00',
    ])
    expect(lido.itens[0]).toMatchObject({ statusVeiculo: 'Em manutenção', statusLocacao: 'Não locado', diariasTabela: 6 })
    expect(lido.itens[0]?.secao?.manutencoes[0]).toMatchObject({ descricao: 'FREIO DIANTEIRO', valor: 30_000, obs: 'parcela 1/2' })
  })
})

describe('separarMarcaModelo', () => {
  it('primeira palavra é a marca', () => {
    expect(separarMarcaModelo('FIAT ARGO DRIVE')).toEqual({ marca: 'FIAT', modelo: 'ARGO DRIVE' })
  })
})
