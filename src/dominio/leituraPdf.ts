/**
 * Leitura do "Relatório de Proprietário, Veículos e Manutenções" da gestora.
 * O parser procura padrões, não posição de linha. Os dados do proprietário (CPF, telefone, nome) são ignorados.
 */
import { lerReais } from './dinheiro'
import { normalizarPlaca } from './veiculos'
import type { ManutencaoRelatorio } from './relatorios'

/** Um pedaço de texto do PDF com sua posição (como o pdf.js entrega). */
export interface PedacoTexto {
  texto: string
  x: number
  y: number
  pagina: number
}

/**
 * Agrupa os pedaços em linhas pela posição (mesma página e mesma altura), da esquerda para a direita.
 * As células de uma linha são separadas por tabulação.
 */
export function montarLinhas(pedacos: PedacoTexto[], tolerancia = 3): string[] {
  const validos = pedacos.filter((p) => p.texto.trim() !== '')
  const linhas: { pagina: number; y: number; celulas: { x: number; texto: string }[] }[] = []
  for (const p of validos) {
    let linha = linhas.find((l) => l.pagina === p.pagina && Math.abs(l.y - p.y) <= tolerancia)
    if (!linha) linhas.push((linha = { pagina: p.pagina, y: p.y, celulas: [] }))
    linha.celulas.push({ x: p.x, texto: p.texto.trim() })
  }
  // página crescente; no PDF o y cresce para cima, então linhas de cima primeiro
  linhas.sort((a, b) => a.pagina - b.pagina || b.y - a.y)
  return linhas.map((l) => l.celulas.sort((a, b) => a.x - b.x).map((c) => c.texto).join('\t'))
}

export interface ItemLido {
  idGestora: string
  numero: string
  /** diárias da tabela de veículos */
  diariasTabela: number
  /** valor semanal (cheio) da tabela de veículos, em centavos */
  valorSemanal: number
  /** texto da coluna "Veículos" sem a placa, ex.: "FIAT ARGO DRIVE" */
  descricaoVeiculo: string
  placa: string
  statusVeiculo: string
  statusLocacao: string
  /** seção "Manutenções do veículo" deste carro */
  secao?: SecaoLida
}

export interface SecaoLida {
  /** "VL Semanal" da seção: o que a gestora considerou na semana */
  valorConsiderado: number
  /** "(N dias)" da seção */
  dias: number
  manutencoes: ManutencaoRelatorio[]
  subtotal?: number
  liquido?: number
}

export interface RelatorioLido {
  dataPagamento: string | null
  itens: ItemLido[]
  totalManutencoes?: number
  totalLiquido?: number
  /** O que não deu para entender (mostrado na tela de conferência). */
  avisos: string[]
}

const PLACA = String.raw`[A-Z]{3}-?\d[A-Z0-9]\d{2}`
const DINHEIRO = String.raw`(-?)\s*R\$\s*(-?[\d.]+,\d{2})`
const DATA = String.raw`\d{2}\/\d{2}\/\d{4}`

function dinheiro(sinal: string | undefined, valor: string | undefined): number | undefined {
  if (valor === undefined) return undefined
  const c = lerReais(valor)
  if (c === null) return undefined
  return sinal === '-' ? -Math.abs(c) : c
}

/** DD/MM/AAAA → AAAA-MM-DD */
function dataIso(br: string): string {
  const [d, m, a] = br.split('/')
  return `${a}-${m}-${d}`
}

/** Separa por tabulação; sem tabulação (texto colado), por espaços. */
function celulas(linha: string): string[] {
  return linha.includes('\t') ? linha.split('\t').map((c) => c.trim()).filter(Boolean) : linha.split(/\s+/).filter(Boolean)
}

/** Interpreta as linhas do relatório (de montarLinhas ou de texto colado, uma linha por linha). */
export function lerRelatorio(linhas: string[]): RelatorioLido {
  const resultado: RelatorioLido = { dataPagamento: null, itens: [], avisos: [] }
  let secaoAtual: SecaoLida | null = null

  const reLinhaTabela = new RegExp(String.raw`^(\d+)\s+(\d+)\s+(\d+)\s+R\$\s*([\d.]+,\d{2})\s+(.*?)\s*(${PLACA})(?:\s+(.*))?$`)
  const reSecao = new RegExp(
    String.raw`Manuten[çc][õo]es do ve[íi]culo:\s*(.*?)\s*-\s*Placa:\s*(${PLACA})\s*VL Semanal:\s*${DINHEIRO}\s*\|?\s*\(\s*(\d+)\s*dias?\s*\)`,
    'i',
  )
  const reManutencao = new RegExp(String.raw`^(\d+)\s+(\d+)\s+(${DATA})?\s*(${DATA})?\s*(.*?)\s*${DINHEIRO}(?:\s+(.*))?$`)
  const reSubtotal = new RegExp(String.raw`Subtotal:\s*${DINHEIRO}`, 'i')
  const reLiquidoSecao = new RegExp(String.raw`Semanal L[íi]quido:\s*${DINHEIRO}`, 'i')
  const reTotalManut = new RegExp(String.raw`Total Geral Manuten[çc][õo]es:\s*${DINHEIRO}`, 'i')
  const reTotalLiquido = new RegExp(String.raw`Total Geral Semanal L[íi]quido:\s*${DINHEIRO}`, 'i')

  for (const bruta of linhas) {
    const linha = bruta.replace(/\s*\t\s*/g, '\t').trim()
    const corrida = linha.replace(/\t/g, ' ')
    if (!corrida) continue

    const data = new RegExp(String.raw`Pagamento:\s*\S*\s*(${DATA})`, 'i').exec(corrida)
    if (data && !resultado.dataPagamento) {
      resultado.dataPagamento = dataIso(data[1]!)
      continue
    }

    let m = reTotalManut.exec(corrida)
    if (m) {
      resultado.totalManutencoes = dinheiro(m[1], m[2])
      secaoAtual = null
      continue
    }
    m = reTotalLiquido.exec(corrida)
    if (m) {
      resultado.totalLiquido = dinheiro(m[1], m[2])
      secaoAtual = null
      continue
    }

    m = reSecao.exec(corrida)
    if (m) {
      const placa = normalizarPlaca(m[2]!)
      const item = resultado.itens.find((i) => i.placa === placa)
      secaoAtual = { valorConsiderado: dinheiro(m[3], m[4]) ?? 0, dias: Number(m[5]), manutencoes: [] }
      if (item) item.secao = secaoAtual
      else resultado.avisos.push(`Seção de manutenções da placa ${placa} sem linha correspondente na tabela de veículos.`)
      continue
    }

    if (/Subtotal:|Semanal L[íi]quido:/i.test(corrida)) {
      const sub = reSubtotal.exec(corrida)
      const liq = reLiquidoSecao.exec(corrida)
      if (secaoAtual) {
        if (sub) secaoAtual.subtotal = dinheiro(sub[1], sub[2])
        if (liq) secaoAtual.liquido = dinheiro(liq[1], liq[2])
      }
      continue
    }

    if (secaoAtual) {
      m = reManutencao.exec(corrida)
      if (m && /R\$/.test(corrida)) {
        // Com tabulações, separa descrição e observação pelas células.
        let descricao = m[5]!.trim()
        let obs = m[8]?.trim()
        if (linha.includes('\t')) {
          const cs = celulas(linha)
          const iValor = cs.findIndex((c) => /R\$/.test(c))
          const inicio = 2 + (m[3] ? 1 : 0) + (m[4] ? 1 : 0)
          descricao = cs.slice(inicio, iValor).join(' ').trim()
          obs = cs.slice(iValor + 1).join(' ').trim() || undefined
        }
        const manut: ManutencaoRelatorio = {
          idGestora: m[1]!,
          numero: m[2]!,
          vencimento: m[3] ? dataIso(m[3]) : '',
          pagamento: m[4] ? dataIso(m[4]) : '',
          descricao,
          valor: dinheiro(m[6], m[7]) ?? 0,
        }
        if (obs) manut.obs = obs
        secaoAtual.manutencoes.push(manut)
        continue
      }
    }

    m = reLinhaTabela.exec(corrida)
    if (m) {
      // Status: com tabulações, uma célula cada; sem, a primeira palavra é o do veículo.
      let statusVeiculo = ''
      let statusLocacao = ''
      if (linha.includes('\t')) {
        const cs = celulas(linha)
        const iPlaca = cs.findIndex((c) => new RegExp(`${PLACA}$`).test(c))
        statusVeiculo = cs[iPlaca + 1] ?? ''
        statusLocacao = cs.slice(iPlaca + 2).join(' ')
      } else {
        const resto = (m[7] ?? '').split(/\s+/).filter(Boolean)
        statusVeiculo = resto[0] ?? ''
        statusLocacao = resto.slice(1).join(' ')
      }
      resultado.itens.push({
        idGestora: m[1]!,
        numero: m[2]!,
        diariasTabela: Number(m[3]),
        valorSemanal: lerReais(m[4]!) ?? 0,
        descricaoVeiculo: m[5]!.trim(),
        placa: normalizarPlaca(m[6]!),
        statusVeiculo,
        statusLocacao,
      })
    }
  }

  if (!resultado.dataPagamento) resultado.avisos.push('Não encontrei a data de pagamento.')
  if (resultado.itens.length === 0) resultado.avisos.push('Não encontrei nenhum veículo no relatório.')
  for (const item of resultado.itens) {
    if (!item.secao) resultado.avisos.push(`${item.placa}: não encontrei a seção de manutenções deste carro.`)
    else if (item.secao.dias !== item.diariasTabela) {
      resultado.avisos.push(
        `${item.placa}: a tabela diz ${item.diariasTabela} diária(s), mas a seção do carro diz ${item.secao.dias} dia(s). Usei ${item.secao.dias}.`,
      )
    }
  }
  if (resultado.totalLiquido === undefined) resultado.avisos.push('Não encontrei o "Total Geral Semanal Líquido".')
  return resultado
}

/** "FIAT ARGO DRIVE" → { marca: "FIAT", modelo: "ARGO DRIVE" } */
export function separarMarcaModelo(descricao: string): { marca: string; modelo: string } {
  const [marca = '', ...resto] = descricao.trim().split(/\s+/)
  return { marca, modelo: resto.join(' ') }
}
