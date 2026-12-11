import { useState } from 'react'
import { Aviso } from '../componentes/Aviso'
import { CampoData, CampoSelecao, Linha } from '../componentes/Campos'
import { useApp } from '../contexto'
import { baixarTexto } from '../dados/baixar'
import { useConfigFrota } from '../dados/configFrota'
import { useColecao } from '../dados/hooks'
import { formatarData, hojeSaoPaulo } from '../dominio/datas'
import { linkWhatsApp } from '../dominio/esquema'
import {
  ESQUEMA_MOTORISTA,
  ESQUEMA_OCORRENCIA,
  motoristaAtual,
  normalizarMotorista,
  quemEstavaComOCarro,
  validarMotorista,
  type Motorista,
  type Ocorrencia,
  type PeriodoCarro,
} from '../dominio/motoristas'
import type { Multa } from '../dominio/multas'
import type { RegistroModulo } from '../dominio/registroModulo'
import { nomeVeiculo, type Veiculo } from '../dominio/veiculos'
import { link } from '../rotas'
import type { CtxRegistro, DefinicaoRegistro } from './definicao'
import { nomeCarro, sugerirMotorista } from './util'
import { DEFINICOES_MOTORISTA } from './registroMotorista'
import { SecaoModulo } from './SecaoModulo'

export const MOTORISTAS: DefinicaoRegistro<Motorista> = {
  modulo: 'motoristas',
  colecao: 'motoristas',
  rota: 'motoristas',
  singular: 'motorista',
  plural: 'Motoristas',
  feminino: false,
  descricaoMenu: 'Quem dirige cada carro, CNH, contato e histórico',
  lancar: { nome: 'Novo motorista', descricao: 'Cadastro de quem dirige um dos carros' },
  esquema: ESQUEMA_MOTORISTA,
  ajuda: 'Só o necessário. Para quem dirige pela gestora não guardamos CPF.',
  titulo: (m) => m.nome,
  linha: (m, ctx) => {
    const atual = (m.periodos ?? []).find((p) => !p.fim)
    return [m.vinculo === 'direto' ? 'aluguel direto' : 'pela gestora', atual ? `com o ${nomeCarro(ctx, atual.veiculoId)}` : ''].filter(Boolean).join(' · ')
  },
  selo: (m) => (m.ativo === 'inativo' ? { texto: 'inativo', tom: 'neutro' } : null),
  doQue: (m) => `motorista ${m.nome}`,
  ordenar: (a, b) => Number(a.ativo === 'inativo') - Number(b.ativo === 'inativo') || a.nome.localeCompare(b.nome),
  inicial: () => ({ ativo: 'ativo', vinculo: 'gestora', periodos: [] }),
  naFichaDoCarro: false,
  validar: (d) => validarMotorista(d as Pick<Motorista, 'cpf' | 'vinculo'>),
  aoSalvar: async (m) => normalizarMotorista(m),
  anexos: { titulo: 'Documentos', vazio: 'Nenhum documento. Ex.: CNH, comprovante de endereço.', perguntarNome: 'Nome do documento (ex.: CNH)' },
  Extra: ExtraMotorista,
}

function ExtraMotorista({ r, ctx, salvar }: { r: Motorista; ctx: CtxRegistro; salvar: (r: Motorista, msg: string) => Promise<void> }) {
  const { config, online } = useApp()
  const { ligado } = useConfigFrota()
  const [novo, setNovo] = useState<PeriodoCarro | null>(null)
  const [salvando, setSalvando] = useState(false)
  const periodos = [...(r.periodos ?? [])].sort((a, b) => b.inicio.localeCompare(a.inicio))
  const multas = useColecao<Multa>('multas')
  const ocorrencias = useColecao<Ocorrencia>('ocorrencias')

  async function gravarPeriodos(lista: PeriodoCarro[], mensagem: string) {
    setSalvando(true)
    try {
      await salvar({ ...r, periodos: lista }, mensagem)
      setNovo(null)
    } catch {
      /* erro já mostrado na ficha */
    } finally {
      setSalvando(false)
    }
  }

  function encerrar(p: PeriodoCarro) {
    const fim = window.prompt('Último dia com o carro (AAAA-MM-DD)', ctx.hoje)?.trim()
    if (!fim || !/^\d{4}-\d{2}-\d{2}$/.test(fim) || fim < p.inicio) return
    void gravarPeriodos(
      (r.periodos ?? []).map((x) => (x === p ? { ...x, fim } : x)),
      `Motorista ${r.nome} deixou o ${nomeCarro(ctx, p.veiculoId)} em ${formatarData(fim)} (${config.usuario})`,
    )
  }

  function exportar() {
    const meu = (x: RegistroModulo & { motoristaId?: string }) => x.motoristaId === r.id
    const dados = {
      exportado_em: new Date().toISOString(),
      motorista: r,
      carros: periodos.map((p) => ({ ...p, carro: ctx.veiculos.find((v) => v.id === p.veiculoId)?.placa })),
      multas: multas.itens.filter(meu),
      ocorrencias: ocorrencias.itens.filter(meu),
      vistorias: ctx.vistorias.filter(meu),
    }
    baixarTexto(`dados-${r.nome.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`, JSON.stringify(dados, null, 2), 'application/json')
  }

  return (
    <>
      {r.telefone && (
        <a className="botao-primario w-full" href={linkWhatsApp(r.telefone)} target="_blank" rel="noreferrer">
          Conversar no WhatsApp
        </a>
      )}

      <section className="cartao space-y-2">
        <h2 className="font-semibold">Carros</h2>
        {periodos.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400">Nenhum carro registrado.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {periodos.map((p) => (
              <li key={p.veiculoId + p.inicio} className="flex min-h-12 items-center justify-between gap-3 py-2">
                <span>
                  <a className="font-medium underline-offset-2 hover:underline" href={link(`carros/${p.veiculoId}`)}>
                    {nomeCarro(ctx, p.veiculoId)}
                  </a>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {formatarData(p.inicio)} a {p.fim ? formatarData(p.fim) : 'hoje'}
                  </span>
                </span>
                {!p.fim && (
                  <button type="button" className="botao-secundario" disabled={!online || salvando} onClick={() => encerrar(p)}>
                    Encerrar
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {novo ? (
          <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
            <CampoSelecao
              id="periodo-carro"
              rotulo="Carro"
              valor={novo.veiculoId}
              aoMudar={(v) => setNovo({ ...novo, veiculoId: v })}
              opcoes={[{ valor: '', rotulo: 'Escolha…' }, ...ctx.veiculos.filter((v) => v.situacao !== 'vendido').map((v: Veiculo) => ({ valor: v.id, rotulo: `${nomeVeiculo(v)} (${v.placa})` }))]}
            />
            <CampoData id="periodo-inicio" rotulo="Desde" valor={novo.inicio} aoMudar={(v) => setNovo({ ...novo, inicio: v })} />
            {(() => {
              const outros = novo.veiculoId ? quemEstavaComOCarro(ctx.motoristas.filter((m) => m.id !== r.id), novo.veiculoId, novo.inicio || ctx.hoje) : []
              return outros.length ? <Aviso tipo="alerta">Nessa data o carro estava com {outros.map((m) => m.nome).join(', ')}. Encerre o período dele antes.</Aviso> : null
            })()}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="botao-secundario" onClick={() => setNovo(null)}>
                Voltar
              </button>
              <button
                type="button"
                className="botao-primario"
                disabled={!online || salvando || !novo.veiculoId || !novo.inicio}
                onClick={() =>
                  void gravarPeriodos([...(r.periodos ?? []), novo], `Motorista ${r.nome} com o ${nomeCarro(ctx, novo.veiculoId)} desde ${formatarData(novo.inicio)} (${config.usuario})`)
                }
              >
                Salvar
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="botao-secundario w-full" disabled={!online} onClick={() => setNovo({ veiculoId: '', inicio: ctx.hoje })}>
            Registrar carro com este motorista
          </button>
        )}
      </section>

      {DEFINICOES_MOTORISTA()
        .filter((d) => d.motoristaDe && ligado(d.modulo))
        .map((d) => (
          <SecaoModulo key={d.colecao} def={d} campo="motorista" id={r.id} max={4} />
        ))}

      <section className="cartao space-y-2">
        <button type="button" className="botao-secundario w-full" onClick={exportar}>
          Exportar dados deste motorista (JSON)
        </button>
        <p className="text-xs text-slate-500 dark:text-slate-400">Para atender a um pedido do titular (LGPD): cadastro, carros, multas, ocorrências e vistorias.</p>
      </section>
    </>
  )
}

export const OCORRENCIAS: DefinicaoRegistro<Ocorrencia> = {
  modulo: 'motoristas',
  colecao: 'ocorrencias',
  rota: 'ocorrencias',
  singular: 'ocorrência',
  plural: 'Ocorrências',
  feminino: true,
  descricaoMenu: 'Acidentes, avarias, reclamações, carro parado',
  lancar: { nome: 'Nova ocorrência', descricao: 'Acidente, avaria, reclamação, carro parado' },
  esquema: ESQUEMA_OCORRENCIA,
  titulo: (o) => o.tipo,
  linha: (o, ctx) =>
    [nomeCarro(ctx, o.veiculoId), formatarData(o.data), o.motoristaId ? ctx.motoristas.find((m) => m.id === o.motoristaId)?.nome : '', o.descricao]
      .filter(Boolean)
      .join(' · '),
  selo: (o) => (o.resolvida ? { texto: 'resolvida', tom: 'ok' } : { texto: 'em aberto', tom: 'alerta' }),
  doQue: (o, ctx) => `ocorrência ${o.tipo.toLowerCase()} do ${nomeCarro(ctx, o.veiculoId)} (${formatarData(o.data)})`,
  ordenar: (a, b) => b.data.localeCompare(a.data),
  veiculoDe: (o) => o.veiculoId,
  motoristaDe: (o) => o.motoristaId,
  sugestao: sugerirMotorista('data'),
  anexos: { titulo: 'Fotos e documentos', vazio: 'Nenhuma foto.', camera: true },
}

/** "Motorista atual" na ficha do carro. */
export function MotoristaNaFicha({ veiculoId }: { veiculoId: string }) {
  const motoristas = useColecao<Motorista>('motoristas')
  const ctxHoje = hojeSaoPaulo()
  const atual = motoristaAtual(motoristas.itens, veiculoId, ctxHoje)
  return (
    <section className="cartao">
      <dl>
        <Linha rotulo="Motorista atual">
          {atual ? (
            <a className="underline" href={link(`motoristas/${atual.id}`)}>
              {atual.nome}
            </a>
          ) : (
            '—'
          )}
        </Linha>
      </dl>
    </section>
  )
}

