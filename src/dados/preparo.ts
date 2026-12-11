import { comExtensao, dimensoesReduzidas, ehPdf, TAMANHO_MAXIMO_PDF } from '../dominio/arquivos'

export interface ArquivoPreparado {
  nome: string
  bytes: Uint8Array
  blob: Blob
}

/** Fotos: reduz no celular (JPEG, lado maior até 1600 px). PDF: envia como está, até 20 MB. */
export async function prepararArquivo(arquivo: File): Promise<ArquivoPreparado> {
  if (arquivo.type === 'application/pdf' || ehPdf(arquivo.name)) {
    if (arquivo.size > TAMANHO_MAXIMO_PDF) throw new Error('PDF grande demais (máximo de 20 MB).')
    return { nome: arquivo.name, bytes: new Uint8Array(await arquivo.arrayBuffer()), blob: arquivo }
  }
  if (!arquivo.type.startsWith('image/')) throw new Error('Envie uma foto ou um PDF.')
  const blob = await reduzirImagem(arquivo)
  return { nome: comExtensao(arquivo.name || 'foto', 'jpg'), bytes: new Uint8Array(await blob.arrayBuffer()), blob }
}

async function reduzirImagem(arquivo: File): Promise<Blob> {
  let imagem: ImageBitmap
  try {
    imagem = await createImageBitmap(arquivo, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('Não foi possível abrir esta imagem. Tente uma foto em JPEG ou PNG.')
  }
  const { largura, altura } = dimensoesReduzidas(imagem.width, imagem.height)
  const canvas = document.createElement('canvas')
  canvas.width = largura
  canvas.height = altura
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Este navegador não conseguiu reduzir a foto.')
  ctx.drawImage(imagem, 0, 0, largura, altura)
  imagem.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar o JPEG.'))), 'image/jpeg', 0.85),
  )
}
