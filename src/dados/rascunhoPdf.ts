/** PDF escolhido na importação, guardado no aparelho até o relatório ser confirmado (sobrevive a recarregar a página). */
const CHAVE = 'frota:rascunho:relatorio-pdf'
const CHAVE_AVISOS = 'frota:rascunho:relatorio-avisos'

export interface PdfPendente {
  nome: string
  bytes: Uint8Array
}

function paraBase64(bytes: Uint8Array): string {
  let binario = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binario)
}

export function guardarPdfPendente(pdf: PdfPendente, avisos: string[]) {
  localStorage.setItem(CHAVE, JSON.stringify({ nome: pdf.nome, base64: paraBase64(pdf.bytes) }))
  localStorage.setItem(CHAVE_AVISOS, JSON.stringify(avisos))
}

export function obterPdfPendente(): PdfPendente | null {
  try {
    const texto = localStorage.getItem(CHAVE)
    if (!texto) return null
    const { nome, base64 } = JSON.parse(texto) as { nome: string; base64: string }
    return { nome, bytes: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)) }
  } catch {
    return null
  }
}

export function avisosDaLeitura(): string[] {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_AVISOS) ?? '[]') as string[]
  } catch {
    return []
  }
}

export function limparPdfPendente() {
  localStorage.removeItem(CHAVE)
  localStorage.removeItem(CHAVE_AVISOS)
}
