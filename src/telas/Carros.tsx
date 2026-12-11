import { FotoCarro } from '../componentes/FotoCarro'
import { AvisoErro } from '../componentes/Aviso'
import { useColecao } from '../dados/hooks'
import { nomeVeiculo, type Veiculo } from '../dominio/veiculos'
import { link } from '../rotas'

const ROTULO_SITUACAO = { ativo: 'Ativo', inativo: 'Inativo', vendido: 'Vendido' } as const

export function Carros() {
  const { itens, carregando, erro } = useColecao<Veiculo>('veiculos')
  const ordenados = [...itens].sort((a, b) => nomeVeiculo(a).localeCompare(nomeVeiculo(b)))
  const ativos = ordenados.filter((v) => v.situacao === 'ativo')
  const outros = ordenados.filter((v) => v.situacao !== 'ativo')

  return (
    <>
      {erro && <AvisoErro explicacao={erro} />}
      {carregando ? (
        <p className="text-slate-500">Carregando…</p>
      ) : itens.length === 0 ? (
        <div className="cartao space-y-3 text-center">
          <p>Nenhum carro cadastrado ainda.</p>
          <a href={link('carros/novo')} className="botao-primario w-full">Cadastrar o primeiro carro</a>
        </div>
      ) : (
        <>
          <ListaCarros carros={ativos} />
          {outros.length > 0 && (
            <>
              <h2 className="pt-2 text-sm font-medium text-slate-500 dark:text-slate-400">Inativos e vendidos</h2>
              <ListaCarros carros={outros} />
            </>
          )}
        </>
      )}
    </>
  )
}

function ListaCarros({ carros }: { carros: Veiculo[] }) {
  return (
    <ul className="space-y-3">
      {carros.map((v) => (
        <li key={v.id}>
          <a href={link(`carros/${v.id}`)} className="cartao flex items-center gap-3 p-3">
            <FotoCarro caminho={v.foto} className="size-16 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{nomeVeiculo(v)}</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {v.placa}
                {v.apelido ? ` · ${v.marca} ${v.modelo}` : ''}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {v.administracao === 'gestora' ? 'Na gestora' : 'Aluguel direto'}
                {v.situacao !== 'ativo' ? ` · ${ROTULO_SITUACAO[v.situacao]}` : ''}
              </p>
            </div>
            <span className="text-xl text-slate-400" aria-hidden="true">›</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
