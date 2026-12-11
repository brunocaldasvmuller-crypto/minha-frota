import { AvisoErro } from '../componentes/Aviso'
import { useColecao } from '../dados/hooks'
import { dataComDia } from '../dominio/datas'
import { formatarReais } from '../dominio/dinheiro'
import { conferirRelatorio, ordenarRelatorios, type Relatorio } from '../dominio/relatorios'
import type { Veiculo } from '../dominio/veiculos'
import { link } from '../rotas'

export function Relatorios() {
  const relatorios = useColecao<Relatorio>('relatorios')
  const veiculos = useColecao<Veiculo>('veiculos')
  const lista = ordenarRelatorios(relatorios.itens)

  return (
    <>
      {relatorios.erro && <AvisoErro explicacao={relatorios.erro} />}
      {relatorios.carregando ? (
        <p className="text-slate-500">Carregando…</p>
      ) : lista.length === 0 ? (
        <div className="cartao space-y-3 text-center">
          <p>Nenhum relatório lançado.</p>
          <a href={link('relatorios/novo')} className="botao-primario w-full">Lançar relatório à mão</a>
        </div>
      ) : (
        <ul className="space-y-3">
          {lista.map((r) => {
            const cancelado = r.situacao === 'cancelado'
            const alertas = cancelado ? 0 : conferirRelatorio(r, veiculos.itens, relatorios.itens, r.id).length
            return (
              <li key={r.id}>
                <a href={link(`relatorios/${r.id}`)} className={`cartao flex items-center justify-between gap-3 ${cancelado ? 'opacity-60' : ''}`}>
                  <span className="min-w-0">
                    <span className="block font-semibold first-letter:uppercase">{dataComDia(r.dataPagamento)}</span>
                    <span className="block text-sm text-slate-500 dark:text-slate-400">
                      {r.itens.length} carro(s) · manutenções {formatarReais(r.totalManutencoes)}
                    </span>
                    {cancelado && <span className="block text-sm text-red-600 dark:text-red-400">Cancelado</span>}
                    {alertas > 0 && <span className="block text-sm text-amber-700 dark:text-amber-300">⚠ {alertas} alerta(s)</span>}
                  </span>
                  <span className={`shrink-0 text-lg font-semibold ${cancelado ? 'line-through' : ''}`}>{formatarReais(r.totalLiquido)}</span>
                </a>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
