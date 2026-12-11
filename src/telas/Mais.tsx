import { link, type Rota } from '../rotas'

const ITENS: { rota: Rota; nome: string; descricao: string }[] = [
  { rota: 'mais/configuracoes', nome: 'Configurações', descricao: 'Nome, repositório de dados e token deste aparelho' },
  { rota: 'mais/teste', nome: 'Teste de gravação', descricao: 'Salvar ao mesmo tempo nos dois celulares' },
]

export function Mais() {
  return (
    <ul className="cartao divide-y divide-slate-200 p-0 dark:divide-slate-800">
      {ITENS.map((item) => (
        <li key={item.rota}>
          <a href={link(item.rota)} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3">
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
