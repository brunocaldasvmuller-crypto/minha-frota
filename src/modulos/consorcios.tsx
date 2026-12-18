import { useState } from 'react'
import { Aviso } from '../componentes/Aviso'
import { CampoData, CampoDinheiro, Linha } from '../componentes/Campos'
import { useApp } from '../contexto'
import { consorciosNoPeriodo, ESQUEMA_CONSORCIO, resumoConsorcio, type Consorcio } from '../dominio/consorcios'
import { formatarData, hojeSaoPaulo } from '../dominio/datas'
import { formatarReais, lerReais } from '../dominio/dinheiro'
import { periodoAno, periodoMes } from '../dominio/indicadores'
import type { CtxRegistro, DefinicaoRegistro } from './definicao'

export const CONSORCIOS: DefinicaoRegistro<Consorcio> = {
  modulo: 'consorcios',
  colecao: 'consorcios',
  rota: 'consorcios',
  singular: 'consórcio',
  plural: 'Consórcios',
  feminino: false,
  descricaoMenu: 'Ainda não contemplados: parcelas pagas e a pagar, separadas dos carros',
  lancar: { nome: 'Novo consórcio', descricao: 'Consórcio ainda não contemplado, separado dos carros' },
  esquema: ESQUEMA_CONSORCIO,
  ajuda: 'O app conta como pagas as parcelas já vencidas. Nada disso entra no resultado dos carros.',
  titulo: (c) => c.nome,
  linha: (c, ctx) => {
    const r = resumoConsorcio(c, ctx.hoje)
    return `${r.pagas} de ${c.parcelas} pagas · ${formatarReais(r.totalPago)}`
  },
  valor: (c) => (c.contempladoEm ? undefined : resumoConsorcio(c, hojeSaoPaulo()).proxima?.valor),
  selo: (c, ctx) =>
    c.contempladoEm
      ? { texto: 'contemplado', tom: 'ok' }
      : resumoConsorcio(c, ctx.hoje).restantes === 0
        ? { texto: 'todas pagas', tom: 'ok' }
        : { texto: 'não contemplado', tom: 'neutro' },
  doQue: (c) => `consórcio ${c.nome}`,
  ordenar: (a, b) => Number(Boolean(a.contempladoEm)) - Number(Boolean(b.contempladoEm)) || a.nome.localeCompare(b.nome),
  Resumo: ResumoLista,
  Extra: ExtraConsorcio,
  anexos: { titulo: 'Documentos', vazio: 'Nenhum documento. Ex.: contrato do consórcio, boleto.', perguntarNome: 'Nome do documento (ex.: Contrato)' },
}

function ResumoLista({ itens, ctx }: { itens: Consorcio[]; ctx: CtxRegistro }) {
  const pago = itens.reduce((s, c) => s + resumoConsorcio(c, ctx.hoje).totalPago, 0)
  return (
    <section className="cartao">
      <dl className="divide-y divide-slate-100 dark:divide-slate-800">
        <Linha rotulo="Pago neste mês">{formatarReais(consorciosNoPeriodo(itens, periodoMes(ctx.hoje), ctx.hoje))}</Linha>
        <Linha rotulo="Pago neste ano">{formatarReais(consorciosNoPeriodo(itens, periodoAno(ctx.hoje), ctx.hoje))}</Linha>
        <Linha rotulo="Total já pago">{formatarReais(pago)}</Linha>
      </dl>
    </section>
  )
}

function ExtraConsorcio({ r, ctx, salvar }: { r: Consorcio; ctx: CtxRegistro; salvar: (r: Consorcio, mensagem: string) => Promise<void> }) {
  const { config, online } = useApp()
  const [painel, setPainel] = useState<'reajuste' | 'contemplacao' | null>(null)
  const [valor, setValor] = useState('')
  const [data, setData] = useState('')
  const [salvando, setSalvando] = useState(false)
  const res = resumoConsorcio(r, ctx.hoje)
  const reajustes = [...(r.reajustes ?? [])].sort((a, b) => b.data.localeCompare(a.data))
  const centavos = lerReais(valor)
  const bloqueado = !online || salvando

  async function gravar(novo: Consorcio, mensagem: string) {
    setSalvando(true)
    try {
      await salvar(novo, `Consórcio ${r.nome}: ${mensagem} por ${config.usuario}`)
      setPainel(null)
    } catch {
      /* erro já mostrado na ficha */
    } finally {
      setSalvando(false)
    }
  }

  function abrir(p: 'reajuste' | 'contemplacao') {
    setPainel(painel === p ? null : p)
    setValor('')
    setData(p === 'reajuste' ? (res.proxima?.data ?? ctx.hoje) : ctx.hoje)
  }

  return (
    <>
      <section className="cartao">
        <dl className="divide-y divide-slate-100 dark:divide-slate-800">
          <Linha rotulo="Parcelas pagas">{`${res.pagas} de ${r.parcelas}`}</Linha>
          <Linha rotulo="Total pago">{formatarReais(res.totalPago)}</Linha>
          {!r.contempladoEm && res.proxima && <Linha rotulo="Próxima parcela">{`${formatarReais(res.proxima.valor)} em ${formatarData(res.proxima.data)}`}</Linha>}
          <Linha rotulo="Falta pagar">
            {formatarReais(res.totalRestante)}
            <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{res.restantes} parcela(s), sem prever novos reajustes</span>
          </Linha>
        </dl>
      </section>

      {r.contempladoEm ? (
        <section className="cartao space-y-3">
          <Aviso tipo="ok">
            Contemplado em {formatarData(r.contempladoEm)}. As parcelas a partir dessa data não contam mais aqui.
            {res.proxima && (
              <>
                {' '}
                No cadastro do carro, informe no financiamento: {res.restantes} parcelas de {formatarReais(res.proxima.valor)}, a primeira em {formatarData(res.proxima.data)}. Na entrada, coloque só
                o que for pago na compra (por exemplo, o lance); as parcelas já pagas continuam contadas aqui.
              </>
            )}
          </Aviso>
          <button
            type="button"
            className="botao-secundario w-full"
            disabled={bloqueado}
            onClick={() => {
              const { contempladoEm: _, ...resto } = r
              void gravar(resto, 'contemplação desfeita')
            }}
          >
            Desfazer contemplação
          </button>
        </section>
      ) : (
        <section className="cartao space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="botao-secundario" aria-expanded={painel === 'reajuste'} onClick={() => abrir('reajuste')}>
              Reajustar parcela
            </button>
            <button type="button" className="botao-secundario" aria-expanded={painel === 'contemplacao'} onClick={() => abrir('contemplacao')}>
              Foi contemplado
            </button>
          </div>
          {painel === 'reajuste' && (
            <>
              <CampoDinheiro id="consorcio-valor" rotulo="Novo valor da parcela (R$)" valor={valor} aoMudar={setValor} />
              <CampoData id="consorcio-data" rotulo="Vale para parcelas a partir de" valor={data} aoMudar={setData} />
              <button
                type="button"
                className="botao-primario w-full"
                disabled={bloqueado || !centavos || centavos <= 0 || !data}
                onClick={() =>
                  centavos &&
                  void gravar(
                    { ...r, reajustes: [...(r.reajustes ?? []).filter((x) => x.data !== data), { data, valor: centavos }] },
                    `parcela reajustada para ${formatarReais(centavos)} a partir de ${formatarData(data)}`,
                  )
                }
              >
                Salvar reajuste
              </button>
            </>
          )}
          {painel === 'contemplacao' && (
            <>
              <CampoData
                id="consorcio-data"
                rotulo="Data da contemplação"
                valor={data}
                aoMudar={setData}
                erro={data > ctx.hoje ? 'Não pode ser no futuro.' : undefined}
                dica="As parcelas que vencem a partir dessa data param de contar aqui."
              />
              <button
                type="button"
                className="botao-primario w-full"
                disabled={bloqueado || !data || data > ctx.hoje}
                onClick={() => void gravar({ ...r, contempladoEm: data }, `contemplado em ${formatarData(data)}, marcado`)}
              >
                Marcar como contemplado
              </button>
            </>
          )}
        </section>
      )}

      {reajustes.length > 0 && (
        <section className="cartao">
          <h3 className="font-semibold">Reajustes</h3>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {reajustes.map((x) => (
              <li key={x.data} className="flex min-h-12 items-center justify-between gap-3 py-2">
                <span>
                  {formatarReais(x.valor)} <span className="text-sm text-slate-500 dark:text-slate-400">a partir de {formatarData(x.data)}</span>
                </span>
                <button
                  type="button"
                  className="botao-secundario px-3"
                  disabled={bloqueado}
                  onClick={() =>
                    window.confirm(`Tirar o reajuste de ${formatarData(x.data)}?`) &&
                    void gravar({ ...r, reajustes: (r.reajustes ?? []).filter((y) => y.data !== x.data) }, `reajuste de ${formatarData(x.data)} retirado`)
                  }
                >
                  Tirar
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
