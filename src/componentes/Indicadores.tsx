import type { ReactNode } from 'react'
import { formatarData, nomeMes } from '../dominio/datas'
import { formatarReais } from '../dominio/dinheiro'
import { moverPeriodo, periodoAno, periodoMes, periodoSemana, periodoTudo, type Indicadores, type Periodo, type TipoPeriodo } from '../dominio/indicadores'
import { Linha } from './Campos'

const TIPOS: { tipo: TipoPeriodo; nome: string }[] = [
  { tipo: 'semana', nome: 'Semana' },
  { tipo: 'mes', nome: 'Mês' },
  { tipo: 'ano', nome: 'Ano' },
  { tipo: 'tudo', nome: 'Tudo' },
]

export function nomePeriodo(p: Periodo): string {
  if (p.tipo === 'mes') return nomeMes(p.inicio.slice(0, 7))
  if (p.tipo === 'ano') return p.inicio.slice(0, 4)
  if (p.tipo === 'semana') return `${formatarData(p.inicio)} a ${formatarData(p.fim)}`
  return `desde ${formatarData(p.inicio)}`
}

export function criarPeriodo(tipo: TipoPeriodo, hoje: string, inicioTudo: string): Periodo {
  if (tipo === 'semana') return periodoSemana(hoje)
  if (tipo === 'mes') return periodoMes(hoje)
  if (tipo === 'ano') return periodoAno(hoje)
  return periodoTudo(inicioTudo, hoje)
}

/** Escolha do período: semana, mês, ano ou tudo, com setas para navegar. */
export function SeletorPeriodo({
  periodo,
  aoMudar,
  hoje,
  inicioTudo,
}: {
  periodo: Periodo
  aoMudar: (p: Periodo) => void
  hoje: string
  inicioTudo: string
}) {
  const podeAvancar = periodo.tipo !== 'tudo' && periodo.fim < hoje
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {TIPOS.map((t) => (
          <button
            key={t.tipo}
            type="button"
            onClick={() => aoMudar(criarPeriodo(t.tipo, hoje, inicioTudo))}
            className={`min-h-11 rounded-lg text-sm font-medium ${
              periodo.tipo === t.tipo ? 'bg-white shadow dark:bg-slate-950' : 'text-slate-600 dark:text-slate-300'
            }`}
            aria-pressed={periodo.tipo === t.tipo}
          >
            {t.nome}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className="botao-secundario min-w-11 px-3"
          disabled={periodo.tipo === 'tudo'}
          onClick={() => aoMudar(moverPeriodo(periodo, -1))}
          aria-label="Período anterior"
        >
          ‹
        </button>
        <span className="text-center font-medium first-letter:uppercase">{nomePeriodo(periodo)}</span>
        <button
          type="button"
          className="botao-secundario min-w-11 px-3"
          disabled={!podeAvancar}
          onClick={() => aoMudar(moverPeriodo(periodo, 1))}
          aria-label="Próximo período"
        >
          ›
        </button>
      </div>
    </div>
  )
}

export function percentual(f: number | null | undefined, casas = 0): string {
  if (f === null || f === undefined) return '—'
  return `${(f * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`
}

function Valor({ centavos, destaque }: { centavos: number; destaque?: boolean }) {
  const cor = destaque ? (centavos < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400') : ''
  return <span className={cor}>{formatarReais(Math.round(centavos) || 0)}</span>
}

/** Lista dos indicadores de um carro (ou da frota) no período. */
export function ListaIndicadores({ ind, extra, comParcelas }: { ind: Indicadores; extra?: ReactNode; comParcelas?: boolean }) {
  return (
    <dl className="divide-y divide-slate-100 dark:divide-slate-800">
      <Linha rotulo="Bruto da gestora"><Valor centavos={ind.bruto} /></Linha>
      <Linha rotulo="Manutenções da gestora"><Valor centavos={-ind.manutencoesGestora} /></Linha>
      <Linha rotulo="Receita (líquido)"><Valor centavos={ind.receita} /></Linha>
      <Linha rotulo="Despesas próprias"><Valor centavos={-ind.despesasProprias} /></Linha>
      <Linha rotulo="Resultado"><Valor centavos={ind.resultado} destaque /></Linha>
      {comParcelas && <Linha rotulo="Parcelas do financiamento"><Valor centavos={-ind.parcelas} /></Linha>}
      {comParcelas && <Linha rotulo="Resultado menos parcelas"><Valor centavos={ind.resultadoMenosParcelas} destaque /></Linha>}
      {!comParcelas && ind.depreciacao !== null && <Linha rotulo="Depreciação"><Valor centavos={-ind.depreciacao} /></Linha>}
      {!comParcelas && ind.lucro !== null && <Linha rotulo="Lucro"><Valor centavos={ind.lucro} destaque /></Linha>}
      <Linha rotulo="Ocupação">
        {percentual(ind.ocupacao)}
        {ind.semanasComRelatorio > 0 && (
          <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
            {ind.diasAlugados} de {ind.semanasComRelatorio * 7} dias
          </span>
        )}
      </Linha>
      {extra}
    </dl>
  )
}
