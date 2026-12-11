/**
 * Testa o leitor com os PDFs verdadeiros de fixtures-privadas/ (pasta fora do Git).
 * Sem a pasta (ex.: no GitHub Actions), os testes são pulados. Nenhum dado dos PDFs fica no código:
 * só conferimos que os números de cada relatório batem entre si.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { lerRelatorio, montarLinhas, type PedacoTexto } from './leituraPdf'
import { conferirRelatorio, formParaRelatorio, lidoParaForm } from './relatorios'

const pasta = join(process.cwd(), 'fixtures-privadas')
const pdfs = existsSync(pasta) ? readdirSync(pasta).filter((f) => f.toLowerCase().endsWith('.pdf')) : []

async function pedacos(arquivo: string): Promise<PedacoTexto[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(join(pasta, arquivo))), verbosity: 0 }).promise
  const saida: PedacoTexto[] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const conteudo = await (await doc.getPage(p)).getTextContent()
    for (const it of conteudo.items) {
      if ('str' in it) saida.push({ texto: it.str, x: it.transform[4] as number, y: it.transform[5] as number, pagina: p })
    }
  }
  return saida
}

describe.skipIf(pdfs.length === 0)('PDFs verdadeiros (fixtures-privadas)', () => {
  it.each(pdfs)('%s: lê tudo e os números batem', async (arquivo) => {
    const lido = lerRelatorio(montarLinhas(await pedacos(arquivo)))
    expect(lido.dataPagamento).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(lido.itens.length).toBeGreaterThan(0)
    for (const item of lido.itens) {
      expect(item.secao, item.placa).toBeDefined()
      const s = item.secao!
      expect(s.subtotal).toBe(s.manutencoes.reduce((t, m) => t + m.valor, 0))
      expect(s.liquido).toBe(s.valorConsiderado - s.subtotal!)
    }
    expect(lido.totalManutencoes).toBe(lido.itens.reduce((t, i) => t + (i.secao?.subtotal ?? 0), 0))
    expect(lido.totalLiquido).toBe(lido.itens.reduce((t, i) => t + (i.secao?.liquido ?? 0), 0))
    // nada do cabeçalho do proprietário (CPF/telefone têm 8+ dígitos seguidos)
    expect(JSON.stringify(lido)).not.toMatch(/\d{8,}/)

    // Com todos os carros cadastrados, a conferência só pode trazer o alerta de dias a menos.
    const frota = lido.itens.map((i) => ({ id: i.placa, placa: i.placa, situacao: 'ativo' as const, administracao: 'gestora' as const }))
    const r = formParaRelatorio(lidoParaForm(lido, frota))
    if (!r.ok) throw new Error(JSON.stringify(r.erros))
    const alertas = conferirRelatorio(r.dados, frota, []).map((a) => a.texto)
    expect(alertas.filter((a) => !a.includes('A gestora considerou'))).toEqual([])
  })
})
