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
import { alertasCobrancas, type Cobranca, type Contrato, type Pagamento } from '../dominio/contratos'
import { TOLERANCIA_PADRAO } from '../dominio/modulos'

/** Alertas de todos os módulos ligados, para o Início. */
export function useAlertas(): AlertaApp[] {
  const { ligado, config } = useConfigFrota()
  const contratos = useColecao<Contrato>('contratos')
  const cobrancas = useColecao<Cobranca>('cobrancas')
  const pagamentos = useColecao<Pagamento>('pagamentos')
  const contratosValidos = new Set(contratos.itens.filter((c) => c.situacao !== 'cancelado').map((c) => c.id))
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
  if (ligado('contratos')) {
    alertas.push(
      ...alertasCobrancas(
        cobrancas.itens.filter((c) => contratosValidos.has(c.contratoId)),
        pagamentos.itens,
        ctx.hoje,
        config?.toleranciaDias ?? TOLERANCIA_PADRAO,
        (id) => ctx.motoristas.find((m) => m.id === id)?.nome ?? 'Motorista',
      ),
    )
  }
  return ordenarAlertas(alertas)
}
