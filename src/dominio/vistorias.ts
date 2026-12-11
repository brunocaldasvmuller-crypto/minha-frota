import type { CampoEsquema } from './esquema'
import type { RegistroModulo } from './registroModulo'

export const ANGULOS = [
  { chave: 'frente', nome: 'Frente' },
  { chave: 'traseira', nome: 'Traseira' },
  { chave: 'lateral-esquerda', nome: 'Lateral esquerda' },
  { chave: 'lateral-direita', nome: 'Lateral direita' },
  { chave: 'painel', nome: 'Painel' },
  { chave: 'interior-dianteiro', nome: 'Interior dianteiro' },
  { chave: 'interior-traseiro', nome: 'Interior traseiro' },
  { chave: 'porta-malas', nome: 'Porta-malas' },
] as const
export type Angulo = (typeof ANGULOS)[number]['chave']

export const TIPOS_VISTORIA = [
  { valor: 'entrega-gestora', rotulo: 'Entrega à gestora' },
  { valor: 'devolucao-gestora', rotulo: 'Devolução pela gestora' },
  { valor: 'entrega-motorista', rotulo: 'Entrega ao motorista' },
  { valor: 'devolucao-motorista', rotulo: 'Devolução pelo motorista' },
  { valor: 'periodica', rotulo: 'Periódica' },
] as const

const ESTADO = ['Bom', 'Regular', 'Ruim'] as const
export const COMBUSTIVEL = ['Reserva', '1/4', '1/2', '3/4', 'Cheio'] as const

export interface Vistoria extends RegistroModulo {
  veiculoId: string
  tipo: (typeof TIPOS_VISTORIA)[number]['valor']
  data: string
  km?: number
  combustivel?: (typeof COMBUSTIVEL)[number]
  motoristaId?: string
  pneus?: string
  lataria?: string
  interior?: string
  acessorios?: string
  avarias?: string
  obs?: string
  /** caminho da foto de cada ângulo */
  fotos?: Partial<Record<Angulo, string>>
}

export const ESQUEMA_VISTORIA: CampoEsquema[] = [
  { chave: 'veiculoId', rotulo: 'Carro *', tipo: 'carro', obrigatorio: true },
  { chave: 'tipo', rotulo: 'Tipo *', tipo: 'selecao', opcoes: TIPOS_VISTORIA, obrigatorio: true, padrao: 'periodica' },
  { chave: 'data', rotulo: 'Data *', tipo: 'data', obrigatorio: true, metade: true },
  { chave: 'km', rotulo: 'Km', tipo: 'inteiro', min: 0, metade: true },
  { chave: 'combustivel', rotulo: 'Combustível', tipo: 'selecao', opcoes: COMBUSTIVEL, metade: true },
  { chave: 'pneus', rotulo: 'Pneus', tipo: 'selecao', opcoes: ESTADO, metade: true },
  { chave: 'lataria', rotulo: 'Lataria', tipo: 'selecao', opcoes: ESTADO, metade: true },
  { chave: 'interior', rotulo: 'Interior', tipo: 'selecao', opcoes: ESTADO, metade: true },
  {
    chave: 'motoristaId',
    rotulo: 'Motorista',
    tipo: 'motorista',
    quando: (f) => f.tipo === 'entrega-motorista' || f.tipo === 'devolucao-motorista',
  },
  { chave: 'acessorios', rotulo: 'Acessórios', tipo: 'texto', placeholder: 'Ex.: estepe, macaco, triângulo, chave de roda' },
  { chave: 'avarias', rotulo: 'Avarias', tipo: 'area', placeholder: 'Riscos, amassados, vidros, rodas…' },
  { chave: 'obs', rotulo: 'Observações', tipo: 'area' },
]

export function fotosFeitas(v: Pick<Vistoria, 'fotos'>): number {
  return ANGULOS.filter((a) => v.fotos?.[a.chave]).length
}

/** Diferenças entre duas vistorias do mesmo carro (a mais antiga primeiro). */
export function diferencasVistorias(a: Vistoria, b: Vistoria): { campo: string; antes: string; depois: string }[] {
  const campos: [keyof Vistoria, string][] = [
    ['km', 'Km'],
    ['combustivel', 'Combustível'],
    ['pneus', 'Pneus'],
    ['lataria', 'Lataria'],
    ['interior', 'Interior'],
    ['acessorios', 'Acessórios'],
    ['avarias', 'Avarias'],
  ]
  const [x, y] = a.data <= b.data ? [a, b] : [b, a]
  const texto = (v: unknown) => (v === undefined || v === '' ? '—' : typeof v === 'number' ? v.toLocaleString('pt-BR') : String(v))
  return campos.filter(([c]) => x[c] !== y[c]).map(([c, nome]) => ({ campo: nome, antes: texto(x[c]), depois: texto(y[c]) }))
}
