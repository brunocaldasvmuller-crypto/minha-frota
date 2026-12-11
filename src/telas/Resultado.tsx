import { useState } from 'react'
import { ListaIndicadores, SeletorPeriodo, criarPeriodo, nomePeriodo, percentual } from '../componentes/Indicadores'
import { useContextoIndicadores } from '../dados/contextoIndicadores'
import { baixarTexto } from '../dados/baixar'
import { formatarData } from '../dominio/datas'
import { formatarReais } from '../dominio/dinheiro'
import { gerarCsv, percentualCsv, reaisCsv } from '../dominio/csv'
import { diasNaFrota, indicadoresCarro, somarIndicadores, type Periodo, type TipoPeriodo } from '../dominio/indicadores'
import { nomeVeiculo } from '../dominio/veiculos'
import { link } from '../rotas'

const TIPOS = ['semana', 'mes', 'ano', 'tudo'] as const

export function Resultado({ tipoInicial }: { tipoInicial?: string | null }) {
  const { ctx, carregando } = useContextoIndicadores()
  const inicioTudo = ctx.veiculos.reduce((m, v) => (v.dataAquisicao < m ? v.dataAquisicao : m), ctx.hoje)
  const tipo: TipoPeriodo = (TIPOS as readonly string[]).includes(tipoInicial ?? '') ? (tipoInicial as TipoPeriodo) : 'mes'
  const [escolhido, setPeriodo] = useState<Periodo | null>(null)
  const periodo = escolhido ?? criarPeriodo(tipo, ctx.hoje, inicioTudo)
  // "Tudo" acompanha a data do primeiro carro depois de carregar.
  const p = periodo.tipo === 'tudo' ? { ...periodo, inicio: inicioTudo } : periodo

  const carros = ctx.veiculos
    .filter((v) => diasNaFrota(v, p, ctx.hoje) > 0 || ctx.relatorios.some((r) => r.dataPagamento >= p.inicio && r.dataPagamento <= p.fim && r.itens.some((i) => i.veiculoId === v.id)))
    .sort((a, b) => nomeVeiculo(a).localeCompare(nomeVeiculo(b)))
  const linhas = carros.map((v) => ({ v, ind: indicadoresCarro(v, p, ctx) }))
  const total = somarIndicadores(linhas.map((l) => l.ind))
  // despesas gerais de dias sem nenhum carro na frota não caem em ninguém; é raro, mas mostramos o total por categoria no CSV de despesas (Entrega 10)

  function exportar() {
    const cab = ['Carro', 'Placa', 'Início', 'Fim', 'Bruto gestora', 'Manutenções gestora', 'Receita', 'Despesas próprias', 'Resultado', 'Depreciação', 'Lucro', 'Diárias', 'Ocupação %']
    const linha = (nome: string, placa: string, i: typeof total) => [
      nome, placa, p.inicio, p.fim, reaisCsv(i.bruto), reaisCsv(i.manutencoesGestora), reaisCsv(i.receita), reaisCsv(i.despesasProprias),
      reaisCsv(i.resultado), reaisCsv(i.depreciacao), reaisCsv(i.lucro), i.diasAlugados, percentualCsv(i.ocupacao),
    ]
    const csv = gerarCsv(cab, [...linhas.map((l) => linha(nomeVeiculo(l.v), l.v.placa, l.ind)), linha('Total da frota', '', total)])
    baixarTexto(`resultado-${p.inicio}-a-${p.fim}.csv`, csv, 'text/csv')
  }

  return (
    <div className="space-y-4">
      <SeletorPeriodo periodo={p} aoMudar={setPeriodo} hoje={ctx.hoje} inicioTudo={inicioTudo} />
      {carregando ? (
        <p className="text-slate-500">Carregando…</p>
      ) : (
        <>
          <section className="cartao">
            <div className="mb-1 flex items-baseline justify-between">
              <h2 className="font-semibold">Frota</h2>
              <span className="text-sm text-slate-500 dark:text-slate-400">{carros.length} carro(s)</span>
            </div>
            <ListaIndicadores ind={total} />
          </section>

          <ul className="space-y-2">
            {linhas.map(({ v, ind }) => (
              <li key={v.id}>
                <a href={link(`carros/${v.id}`)} className="cartao flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{nomeVeiculo(v)}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      receita {formatarReais(ind.receita)} · despesas {formatarReais(Math.round(ind.despesasProprias))} · ocupação {percentual(ind.ocupacao)}
                    </span>
                  </span>
                  <span className={`shrink-0 text-lg font-semibold ${ind.resultado < 0 ? 'text-red-600 dark:text-red-400' : ''}`}>
                    {formatarReais(Math.round(ind.resultado))}
                  </span>
                </a>
              </li>
            ))}
          </ul>

          <button type="button" className="botao-secundario w-full" onClick={exportar} disabled={linhas.length === 0}>
            Exportar CSV ({nomePeriodo(p)})
          </button>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Receita = líquido dos relatórios pagos no período. Despesas próprias espalhadas por dia conforme os meses de rateio; as gerais,
            divididas entre os carros na frota em cada dia. Parcelas do financiamento não entram (só os juros, no retorno). Contas até{' '}
            {formatarData(ctx.hoje)}.
          </p>
        </>
      )}
    </div>
  )
}
