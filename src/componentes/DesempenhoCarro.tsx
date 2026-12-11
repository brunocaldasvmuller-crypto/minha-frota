import { useState } from 'react'
import type { Contexto } from '../dominio/indicadores'
import { indicadoresCarro, payback, periodoMes, retornoDesdeCompra, type Periodo } from '../dominio/indicadores'
import { adicionarDias, formatarData } from '../dominio/datas'
import { formatarReais } from '../dominio/dinheiro'
import type { Veiculo } from '../dominio/veiculos'
import { Linha } from './Campos'
import { ListaIndicadores, SeletorPeriodo, percentual } from './Indicadores'

function textoSemanas(n: number): string {
  if (n < 9) return `${n} semana(s)`
  const meses = n / 4.345
  return meses < 24 ? `${n} semanas (~${Math.round(meses)} meses)` : `${n} semanas (~${(meses / 12).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} anos)`
}

/** Seções "Resultado" (por período) e "Desde a compra" (retorno e payback) da ficha do carro. */
export function DesempenhoCarro({ v, ctx }: { v: Veiculo; ctx: Contexto }) {
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoMes(ctx.hoje))
  const p = periodo.tipo === 'tudo' ? { ...periodo, inicio: v.dataAquisicao } : periodo
  const ind = indicadoresCarro(v, p, ctx)
  const ret = retornoDesdeCompra(v, ctx)
  const pb = payback(v, ctx)
  const desde = indicadoresCarro(v, { tipo: 'tudo', inicio: v.dataAquisicao, fim: ctx.hoje }, ctx)

  return (
    <>
      <section className="cartao space-y-3">
        <h2 className="font-semibold">Resultado</h2>
        <SeletorPeriodo periodo={p} aoMudar={setPeriodo} hoje={ctx.hoje} inicioTudo={v.dataAquisicao} />
        <ListaIndicadores ind={ind} />
      </section>

      <section className="cartao">
        <h2 className="mb-1 font-semibold">Desde a compra</h2>
        <dl className="divide-y divide-slate-100 dark:divide-slate-800">
          <Linha rotulo="Resultado acumulado">{formatarReais(Math.round(desde.resultado))}</Linha>
          <Linha rotulo="Caixa do carro hoje">
            <span className={pb.caixaAtual < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}>
              {formatarReais(Math.round(pb.caixaAtual))}
            </span>
          </Linha>
          <Linha rotulo="Payback">
            {pb.semanas === null
              ? 'sem estimativa'
              : pb.estimado
                ? `${textoSemanas(pb.semanas)} (estimado)`
                : `${textoSemanas(pb.semanas)}`}
            <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
              {pb.pagoEm
                ? `se pagou em ${formatarData(pb.pagoEm)}`
                : pb.semanas !== null
                  ? `previsto para ~${formatarData(adicionarDias(v.dataAquisicao, pb.semanas * 7))}, pela média de ${formatarReais(Math.round(pb.mediaSemanal ?? 0))}/semana`
                  : 'resultado das últimas 8 semanas não é positivo'}
            </span>
          </Linha>
          <Linha rotulo="Retorno">
            {ret ? percentual(ret.retorno, 1) : '—'}
            <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
              {ret
                ? `considera ${v.situacao === 'vendido' ? 'a venda' : 'valor de mercado'} ${formatarReais(ret.valorAtual)}${ret.jurosPagos ? ` e juros pagos ${formatarReais(ret.jurosPagos)}` : ''}`
                : 'informe o valor de mercado no cadastro do carro'}
            </span>
          </Linha>
        </dl>
      </section>
    </>
  )
}
