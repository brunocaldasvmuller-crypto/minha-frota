import type { ReactNode } from 'react'
import type { Explicacao } from '../dados/erros'

const cores = {
  erro: 'bg-red-50 text-red-800 ring-red-200 dark:bg-red-950 dark:text-red-200 dark:ring-red-900',
  alerta: 'bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-900',
  ok: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-900',
  info: 'bg-blue-50 text-blue-900 ring-blue-200 dark:bg-blue-950 dark:text-blue-200 dark:ring-blue-900',
}

export function Aviso({ tipo, children }: { tipo: keyof typeof cores; children: ReactNode }) {
  return <div className={`rounded-xl p-3 text-sm ring-1 ${cores[tipo]}`}>{children}</div>
}

export function AvisoErro({ explicacao }: { explicacao: Explicacao }) {
  return (
    <Aviso tipo="erro">
      <p className="font-medium">{explicacao.titulo}</p>
      {explicacao.ajuda && <p className="mt-1">{explicacao.ajuda}</p>}
    </Aviso>
  )
}
