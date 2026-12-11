import { useConfigFrota } from '../dados/configFrota'
import { useColecao } from '../dados/hooks'
import { ordenarAlertas, type AlertaApp } from '../dominio/alertas'
import { alertasMultas, type Multa } from '../dominio/multas'
import { alertasVencimentos, type Vencimento } from '../dominio/vencimentos'
import { nomeCarro } from './util'
import { useCtxRegistro } from './Telas'
import { alertasPlanos, type Plano } from '../dominio/manutencao'
import { situacaoDoPlano } from './manutencao'
import { alertasCnh } from '../dominio/motoristas'

/** Alertas de todos os módulos ligados, para o Início. */
export function useAlertas(): AlertaApp[] {
  const { ligado } = useConfigFrota()
  const ctx = useCtxRegistro()
  const vencimentos = useColecao<Vencimento>('vencimentos')
  const multas = useColecao<Multa>('multas')
  const planos = useColecao<Plano>('planos')
  const alertas: AlertaApp[] = []
  if (ligado('documentos')) {
    alertas.push(
      ...alertasVencimentos(vencimentos.itens, ctx.hoje, (v) =>
        v.motoristaId ? (ctx.motoristas.find((m) => m.id === v.motoristaId)?.nome ?? 'motorista') : nomeCarro(ctx, v.veiculoId),
      ),
      ...alertasMultas(multas.itens, ctx.hoje, (m) => nomeCarro(ctx, m.veiculoId)),
    )
  }
  if (ligado('manutencao')) {
    alertas.push(
      ...alertasPlanos(
        planos.itens
          .filter((p) => p.situacao !== 'cancelado')
          .map((p) => ({ plano: p, situacao: situacaoDoPlano(p, ctx), nome: nomeCarro(ctx, p.veiculoId) })),
      ),
    )
  }
  if (ligado('motoristas')) alertas.push(...alertasCnh(ctx.motoristas, ctx.hoje))
  return ordenarAlertas(alertas)
}
