import type { ReactNode } from 'react'
import type { EstadoColecao } from '../dados/hooks'
import type { Despesa } from '../dominio/despesas'
import type { CampoEsquema } from '../dominio/esquema'
import type { Modulo } from '../dominio/modulos'
import type { Motorista } from '../dominio/motoristas'
import type { RegistroModulo } from '../dominio/registroModulo'
import type { Usuario } from '../dominio/tipos'
import type { Veiculo } from '../dominio/veiculos'
import type { Relatorio } from '../dominio/relatorios'
import type { LeituraKm, Manutencao } from '../dominio/manutencao'
import type { Vistoria } from '../dominio/vistorias'

export interface CtxRegistro {
  veiculos: Veiculo[]
  motoristas: Motorista[]
  hoje: string
  relatorios: Relatorio[]
  manutencoes: Manutencao[]
  leiturasKm: LeituraKm[]
  vistorias: Vistoria[]
}

export interface CtxEfeitos {
  despesas: EstadoColecao<Despesa>
  usuario: Usuario
}

export type Tom = 'alerta' | 'ok' | 'neutro' | 'perigo'

/** Descrição de uma coleção dos módulos: as telas de lista, formulário e ficha são as mesmas para todas. */
export interface DefinicaoRegistro<T extends RegistroModulo> {
  modulo: Modulo
  colecao: string
  /** rota base, ex.: "multas" */
  rota: string
  singular: string
  plural: string
  feminino: boolean
  esquema: CampoEsquema[]
  titulo: (r: T, ctx: CtxRegistro) => string
  linha: (r: T, ctx: CtxRegistro) => string
  valor?: (r: T) => number | undefined
  selo?: (r: T, ctx: CtxRegistro) => { texto: string; tom: Tom } | null
  /** "da multa do Onix (02/10/2026)": usado nas mensagens de commit */
  doQue: (r: T, ctx: CtxRegistro) => string
  ordenar?: (a: T, b: T) => number
  /** campos de um registro novo que não estão no esquema */
  inicial?: () => Partial<T>
  /** carro do registro, para filtrar e para a ficha do carro */
  veiculoDe?: (r: T) => string | undefined
  motoristaDe?: (r: T) => string | undefined
  anexos?: { titulo: string; vazio: string; perguntarNome?: string; camera?: boolean }
  /** Antes de gravar (despesas ligadas etc.). Devolve o registro a gravar. */
  aoSalvar?: (r: T, anterior: T | undefined, efeitos: CtxEfeitos, ctx: CtxRegistro) => Promise<T>
  /** Bloco no topo da lista, com os registros não cancelados. */
  Resumo?: (props: { itens: T[]; ctx: CtxRegistro }) => ReactNode
  /** Blocos extras na ficha. */
  Extra?: (props: { r: T; ctx: CtxRegistro; salvar: (r: T, mensagem: string) => Promise<void> }) => ReactNode
  /** Texto de ajuda no topo do formulário. */
  ajuda?: string
  /** Atalho na aba Lançar (ex.: "Nova multa") */
  lancar?: { nome: string; descricao: string }
  /** Descrição no menu Mais */
  descricaoMenu: string
  /** Validação além do esquema (ex.: CPF). */
  validar?: (dados: Record<string, unknown>) => Record<string, string>
  /** Sugestão de valor para um campo vazio (ex.: motorista pela data da multa). */
  sugestao?: (form: Record<string, string>, ctx: CtxRegistro) => { chave: string; valor: string; texto: string } | null
  /** Atalhos extras na aba Lançar e no menu Mais (rotas do app). */
  atalhos?: { lancar?: { nome: string; descricao: string; rota: string }[]; mais?: { nome: string; descricao: string; rota: string }[] }
  /** false = não aparece como seção na ficha do carro */
  naFichaDoCarro?: boolean
  /** telas extras: rota/<nome> */
  subrotas?: Record<string, { titulo: string; Tela: (p: { parametros: URLSearchParams }) => ReactNode }>
}

export function maiuscula(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export function acao(def: Pick<DefinicaoRegistro<RegistroModulo>, 'feminino'>, verbo: 'registrad' | 'alterad' | 'cancelad' | 'reativad'): string {
  return `${verbo}${def.feminino ? 'a' : 'o'}`
}
