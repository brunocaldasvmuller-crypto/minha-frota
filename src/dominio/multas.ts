import { textoDias, type AlertaApp } from './alertas'
import { diasAte, formatarDataHoraLocal } from './datas'
import type { CampoEsquema } from './esquema'
import type { DespesaDesejada, RegistroModulo } from './registroModulo'

export const INDICACAO = [
  { valor: 'pendente', rotulo: 'Pendente' },
  { valor: 'feita', rotulo: 'Feita' },
  { valor: 'nao-se-aplica', rotulo: 'Não se aplica' },
] as const

export const DESTINO = [
  { valor: 'a-definir', rotulo: 'A definir' },
  { valor: 'gestora', rotulo: 'Repassada à gestora' },
  { valor: 'motorista', rotulo: 'Repassada ao motorista' },
  { valor: 'nos', rotulo: 'Paga por nós' },
] as const

export interface Multa extends RegistroModulo {
  veiculoId: string
  /** AAAA-MM-DDTHH:MM (hora local da infração) */
  dataHora: string
  autoInfracao?: string
  orgao?: string
  local?: string
  infracao?: string
  /** centavos */
  valor: number
  pontos?: number
  /** prazo de indicação do condutor, como está na notificação */
  prazoIndicacao?: string
  motoristaId?: string
  /** quando o motorista não está cadastrado */
  condutorNome?: string
  indicacao: (typeof INDICACAO)[number]['valor']
  destino: (typeof DESTINO)[number]['valor']
  /** quando paga por nós */
  dataPagamento?: string
  obs?: string
}

export const ESQUEMA_MULTA: CampoEsquema[] = [
  { chave: 'veiculoId', rotulo: 'Carro *', tipo: 'carro', obrigatorio: true },
  { chave: 'dataHora', rotulo: 'Data e hora da infração *', tipo: 'datahora', obrigatorio: true },
  { chave: 'infracao', rotulo: 'Infração', tipo: 'texto', placeholder: 'Ex.: excesso de velocidade até 20%' },
  { chave: 'local', rotulo: 'Local', tipo: 'texto' },
  { chave: 'autoInfracao', rotulo: 'Auto de infração', tipo: 'texto', maiusculas: true, metade: true },
  { chave: 'orgao', rotulo: 'Órgão', tipo: 'texto', maiusculas: true, metade: true, placeholder: 'Ex.: DETRAN-SP' },
  { chave: 'valor', rotulo: 'Valor (R$) *', tipo: 'dinheiro', obrigatorio: true, metade: true },
  { chave: 'pontos', rotulo: 'Pontos', tipo: 'inteiro', min: 0, max: 40, metade: true },
  {
    chave: 'prazoIndicacao',
    rotulo: 'Prazo para indicar o condutor',
    tipo: 'data',
    dica: 'Copie a data que está na notificação. O app avisa 7 dias antes.',
  },
  { chave: 'motoristaId', rotulo: 'Motorista responsável', tipo: 'motorista' },
  { chave: 'condutorNome', rotulo: 'Ou nome do condutor', tipo: 'texto', quando: (f) => !f.motoristaId },
  { chave: 'indicacao', rotulo: 'Indicação do condutor', tipo: 'selecao', opcoes: INDICACAO, padrao: 'pendente', metade: true },
  { chave: 'destino', rotulo: 'Destino', tipo: 'selecao', opcoes: DESTINO, padrao: 'a-definir', metade: true },
  {
    chave: 'dataPagamento',
    rotulo: 'Pago em *',
    tipo: 'data',
    obrigatorio: true,
    quando: (f) => f.destino === 'nos',
    dica: 'Vira uma despesa "Multa" do carro.',
  },
  { chave: 'obs', rotulo: 'Observações', tipo: 'area' },
]

export function tituloMulta(m: Pick<Multa, 'infracao' | 'autoInfracao'>): string {
  return m.infracao || (m.autoInfracao ? `Auto ${m.autoInfracao}` : 'Multa')
}

export function rotuloDe<T extends readonly { valor: string; rotulo: string }[]>(lista: T, valor: string): string {
  return lista.find((o) => o.valor === valor)?.rotulo ?? valor
}

/** Paga por nós vira despesa "Multa"; em qualquer outro destino a despesa (se houver) é cancelada. */
export function despesaDaMulta(m: Multa): DespesaDesejada | null {
  if (m.situacao === 'cancelado' || m.destino !== 'nos' || !m.dataPagamento) return null
  return {
    veiculoId: m.veiculoId,
    data: m.dataHora.slice(0, 10),
    dataPagamento: m.dataPagamento,
    valor: m.valor,
    categoria: 'Multa',
    descricao: `${tituloMulta(m)} (${formatarDataHoraLocal(m.dataHora)})`,
    origem: 'multa',
    origemId: m.id,
  }
}

/** Alerta quando o prazo de indicação do condutor estiver a 7 dias (ou passou) e a indicação estiver pendente. */
export function alertasMultas(itens: Multa[], hoje: string, nomeDe: (m: Multa) => string): AlertaApp[] {
  const alertas: AlertaApp[] = []
  for (const m of itens) {
    if (m.situacao === 'cancelado' || m.indicacao !== 'pendente' || !m.prazoIndicacao) continue
    const dias = diasAte(hoje, m.prazoIndicacao)
    if (dias > 7) continue
    alertas.push({
      nivel: dias < 0 ? 'vencido' : 'urgente',
      texto: `Indicar condutor da multa ${nomeDe(m)}: prazo ${textoDias(dias).replace('vence', 'termina').replace('venceu', 'terminou')}`,
      rota: `multas/${m.id}`,
      data: m.prazoIndicacao,
    })
  }
  return alertas
}
