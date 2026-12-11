import { useConfigFrota } from '../dados/configFrota'
import { DEFINICOES } from '../modulos/registro'
import { link } from '../rotas'

const ACOES = [
  { href: link('relatorios/importar'), nome: 'Importar relatório PDF', descricao: 'Escolha o PDF da gestora; o app lê e você confere' },
  { href: link('relatorios/lote'), nome: 'Importar PDFs antigos', descricao: 'Vários relatórios de uma vez, para lançar o histórico' },
  { href: link('relatorios/novo'), nome: 'Lançar relatório à mão', descricao: 'Relatório semanal da gestora, com conferência dos totais' },
  { href: link('despesas/nova'), nome: 'Nova despesa', descricao: 'IPVA, seguro, licenciamento e outras que não vêm no relatório' },
]

const FIM = [{ href: link('carros/novo'), nome: 'Cadastrar carro', descricao: 'Dados de compra e financiamento' }]

export function Lancar() {
  const { ligado } = useConfigFrota()
  const modulos = DEFINICOES.filter((d) => ligado(d.modulo)).flatMap((d) => [
    ...(d.lancar ? [{ href: link(`${d.rota}/novo`), ...d.lancar }] : []),
    ...(d.atalhos?.lancar ?? []).map((a) => ({ href: link(a.rota), nome: a.nome, descricao: a.descricao })),
  ])
  return (
    <ul className="space-y-3">
      {[...ACOES, ...modulos, ...FIM].map((a) => (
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
  )
}
