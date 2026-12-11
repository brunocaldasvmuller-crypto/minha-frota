import { link } from '../rotas'

const ITENS = [
  { caminho: 'mais/resultado', nome: 'Resultado por período', descricao: 'Indicadores de cada carro e da frota, com exportação CSV' },
  { caminho: 'relatorios', nome: 'Relatórios lançados', descricao: 'Relatórios semanais da gestora' },
  { caminho: 'despesas', nome: 'Despesas', descricao: 'Todas as despesas próprias, mês a mês' },
  { caminho: 'mais/configuracoes', nome: 'Configurações', descricao: 'Nome, repositório de dados e token deste aparelho' },
]

export function Mais() {
  return (
    <ul className="cartao divide-y divide-slate-200 p-0 dark:divide-slate-800">
      {ITENS.map((item) => (
        <li key={item.caminho}>
          <a href={link(item.caminho)} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3">
            <span>
              <span className="block font-medium">{item.nome}</span>
              <span className="block text-sm text-slate-500 dark:text-slate-400">{item.descricao}</span>
            </span>
            <span className="text-xl text-slate-400" aria-hidden="true">›</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
