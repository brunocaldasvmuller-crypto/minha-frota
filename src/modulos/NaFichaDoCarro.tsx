import { useConfigFrota } from '../dados/configFrota'
import { useColecao } from '../dados/hooks'
import type { RegistroModulo } from '../dominio/registroModulo'
import { link } from '../rotas'
import type { DefinicaoRegistro } from './definicao'
import { DEFINICOES } from './registro'
import { ManutencaoNaFicha } from './manutencao'
import type { Veiculo } from '../dominio/veiculos'
import { ItemRegistro, useCtxRegistro } from './Telas'

/** Seções dos módulos ligados na ficha do carro (vencimentos, multas, manutenções…). */
export function ModulosNaFichaDoCarro({ veiculo }: { veiculo: Veiculo }) {
  const { ligado } = useConfigFrota()
  const veiculoId = veiculo.id
  return (
    <>
      {ligado('manutencao') && <ManutencaoNaFicha v={veiculo} />}
      {DEFINICOES.filter((d) => d.veiculoDe && d.naFichaDoCarro !== false && ligado(d.modulo)).map((d) => (
        <SecaoModulo key={d.colecao} def={d} campo="veiculo" id={veiculoId} />
      ))}
    </>
  )
}

export function SecaoModulo({ def, campo, id, max = 5 }: { def: DefinicaoRegistro<RegistroModulo>; campo: 'veiculo' | 'motorista'; id: string; max?: number }) {
  const colecao = useColecao<RegistroModulo>(def.colecao)
  const ctx = useCtxRegistro()
  const de = campo === 'veiculo' ? def.veiculoDe : def.motoristaDe
  let itens = colecao.itens.filter((r) => r.situacao !== 'cancelado' && de?.(r) === id)
  if (def.ordenar) itens = [...itens].sort(def.ordenar)
  const chave = campo === 'veiculo' ? 'veiculoId' : 'motoristaId'
  return (
    <section className="cartao space-y-2">
      <h2 className="font-semibold">{def.plural}</h2>
      {itens.length === 0 ? (
        <p className="text-slate-500 dark:text-slate-400">Nenhum registro.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {itens.slice(0, max).map((r) => (
            <li key={r.id}>
              <ItemRegistro def={def} r={r} ctx={ctx} />
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-2">
        <a href={link(`${def.rota}/novo?${chave}=${id}&voltar=${encodeURIComponent(`${campo === 'veiculo' ? 'carros' : 'motoristas'}/${id}`)}`)} className="botao-primario">
          {def.feminino ? 'Nova' : 'Novo'}
        </a>
        <a href={link(`${def.rota}?${campo}=${id}`)} className="botao-secundario">
          Ver {def.feminino ? 'todas' : 'todos'}{itens.length > max ? ` (${itens.length})` : ''}
        </a>
      </div>
    </section>
  )
}
