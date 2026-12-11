import { AvisoErro } from '../componentes/Aviso'
import { CampoSelecao } from '../componentes/Campos'
import { useColecao } from '../dados/hooks'
import { formatarData, nomeMes } from '../dominio/datas'
import { agruparPorMes, type Despesa } from '../dominio/despesas'
import { formatarReais } from '../dominio/dinheiro'
import { nomeVeiculo, type Veiculo } from '../dominio/veiculos'
import { link } from '../rotas'

/** filtro: '' = todas, 'geral' = sem carro, ou o id do carro */
export function Despesas({ filtro }: { filtro: string }) {
  const despesas = useColecao<Despesa>('despesas')
  const veiculos = useColecao<Veiculo>('veiculos')
  const nomes = new Map(veiculos.itens.map((v) => [v.id, `${nomeVeiculo(v)} (${v.placa})`]))

  const filtradas = despesas.itens.filter((d) =>
    filtro === '' ? true : filtro === 'geral' ? !d.veiculoId : d.veiculoId === filtro,
  )
  const grupos = agruparPorMes(filtradas)

  const opcoes = [
    { valor: '', rotulo: 'Todas' },
    { valor: 'geral', rotulo: 'Gerais (rateadas)' },
    ...[...veiculos.itens]
      .sort((a, b) => nomeVeiculo(a).localeCompare(nomeVeiculo(b)))
      .map((v) => ({ valor: v.id, rotulo: `${nomeVeiculo(v)} (${v.placa})` })),
  ]

  return (
    <>
      <CampoSelecao
        id="filtro"
        rotulo="Mostrar"
        valor={filtro}
        aoMudar={(valor) => window.location.replace(link(valor ? `despesas?veiculo=${valor}` : 'despesas'))}
        opcoes={opcoes}
      />
      {despesas.erro && <AvisoErro explicacao={despesas.erro} />}
      {despesas.carregando ? (
        <p className="text-slate-500">Carregando…</p>
      ) : grupos.length === 0 ? (
        <div className="cartao text-slate-500 dark:text-slate-400">Nenhuma despesa lançada.</div>
      ) : (
        grupos.map((g) => (
          <section key={g.mes} className="cartao">
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <h2 className="font-semibold first-letter:uppercase">{nomeMes(g.mes)}</h2>
              <span className="font-semibold">{formatarReais(g.total)}</span>
            </div>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {g.despesas.map((d) => {
                const cancelada = d.situacao === 'cancelada'
                return (
                  <li key={d.id}>
                    <a href={link(`despesas/${d.id}`)} className="flex min-h-12 items-center justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className={`block truncate ${cancelada ? 'text-slate-400 line-through' : ''}`}>
                          {d.categoria}
                          {d.descricao ? ` · ${d.descricao}` : ''}
                        </span>
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                          {formatarData(d.data)} · {d.veiculoId ? (nomes.get(d.veiculoId) ?? 'Carro removido') : 'Geral'}
                          {d.mesesRateio > 1 ? ` · ${d.mesesRateio} meses` : ''}
                          {cancelada ? ' · cancelada' : ''}
                        </span>
                      </span>
                      <span className={`shrink-0 font-medium ${cancelada ? 'text-slate-400 line-through' : ''}`}>
                        {formatarReais(d.valor)}
                      </span>
                    </a>
                  </li>
                )
              })}
            </ul>
          </section>
        ))
      )}
    </>
  )
}
