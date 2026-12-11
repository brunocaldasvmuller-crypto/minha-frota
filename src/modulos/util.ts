import { formatarData } from '../dominio/datas'
import { quemEstavaComOCarro } from '../dominio/motoristas'
import { nomeVeiculo } from '../dominio/veiculos'
import type { CtxRegistro } from './definicao'

export function nomeCarro(ctx: Pick<CtxRegistro, 'veiculos'>, id?: string): string {
  const v = ctx.veiculos.find((x) => x.id === id)
  return v ? nomeVeiculo(v) : ''
}

/** Sugere o motorista que estava com o carro na data do registro (pelos períodos dos motoristas). */
export function sugerirMotorista(campoData: string) {
  return (f: Record<string, string>, ctx: CtxRegistro) => {
    const data = (f[campoData] ?? '').slice(0, 10)
    if (!f.veiculoId || !data) return null
    const [m, ...outros] = quemEstavaComOCarro(ctx.motoristas, f.veiculoId, data)
    if (!m || outros.length) return null
    return { chave: 'motoristaId', valor: m.id, texto: `Em ${formatarData(data)} o carro estava com ${m.nome}.` }
  }
}
