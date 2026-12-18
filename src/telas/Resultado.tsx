import { useState } from 'react'
import { Aviso } from '../componentes/Aviso'
import { Alternativas, Linha } from '../componentes/Campos'
import { ListaIndicadores, SeletorPeriodo, criarPeriodo, nomePeriodo, percentual } from '../componentes/Indicadores'
import { useContextoIndicadores } from '../dados/contextoIndicadores'
import { useConfigFrota } from '../dados/configFrota'
import { useColecao } from '../dados/hooks'
import { baixarTexto } from '../dados/baixar'
import { consorciosNoPeriodo, type Consorcio } from '../dominio/consorcios'
import { formatarData } from '../dominio/datas'
import { formatarReais } from '../dominio/dinheiro'
import { gerarCsv, percentualCsv, reaisCsv } from '../dominio/csv'
import { diasNaFrota, indicadoresCarro, parcelasNoPeriodo, somarIndicadores, type Periodo, type TipoPeriodo } from '../dominio/indicadores'
import { nomeVeiculo } from '../dominio/veiculos'
import { link } from '../rotas'

const TIPOS = ['semana', 'mes', 'ano', 'tudo'] as const

export function Resultado({ tipoInicial }: { tipoInicial?: string | null }) {
  const { ctx, carregando } = useContextoIndicadores()
  const { ligado } = useConfigFrota()
  const colecaoConsorcios = useColecao<Consorcio>('consorcios')
  const consorcios = ligado('consorcios') ? colecaoConsorcios.itens.filter((c) => c.situacao !== 'cancelado') : []
  const inicioTudo = [...ctx.veiculos.map((v) => v.dataAquisicao), ...consorcios.map((c) => c.primeiraParcela)].reduce((m, d) => (d < m ? d : m), ctx.hoje)
  const tipo: TipoPeriodo = (TIPOS as readonly string[]).includes(tipoInicial ?? '') ? (tipoInicial as TipoPeriodo) : 'mes'
  const [visao, setVisao] = useState<'resultado' | 'parcelas'>('resultado')
  const comParcelas = visao === 'parcelas'
  const [escolhido, setPeriodo] = useState<Periodo | null>(null)
  const periodo = escolhido ?? criarPeriodo(tipo, ctx.hoje, inicioTudo)
  // "Tudo" acompanha a data do primeiro carro depois de carregar.
  const p = periodo.tipo === 'tudo' ? { ...periodo, inicio: inicioTudo } : periodo

  const carros = ctx.veiculos
    .filter((v) => diasNaFrota(v, p, ctx.hoje) > 0 || parcelasNoPeriodo(v, p, ctx.hoje) > 0 || ctx.relatorios.some((r) => r.dataPagamento >= p.inicio && r.dataPagamento <= p.fim && r.itens.some((i) => i.veiculoId === v.id)))
    .sort((a, b) => nomeVeiculo(a).localeCompare(nomeVeiculo(b)))
  const linhas = carros.map((v) => ({ v, ind: indicadoresCarro(v, p, ctx) }))
  const total = somarIndicadores(linhas.map((l) => l.ind))
  const totalConsorcios = consorciosNoPeriodo(consorcios, p, ctx.hoje)
  const depoisDeTudo = total.resultadoMenosParcelas - totalConsorcios
  // despesas gerais de dias sem nenhum carro na frota não caem em ninguém; é raro, mas mostramos o total por categoria no CSV de despesas (Entrega 10)

  const futuros = ctx.relatorios.filter((r) => r.situacao !== 'cancelado' && r.dataPagamento > ctx.hoje)

  function exportar() {
    const cab = ['Carro', 'Placa', 'Início', 'Fim', 'Bruto gestora', 'Manutenções gestora', 'Receita', 'Despesas próprias', 'Resultado', 'Parcelas do financiamento', 'Resultado menos parcelas', 'Depreciação', 'Lucro', 'Diárias', 'Ocupação %']
    const linha = (nome: string, placa: string, i: typeof total) => [
      nome, placa, p.inicio, p.fim, reaisCsv(i.bruto), reaisCsv(i.manutencoesGestora), reaisCsv(i.receita), reaisCsv(i.despesasProprias),
      reaisCsv(i.resultado), reaisCsv(i.parcelas), reaisCsv(i.resultadoMenosParcelas), reaisCsv(i.depreciacao), reaisCsv(i.lucro), i.diasAlugados, percentualCsv(i.ocupacao),
    ]
    const soResultado = (nome: string, parcelas: number, menosParcelas: number) => [
      nome, '', p.inicio, p.fim, '', '', '', '', '', reaisCsv(parcelas), reaisCsv(menosParcelas), '', '', '', '',
    ]
    const csv = gerarCsv(cab, [
      ...linhas.map((l) => linha(nomeVeiculo(l.v), l.v.placa, l.ind)),
      linha('Total da frota', '', total),
      ...(totalConsorcios ? [soResultado('Consórcios', totalConsorcios, -totalConsorcios), soResultado('Total menos consórcios', total.parcelas + totalConsorcios, depoisDeTudo)] : []),
    ])
    baixarTexto(`resultado-${p.inicio}-a-${p.fim}.csv`, csv, 'text/csv')
  }

  return (
    <div className="space-y-4">
      <SeletorPeriodo periodo={p} aoMudar={setPeriodo} hoje={ctx.hoje} inicioTudo={inicioTudo} />
      <Alternativas
        rotulo="Mostrar"
        valor={visao}
        aoMudar={setVisao}
        opcoes={[
          { valor: 'resultado', rotulo: 'Resultado' },
          { valor: 'parcelas', rotulo: 'Menos parcelas' },
        ]}
      />
      {futuros.length > 0 && (
        <Aviso tipo="alerta">
          {futuros.length === 1 ? 'Um relatório lançado ainda não conta' : `${futuros.length} relatórios lançados ainda não contam`}: a data de pagamento é depois de hoje (
          {futuros.map((r, i) => (
            <span key={r.id}>
              {i > 0 && ', '}
              <a className="underline" href={link(`relatorios/${r.id}`)}>{formatarData(r.dataPagamento)}</a>
            </span>
          ))}
          ). Se a data estiver errada, abra o relatório e corrija.
        </Aviso>
      )}
      {carregando ? (
        <p className="text-slate-500">Carregando…</p>
      ) : (
        <>
          <section className="cartao">
            <div className="mb-1 flex items-baseline justify-between">
              <h2 className="font-semibold">Frota</h2>
              <span className="text-sm text-slate-500 dark:text-slate-400">{carros.length} carro(s)</span>
            </div>
            <ListaIndicadores ind={total} comParcelas={comParcelas} />
            {comParcelas && consorcios.length > 0 && (
              <dl className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                <Linha rotulo="Consórcios">
                  <a className="underline" href={link('consorcios')}>{formatarReais(-totalConsorcios || 0)}</a>
                </Linha>
                <Linha rotulo="Sobra depois de tudo">
                  <span className={depoisDeTudo < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}>{formatarReais(Math.round(depoisDeTudo) || 0)}</span>
                </Linha>
              </dl>
            )}
          </section>

          <ul className="space-y-2">
            {linhas.map(({ v, ind }) => {
              const valor = comParcelas ? ind.resultadoMenosParcelas : ind.resultado
              return (
              <li key={v.id}>
                <a href={link(`carros/${v.id}`)} className="cartao flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{nomeVeiculo(v)}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {comParcelas
                        ? `resultado ${formatarReais(Math.round(ind.resultado))} · parcelas ${formatarReais(ind.parcelas)}`
                        : `receita ${formatarReais(Math.round(ind.receita))} · despesas ${formatarReais(Math.round(ind.despesasProprias))} · ocupação ${percentual(ind.ocupacao)}`}
                    </span>
                  </span>
                  <span className={`shrink-0 text-lg font-semibold ${valor < 0 ? 'text-red-600 dark:text-red-400' : ''}`}>
                    {formatarReais(Math.round(valor) || 0)}
                  </span>
                </a>
              </li>
              )
            })}
          </ul>

          <button type="button" className="botao-secundario w-full" onClick={exportar} disabled={linhas.length === 0 && !totalConsorcios}>
            Exportar CSV ({nomePeriodo(p)})
          </button>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Receita = líquido dos relatórios pagos no período. Despesas próprias espalhadas por dia conforme os meses de rateio; as gerais,
            divididas entre os carros na frota em cada dia. Em “Resultado” as parcelas do financiamento não entram; em “Menos parcelas” saem as que venceram no período; os consórcios ficam em linha separada, sem mexer no resultado dos carros. Contas até{' '}
            {formatarData(ctx.hoje)}.
          </p>
        </>
      )}
    </div>
  )
}
