import type { PedacoTexto } from '../dominio/leituraPdf'

/**
 * Extrai os pedaços de texto (com posição) de um PDF, no próprio celular.
 * O pdf.js só é baixado quando alguém importa um relatório (não pesa na abertura do app).
 */
export async function extrairPedacos(bytes: Uint8Array): Promise<PedacoTexto[]> {
  const [pdfjs, { default: urlWorker }] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = urlWorker
  // cópia: o pdf.js toma posse do buffer que recebe
  const doc = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise
  const pedacos: PedacoTexto[] = []
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const conteudo = await (await doc.getPage(p)).getTextContent()
      for (const item of conteudo.items) {
        if ('str' in item) pedacos.push({ texto: item.str, x: item.transform[4] as number, y: item.transform[5] as number, pagina: p })
      }
    }
  } finally {
    void doc.loadingTask.destroy()
  }
  return pedacos
}
