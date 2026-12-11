import { useConfigFrota } from '../dados/configFrota'
import { DEFINICOES } from './registro'
import { ManutencaoNaFicha } from './manutencao'
import { MotoristaNaFicha } from './motoristas'
import type { Veiculo } from '../dominio/veiculos'
import { SecaoModulo } from './SecaoModulo'

/** Seções dos módulos ligados na ficha do carro (vencimentos, multas, manutenções…). */
export function ModulosNaFichaDoCarro({ veiculo }: { veiculo: Veiculo }) {
  const { ligado } = useConfigFrota()
  const veiculoId = veiculo.id
  return (
    <>
      {ligado('motoristas') && <MotoristaNaFicha veiculoId={veiculo.id} />}
      {ligado('manutencao') && <ManutencaoNaFicha v={veiculo} />}
      {DEFINICOES.filter((d) => d.veiculoDe && d.naFichaDoCarro !== false && ligado(d.modulo)).map((d) => (
        <SecaoModulo key={d.colecao} def={d} campo="veiculo" id={veiculoId} />
      ))}
    </>
  )
}

export { SecaoModulo }
