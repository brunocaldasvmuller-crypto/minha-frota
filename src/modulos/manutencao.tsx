import { useRef, useState, type ChangeEvent } from 'react'
import { AvisoErro } from '../componentes/Aviso'
import { CampoSelecao, Linha } from '../componentes/Campos'
import { useApp } from '../contexto'
import { explicarErro, type Explicacao } from '../dados/erros'
import { lembrarArquivo, useArquivo } from '../dados/hooks'
import { prepararArquivo } from '../dados/preparo'
import { caminhoArquivo } from '../dominio/arquivos'
import { formatarData } from '../dominio/datas'
import {
  ESQUEMA_LEITURA_KM,
  ESQUEMA_MANUTENCAO,
  ESQUEMA_PLANO,
  QUEM_PAGA,
  despesaDaManutencao,
  historicoManutencao,
  kmAtual,
  pontosKm,
  situacaoPlano,
  textoPlano,
  type LeituraKm,
  type Manutencao,
  type Plano,
} from '../dominio/manutencao'
import { rotuloDe } from '../dominio/multas'
import { despesaDaOrigem, sincronizarDespesa } from '../dominio/registroModulo'
import { ANGULOS, ESQUEMA_VISTORIA, TIPOS_VISTORIA, diferencasVistorias, fotosFeitas, type Angulo, type Vistoria } from '../dominio/vistorias'
import type { Veiculo } from '../dominio/veiculos'
import { link } from '../rotas'
import type { CtxRegistro, DefinicaoRegistro } from './definicao'
import { nomeCarro } from './documentos'
import { useCtxRegistro } from './Telas'

/** Km estimado de um carro a partir de tudo que tem km (compra, leituras, OS, vistorias). */
export function kmDoCarro(ctx: CtxRegistro, veiculoId: string) {
  const v = ctx.veiculos.find((x) => x.id === veiculoId)
  if (!v) return null
  const fontes = [
    ...ctx.leiturasKm,
    ...ctx.manutencoes.map((m) => ({ veiculoId: m.veiculoId, data: m.saida ?? m.entrada, km: m.km, situacao: m.situacao })),
    ...ctx.vistorias,
  ]
  return kmAtual(pontosKm(v, fontes), ctx.hoje)
}

export function situacaoDoPlano(p: Plano, ctx: CtxRegistro) {
  return situacaoPlano(p, historicoManutencao(p.veiculoId, ctx.manutencoes, ctx.relatorios), kmDoCarro(ctx, p.veiculoId), ctx.hoje)
}

const km = (n?: number) => (n === undefined ? '' : `${n.toLocaleString('pt-BR')} km`)

export const MANUTENCOES: DefinicaoRegistro<Manutencao> = {
  modulo: 'manutencao',
  colecao: 'manutencoes',
  rota: 'manutencoes',
  singular: 'manutenção',
  plural: 'Manutenções',
  feminino: true,
  descricaoMenu: 'Ordens de serviço feitas por nós, fora da gestora',
  lancar: { nome: 'Nova manutenção', descricao: 'Ordem de serviço feita por nós, fora da gestora' },
  esquema: ESQUEMA_MANUTENCAO,
  ajuda: 'Só o que fizemos por fora. As manutenções descontadas no relatório da gestora já aparecem no histórico do carro.',
  titulo: (m) => (m.descricao ? `${m.tipo}: ${m.descricao}` : m.tipo),
  linha: (m, ctx) => [nomeCarro(ctx, m.veiculoId), formatarData(m.entrada), km(m.km), m.oficina].filter(Boolean).join(' · '),
  valor: (m) => m.valor,
  selo: (m) => (!m.saida ? { texto: 'na oficina', tom: 'alerta' } : m.quemPaga !== 'nos' ? { texto: `paga: ${rotuloDe(QUEM_PAGA, m.quemPaga).toLowerCase()}`, tom: 'neutro' } : null),
  doQue: (m, ctx) => `manutenção ${m.tipo} do ${nomeCarro(ctx, m.veiculoId)} (${formatarData(m.entrada)})`,
  ordenar: (a, b) => (b.saida ?? b.entrada).localeCompare(a.saida ?? a.entrada),
  inicial: () => ({ quemPaga: 'nos' }),
  veiculoDe: (m) => m.veiculoId,
  naFichaDoCarro: false,
  anexos: { titulo: 'Notas e fotos', vazio: 'Nenhum anexo. Ex.: nota fiscal, orçamento, foto da peça.', perguntarNome: 'Nome (ex.: Nota fiscal)' },
  aoSalvar: async (m, _a, { despesas, usuario }, ctx) => {
    const d = sincronizarDespesa(despesaDaOrigem(despesas.itens, 'manutencao', m.id), despesaDaManutencao(m), usuario, m.situacao === 'cancelado' ? 'Manutenção cancelada' : 'Manutenção não é mais paga por nós')
    if (d) await despesas.salvar([d], `Despesa da manutenção do ${nomeCarro(ctx, m.veiculoId)} ${d.situacao === 'cancelada' ? 'cancelada' : 'lançada'} por ${usuario}`)
    return m
  },
}

export const PLANOS: DefinicaoRegistro<Plano> = {
  modulo: 'manutencao',
  colecao: 'planos',
  rota: 'planos',
  singular: 'plano',
  plural: 'Planos preventivos',
  feminino: false,
  descricaoMenu: 'Óleo, pneus, freios… por km ou por data, com alerta aos 90%',
  esquema: ESQUEMA_PLANO,
  ajuda: 'Ex.: troca de óleo a cada 10.000 km ou 180 dias. Manutenções do mesmo tipo (nossas ou da gestora) contam como a última execução.',
  titulo: (p) => p.descricao || p.tipo,
  linha: (p, ctx) =>
    [nomeCarro(ctx, p.veiculoId), p.intervaloKm ? `a cada ${km(p.intervaloKm)}` : '', p.intervaloDias ? `${p.intervaloKm ? 'ou ' : 'a cada '}${p.intervaloDias} dias` : '']
      .filter(Boolean)
      .join(' · '),
  selo: (p, ctx) => {
    const s = situacaoDoPlano(p, ctx)
    if (s.nivel === 'vencido') return { texto: 'passou do prazo', tom: 'perigo' }
    if (s.nivel === 'atencao') return { texto: `${Math.round((s.uso ?? 0) * 100)}%`, tom: 'alerta' }
    if (s.nivel === 'sem-base') return { texto: 'sem base', tom: 'neutro' }
    return { texto: `${Math.round((s.uso ?? 0) * 100)}%`, tom: 'ok' }
  },
  doQue: (p, ctx) => `plano ${p.descricao || p.tipo} do ${nomeCarro(ctx, p.veiculoId)}`,
  veiculoDe: (p) => p.veiculoId,
  Extra: ({ r, ctx }) => {
    const s = situacaoDoPlano(r, ctx)
    const k = kmDoCarro(ctx, r.veiculoId)
    return (
      <section className="cartao">
        <dl className="divide-y divide-slate-100 dark:divide-slate-800">
          <Linha rotulo="Última execução">{s.ultima ? `${formatarData(s.ultima.data)}${s.ultima.km ? ` · ${km(s.ultima.km)}` : ''}` : '—'}</Linha>
          <Linha rotulo="Próxima">{s.nivel === 'sem-base' ? '—' : textoPlano(s).replace('próxima: ', '')}</Linha>
          <Linha rotulo="Km atual">{k ? `${km(k.km)}${k.estimado ? ' (estimado)' : ''}` : '—'}</Linha>
          <Linha rotulo="Intervalo usado">{s.uso === null ? '—' : `${Math.round(s.uso * 100)}%`}</Linha>
        </dl>
        {s.nivel === 'sem-base' && (
          <p className="pt-2 text-sm text-slate-500 dark:text-slate-400">Informe a última vez em Editar, ou registre uma manutenção deste tipo.</p>
        )}
      </section>
    )
  },
}

export const LEITURAS_KM: DefinicaoRegistro<LeituraKm> = {
  modulo: 'manutencao',
  colecao: 'leituras-km',
  rota: 'km',
  singular: 'leitura de km',
  plural: 'Leituras de km',
  feminino: true,
  descricaoMenu: 'Km de cada carro; o app estima o km atual pela média',
  lancar: { nome: 'Registrar km', descricao: 'Leitura do hodômetro de um carro' },
  esquema: ESQUEMA_LEITURA_KM,
  titulo: (l) => km(l.km),
  linha: (l, ctx) => `${nomeCarro(ctx, l.veiculoId)} · ${formatarData(l.data)}`,
  doQue: (l, ctx) => `km ${l.km.toLocaleString('pt-BR')} do ${nomeCarro(ctx, l.veiculoId)} (${formatarData(l.data)})`,
  ordenar: (a, b) => b.data.localeCompare(a.data),
  veiculoDe: (l) => l.veiculoId,
  naFichaDoCarro: false,
}

export const VISTORIAS: DefinicaoRegistro<Vistoria> = {
  modulo: 'manutencao',
  colecao: 'vistorias',
  rota: 'vistorias',
  singular: 'vistoria',
  plural: 'Vistorias',
  feminino: true,
  descricaoMenu: 'Entrega, devolução e periódicas, com 8 fotos e comparação',
  lancar: { nome: 'Nova vistoria', descricao: 'Estado do carro com 8 fotos guiadas' },
  esquema: ESQUEMA_VISTORIA,
  ajuda: 'Preencha os dados e salve; depois tire as 8 fotos na ficha da vistoria.',
  titulo: (v) => rotuloDe(TIPOS_VISTORIA, v.tipo),
  linha: (v, ctx) => [nomeCarro(ctx, v.veiculoId), formatarData(v.data), km(v.km)].filter(Boolean).join(' · '),
  selo: (v) => {
    const n = fotosFeitas(v)
    return { texto: `${n}/8 fotos`, tom: n === 8 ? 'ok' : 'alerta' }
  },
  doQue: (v, ctx) => `vistoria ${rotuloDe(TIPOS_VISTORIA, v.tipo).toLowerCase()} do ${nomeCarro(ctx, v.veiculoId)} (${formatarData(v.data)})`,
  ordenar: (a, b) => b.data.localeCompare(a.data),
  veiculoDe: (v) => v.veiculoId,
  motoristaDe: (v) => v.motoristaId,
  Extra: FotosVistoria,
  subrotas: { comparar: { titulo: 'Comparar vistorias', Tela: CompararVistorias } },
}

function FotosVistoria({ r, ctx, salvar }: { r: Vistoria; ctx: CtxRegistro; salvar: (r: Vistoria, msg: string) => Promise<void> }) {
  const { config, repositorio, online } = useApp()
  const entrada = useRef<HTMLInputElement>(null)
  const [angulo, setAngulo] = useState<Angulo | null>(null)
  const [enviando, setEnviando] = useState<Angulo | null>(null)
  const [erro, setErro] = useState<Explicacao | null>(null)
  const outras = ctx.vistorias
    .filter((o) => o.id !== r.id && o.veiculoId === r.veiculoId && o.situacao !== 'cancelado')
    .sort((a, b) => b.data.localeCompare(a.data))
  const [comparar, setComparar] = useState(outras[0]?.id ?? '')

  function tirar(a: Angulo) {
    setAngulo(a)
    entrada.current?.click()
  }

  async function enviar(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0]
    evento.target.value = ''
    if (!arquivo || !angulo || !repositorio || !config.usuario) return
    const a = angulo
    const nome = ANGULOS.find((x) => x.chave === a)!.nome
    setErro(null)
    setEnviando(a)
    try {
      const preparado = await prepararArquivo(arquivo)
      const caminho = caminhoArquivo('vistorias', r.id, `${a}.jpg`)
      await repositorio.enviarArquivo(caminho, preparado.bytes, `Foto "${nome}" da vistoria do ${nomeCarro(ctx, r.veiculoId)} enviada por ${config.usuario}`)
      lembrarArquivo(caminho, preparado.blob)
      await salvar({ ...r, fotos: { ...r.fotos, [a]: caminho } }, `Vistoria do ${nomeCarro(ctx, r.veiculoId)} (${formatarData(r.data)}): foto "${nome}" por ${config.usuario}`)
    } catch (e) {
      setErro(explicarErro(e))
    } finally {
      setEnviando(null)
    }
  }

  return (
    <section className="cartao space-y-3">
      <h2 className="font-semibold">Fotos ({fotosFeitas(r)} de 8)</h2>
      <div className="grid grid-cols-2 gap-2">
        {ANGULOS.map((a) => (
          <button
            key={a.chave}
            type="button"
            onClick={() => tirar(a.chave)}
            disabled={!online || enviando !== null}
            className="overflow-hidden rounded-xl border border-slate-200 text-left dark:border-slate-700"
          >
            <FotoOuVazio caminho={r.fotos?.[a.chave]} carregando={enviando === a.chave} />
            <span className="block px-2 py-1.5 text-sm">
              {a.nome}
              <span className="block text-xs text-slate-500 dark:text-slate-400">{r.fotos?.[a.chave] ? 'tocar para refazer' : 'tocar para fotografar'}</span>
            </span>
          </button>
        ))}
      </div>
      <input ref={entrada} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void enviar(e)} />
      {erro && <AvisoErro explicacao={erro} />}
      {outras.length > 0 && (
        <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <CampoSelecao
            id="comparar"
            rotulo="Comparar com"
            valor={comparar}
            aoMudar={setComparar}
            opcoes={outras.map((o) => ({ valor: o.id, rotulo: `${formatarData(o.data)} · ${rotuloDe(TIPOS_VISTORIA, o.tipo)}` }))}
          />
          <a className="botao-secundario w-full" href={link(`vistorias/comparar?a=${comparar}&b=${r.id}&voltar=vistorias/${r.id}`)}>
            Comparar lado a lado
          </a>
        </div>
      )}
    </section>
  )
}

function FotoOuVazio({ caminho, carregando }: { caminho?: string; carregando?: boolean }) {
  const { url } = useArquivo(caminho)
  if (carregando) return <div className="flex aspect-[4/3] items-center justify-center bg-slate-100 text-sm dark:bg-slate-800">Enviando…</div>
  if (url) return <img src={url} alt="" className="aspect-[4/3] w-full object-cover" />
  return (
    <div className="flex aspect-[4/3] items-center justify-center bg-slate-100 text-3xl text-slate-400 dark:bg-slate-800" aria-hidden="true">
      +
    </div>
  )
}

function CompararVistorias({ parametros }: { parametros: URLSearchParams }) {
  const ctx = useCtxRegistro()
  const a = ctx.vistorias.find((v) => v.id === parametros.get('a'))
  const b = ctx.vistorias.find((v) => v.id === parametros.get('b'))
  if (!a || !b) return <p className="text-slate-500">{ctx.carregando ? 'Carregando…' : 'Vistorias não encontradas.'}</p>
  const [x, y] = a.data <= b.data ? [a, b] : [b, a]
  const difs = diferencasVistorias(x, y)
  const cab = (v: Vistoria) => `${formatarData(v.data)} · ${rotuloDe(TIPOS_VISTORIA, v.tipo)}`
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500 dark:text-slate-400">{nomeCarro(ctx, x.veiculoId)}</p>
      <div className="grid grid-cols-2 gap-2 text-sm font-semibold">
        <span>{cab(x)}</span>
        <span>{cab(y)}</span>
      </div>
      <section className="cartao">
        <h2 className="mb-1 font-semibold">O que mudou</h2>
        {difs.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400">Nenhuma diferença nos campos.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {difs.map((d) => (
              <li key={d.campo} className="grid grid-cols-[6rem_1fr_1fr] gap-2 py-1.5">
                <span className="text-slate-500 dark:text-slate-400">{d.campo}</span>
                <span className="whitespace-pre-wrap">{d.antes}</span>
                <span className="whitespace-pre-wrap font-medium">{d.depois}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {ANGULOS.map((ang) => (
        <section key={ang.chave} className="space-y-1">
          <h3 className="text-sm font-medium">{ang.nome}</h3>
          <div className="grid grid-cols-2 gap-2">
            <FotoComparada caminho={x.fotos?.[ang.chave]} />
            <FotoComparada caminho={y.fotos?.[ang.chave]} />
          </div>
        </section>
      ))}
    </div>
  )
}

function FotoComparada({ caminho }: { caminho?: string }) {
  const { url } = useArquivo(caminho)
  if (!caminho) return <div className="flex aspect-[4/3] items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-400 dark:bg-slate-800">sem foto</div>
  if (!url) return <div className="aspect-[4/3] animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <img src={url} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
    </a>
  )
}

/** Km atual e histórico de manutenção (nossas e da gestora) na ficha do carro. */
export function ManutencaoNaFicha({ v }: { v: Veiculo }) {
  const ctx = useCtxRegistro()
  const k = kmDoCarro(ctx, v.id)
  const historico = historicoManutencao(v.id, ctx.manutencoes, ctx.relatorios)
  const [todos, setTodos] = useState(false)
  return (
    <section className="cartao space-y-2">
      <h2 className="font-semibold">Manutenção</h2>
      <dl>
        <Linha rotulo="Km atual">
          {k ? `${km(k.km)}${k.estimado ? ' (estimado)' : ''}` : '—'}
          {k?.mediaDiaria ? <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">média de {Math.round(k.mediaDiaria)} km/dia</span> : null}
        </Linha>
      </dl>
      {historico.length === 0 ? (
        <p className="text-slate-500 dark:text-slate-400">Nenhuma manutenção registrada.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {(todos ? historico : historico.slice(0, 6)).map((h, i) => (
            <li key={h.rota + i}>
              <a href={link(h.rota)} className="flex min-h-12 items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block truncate">{h.descricao}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {formatarData(h.data)} · {h.origem === 'gestora' ? 'gestora' : 'nossa'}
                    {h.km ? ` · ${km(h.km)}` : ''}
                  </span>
                </span>
                {h.valor !== undefined && <span className="shrink-0 font-medium">{(h.valor / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
      {historico.length > 6 && !todos && (
        <button type="button" className="botao-secundario w-full" onClick={() => setTodos(true)}>
          Ver todas ({historico.length})
        </button>
      )}
      <div className="grid grid-cols-2 gap-2">
        <a href={link(`manutencoes/novo?veiculoId=${v.id}&voltar=carros/${v.id}`)} className="botao-primario">Nova manutenção</a>
        <a href={link(`km/novo?veiculoId=${v.id}&voltar=carros/${v.id}`)} className="botao-secundario">Registrar km</a>
      </div>
    </section>
  )
}
