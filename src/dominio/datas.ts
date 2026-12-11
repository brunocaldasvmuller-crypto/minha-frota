export const FUSO = 'America/Sao_Paulo'

const formatoIso = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** "Hoje" no formato AAAA-MM-DD, pelo horário de São Paulo. */
export function hojeSaoPaulo(agora: Date = new Date()): string {
  return formatoIso.format(agora)
}

/** Data e hora atual em ISO 8601 (UTC), usada em criado_em e atualizado_em. */
export function agoraIso(agora: Date = new Date()): string {
  return agora.toISOString()
}

/** AAAA-MM-DD → DD/MM/AAAA. */
export function formatarData(data: string): string {
  const [ano, mes, dia] = data.slice(0, 10).split('-')
  return `${dia}/${mes}/${ano}`
}

const formatoDataHora = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** Data e hora ISO → "11/12/2026, 14:05" no horário de São Paulo. */
export function formatarDataHora(iso: string): string {
  return formatoDataHora.format(new Date(iso))
}

export function diasNoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate()
}

/** Confere se é uma data AAAA-MM-DD que existe no calendário. */
export function dataValida(data: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data)
  if (!m) return false
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])]
  return mes >= 1 && mes <= 12 && dia >= 1 && dia <= diasNoMes(ano, mes)
}

/** Soma meses a uma data AAAA-MM-DD; se o dia não existir no mês de destino, usa o último dia (31/01 + 1 mês = 28/02). */
export function adicionarMeses(data: string, meses: number): string {
  const [ano, mes, dia] = data.split('-').map(Number) as [number, number, number]
  const total = ano * 12 + (mes - 1) + meses
  const novoAno = Math.floor(total / 12)
  const novoMes = (total % 12) + 1
  const novoDia = Math.min(dia, diasNoMes(novoAno, novoMes))
  return `${novoAno}-${String(novoMes).padStart(2, '0')}-${String(novoDia).padStart(2, '0')}`
}

const nomesMeses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "2026-12" → "dezembro de 2026" */
export function nomeMes(anoMes: string): string {
  const [ano, mes] = anoMes.split('-')
  return `${nomesMeses[Number(mes) - 1]} de ${ano}`
}

/** 0 = domingo … 6 = sábado */
export function diaDaSemana(data: string): number {
  const [ano, mes, dia] = data.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay()
}

/** Soma dias a uma data AAAA-MM-DD. */
export function adicionarDias(data: string, dias: number): string {
  const [ano, mes, dia] = data.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(ano, mes - 1, dia + dias)).toISOString().slice(0, 10)
}

/** A sexta-feira mais recente até a data (a própria data, se for sexta). */
export function ultimaSexta(data: string): string {
  return adicionarDias(data, -((diaDaSemana(data) - 5 + 7) % 7))
}

const nomesDias = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/** "2026-10-02" → "sexta 02/10/2026" */
export function dataComDia(data: string): string {
  return `${nomesDias[diaDaSemana(data)]} ${formatarData(data)}`
}

/** Quantos dias de `inicio` até `fim`, contando os dois (0 se fim < inicio). */
export function diasEntre(inicio: string, fim: string): number {
  const [a1, m1, d1] = inicio.split('-').map(Number) as [number, number, number]
  const [a2, m2, d2] = fim.split('-').map(Number) as [number, number, number]
  const dias = Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000) + 1
  return Math.max(0, dias)
}

export function menorData(a: string, b: string): string {
  return a < b ? a : b
}

export function maiorData(a: string, b: string): string {
  return a > b ? a : b
}

/** Dias de `hoje` até `data` (negativo = já passou). */
export function diasAte(hoje: string, data: string): number {
  return data >= hoje ? diasEntre(hoje, data) - 1 : -(diasEntre(data, hoje) - 1)
}

/** "AAAA-MM-DDTHH:MM" (hora local, sem fuso) → "02/10/2026 14:30" */
export function formatarDataHoraLocal(t: string): string {
  return `${formatarData(t.slice(0, 10))} ${t.slice(11, 16)}`
}
