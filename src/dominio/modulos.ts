import type { RegistroBase } from './tipos'

/** Módulos complementares, ligados e desligados em Configurações (vale para os dois celulares). */
export const MODULOS = [
  { chave: 'consorcios', nome: 'Consórcios', descricao: 'Consórcios ainda não contemplados, como despesa separada dos carros', padrao: true },
  { chave: 'documentos', nome: 'Documentos e multas', descricao: 'Vencimentos (IPVA, licenciamento, seguro…) e multas, com alertas', padrao: true },
  { chave: 'manutencao', nome: 'Manutenção e vistorias', descricao: 'Ordens de serviço próprias, planos preventivos, km e vistorias com fotos', padrao: true },
  { chave: 'motoristas', nome: 'Motoristas e ocorrências', descricao: 'Quem dirige cada carro e registro de acidentes, avarias etc.', padrao: true },
  { chave: 'contratos', nome: 'Contratos diretos', descricao: 'Alugar carro direto, sem a gestora: ciclos, cobranças, pagamentos e caução', padrao: false },
] as const

export type Modulo = (typeof MODULOS)[number]['chave']

export const ID_CONFIG = 'geral'

/** dados/config.json: um único registro com id "geral". */
export interface ConfigFrota extends RegistroBase {
  modulos?: Partial<Record<Modulo, boolean>>
  /** Contratos diretos: dias depois do vencimento até a cobrança contar como vencida. */
  toleranciaDias?: number
  /** Multa por atraso, % do saldo. [CONFIRMAR COM ADVOGADO] */
  multaAtrasoPercentual?: number
  /** Juros por dia de atraso, % do saldo. [CONFIRMAR COM ADVOGADO] */
  jurosDiaPercentual?: number
  /** Modelo do contrato com variáveis {{...}}. [CONFIRMAR COM ADVOGADO] */
  modeloContrato?: string
  /** Nome do locador no contrato (fica só no repositório de dados, privado). */
  nomeLocador?: string
  /** Cidade que aparece na data do contrato. */
  cidadeContrato?: string
}

export const TOLERANCIA_PADRAO = 1

export function modulosLigados(config?: Pick<ConfigFrota, 'modulos'>): Record<Modulo, boolean> {
  return Object.fromEntries(MODULOS.map((m) => [m.chave, config?.modulos?.[m.chave] ?? m.padrao])) as Record<Modulo, boolean>
}
