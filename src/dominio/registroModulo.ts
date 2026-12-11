import { agoraIso } from './datas'
import { cancelarDespesa, type CategoriaDespesa, type DadosDespesa, type Despesa } from './despesas'
import { criarRegistro } from './registros'
import type { RegistroBase, Usuario } from './tipos'
import type { Anexo } from './veiculos'

/** Campos comuns aos registros dos módulos complementares. Nada é apagado: cancela-se com motivo. */
export interface RegistroModulo extends RegistroBase {
  situacao: 'ok' | 'cancelado'
  motivoCancelamento?: string
  canceladoEm?: string
  anexos?: Anexo[]
}

export function cancelarRegistro<T extends RegistroModulo>(r: T, motivo: string, usuario: Usuario, agora: Date = new Date()): T {
  const m = motivo.trim()
  if (!m) throw new Error('Informe o motivo do cancelamento.')
  const momento = agoraIso(agora)
  return { ...r, situacao: 'cancelado', motivoCancelamento: m, canceladoEm: momento, atualizado_em: momento, registrado_por: usuario }
}

export function reativarRegistro<T extends RegistroModulo>(r: T, usuario: Usuario, agora: Date = new Date()): T {
  const copia = { ...r, situacao: 'ok' as const, atualizado_em: agoraIso(agora), registrado_por: usuario }
  delete copia.motivoCancelamento
  delete copia.canceladoEm
  return copia
}

/** Despesa que um registro de outro módulo deve ter (ou null se não deve ter nenhuma). */
export interface DespesaDesejada {
  veiculoId?: string
  data: string
  dataPagamento?: string
  valor: number
  categoria: CategoriaDespesa
  descricao: string
  origem: NonNullable<DadosDespesa['origem']>
  origemId: string
}

const CAMPOS: (keyof DespesaDesejada)[] = ['veiculoId', 'data', 'dataPagamento', 'valor', 'categoria', 'descricao']

/**
 * Cria, atualiza ou cancela a despesa ligada a um registro (multa paga por nós, manutenção fechada, vencimento pago).
 * Devolve a despesa a gravar, ou null se não há nada a mudar.
 */
export function sincronizarDespesa(
  existente: Despesa | undefined,
  desejada: DespesaDesejada | null,
  usuario: Usuario,
  motivoCancelamento: string,
  agora: Date = new Date(),
): Despesa | null {
  const ativa = existente && existente.situacao !== 'cancelada' ? existente : undefined
  if (!desejada) return ativa ? cancelarDespesa(ativa, motivoCancelamento, usuario, agora) : null
  const dados: DadosDespesa = {
    ...(desejada.veiculoId ? { veiculoId: desejada.veiculoId } : {}),
    data: desejada.data,
    ...(desejada.dataPagamento ? { dataPagamento: desejada.dataPagamento } : {}),
    valor: desejada.valor,
    categoria: desejada.categoria,
    mesesRateio: ativa?.mesesRateio ?? 1,
    descricao: desejada.descricao,
    origem: desejada.origem,
    origemId: desejada.origemId,
    situacao: 'ok',
  }
  if (!ativa) return criarRegistro(dados, usuario, agora)
  const igual = CAMPOS.every((c) => (ativa as unknown as Record<string, unknown>)[c] === (dados as unknown as Record<string, unknown>)[c])
  if (igual) return null
  const { veiculoId: _v, dataPagamento: _d, ...resto } = ativa
  return { ...resto, ...dados, atualizado_em: agoraIso(agora), registrado_por: usuario }
}

/** A despesa de um registro (a mais recente não cancelada, ou a última). */
export function despesaDaOrigem(despesas: Despesa[], origem: DespesaDesejada['origem'], origemId: string): Despesa | undefined {
  const ligadas = despesas.filter((d) => d.origem === origem && d.origemId === origemId)
  return ligadas.find((d) => d.situacao !== 'cancelada') ?? ligadas.at(-1)
}
