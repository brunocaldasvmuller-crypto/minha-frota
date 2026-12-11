import { FotoCarro } from '../componentes/FotoCarro'
import { ListaAlertas } from '../componentes/ListaAlertas'
import { useAlertas } from '../modulos/alertas'
import { useApp } from '../contexto'
import { useContextoIndicadores } from '../dados/contextoIndicadores'
import { dataComDia, formatarData, nomeMes } from '../dominio/datas'
import { formatarReais } from '../dominio/dinheiro'
import { faltaRelatorioDaSemana, liquidoDaFrota, periodoAno, periodoMes, resumoCartaoCarro } from '../dominio/indicadores'
import { ordenarRelatorios } from '../dominio/relatorios'
import { nomeVeiculo } from '../dominio/veiculos'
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
  const { ctx, carregando } = useContextoIndicadores()
  const { hoje, relatorios, veiculos } = ctx
  const ultimo = ordenarRelatorios(relatorios.filter((r) => r.situacao !== 'cancelado'))[0]
  const falta = faltaRelatorioDaSemana(hoje, relatorios)
  const ativos = veiculos.filter((v) => v.situacao === 'ativo').sort((a, b) => nomeVeiculo(a).localeCompare(nomeVeiculo(b)))
  const mes = liquidoDaFrota(relatorios, periodoMes(hoje), hoje)
  const ano = liquidoDaFrota(relatorios, periodoAno(hoje), hoje)
  const tres = (texto: string) => (carregando ? '…' : texto)
  const alertas = useAlertas()

  return (
    <>
      <p className="text-slate-600 dark:text-slate-400">Olá, {usuario}.</p>

      {!carregando && falta && (
        <a href={link('relatorios/importar')} className="block rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          <p className="font-semibold">Falta o relatório desta semana</p>
          <p className="text-sm">Pagamento de {formatarData(falta)}. Toque para importar o PDF.</p>
        </a>
      )}

      <div className="grid grid-cols-2 gap-3">
        <a href={link('mais/resultado?periodo=mes')} className="cartao">
          <p className="text-sm text-slate-500 first-letter:uppercase dark:text-slate-400">Líquido de {nomeMes(hoje.slice(0, 7)).split(' ')[0]}</p>
          <p className="whitespace-nowrap text-xl font-semibold tracking-tight">{tres(formatarReais(mes))}</p>
        </a>
        <a href={link('mais/resultado?periodo=ano')} className="cartao">
          <p className="text-sm text-slate-500 dark:text-slate-400">Líquido de {hoje.slice(0, 4)}</p>
          <p className="whitespace-nowrap text-xl font-semibold tracking-tight">{tres(formatarReais(ano))}</p>
        </a>
      </div>

      <a href={ultimo ? link(`relatorios/${ultimo.id}`) : link('relatorios/importar')} className="cartao block">
        <p className="text-sm text-slate-500 dark:text-slate-400">Última semana lançada</p>
        {carregando ? (
          <p className="text-2xl font-semibold">…</p>
        ) : ultimo ? (
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm first-letter:uppercase">{dataComDia(ultimo.dataPagamento)}</p>
            <p className="text-2xl font-semibold">{formatarReais(ultimo.totalLiquido)}</p>
          </div>
        ) : (
          <p className="font-medium text-marca dark:text-blue-400">Nenhum ainda: importar o primeiro</p>
        )}
      </a>

      <ListaAlertas alertas={alertas} />

      {ativos.length > 0 && <h2 className="pt-2 font-semibold">Carros</h2>}
      <ul className="space-y-3">
        {ativos.map((v) => {
          const r = resumoCartaoCarro(v, ctx)
          return (
            <li key={v.id}>
              <a href={link(`carros/${v.id}`)} className="cartao flex items-center gap-3">
                <FotoCarro caminho={v.foto} className="size-14 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-semibold">{nomeVeiculo(v)}</span>
                    {r.selo && (
                      <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                        {r.selo}
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {v.placa}
                    {r.manutencoesMes > 0 ? ` · manutenção no mês ${formatarReais(r.manutencoesMes)}` : ''}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-lg font-semibold">{formatarReais(r.liquido4Semanas)}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">4 semanas</span>
                </span>
              </a>
            </li>
          )
        })}
      </ul>

      {!carregando && veiculos.length === 0 && (
        <a href={link('carros/novo')} className="botao-primario w-full">Cadastrar o primeiro carro</a>
      )}
    </>
  )
}
