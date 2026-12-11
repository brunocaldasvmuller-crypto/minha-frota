import { useEffect, useState, type ReactNode } from 'react'
import { Aviso, AvisoErro } from '../componentes/Aviso'
import { Alternativas, CampoData, CampoDinheiro, CampoSelecao, CampoTexto, Linha } from '../componentes/Campos'
import { useApp } from '../contexto'
import { useConfigFrota } from '../dados/configFrota'
import { explicarErro, type Explicacao } from '../dados/erros'
import { useColecao } from '../dados/hooks'
import { gerarPdfTexto } from '../dados/pdfContrato'
import {
  ESQUEMA_CONTRATO,
  MODELO_CONTRATO_PADRAO,
  ROTULO_SITUACAO,
  calcularAcerto,
  carroNaData,
  conflitoDeCarro,
  creditoMotorista,
  descreverCiclo,
  descreverVencimento,
  encargosEstimados,
  fimDoContrato,
  mensagemLembrete,
  novaCobrancaAvulsa,
  planejarAplicacao,
  preencherModelo,
  saldoCaucao,
  saldoCobranca,
  sincronizarCobrancas,
  situacaoCobranca,
  trocarCarro,
  valorVigente,
  variaveisContrato,
  type Cobranca,
  type Contrato,
  type MovimentoCaucao,
  type Pagamento,
  type SituacaoCobranca,
} from '../dominio/contratos'
import { adicionarDias, agoraIso, diasAte, formatarData } from '../dominio/datas'
import { centavosParaTexto, formatarReais, lerReais } from '../dominio/dinheiro'
import { linkWhatsApp } from '../dominio/esquema'
import { TOLERANCIA_PADRAO } from '../dominio/modulos'
import { cancelarRegistro } from '../dominio/registroModulo'
import { criarRegistro } from '../dominio/registros'
import { nomeVeiculo } from '../dominio/veiculos'
import { link, substituirPor } from '../rotas'
import type { CtxRegistro, DefinicaoRegistro, Tom } from './definicao'
import { Selo, useCtxRegistro } from './Telas'
import { nomeCarro } from './util'

const PERIODICIDADE: Record<Contrato['periodicidade'], string> = { semanal: 'por semana', quinzenal: 'por quinzena', mensal: 'por mês' }

const TOM_SITUACAO: Record<SituacaoCobranca, Tom> = {
  paga: 'ok',
  'a-vencer': 'neutro',
  parcial: 'alerta',
  vencida: 'perigo',
  cancelada: 'neutro',
  perdida: 'neutro',
}

function nomeMotoristaCtx(ctx: Pick<CtxRegistro, 'motoristas'>, id?: string): string {
  return ctx.motoristas.find((m) => m.id === id)?.nome ?? 'motorista'
}

export const CONTRATOS: DefinicaoRegistro<Contrato> = {
  modulo: 'contratos',
  colecao: 'contratos',
  rota: 'contratos',
  singular: 'contrato',
  plural: 'Contratos',
  feminino: false,
  descricaoMenu: 'Aluguel direto: ciclos, cobranças, caução e acerto',
  lancar: { nome: 'Novo contrato', descricao: 'Alugar um carro direto a um motorista' },
  atalhos: {
    lancar: [{ nome: 'Registrar pagamento', descricao: 'Pagamento de um motorista de aluguel direto', rota: 'contratos/pagamento' }],
    mais: [{ nome: 'Cobranças', descricao: 'Vencidas e a vencer dos contratos diretos', rota: 'contratos/cobrancas' }],
  },
  esquema: ESQUEMA_CONTRATO,
  ajuda: 'O contrato nasce como rascunho. Depois de ativado, valor, carro, datas e vencimento mudam pelos botões da ficha (reajustar, trocar carro, renovar, encerrar).',
  titulo: (c, ctx) => `${nomeMotoristaCtx(ctx, c.motoristaId)} · ${nomeCarro(ctx, carroNaData(c, ctx.hoje) ?? c.veiculoId)}`,
  linha: (c, ctx) =>
    [
      `${formatarReais(valorVigente(c, ctx.hoje))} ${PERIODICIDADE[c.periodicidade]}`,
      `${formatarData(c.inicio)} a ${fimDoContrato(c) ? formatarData(fimDoContrato(c)!) : 'sem fim previsto'}`,
    ].join(' · '),
  selo: (c) =>
    c.estado === 'ativo' ? { texto: 'ativo', tom: 'ok' } : c.estado === 'rascunho' ? { texto: 'rascunho', tom: 'alerta' } : { texto: 'encerrado', tom: 'neutro' },
  doQue: (c, ctx) => `contrato de ${nomeMotoristaCtx(ctx, c.motoristaId)}`,
  ordenar: (a, b) => Number(a.estado === 'encerrado') - Number(b.estado === 'encerrado') || b.inicio.localeCompare(a.inicio),
  inicial: () => ({ estado: 'rascunho', veiculos: [], reajustes: [] }),
  veiculoDe: (c) => c.veiculoId,
  motoristaDe: (c) => c.motoristaId,
  aoSalvar: async (r, anterior) => {
    if (anterior && anterior.estado !== 'rascunho') {
      // Contrato ativo ou encerrado: o que mexe nas cobranças muda só pelos botões da ficha.
      const { valor, periodicidade, diaVencimento, diaSemana, diaMes, cobranca, inicio, veiculos, veiculoId, fimPrevisto, motoristaId } = anterior
      return { ...r, valor, periodicidade, diaVencimento, diaSemana, diaMes, cobranca, inicio, veiculos, veiculoId, fimPrevisto, motoristaId }
    }
    const diaVencimento = r.periodicidade === 'mensal' ? (r.diaMes ?? 1) : Number(r.diaSemana ?? 1)
    return { ...r, diaVencimento, veiculos: [{ veiculoId: r.veiculoId ?? '', inicio: r.inicio }] }
  },
  anexos: { titulo: 'Contrato assinado e documentos', vazio: 'Nenhum arquivo. Anexe o contrato assinado.', perguntarNome: 'Nome do arquivo (ex.: Contrato assinado)' },
  Extra: ExtraContrato,
  subrotas: {
    pagamento: { titulo: 'Registrar pagamento', Tela: TelaPagamento },
    cobrancas: { titulo: 'Cobranças', Tela: TelaCobrancas },
  },
}

// ---------- Ficha do contrato ----------

type Painel = null | 'trocar' | 'reajustar' | 'renovar' | 'encerrar' | 'avulsa' | 'caucao'

function useDadosContratos() {
  const cobrancas = useColecao<Cobranca>('cobrancas')
  const pagamentos = useColecao<Pagamento>('pagamentos')
  const caucoes = useColecao<MovimentoCaucao>('caucoes')
  const contratos = useColecao<Contrato>('contratos')
  return { cobrancas, pagamentos, caucoes, contratos }
}

function ExtraContrato({ r, ctx }: { r: Contrato; ctx: CtxRegistro }) {
  const { config, online } = useApp()
  const usuario = config.usuario ?? 'Bruno'
  const { config: cf } = useConfigFrota()
  const tolerancia = cf?.toleranciaDias ?? TOLERANCIA_PADRAO
  const { cobrancas, pagamentos, caucoes, contratos } = useDadosContratos()
  const [painel, setPainel] = useState<Painel>(null)
  const [erro, setErro] = useState<Explicacao | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [jaEmAndamento, setJaEmAndamento] = useState(false)

  const nome = nomeMotoristaCtx(ctx, r.motoristaId)
  const motorista = ctx.motoristas.find((m) => m.id === r.motoristaId)
  const minhas = cobrancas.itens.filter((c) => c.contratoId === r.id).sort((a, b) => a.inicio.localeCompare(b.inicio) || a.criado_em.localeCompare(b.criado_em))
  const pendentes = sincronizarCobrancas(r, cobrancas.itens, pagamentos.itens, ctx.hoje, usuario)
  const vencidoAteHoje = minhas.filter((c) => c.vencimento <= ctx.hoje).reduce((s, c) => s + saldoCobranca(c, pagamentos.itens), 0)
  const abertoTotal = minhas.reduce((s, c) => s + saldoCobranca(c, pagamentos.itens), 0)
  const credito = creditoMotorista(r.motoristaId, pagamentos.itens)
  const caucao = saldoCaucao(r.id, caucoes.itens)
  const carroAtual = carroNaData(r, ctx.hoje) ?? r.veiculoId

  async function executar(acao: () => Promise<void>) {
    setErro(null)
    setOcupado(true)
    try {
      await acao()
      setPainel(null)
    } catch (e) {
      setErro(explicarErro(e))
    } finally {
      setOcupado(false)
    }
  }

  /** Grava o contrato (sem passar pelo formulário) e acerta as cobranças. */
  async function gravarContrato(novo: Contrato, mensagem: string) {
    const final = { ...novo, atualizado_em: agoraIso(), registrado_por: usuario }
    await contratos.salvar([final], `${mensagem} por ${usuario}`)
    const lista = sincronizarCobrancas(final, cobrancas.itens, pagamentos.itens, ctx.hoje, usuario)
    if (lista.length) await cobrancas.salvar(lista, `Cobranças do contrato de ${nome} atualizadas por ${usuario}`)
  }

  // ----- rascunho → ativo -----
  const primeiroCarro = r.veiculos[0]?.veiculoId ?? r.veiculoId ?? ''
  const vistoriaEntrega = ctx.vistorias.find(
    (v) => v.situacao !== 'cancelado' && v.veiculoId === primeiroCarro && v.tipo === 'entrega-motorista' && v.data >= adicionarDias(r.inicio, -15),
  )
  const conflito = conflitoDeCarro(
    contratos.itens.filter((c) => c.estado !== 'rascunho'),
    r.id,
    primeiroCarro,
    r.inicio,
    fimDoContrato(r),
  )

  const bloco = (titulo: string, children: ReactNode) => (
    <section className="cartao space-y-3">
      <h2 className="font-semibold">{titulo}</h2>
      {children}
    </section>
  )

  return (
    <>
      <section className="cartao">
        <dl>
          <Linha rotulo="Carro">
            {carroAtual ? (
              <a className="underline" href={link(`carros/${carroAtual}`)}>
                {nomeCarro(ctx, carroAtual)}
              </a>
            ) : (
              '—'
            )}
          </Linha>
          <Linha rotulo="Valor">{`${formatarReais(valorVigente(r, ctx.hoje))} ${PERIODICIDADE[r.periodicidade]}`}</Linha>
          <Linha rotulo="Vencimento">{`${descreverVencimento(r)}, ${r.cobranca === 'inicio' ? 'no início do ciclo' : 'no fim do ciclo'}`}</Linha>
          {r.estado !== 'rascunho' && <Linha rotulo="Vencido até hoje">{formatarReais(vencidoAteHoje)}</Linha>}
          {credito > 0 && <Linha rotulo="Crédito do motorista">{formatarReais(credito)}</Linha>}
          {(r.caucao || caucao > 0) && <Linha rotulo="Caução recebida">{`${formatarReais(caucao)}${r.caucao ? ` de ${formatarReais(r.caucao)}` : ''}`}</Linha>}
          {r.fimReal && <Linha rotulo="Encerrado em">{formatarData(r.fimReal)}</Linha>}
        </dl>
      </section>

      {erro && <AvisoErro explicacao={erro} />}

      {r.estado === 'rascunho' &&
        bloco(
          'Ativar contrato',
          <>
            {conflito ? (
              <Aviso tipo="erro">
                Este carro já está no contrato de {nomeMotoristaCtx(ctx, conflito.motoristaId)} nesse período. Ajuste as datas ou o carro.
              </Aviso>
            ) : vistoriaEntrega ? (
              <Aviso tipo="ok">Vistoria de entrega feita em {formatarData(vistoriaEntrega.data)}.</Aviso>
            ) : (
              <>
                <p className="text-sm text-slate-500 dark:text-slate-400">Antes de ativar, faça a vistoria de entrega do carro ao motorista.</p>
                <a
                  className="botao-secundario w-full"
                  href={link(`vistorias/novo?veiculoId=${primeiroCarro}&tipo=entrega-motorista&motoristaId=${r.motoristaId}&data=${r.inicio}&voltar=contratos/${r.id}`)}
                >
                  Fazer vistoria de entrega
                </a>
                <label className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" className="size-5 accent-blue-700" checked={jaEmAndamento} onChange={(e) => setJaEmAndamento(e.target.checked)} />
                  <span>Já está em andamento (sem vistoria agora)</span>
                </label>
              </>
            )}
            <button
              type="button"
              className="botao-primario w-full"
              disabled={!online || ocupado || Boolean(conflito) || !(vistoriaEntrega || jaEmAndamento)}
              onClick={() =>
                void executar(() =>
                  gravarContrato({ ...r, estado: 'ativo', jaEmAndamento: !vistoriaEntrega || undefined }, `Contrato de ${nome} ativado`),
                )
              }
            >
              {ocupado ? 'Ativando…' : 'Ativar e gerar cobranças'}
            </button>
          </>,
        )}

      {r.estado !== 'rascunho' && (
        <ListaCobrancas
          contrato={r}
          cobrancas={minhas}
          pagamentos={pagamentos.itens}
          ctx={ctx}
          tolerancia={tolerancia}
          multa={cf?.multaAtrasoPercentual}
          juros={cf?.jurosDiaPercentual}
          telefone={motorista?.telefone}
          nome={nome}
          aoMarcar={(cob, perdida, motivo) =>
            executar(async () => {
              const novo: Cobranca = perdida
                ? { ...cob, perdida: true, perdidaEm: ctx.hoje, motivoPerda: motivo, atualizado_em: agoraIso(), registrado_por: usuario }
                : { ...cob, perdida: false, perdidaEm: undefined, motivoPerda: undefined, atualizado_em: agoraIso(), registrado_por: usuario }
              await cobrancas.salvar([novo], `Cobrança ${descreverCiclo(cob)} de ${nome} ${perdida ? 'baixada como perdida' : 'voltou a ser cobrada'} por ${usuario}`)
            })
          }
          online={online}
        />
      )}

      {r.estado === 'ativo' && pendentes.length > 0 && (
        <button
          type="button"
          className="botao-secundario w-full"
          disabled={!online || ocupado}
          onClick={() => void executar(() => cobrancas.salvar(pendentes, `Próximas cobranças do contrato de ${nome} geradas por ${usuario}`).then(() => undefined))}
        >
          Gerar próximas cobranças ({pendentes.length})
        </button>
      )}

      {r.estado === 'ativo' &&
        bloco(
          'Ações',
          <>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['trocar', 'Trocar carro'],
                  ['reajustar', 'Reajustar'],
                  ['renovar', 'Renovar'],
                  ['avulsa', 'Cobrança avulsa'],
                  ['caucao', 'Caução recebida'],
                  ['encerrar', 'Encerrar'],
                ] as const
              ).map(([p, rotulo]) => (
                <button key={p} type="button" className={painel === p ? 'botao-primario' : 'botao-secundario'} onClick={() => setPainel(painel === p ? null : p)}>
                  {rotulo}
                </button>
              ))}
            </div>
            {painel === 'trocar' && (
              <PainelTrocar
                r={r}
                ctx={ctx}
                contratos={contratos.itens}
                ocupado={ocupado || !online}
                confirmar={(veiculoId, data) =>
                  executar(() =>
                    gravarContrato(
                      { ...r, veiculos: trocarCarro(r, veiculoId, data), veiculoId },
                      `Contrato de ${nome}: carro trocado para ${nomeCarro(ctx, veiculoId)} em ${formatarData(data)}`,
                    ),
                  )
                }
              />
            )}
            {painel === 'reajustar' && (
              <PainelValorData
                rotuloValor="Novo valor por ciclo (R$)"
                rotuloData="Vale para ciclos que começam a partir de"
                dataInicial={minhas.find((c) => !c.avulsa && c.inicio > ctx.hoje)?.inicio ?? ctx.hoje}
                ajuda="Recalcula as cobranças a partir dessa data que ainda não têm pagamento."
                ocupado={ocupado || !online}
                confirmar={(valor, data) =>
                  executar(() =>
                    gravarContrato(
                      { ...r, reajustes: [...(r.reajustes ?? []).filter((x) => x.data !== data), { data, valor }] },
                      `Contrato de ${nome} reajustado para ${formatarReais(valor)} a partir de ${formatarData(data)}`,
                    ),
                  )
                }
              />
            )}
            {painel === 'renovar' && (
              <PainelData
                rotulo="Novo fim previsto"
                inicial={r.fimPrevisto ? adicionarDias(r.fimPrevisto, r.periodicidade === 'mensal' ? 90 : 84) : adicionarDias(ctx.hoje, 84)}
                minimo={r.fimPrevisto ?? r.inicio}
                textoBotao="Renovar"
                ocupado={ocupado || !online}
                confirmar={(fim) => executar(() => gravarContrato({ ...r, fimPrevisto: fim }, `Contrato de ${nome} renovado até ${formatarData(fim)}`))}
              />
            )}
            {painel === 'encerrar' && (
              <PainelData
                rotulo="Último dia do contrato"
                inicial={ctx.hoje}
                minimo={r.inicio}
                ajuda="Cancela os ciclos seguintes e deixa o último proporcional. Depois aparece o acerto final."
                textoBotao="Encerrar contrato"
                ocupado={ocupado || !online}
                confirmar={(fim) =>
                  executar(() =>
                    gravarContrato(
                      { ...r, estado: 'encerrado', fimReal: fim, veiculos: r.veiculos.map((v) => (!v.fim || v.fim > fim ? { ...v, fim } : v)) },
                      `Contrato de ${nome} encerrado em ${formatarData(fim)}`,
                    ),
                  )
                }
              />
            )}
            {painel === 'avulsa' && (
              <PainelAvulsa
                hoje={ctx.hoje}
                ocupado={ocupado || !online}
                confirmar={(descricao, valor, data) =>
                  executar(() =>
                    cobrancas
                      .salvar([novaCobrancaAvulsa(r, valor, descricao, data, usuario)], `Cobrança avulsa "${descricao}" de ${nome} registrada por ${usuario}`)
                      .then(() => undefined),
                  )
                }
              />
            )}
            {painel === 'caucao' && (
              <PainelValorData
                rotuloValor="Valor recebido (R$)"
                rotuloData="Data"
                valorInicial={Math.max(0, (r.caucao ?? 0) - caucao)}
                dataInicial={ctx.hoje}
                ocupado={ocupado || !online}
                confirmar={(valor, data) =>
                  executar(() =>
                    caucoes
                      .salvar(
                        [criarRegistro({ situacao: 'ok' as const, contratoId: r.id, motoristaId: r.motoristaId, tipo: 'recebida' as const, valor, data }, usuario)],
                        `Caução de ${formatarReais(valor)} recebida de ${nome} por ${usuario}`,
                      )
                      .then(() => undefined),
                  )
                }
              />
            )}
          </>,
        )}

      {r.estado === 'encerrado' && (
        <AcertoFinal
          r={r}
          ctx={ctx}
          abertas={minhas}
          aberto={abertoTotal}
          credito={credito}
          caucao={caucao}
          ocupado={ocupado || !online}
          lancarKm={(valor, km) =>
            executar(() =>
              cobrancas
                .salvar([novaCobrancaAvulsa(r, valor, `Km excedente: ${km.toLocaleString('pt-BR')} km`, r.fimReal ?? ctx.hoje, usuario)], `Km excedente de ${nome} cobrado por ${usuario}`)
                .then(() => undefined),
            )
          }
          usarCaucao={(valor) =>
            executar(async () => {
              const plano = planejarAplicacao(
                valor,
                minhas.map((c) => ({ ...c, saldo: saldoCobranca(c, pagamentos.itens) })),
              )
              await pagamentos.salvar(
                [criarRegistro({ situacao: 'ok' as const, motoristaId: r.motoristaId, data: ctx.hoje, valor, origem: 'caucao' as const, aplicacoes: plano.aplicacoes }, usuario)],
                `Caução de ${formatarReais(valor)} usada para quitar cobranças de ${nome} por ${usuario}`,
              )
              await caucoes.salvar(
                [criarRegistro({ situacao: 'ok' as const, contratoId: r.id, motoristaId: r.motoristaId, tipo: 'usada' as const, valor, data: ctx.hoje }, usuario)],
                `Caução usada no acerto de ${nome} por ${usuario}`,
              )
            })
          }
          devolverCaucao={(valor) =>
            executar(() =>
              caucoes
                .salvar(
                  [criarRegistro({ situacao: 'ok' as const, contratoId: r.id, motoristaId: r.motoristaId, tipo: 'devolvida' as const, valor, data: ctx.hoje }, usuario)],
                  `Caução de ${formatarReais(valor)} devolvida a ${nome} por ${usuario}`,
                )
                .then(() => undefined),
            )
          }
        />
      )}

      <PagamentosDoMotorista motoristaId={r.motoristaId} pagamentos={pagamentos} cobrancas={cobrancas.itens} nome={nome} />

      <section className="cartao space-y-2">
        {r.estado !== 'encerrado' && r.estado !== 'rascunho' && (
          <a className="botao-primario w-full" href={link(`contratos/pagamento?motorista=${r.motoristaId}&voltar=contratos/${r.id}`)}>
            Registrar pagamento
          </a>
        )}
        <button
          type="button"
          className="botao-secundario w-full"
          onClick={() => {
            const v = ctx.veiculos.find((x) => x.id === primeiroCarro)
            const texto = preencherModelo(
              cf?.modeloContrato || MODELO_CONTRATO_PADRAO,
              variaveisContrato({ contrato: r, motorista, veiculo: v, locador: cf?.nomeLocador, cidade: cf?.cidadeContrato, hoje: ctx.hoje }),
            )
            void gerarPdfTexto(`contrato-${nome.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${r.inicio}.pdf`, texto).catch((e: unknown) => setErro(explicarErro(e)))
          }}
        >
          Gerar PDF do contrato
        </button>
        <p className="text-xs text-slate-500 dark:text-slate-400">O modelo é só um exemplo [CONFIRMAR COM ADVOGADO]. Ajuste o texto em Configurações.</p>
      </section>
    </>
  )
}

function ListaCobrancas({
  contrato,
  cobrancas,
  pagamentos,
  ctx,
  tolerancia,
  multa,
  juros,
  telefone,
  nome,
  aoMarcar,
  online,
}: {
  contrato: Contrato
  cobrancas: Cobranca[]
  pagamentos: Pagamento[]
  ctx: CtxRegistro
  tolerancia: number
  multa?: number
  juros?: number
  telefone?: string
  nome: string
  aoMarcar: (c: Cobranca, perdida: boolean, motivo?: string) => Promise<void>
  online: boolean
}) {
  const [aberta, setAberta] = useState<string | null>(null)
  const [todas, setTodas] = useState(false)
  const futuras = cobrancas.filter((c) => c.inicio > ctx.hoje)
  const visiveis = todas ? cobrancas : [...cobrancas.filter((c) => c.inicio <= ctx.hoje).slice(-6), ...futuras.slice(0, 2)]
  return (
    <section className="cartao space-y-2">
      <h2 className="font-semibold">Cobranças</h2>
      {cobrancas.length === 0 ? (
        <p className="text-slate-500 dark:text-slate-400">Nenhuma cobrança ainda.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {visiveis.map((c) => {
            const sit = situacaoCobranca(c, pagamentos, ctx.hoje, tolerancia)
            const saldo = saldoCobranca(c, pagamentos)
            const atraso = -diasAte(ctx.hoje, c.vencimento)
            const encargos = sit === 'vencida' ? encargosEstimados(saldo, atraso, multa, juros) : null
            return (
              <li key={c.id} className="py-2">
                <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 text-left" onClick={() => setAberta(aberta === c.id ? null : c.id)}>
                  <span>
                    <span className="block font-medium">{descreverCiclo(c)}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      vence {formatarData(c.vencimento)}
                      {saldo > 0 && saldo < c.valor ? ` · falta ${formatarReais(saldo)}` : ''}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-semibold tabular-nums">{formatarReais(c.valor)}</span>
                    <Selo texto={ROTULO_SITUACAO[sit]} tom={TOM_SITUACAO[sit]} />
                  </span>
                </button>
                {aberta === c.id && (
                  <div className="mt-2 space-y-2">
                    {encargos !== null && encargos > 0 && (
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {atraso} dia(s) de atraso. Encargos estimados: {formatarReais(encargos)} (só informativo) [CONFIRMAR COM ADVOGADO]
                      </p>
                    )}
                    {c.perdida && <p className="text-sm">Baixada como perdida em {formatarData(c.perdidaEm ?? '')}: {c.motivoPerda}</p>}
                    {saldo > 0 && (
                      <div className="grid grid-cols-2 gap-2">
                        <a className="botao-primario" href={link(`contratos/pagamento?motorista=${contrato.motoristaId}&cobranca=${encodeURIComponent(c.id)}&voltar=contratos/${contrato.id}`)}>
                          Receber
                        </a>
                        {telefone ? (
                          <a className="botao-secundario" href={linkWhatsApp(telefone, mensagemLembrete(nome, c, saldo, contrato.formaPagamento))} target="_blank" rel="noreferrer">
                            Lembrete
                          </a>
                        ) : (
                          <span />
                        )}
                      </div>
                    )}
                    {sit === 'vencida' && (
                      <button
                        type="button"
                        className="botao-secundario w-full"
                        disabled={!online}
                        onClick={() => {
                          const motivo = window.prompt('Motivo para baixar como perdida (sai da receita)')?.trim()
                          if (motivo) void aoMarcar(c, true, motivo)
                        }}
                      >
                        Baixar como perdida
                      </button>
                    )}
                    {c.perdida && (
                      <button type="button" className="botao-secundario w-full" disabled={!online} onClick={() => void aoMarcar(c, false)}>
                        Voltar a cobrar
                      </button>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {!todas && visiveis.length < cobrancas.length && (
        <button type="button" className="botao-secundario w-full" onClick={() => setTodas(true)}>
          Ver todas as {cobrancas.length} cobranças
        </button>
      )}
    </section>
  )
}

function PainelTrocar({
  r,
  ctx,
  contratos,
  ocupado,
  confirmar,
}: {
  r: Contrato
  ctx: CtxRegistro
  contratos: Contrato[]
  ocupado: boolean
  confirmar: (veiculoId: string, data: string) => Promise<void>
}) {
  const [veiculoId, setVeiculoId] = useState('')
  const [data, setData] = useState(ctx.hoje)
  const atual = carroNaData(r, data)
  const conflito = veiculoId ? conflitoDeCarro(contratos.filter((c) => c.estado !== 'rascunho'), r.id, veiculoId, data, fimDoContrato(r)) : undefined
  return (
    <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
      <CampoSelecao
        id="trocar-carro"
        rotulo="Novo carro"
        valor={veiculoId}
        aoMudar={setVeiculoId}
        opcoes={[
          { valor: '', rotulo: 'Escolha…' },
          ...ctx.veiculos.filter((v) => v.situacao === 'ativo' && v.id !== atual).map((v) => ({ valor: v.id, rotulo: `${nomeVeiculo(v)} (${v.placa})` })),
        ]}
      />
      <CampoData id="trocar-data" rotulo="A partir de" valor={data} aoMudar={setData} />
      {conflito && <Aviso tipo="erro">Esse carro está no contrato de {nomeMotoristaCtx(ctx, conflito.motoristaId)} nessa data.</Aviso>}
      <button type="button" className="botao-primario w-full" disabled={ocupado || !veiculoId || !data || data < r.inicio || Boolean(conflito)} onClick={() => void confirmar(veiculoId, data)}>
        Trocar carro
      </button>
    </div>
  )
}

function PainelValorData({
  rotuloValor,
  rotuloData,
  valorInicial,
  dataInicial,
  ajuda,
  ocupado,
  confirmar,
}: {
  rotuloValor: string
  rotuloData: string
  valorInicial?: number
  dataInicial: string
  ajuda?: string
  ocupado: boolean
  confirmar: (valor: number, data: string) => Promise<void>
}) {
  const [valor, setValor] = useState(valorInicial ? centavosParaTexto(valorInicial) : '')
  const [data, setData] = useState(dataInicial)
  const centavos = lerReais(valor)
  return (
    <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
      <CampoDinheiro id="painel-valor" rotulo={rotuloValor} valor={valor} aoMudar={setValor} />
      <CampoData id="painel-data" rotulo={rotuloData} valor={data} aoMudar={setData} />
      {ajuda && <p className="text-sm text-slate-500 dark:text-slate-400">{ajuda}</p>}
      <button type="button" className="botao-primario w-full" disabled={ocupado || !centavos || centavos <= 0 || !data} onClick={() => centavos && void confirmar(centavos, data)}>
        Confirmar
      </button>
    </div>
  )
}

function PainelData({
  rotulo,
  inicial,
  minimo,
  ajuda,
  textoBotao,
  ocupado,
  confirmar,
}: {
  rotulo: string
  inicial: string
  minimo: string
  ajuda?: string
  textoBotao: string
  ocupado: boolean
  confirmar: (data: string) => Promise<void>
}) {
  const [data, setData] = useState(inicial)
  return (
    <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
      <CampoData id="painel-data" rotulo={rotulo} valor={data} aoMudar={setData} erro={data && data < minimo ? `Precisa ser depois de ${formatarData(minimo)}.` : undefined} />
      {ajuda && <p className="text-sm text-slate-500 dark:text-slate-400">{ajuda}</p>}
      <button type="button" className="botao-primario w-full" disabled={ocupado || !data || data < minimo} onClick={() => void confirmar(data)}>
        {textoBotao}
      </button>
    </div>
  )
}

function PainelAvulsa({ hoje, ocupado, confirmar }: { hoje: string; ocupado: boolean; confirmar: (descricao: string, valor: number, data: string) => Promise<void> }) {
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [data, setData] = useState(hoje)
  const centavos = lerReais(valor)
  return (
    <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
      <CampoTexto id="avulsa-descricao" rotulo="Descrição" valor={descricao} aoMudar={setDescricao} placeholder="Ex.: avaria no para-choque" />
      <CampoDinheiro id="avulsa-valor" rotulo="Valor (R$)" valor={valor} aoMudar={setValor} />
      <CampoData id="avulsa-data" rotulo="Vencimento" valor={data} aoMudar={setData} />
      <button type="button" className="botao-primario w-full" disabled={ocupado || !descricao.trim() || !centavos || centavos <= 0} onClick={() => centavos && void confirmar(descricao.trim(), centavos, data)}>
        Lançar cobrança
      </button>
    </div>
  )
}

function AcertoFinal({
  r,
  ctx,
  abertas,
  aberto,
  credito,
  caucao,
  ocupado,
  lancarKm,
  usarCaucao,
  devolverCaucao,
}: {
  r: Contrato
  ctx: CtxRegistro
  abertas: Cobranca[]
  aberto: number
  credito: number
  caucao: number
  ocupado: boolean
  lancarKm: (valor: number, km: number) => Promise<void>
  usarCaucao: (valor: number) => Promise<void>
  devolverCaucao: (valor: number) => Promise<void>
}) {
  const unicoCarro = r.veiculos.length === 1 ? r.veiculos[0]!.veiculoId : undefined
  const entrega = unicoCarro
    ? ctx.vistorias.filter((v) => v.situacao !== 'cancelado' && v.veiculoId === unicoCarro && v.tipo === 'entrega-motorista' && v.km !== undefined && v.data <= (r.fimReal ?? ctx.hoje)).sort((a, b) => b.data.localeCompare(a.data))[0]
    : undefined
  const devolucao = unicoCarro
    ? ctx.vistorias.filter((v) => v.situacao !== 'cancelado' && v.veiculoId === unicoCarro && v.tipo === 'devolucao-motorista' && v.km !== undefined && v.data >= r.inicio).sort((a, b) => b.data.localeCompare(a.data))[0]
    : undefined
  const acerto = calcularAcerto({ contrato: r, saldoAberto: aberto, credito, caucao, kmEntrega: entrega?.km, kmDevolucao: devolucao?.km })
  const kmJaCobrado = abertas.some((c) => c.avulsa && c.descricao?.startsWith('Km excedente') && c.situacao !== 'cancelado')
  const usar = Math.min(caucao, aberto)
  const avarias = devolucao?.avarias
  return (
    <section className="cartao space-y-3">
      <h2 className="font-semibold">Acerto final</h2>
      <dl>
        <Linha rotulo="Em aberto">{formatarReais(acerto.saldoAberto)}</Linha>
        <Linha rotulo="Crédito do motorista">{formatarReais(acerto.credito)}</Linha>
        <Linha rotulo="Caução em mãos">{formatarReais(acerto.caucao)}</Linha>
        {acerto.kmRodados !== undefined && <Linha rotulo="Km rodados">{acerto.kmRodados.toLocaleString('pt-BR')}</Linha>}
        {acerto.kmFranquia !== undefined && <Linha rotulo="Franquia no período">{acerto.kmFranquia.toLocaleString('pt-BR')} km</Linha>}
        {acerto.kmExcedente !== undefined && <Linha rotulo="Km excedente">{acerto.kmExcedente.toLocaleString('pt-BR')} km</Linha>}
        {acerto.valorKmSugerido !== undefined && <Linha rotulo="Valor sugerido do km">{formatarReais(acerto.valorKmSugerido)}</Linha>}
      </dl>
      {!entrega || !devolucao ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Para calcular o km excedente, registre as vistorias de entrega e de devolução com o km.{' '}
          {unicoCarro && !devolucao && (
            <a className="underline" href={link(`vistorias/novo?veiculoId=${unicoCarro}&tipo=devolucao-motorista&motoristaId=${r.motoristaId}&voltar=contratos/${r.id}`)}>
              Fazer vistoria de devolução
            </a>
          )}
        </p>
      ) : null}
      {avarias && <Aviso tipo="alerta">Avarias na devolução: {avarias}. Lance uma cobrança avulsa se for cobrar.</Aviso>}
      {acerto.valorKmSugerido !== undefined && acerto.valorKmSugerido > 0 && !kmJaCobrado && (
        <button type="button" className="botao-secundario w-full" disabled={ocupado} onClick={() => void lancarKm(acerto.valorKmSugerido!, acerto.kmExcedente!)}>
          Cobrar km excedente ({formatarReais(acerto.valorKmSugerido)})
        </button>
      )}
      {usar > 0 && (
        <button type="button" className="botao-secundario w-full" disabled={ocupado} onClick={() => void usarCaucao(usar)}>
          Usar caução para quitar ({formatarReais(usar)})
        </button>
      )}
      {caucao > 0 && (
        <button
          type="button"
          className="botao-secundario w-full"
          disabled={ocupado}
          onClick={() => window.confirm(`Registrar a devolução de ${formatarReais(caucao)} de caução?`) && void devolverCaucao(caucao)}
        >
          Devolver caução ({formatarReais(caucao)})
        </button>
      )}
      {aberto === 0 && caucao === 0 && <Aviso tipo="ok">Acerto concluído: nada em aberto e sem caução em mãos.</Aviso>}
    </section>
  )
}

function PagamentosDoMotorista({
  motoristaId,
  pagamentos,
  cobrancas,
  nome,
}: {
  motoristaId: string
  pagamentos: ReturnType<typeof useColecao<Pagamento>>
  cobrancas: Cobranca[]
  nome: string
}) {
  const { config, online } = useApp()
  const [erro, setErro] = useState<Explicacao | null>(null)
  const lista = pagamentos.itens.filter((p) => p.motoristaId === motoristaId).sort((a, b) => b.data.localeCompare(a.data) || b.criado_em.localeCompare(a.criado_em))
  if (lista.length === 0) return null
  const porId = new Map(cobrancas.map((c) => [c.id, c]))
  async function cancelar(p: Pagamento) {
    const motivo = window.prompt('Motivo do cancelamento do pagamento')?.trim()
    if (!motivo || !config.usuario) return
    try {
      await pagamentos.salvar([cancelarRegistro(p, motivo, config.usuario)], `Pagamento de ${formatarReais(p.valor)} de ${nome} cancelado por ${config.usuario}`)
    } catch (e) {
      setErro(explicarErro(e))
    }
  }
  return (
    <section className="cartao space-y-2">
      <h2 className="font-semibold">Pagamentos de {nome.split(' ')[0]}</h2>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {lista.slice(0, 8).map((p) => {
          const aplicado = p.aplicacoes.reduce((s, a) => s + a.valor, 0)
          const cancelado = p.situacao === 'cancelado'
          return (
            <li key={p.id} className={`py-2 ${cancelado ? 'opacity-60' : ''}`}>
              <div className="flex items-center justify-between gap-3">
                <span>
                  <span className={`block font-medium ${cancelado ? 'line-through' : ''}`}>
                    {p.origem === 'credito' ? `Crédito aplicado: ${formatarReais(aplicado)}` : p.origem === 'caucao' ? `Caução usada: ${formatarReais(p.valor)}` : formatarReais(p.valor)}
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {formatarData(p.data)}
                    {p.forma ? ` · ${p.forma}` : ''}
                    {p.aplicacoes.length > 0 && ` · ${p.aplicacoes.map((a) => descreverCiclo(porId.get(a.cobrancaId) ?? { inicio: '', fim: '', dias: 0, diasCiclo: 0, descricao: 'cobrança' })).join(', ')}`}
                    {p.origem === 'dinheiro' && p.valor > aplicado ? ` · ${formatarReais(p.valor - aplicado)} em crédito` : ''}
                    {cancelado ? ` · cancelado: ${p.motivoCancelamento}` : ''}
                  </span>
                </span>
                {!cancelado && (
                  <button type="button" className="botao-secundario shrink-0 px-3" disabled={!online} onClick={() => void cancelar(p)}>
                    Cancelar
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {erro && <AvisoErro explicacao={erro} />}
    </section>
  )
}

// ---------- Registrar pagamento ----------

function TelaPagamento({ parametros }: { parametros: URLSearchParams }) {
  const { config, online } = useApp()
  const ctx = useCtxRegistro()
  const { cobrancas, pagamentos, contratos } = useDadosContratos()
  const [motoristaId, setMotoristaId] = useState(parametros.get('motorista') ?? '')
  const prioridade = parametros.get('cobranca') ?? undefined
  const voltar = parametros.get('voltar')
  const [origem, setOrigem] = useState<'dinheiro' | 'credito'>('dinheiro')
  const [valor, setValor] = useState('')
  const [tocado, setTocado] = useState(false)
  const [data, setData] = useState(ctx.hoje)
  const [forma, setForma] = useState('')
  const [erro, setErro] = useState<Explicacao | null>(null)
  const [salvando, setSalvando] = useState(false)

  const comContrato = new Set(contratos.itens.filter((c) => c.situacao !== 'cancelado' && c.estado !== 'rascunho').map((c) => c.motoristaId))
  const opcoes = ctx.motoristas.filter((m) => comContrato.has(m.id))
  const abertas = cobrancas.itens
    .filter((c) => c.motoristaId === motoristaId)
    .map((c) => ({ ...c, saldo: saldoCobranca(c, pagamentos.itens) }))
    .filter((c) => c.saldo > 0)
  const credito = motoristaId ? creditoMotorista(motoristaId, pagamentos.itens) : 0
  const sugestao = prioridade ? (abertas.find((c) => c.id === prioridade)?.saldo ?? 0) : abertas.filter((c) => c.vencimento <= ctx.hoje).reduce((s, c) => s + c.saldo, 0)

  useEffect(() => {
    if (!tocado && sugestao > 0) setValor(centavosParaTexto(origem === 'credito' ? Math.min(sugestao, credito) : sugestao))
  }, [tocado, sugestao, origem, credito])

  const centavos = lerReais(valor) ?? 0
  const aplicar = origem === 'credito' ? Math.min(centavos, credito) : centavos
  const plano = planejarAplicacao(aplicar, abertas, prioridade)
  const nome = nomeMotoristaCtx(ctx, motoristaId)

  async function confirmar() {
    if (!config.usuario) return
    setErro(null)
    setSalvando(true)
    try {
      const p = criarRegistro(
        {
          situacao: 'ok' as const,
          motoristaId,
          data,
          valor: origem === 'credito' ? 0 : centavos,
          origem,
          ...(forma.trim() ? { forma: forma.trim() } : {}),
          aplicacoes: plano.aplicacoes,
        },
        config.usuario,
      )
      await pagamentos.salvar(
        [p],
        origem === 'credito'
          ? `Crédito de ${formatarReais(aplicar)} aplicado para ${nome} por ${config.usuario}`
          : `Pagamento de ${formatarReais(centavos)} de ${nome} registrado por ${config.usuario}`,
      )
      substituirPor(voltar ?? 'contratos/cobrancas')
    } catch (e) {
      setErro(explicarErro(e))
      setSalvando(false)
    }
  }

  return (
    <div className="space-y-4">
      <section className="cartao space-y-3">
        <CampoSelecao
          id="pg-motorista"
          rotulo="Motorista"
          valor={motoristaId}
          aoMudar={(v) => {
            setMotoristaId(v)
            setTocado(false)
          }}
          opcoes={[{ valor: '', rotulo: 'Escolha…' }, ...opcoes.map((m) => ({ valor: m.id, rotulo: m.nome }))]}
        />
        {credito > 0 && (
          <Alternativas
            rotulo="O que registrar"
            valor={origem}
            aoMudar={(v) => {
              setOrigem(v)
              setTocado(false)
            }}
            opcoes={[
              { valor: 'dinheiro', rotulo: 'Dinheiro recebido' },
              { valor: 'credito', rotulo: `Usar crédito (${formatarReais(credito)})` },
            ]}
          />
        )}
        <CampoDinheiro
          id="pg-valor"
          rotulo={origem === 'credito' ? 'Crédito a aplicar (R$)' : 'Valor recebido (R$)'}
          valor={valor}
          aoMudar={(v) => {
            setValor(v)
            setTocado(true)
          }}
        />
        <CampoData id="pg-data" rotulo="Data" valor={data} aoMudar={setData} />
        {origem === 'dinheiro' && <CampoTexto id="pg-forma" rotulo="Forma" valor={forma} aoMudar={setForma} placeholder="Ex.: Pix" />}
      </section>

      {motoristaId && (
        <section className="cartao space-y-2">
          <h2 className="font-semibold">Prévia</h2>
          {abertas.length === 0 && <p className="text-slate-500 dark:text-slate-400">Nenhuma cobrança em aberto.</p>}
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {plano.aplicacoes.map((a) => {
              const c = abertas.find((x) => x.id === a.cobrancaId)!
              const resta = c.saldo - a.valor
              return (
                <li key={a.cobrancaId} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span className="block">{descreverCiclo(c)}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{resta === 0 ? 'quitada' : `fica ${formatarReais(resta)} em aberto`}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatarReais(a.valor)}</span>
                </li>
              )
            })}
          </ul>
          {origem === 'dinheiro' && plano.sobra > 0 && <Aviso tipo="info">{formatarReais(plano.sobra)} ficam como crédito de {nome}.</Aviso>}
        </section>
      )}

      {erro && <AvisoErro explicacao={erro} />}
      <button type="button" className="botao-primario w-full" disabled={!online || salvando || !motoristaId || aplicar <= 0 || !data} onClick={() => void confirmar()}>
        {salvando ? 'Salvando…' : 'Confirmar'}
      </button>
    </div>
  )
}

// ---------- Visão geral das cobranças ----------

function TelaCobrancas() {
  const ctx = useCtxRegistro()
  const { cobrancas, pagamentos, contratos } = useDadosContratos()
  const { config: cf } = useConfigFrota()
  const tolerancia = cf?.toleranciaDias ?? TOLERANCIA_PADRAO
  const ativos = new Set(contratos.itens.filter((c) => c.situacao !== 'cancelado').map((c) => c.id))
  const limite = adicionarDias(ctx.hoje, 7)
  const linhas = cobrancas.itens
    .filter((c) => ativos.has(c.contratoId) && saldoCobranca(c, pagamentos.itens) > 0 && c.vencimento <= limite)
    .map((c) => ({ c, sit: situacaoCobranca(c, pagamentos.itens, ctx.hoje, tolerancia), saldo: saldoCobranca(c, pagamentos.itens) }))
    .sort((a, b) => a.c.vencimento.localeCompare(b.c.vencimento))
  const vencidas = linhas.filter((l) => l.sit === 'vencida')
  const outras = linhas.filter((l) => l.sit !== 'vencida')
  const grupo = (titulo: string, itens: typeof linhas) => (
    <section className="cartao space-y-2">
      <h2 className="font-semibold">
        {titulo} · {formatarReais(itens.reduce((s, l) => s + l.saldo, 0))}
      </h2>
      {itens.length === 0 ? (
        <p className="text-slate-500 dark:text-slate-400">Nenhuma.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {itens.map(({ c, sit, saldo }) => (
            <li key={c.id}>
              <a className="flex min-h-14 items-center justify-between gap-3 py-2" href={link(`contratos/${c.contratoId}?voltar=contratos/cobrancas`)}>
                <span>
                  <span className="block font-medium">{nomeMotoristaCtx(ctx, c.motoristaId)}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {descreverCiclo(c)} · vence {formatarData(c.vencimento)}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block font-semibold tabular-nums">{formatarReais(saldo)}</span>
                  <Selo texto={ROTULO_SITUACAO[sit]} tom={TOM_SITUACAO[sit]} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
  return (
    <div className="space-y-4">
      <a className="botao-primario w-full" href={link('contratos/pagamento?voltar=contratos/cobrancas')}>
        Registrar pagamento
      </a>
      {grupo('Vencidas', vencidas)}
      {grupo('A vencer nos próximos 7 dias', outras)}
      <p className="text-xs text-slate-500 dark:text-slate-400">Vencida = passou {tolerancia} dia(s) de tolerância depois do vencimento (ajuste em Configurações).</p>
    </div>
  )
}
