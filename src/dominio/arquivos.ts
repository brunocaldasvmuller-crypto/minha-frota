/** Regras para fotos e anexos guardados no repositório de dados. */

export const LADO_MAXIMO_FOTO = 1600
export const TAMANHO_MAXIMO_PDF = 20 * 1024 * 1024

/** Reduz mantendo a proporção para o lado maior ficar até `maximo`. Nunca aumenta. */
export function dimensoesReduzidas(largura: number, altura: number, maximo = LADO_MAXIMO_FOTO) {
  const escala = Math.min(1, maximo / Math.max(largura, altura))
  return { largura: Math.round(largura * escala), altura: Math.round(altura * escala) }
}

/** "Nota Fiscal Ônix (1).PDF" → "nota-fiscal-onix-1.pdf" */
export function nomeSeguro(nome: string): string {
  const semAcento = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const ponto = semAcento.lastIndexOf('.')
  const base = ponto > 0 ? semAcento.slice(0, ponto) : semAcento
  const ext = ponto > 0 ? semAcento.slice(ponto + 1).replace(/[^a-z0-9]/g, '') : ''
  const limpo = base.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'arquivo'
  return ext ? `${limpo}.${ext}` : limpo
}

/** Troca a extensão (a foto reduzida vira .jpg). */
export function comExtensao(nome: string, ext: string): string {
  const ponto = nome.lastIndexOf('.')
  return `${ponto > 0 ? nome.slice(0, ponto) : nome}.${ext}`
}

/** arquivos/<colecao>/<id>/<AAAAMMDD-HHMMSS>-<nome> */
export function caminhoArquivo(colecao: string, id: string, nome: string, agora: Date = new Date()): string {
  const carimbo = agora.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')
  return `arquivos/${colecao}/${id}/${carimbo}-${nomeSeguro(nome)}`
}

export function ehPdf(nome: string): boolean {
  return /\.pdf$/i.test(nome)
}
