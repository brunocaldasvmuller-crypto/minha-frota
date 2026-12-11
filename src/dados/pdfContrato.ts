/** Gera o PDF do contrato no próprio celular (jsPDF carregado só quando usado). */
export async function gerarPdfTexto(nomeArquivo: string, texto: string): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const margem = 18
  const largura = 210 - margem * 2
  const alturaLinha = 5.2
  let y = margem
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10.5)
  for (const paragrafo of texto.split('\n')) {
    const titulo = /^[0-9]+\.\s|^[A-ZÁÉÍÓÚÂÊÔÃÕÇ ]{6,}$/.test(paragrafo.trim())
    doc.setFont('helvetica', titulo ? 'bold' : 'normal')
    const linhas: string[] = paragrafo.trim() === '' ? [''] : doc.splitTextToSize(paragrafo, largura)
    for (const linha of linhas) {
      if (y > 297 - margem) {
        doc.addPage()
        y = margem
      }
      doc.text(linha, margem, y)
      y += alturaLinha
    }
  }
  doc.save(nomeArquivo)
}
