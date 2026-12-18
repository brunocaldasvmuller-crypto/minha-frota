import { useState } from 'react'
import { AvisoErro } from '../componentes/Aviso'
import { Alternativas, CampoSelecao } from '../componentes/Campos'
import { SeletorPeriodo, criarPeriodo, nomePeriodo } from '../componentes/Indicadores'
import { useApp } from '../contexto'
import { baixarTexto } from '../dados/baixar'
import { useConfigFrota } from '../dados/configFrota'
import { explicarErro, type Explicacao } from '../dados/erros'
import { useColecao } from '../dados/hooks'
import type { Cobranca, Contrato, MovimentoCaucao, Pagamento } from '../dominio/contratos'
import type { Consorcio } from '../dominio/consorcios'
import { gerarCsv, reaisCsv } from '../dominio/csv'
import { hojeSaoPaulo, nomeMes } from '../dominio/datas'
import type { Despesa } from '../dominio/despesas'
import { formatarReais } from '../dominio/dinheiro'
import type { Periodo } from '../dominio/indicadores'
import { TOLERANCIA_PADRAO } from '../dominio/modulos'
import type { Motorista } from '../dominio/motoristas'
import type { Relatorio } from '../dominio/relatorios'
import { despesasPorCategoria, fluxoDeCaixa, inadimplencia, type MesCaixa } from '../dominio/relatoriosAmpliados'
import type { Vencimento } from '../dominio/vencimentos'
import { nomeVeiculo, type Veiculo } from '../dominio/veiculos'
import { link } from '../rotas'

type Aba = 'caixa' | 'categorias' | 'inadimplencia' | 'copia'

const COLECOES = [
  'config', 'veiculos', 'relatorios', 'despesas', 'consorcios', 'motoristas', 'contratos', 'cobrancas', 'pagamentos', 'caucoes',
  'manutencoes', 'planos', 'leituras-km', 'multas', 'vencimentos', 'vistorias', 'ocorrencias',
]

const mesCurto = (mes: string) => {
  const nome = nomeMes(mes)
  return `${nome.slice(0, 3)}/${mes.slice(2, 4)}`
}

export function RelatoriosAmpliados({ abaInicial }: { abaInicial?: string | null }) {
  const { ligado } = useConfigFrota()
  const abas: { valor: Aba; rotulo: string }[] = [
    { valor: 'caixa', rotulo: 'Caixa' },
    { valor: 'categorias', rotulo: 'Despesas' },
    ...(ligado('contratos') ? [{ valor: 'inadimplencia' as const, rotulo: 'Atrasos' }] : []),
    { valor: 'copia', rotulo: 'Cópia' },
  ]
  const [aba, setAba] = useState<Aba>(abas.some((a) => a.valor === abaInicial) ? (abaInicial as Aba) : 'caixa')
  return (
    <div className="space-y-4">
      <Alternativas rotulo="Relatório" valor={aba} aoMudar={setAba} opcoes={abas} />
      {aba === 'caixa' && <FluxoCaixa />}
      {aba === 'categorias' && <PorCategoria />}
      {aba === 'inadimplencia' && <Inadimplencia />}
      {aba === 'copia' && <CopiaCompleta />}
    </div>
  )
}

function useDados() {
  const { ligado } = useConfigFrota()
  const veiculos = useColecao<Veiculo>('veiculos')
  const relatorios = useColecao<Relatorio>('relatorios')
  const despesas = useColecao<Despesa>('despesas')
  const pagamentos = useColecao<Pagamento>('pagamentos')
  const caucoes = useColecao<MovimentoCaucao>('caucoes')
  const cobrancas = useColecao<Cobranca>('cobrancas')
  const contratos = useColecao<Contrato>('contratos')
  const vencimentos = useColecao<Vencimento>('vencimentos')
  const motoristas = useColecao<Motorista>('motoristas')
  const consorcios = useColecao<Consorcio>('consorcios')
  const validos = new Set(contratos.itens.filter((c) => c.situacao !== 'cancelado').map((c) => c.id))
  const direto = ligado('contratos')
  return {
    veiculos: veiculos.itens,
    relatorios: relatorios.itens,
    despesas: despesas.itens,
    pagamentos: direto ? pagamentos.itens : [],
    caucoes: direto ? caucoes.itens : [],
    cobrancas: direto ? cobrancas.itens.filter((c) => validos.has(c.contratoId)) : [],
    vencimentos: ligado('documentos') ? vencimentos.itens : [],
    motoristas: motoristas.itens,
    consorcios: ligado('consorcios') ? consorcios.itens : [],
    carregando: veiculos.carregando || relatorios.carregando || despesas.carregando,
    hoje: hojeSaoPaulo(),
  }
}

function FluxoCaixa() {
  const d = useDados()
  const [aberto, setAberto] = useState<string | null>(null)
  if (d.carregando) return <p className="text-slate-500">Carregando…</p>
  const meses = fluxoDeCaixa(d)
  const realizados = meses.filter((m) => !m.previsto)
  const totalReal = realizados.reduce((s, m) => s + m.saldo, 0)

  function exportar() {
    const cab = ['Mês', 'Tipo', 'Gestora (líquido)', 'Aluguel direto', 'Vendas', 'Caução (líquido)', 'Despesas', 'Parcelas', 'Consórcios', 'Compras', 'Entradas', 'Saídas', 'Saldo', 'Acumulado']
    const linhas = meses.map((m) => [
      m.mes, m.previsto ? 'previsto' : 'realizado', reaisCsv(m.gestora), reaisCsv(m.direto), reaisCsv(m.vendas), reaisCsv(m.caucao),
      reaisCsv(m.despesas), reaisCsv(m.parcelas), reaisCsv(m.consorcios), reaisCsv(m.compras), reaisCsv(m.entradas), reaisCsv(m.saidas), reaisCsv(m.saldo), reaisCsv(m.acumulado),
    ])
    baixarTexto(`fluxo-de-caixa-${meses[0]?.mes}-a-${meses.at(-1)?.mes}.csv`, gerarCsv(cab, linhas), 'text/csv')
  }

  const detalhe = (m: MesCaixa) =>
    (
      [
        ['Relatórios da gestora', m.gestora],
        ['Aluguel direto', m.direto],
        ['Vendas de carros', m.vendas],
        ['Caução (recebida − devolvida)', m.caucao],
        ['Despesas', -m.despesas],
        ['Parcelas do financiamento', -m.parcelas],
        ['Consórcios', -m.consorcios],
        ['Compras de carros', -m.compras],
      ] as const
    ).filter(([, v]) => v !== 0)

  return (
    <>
      <section className="cartao">
        <p className="text-sm text-slate-500 dark:text-slate-400">Saldo dos últimos 12 meses</p>
        <p className={`text-2xl font-bold tabular-nums ${totalReal < 0 ? 'text-red-700 dark:text-red-400' : ''}`}>{formatarReais(totalReal)}</p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Dinheiro que entrou e saiu, pela data. Os 3 meses previstos só têm o que já se sabe: parcelas, vencimentos com valor e cobranças de contratos diretos.
        </p>
      </section>
      <ul className="cartao divide-y divide-slate-100 p-0 dark:divide-slate-800">
        {meses.map((m) => (
          <li key={m.mes}>
            <button type="button" className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left" onClick={() => setAberto(aberto === m.mes ? null : m.mes)}>
              <span>
                <span className="block font-medium capitalize">
                  {mesCurto(m.mes)}
                  {m.previsto && <span className="ml-2 rounded bg-slate-200 px-1.5 text-xs font-normal text-slate-700 dark:bg-slate-800 dark:text-slate-300">previsto</span>}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  +{formatarReais(m.entradas)} · −{formatarReais(m.saidas)}
                </span>
              </span>
              <span className="text-right">
                <span className={`block font-semibold tabular-nums ${m.saldo < 0 ? 'text-red-700 dark:text-red-400' : ''}`}>{formatarReais(m.saldo)}</span>
                <span className="block text-xs text-slate-500 tabular-nums dark:text-slate-400">acum. {formatarReais(m.acumulado)}</span>
              </span>
            </button>
            {aberto === m.mes && (
              <dl className="space-y-1 px-4 pb-3 text-sm">
                {detalhe(m).length === 0 && <p className="text-slate-500">Nenhum movimento.</p>}
                {detalhe(m).map(([rotulo, v]) => (
                  <div key={rotulo} className="flex justify-between gap-3">
                    <dt className="text-slate-600 dark:text-slate-300">{rotulo}</dt>
                    <dd className="tabular-nums">{formatarReais(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="botao-secundario w-full" onClick={exportar}>
        Exportar CSV
      </button>
    </>
  )
}

function PorCategoria() {
  const d = useDados()
  const inicioTudo = d.veiculos.reduce((m, v) => (v.dataAquisicao < m ? v.dataAquisicao : m), d.hoje)
  const [escolhido, setPeriodo] = useState<Periodo | null>(null)
  const [veiculoId, setVeiculoId] = useState('')
  const base = escolhido ?? criarPeriodo('ano', d.hoje, inicioTudo)
  const p = base.tipo === 'tudo' ? { ...base, inicio: inicioTudo } : base
  const linhas = despesasPorCategoria(d.despesas, d.relatorios, p.inicio, p.fim, veiculoId || undefined)
  const total = linhas.reduce((s, l) => s + l.valor, 0)
  const nomeCarro = veiculoId ? nomeVeiculo(d.veiculos.find((v) => v.id === veiculoId)!) : 'frota'

  function exportar() {
    const csv = gerarCsv(
      ['Categoria', 'Quantidade', 'Valor', 'Período início', 'Período fim', 'Carro'],
      [...linhas.map((l) => [l.categoria, l.quantidade, reaisCsv(l.valor), p.inicio, p.fim, nomeCarro]), ['Total', '', reaisCsv(total), p.inicio, p.fim, nomeCarro]],
    )
    baixarTexto(`despesas-por-categoria-${p.inicio}-a-${p.fim}.csv`, csv, 'text/csv')
  }

  return (
    <>
      <SeletorPeriodo periodo={p} aoMudar={setPeriodo} hoje={d.hoje} inicioTudo={inicioTudo} />
      <CampoSelecao
        id="cat-carro"
        rotulo="Carro"
        valor={veiculoId}
        aoMudar={setVeiculoId}
        opcoes={[{ valor: '', rotulo: 'Todos (inclui despesas gerais)' }, ...d.veiculos.map((v) => ({ valor: v.id, rotulo: `${nomeVeiculo(v)} (${v.placa})` }))]}
      />
      <section className="cartao space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-semibold">{nomePeriodo(p)}</h2>
          <span className="text-lg font-bold tabular-nums">{formatarReais(total)}</span>
        </div>
        {linhas.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400">Nenhuma despesa no período.</p>
        ) : (
          <ul className="space-y-3">
            {linhas.map((l) => (
              <li key={l.categoria}>
                <div className="flex items-baseline justify-between gap-3">
                  <span>
                    {l.categoria} <span className="text-xs text-slate-500 dark:text-slate-400">({l.quantidade})</span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatarReais(l.valor)}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-2 rounded-full bg-blue-700 dark:bg-blue-500" style={{ width: `${Math.max(2, (l.valor / total) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-500 dark:text-slate-400">Pela data de pagamento, valor cheio. Parcelas do financiamento e de consórcios não entram (veja o fluxo de caixa).</p>
      </section>
      <button type="button" className="botao-secundario w-full" onClick={exportar} disabled={linhas.length === 0}>
        Exportar CSV
      </button>
    </>
  )
}

function Inadimplencia() {
  const d = useDados()
  const { config } = useConfigFrota()
  const tolerancia = config?.toleranciaDias ?? TOLERANCIA_PADRAO
  const lista = inadimplencia(d.cobrancas, d.pagamentos, d.hoje, tolerancia)
  const nome = (id: string) => d.motoristas.find((m) => m.id === id)?.nome ?? 'motorista'
  const vencido = lista.reduce((s, l) => s + l.vencido, 0)
  const perdido = lista.reduce((s, l) => s + l.perdido, 0)

  function exportar() {
    const csv = gerarCsv(
      ['Motorista', 'Cobranças vencidas', 'Valor vencido', 'Dias de atraso (mais antiga)', 'Perdido (baixado)'],
      lista.map((l) => [nome(l.motoristaId), l.cobrancasVencidas, reaisCsv(l.vencido), l.diasAtraso, reaisCsv(l.perdido)]),
    )
    baixarTexto(`inadimplencia-${d.hoje}.csv`, csv, 'text/csv')
  }

  return (
    <>
      <section className="cartao grid grid-cols-2 gap-3">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Vencido hoje</p>
          <p className="text-xl font-bold tabular-nums">{formatarReais(vencido)}</p>
        </div>
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Perdido (baixado)</p>
          <p className="text-xl font-bold tabular-nums">{formatarReais(perdido)}</p>
        </div>
      </section>
      <section className="cartao">
        {lista.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400">Ninguém em atraso.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {lista.map((l) => (
              <li key={l.motoristaId}>
                <a className="flex min-h-14 items-center justify-between gap-3 py-2" href={link(`contratos?motorista=${l.motoristaId}`)}>
                  <span>
                    <span className="block font-medium">{nome(l.motoristaId)}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {l.cobrancasVencidas} vencida(s){l.diasAtraso ? ` · ${l.diasAtraso} dia(s) de atraso` : ''}
                      {l.perdido ? ` · ${formatarReais(l.perdido)} perdido` : ''}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatarReais(l.vencido)}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
      <button type="button" className="botao-secundario w-full" onClick={exportar} disabled={lista.length === 0}>
        Exportar CSV
      </button>
    </>
  )
}

function CopiaCompleta() {
  const { repositorio, online } = useApp()
  const [erro, setErro] = useState<Explicacao | null>(null)
  const [baixando, setBaixando] = useState(false)

  async function baixar() {
    if (!repositorio) return
    setErro(null)
    setBaixando(true)
    try {
      const dados: Record<string, unknown[]> = {}
      for (const c of COLECOES) {
        const leitura = online ? await repositorio.ler(c) : repositorio.guardado(c)
        dados[c] = leitura?.itens ?? []
      }
      const copia = { app: 'Minha Frota', versao: 1, gerado_em: new Date().toISOString(), dados }
      baixarTexto(`minha-frota-copia-${hojeSaoPaulo()}.json`, JSON.stringify(copia, null, 2), 'application/json')
    } catch (e) {
      setErro(explicarErro(e))
    } finally {
      setBaixando(false)
    }
  }

  return (
    <section className="cartao space-y-3">
      <h2 className="font-semibold">Cópia completa em JSON</h2>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Um arquivo com todos os registros: carros, relatórios, despesas e módulos. Os PDFs e as fotos não vão no arquivo; eles continuam no repositório de dados no GitHub, que já guarda o histórico de tudo.
      </p>
      {!online && <p className="text-sm text-amber-700 dark:text-amber-300">Sem internet: a cópia sai com a última leitura guardada no aparelho.</p>}
      {erro && <AvisoErro explicacao={erro} />}
      <button type="button" className="botao-primario w-full" disabled={baixando || !repositorio} onClick={() => void baixar()}>
        {baixando ? 'Preparando…' : 'Baixar cópia completa'}
      </button>
    </section>
  )
}
