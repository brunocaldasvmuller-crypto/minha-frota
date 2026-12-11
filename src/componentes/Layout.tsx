import type { ReactNode } from 'react'
import { useApp } from '../contexto'
import { link, type Rota } from '../rotas'

const ABAS: { rota: Rota; nome: string; icone: string }[] = [
  { rota: 'inicio', nome: 'Início', icone: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10' },
  { rota: 'lancar', nome: 'Lançar', icone: 'M12 5v14M5 12h14' },
  { rota: 'carros', nome: 'Carros', icone: 'M5 16l1.5-5A2 2 0 018.4 9.6h7.2a2 2 0 011.9 1.4L19 16M4 16h16v3H4zM7 19v1M17 19v1' },
  { rota: 'mais', nome: 'Mais', icone: 'M4 6h16M4 12h16M4 18h16' },
]

export function Layout({ rota, titulo, voltar, children }: { rota: Rota; titulo: string; voltar?: Rota; children: ReactNode }) {
  const { online } = useApp()
  const abaAtiva = rota.split('/')[0]

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="sticky top-0 z-10 bg-slate-50/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur dark:bg-slate-950/95">
        <div className="flex min-h-14 items-center gap-2">
          {voltar && (
            <a href={link(voltar)} className="-ml-2 flex size-11 items-center justify-center rounded-full text-2xl" aria-label="Voltar">
              ‹
            </a>
          )}
          <h1 className="text-xl font-semibold">{titulo}</h1>
        </div>
        {!online && (
          <div className="mb-2 rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            Sem internet: mostrando os dados da última leitura. Não é possível salvar.
          </div>
        )}
      </header>

      <main className="flex-1 space-y-4 px-4 pb-28 pt-2">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <ul className="mx-auto grid max-w-xl grid-cols-4">
          {ABAS.map((aba) => {
            const ativa = aba.rota === abaAtiva
            return (
              <li key={aba.rota}>
                <a
                  href={link(aba.rota)}
                  aria-current={ativa ? 'page' : undefined}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${
                    ativa ? 'font-semibold text-marca dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={aba.icone} />
                  </svg>
                  {aba.nome}
                </a>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}
