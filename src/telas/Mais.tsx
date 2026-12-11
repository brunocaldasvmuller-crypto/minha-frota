import { useConfigFrota } from '../dados/configFrota'
import { DEFINICOES } from '../modulos/registro'
import { link } from '../rotas'

interface Item {
  caminho: string
  nome: string
  descricao: string
}

const NUCLEO: Item[] = [
  { caminho: 'mais/resultado', nome: 'Resultado por período', descricao: 'Indicadores de cada carro e da frota, com exportação CSV' },
  { caminho: 'mais/relatorios', nome: 'Fluxo de caixa e relatórios', descricao: 'Caixa mês a mês, despesas por categoria, atrasos e cópia completa' },
  { caminho: 'relatorios', nome: 'Relatórios lançados', descricao: 'Relatórios semanais da gestora, com o PDF original' },
  { caminho: 'despesas', nome: 'Despesas', descricao: 'Todas as despesas próprias, mês a mês' },
]

const FIM: Item[] = [{ caminho: 'mais/configuracoes', nome: 'Configurações', descricao: 'Nome, token, módulos ligados e encargos' }]

export function Mais() {
  const { ligado } = useConfigFrota()
  const modulos: Item[] = DEFINICOES.filter((d) => ligado(d.modulo)).flatMap((d) => [
    { caminho: d.rota, nome: d.plural, descricao: d.descricaoMenu },
    ...(d.atalhos?.mais ?? []).map((a) => ({ caminho: a.rota, nome: a.nome, descricao: a.descricao })),
  ])
  return (
    <div className="space-y-4">
      <Lista itens={NUCLEO} />
      {modulos.length > 0 && <Lista itens={modulos} />}
      <Lista itens={FIM} />
    </div>
  )
}

function Lista({ itens }: { itens: Item[] }) {
  return (
    <ul className="cartao divide-y divide-slate-200 p-0 dark:divide-slate-800">
      {itens.map((item) => (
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
