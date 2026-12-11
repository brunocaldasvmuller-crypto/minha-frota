/** Dinheiro sempre em centavos (inteiro). Arredondar só na exibição e nos rateios. */

const formatoReais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const formatoNumero = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** 123456 → "R$ 1.234,56" (com espaço comum). */
export function formatarReais(centavos: number): string {
  return formatoReais.format(centavos / 100).replace(/\s/g, ' ')
}

/** 123456 → "1.234,56" (para preencher campos). */
export function centavosParaTexto(centavos: number): string {
  return formatoNumero.format(centavos / 100)
}

/**
 * Lê um valor digitado e devolve centavos, ou null se não reconhecer.
 * Aceita "1.234,56", "1234,56", "R$ 650", "650.5" e "1.234" (mil, duzentos e trinta e quatro reais).
 */
export function lerReais(texto: string): number | null {
  let t = texto.trim().replace(/^R\$/i, '').replace(/\s/g, '')
  if (!t) return null
  let negativo = false
  if (t.startsWith('-')) {
    negativo = true
    t = t.slice(1)
  }
  if (t.includes(',')) {
    if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{0,2})?$/.test(t)) return null
    t = t.replace(/\./g, '').replace(',', '.')
  } else if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, '')
  } else if (!/^\d+(\.\d{1,2})?$/.test(t)) {
    return null
  }
  const centavos = Math.round(Number(t) * 100)
  return negativo ? -centavos : centavos
}
