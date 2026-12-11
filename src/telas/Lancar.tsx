import { link } from '../rotas'

const ACOES = [
  { href: link('relatorios/novo'), nome: 'Lançar relatório à mão', descricao: 'Relatório semanal da gestora, com conferência dos totais' },
  { href: link('despesas/nova'), nome: 'Nova despesa', descricao: 'IPVA, seguro, licenciamento e outras que não vêm no relatório' },
  { href: link('carros/novo'), nome: 'Cadastrar carro', descricao: 'Dados de compra e financiamento' },
]

const EM_BREVE = [
  { nome: 'Importar relatório PDF', quando: 'Entrega 3' },
]

export function Lancar() {
  return (
    <>
      <ul className="space-y-3">
        {ACOES.map((a) => (
          <li key={a.nome}>
            <a href={a.href} className="cartao flex min-h-16 items-center justify-between gap-3">
              <span>
                <span className="block font-semibold">{a.nome}</span>
                <span className="block text-sm text-slate-500 dark:text-slate-400">{a.descricao}</span>
              </span>
              <span className="text-xl text-slate-400" aria-hidden="true">›</span>
            </a>
          </li>
        ))}
      </ul>
      <ul className="space-y-2">
        {EM_BREVE.map((a) => (
          <li key={a.nome} className="flex min-h-12 items-center justify-between rounded-2xl border border-dashed border-slate-300 px-4 text-slate-400 dark:border-slate-700">
            <span>{a.nome}</span>
            <span className="text-xs">{a.quando}</span>
          </li>
        ))}
      </ul>
    </>
  )
}
