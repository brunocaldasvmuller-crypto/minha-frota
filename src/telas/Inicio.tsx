import { useApp } from '../contexto'
import { useColecao } from '../dados/hooks'
import { dataComDia, hojeSaoPaulo, nomeMes } from '../dominio/datas'
import type { Despesa } from '../dominio/despesas'
import { formatarReais } from '../dominio/dinheiro'
import { ordenarRelatorios, type Relatorio } from '../dominio/relatorios'
import type { Veiculo } from '../dominio/veiculos'
import { link } from '../rotas'

export function Inicio() {
  const { configurado, config } = useApp()
  if (!configurado) {
    return (
      <div className="cartao space-y-3">
        <h2 className="text-lg font-semibold">Vamos configurar este aparelho</h2>
        <p className="text-slate-600 dark:text-slate-400">Informe quem usa este celular, o repositório de dados e o token de acesso.</p>
        <a href={link('mais/configuracoes')} className="botao-primario w-full">Abrir Configurações</a>
      </div>
    )
  }
  return <Resumo usuario={config.usuario ?? ''} />
}

function Resumo({ usuario }: { usuario: string }) {
  const veiculos = useColecao<Veiculo>('veiculos')
  const despesas = useColecao<Despesa>('despesas')
  const relatorios = useColecao<Relatorio>('relatorios')
  const ultimo = ordenarRelatorios(relatorios.itens.filter((r) => r.situacao !== 'cancelado'))[0]
  const mes = hojeSaoPaulo().slice(0, 7)
  const ativos = veiculos.itens.filter((v) => v.situacao === 'ativo')
  const despesasMes = despesas.itens
    .filter((d) => d.situacao !== 'cancelada' && d.data.startsWith(mes))
    .reduce((soma, d) => soma + d.valor, 0)

  return (
    <>
      <p className="text-slate-600 dark:text-slate-400">Olá, {usuario}.</p>
      <a href={ultimo ? link(`relatorios/${ultimo.id}`) : link('relatorios/novo')} className="cartao block">
        <p className="text-sm text-slate-500 dark:text-slate-400">Último relatório da gestora</p>
        {relatorios.carregando ? (
          <p className="text-2xl font-semibold">…</p>
        ) : ultimo ? (
          <>
            <p className="text-3xl font-semibold">{formatarReais(ultimo.totalLiquido)}</p>
            <p className="text-sm text-slate-500 first-letter:uppercase dark:text-slate-400">{dataComDia(ultimo.dataPagamento)}</p>
          </>
        ) : (
          <p className="font-medium text-marca dark:text-blue-400">Nenhum ainda: lançar o primeiro</p>
        )}
      </a>
      <div className="grid grid-cols-2 gap-3">
        <a href={link('carros')} className="cartao">
          <p className="text-sm text-slate-500 dark:text-slate-400">Carros ativos</p>
          <p className="text-3xl font-semibold">{veiculos.carregando ? '…' : ativos.length}</p>
        </a>
        <a href={link('despesas')} className="cartao">
          <p className="text-sm text-slate-500 dark:text-slate-400">Despesas em {nomeMes(mes).split(' ')[0]}</p>
          <p className="text-2xl font-semibold">{despesas.carregando ? '…' : formatarReais(despesasMes)}</p>
        </a>
      </div>
      {!veiculos.carregando && veiculos.itens.length === 0 && (
        <a href={link('carros/novo')} className="botao-primario w-full">Cadastrar o primeiro carro</a>
      )}
      <p className="text-center text-sm text-slate-500 dark:text-slate-400">
        Os resumos do mês e do ano e os cartões por carro chegam na Entrega 4.
      </p>
    </>
  )
}
