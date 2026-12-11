import { hojeSaoPaulo } from '../dominio/datas'
import type { Despesa } from '../dominio/despesas'
import type { Contexto } from '../dominio/indicadores'
import type { Relatorio } from '../dominio/relatorios'
import type { Veiculo } from '../dominio/veiculos'
import { useColecao } from './hooks'

/** Junta as coleções que os indicadores usam. */
export function useContextoIndicadores(): { ctx: Contexto; carregando: boolean } {
  const veiculos = useColecao<Veiculo>('veiculos')
  const relatorios = useColecao<Relatorio>('relatorios')
  const despesas = useColecao<Despesa>('despesas')
  return {
    ctx: { veiculos: veiculos.itens, relatorios: relatorios.itens, despesas: despesas.itens, hoje: hojeSaoPaulo() },
    carregando: veiculos.carregando || relatorios.carregando || despesas.carregando,
  }
}
