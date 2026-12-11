/** CSV para abrir no Excel/Planilhas em português: separador ";", BOM UTF-8, decimais com vírgula. */

export type Celula = string | number | null | undefined

function celula(c: Celula): string {
  if (c === null || c === undefined) return ''
  const texto = String(c)
  return /[;"\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
}

export function gerarCsv(cabecalho: string[], linhas: Celula[][]): string {
  return '﻿' + [cabecalho, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n') + '\r\n'
}

/** centavos → "1234,56" (sem separador de milhar, para a planilha entender como número). */
export function reaisCsv(centavos: number | null | undefined): string {
  if (centavos === null || centavos === undefined) return ''
  return (Math.round(centavos) / 100).toFixed(2).replace('.', ',')
}

/** 0,1234 → "12,3" */
export function percentualCsv(fracao: number | null | undefined): string {
  if (fracao === null || fracao === undefined) return ''
  return (fracao * 100).toFixed(1).replace('.', ',')
}
