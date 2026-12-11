import { hojeSaoPaulo } from '../dominio/datas'
import type { Despesa } from '../dominio/despesas'
import { diasDiretosCarro, receitaDiretaCarro, recebimentosDoCarro, type Cobranca, type Contrato, type Pagamento } from '../dominio/contratos'
import type { Contexto } from '../dominio/indicadores'
import type { Relatorio } from '../dominio/relatorios'
import type { Veiculo } from '../dominio/veiculos'
import { useConfigFrota } from './configFrota'
import { useColecao } from './hooks'

/** Junta as coleções que os indicadores usam. */
export function useContextoIndicadores(): { ctx: Contexto; carregando: boolean } {
  const veiculos = useColecao<Veiculo>('veiculos')
  const relatorios = useColecao<Relatorio>('relatorios')
  const despesas = useColecao<Despesa>('despesas')
  const contratos = useColecao<Contrato>('contratos')
  const cobrancas = useColecao<Cobranca>('cobrancas')
  const pagamentos = useColecao<Pagamento>('pagamentos')
  const { ligado } = useConfigFrota()
  const ctx: Contexto = { veiculos: veiculos.itens, relatorios: relatorios.itens, despesas: despesas.itens, hoje: hojeSaoPaulo() }
  if (ligado('contratos') && contratos.itens.length) {
    const ativos = contratos.itens.filter((c) => c.situacao !== 'cancelado')
    ctx.direto = {
      receita: (id, p) => receitaDiretaCarro(id, p.inicio, p.fim, ativos, cobrancas.itens),
      dias: (id, p) => diasDiretosCarro(id, p.inicio, p.fim, ativos, cobrancas.itens),
      recebimentos: (id) => recebimentosDoCarro(id, cobrancas.itens, pagamentos.itens, ativos),
    }
  }
  return {
    ctx,
    carregando: veiculos.carregando || relatorios.carregando || despesas.carregando,
  }
}
