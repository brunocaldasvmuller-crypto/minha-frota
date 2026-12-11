import type { InputHTMLAttributes, ReactNode } from 'react'

interface PropsCampo {
  rotulo: string
  erro?: string
  dica?: ReactNode
  id: string
  children: ReactNode
}

export function Campo({ rotulo, erro, dica, id, children }: PropsCampo) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="rotulo">{rotulo}</label>
      {children}
      {erro ? (
        <p className="mt-1 text-sm text-red-600 dark:text-red-400" role="alert">{erro}</p>
      ) : (
        dica && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{dica}</p>
      )}
    </div>
  )
}

type PropsEntrada = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'id'> & {
  id: string
  rotulo: string
  valor: string
  aoMudar: (valor: string) => void
  erro?: string
  dica?: ReactNode
}

export function CampoTexto({ id, rotulo, valor, aoMudar, erro, dica, className = '', ...resto }: PropsEntrada) {
  return (
    <Campo id={id} rotulo={rotulo} erro={erro} dica={dica}>
      <input
        id={id}
        className={`campo ${erro ? 'border-red-500' : ''} ${className}`}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        aria-invalid={erro ? true : undefined}
        {...resto}
      />
    </Campo>
  )
}

/** Valor em reais: teclado numérico, prefixo R$. */
export function CampoDinheiro(props: Omit<PropsEntrada, 'type' | 'inputMode'>) {
  return (
    <CampoTexto
      {...props}
      inputMode="decimal"
      placeholder={props.placeholder ?? '0,00'}
      autoComplete="off"
    />
  )
}

export function CampoData(props: Omit<PropsEntrada, 'type'>) {
  return <CampoTexto {...props} type="date" />
}

export function CampoNumero(props: Omit<PropsEntrada, 'type' | 'inputMode'>) {
  return <CampoTexto {...props} inputMode="numeric" autoComplete="off" />
}

interface PropsSelecao {
  id: string
  rotulo: string
  valor: string
  aoMudar: (valor: string) => void
  opcoes: { valor: string; rotulo: string }[]
  erro?: string
  dica?: ReactNode
}

export function CampoSelecao({ id, rotulo, valor, aoMudar, opcoes, erro, dica }: PropsSelecao) {
  return (
    <Campo id={id} rotulo={rotulo} erro={erro} dica={dica}>
      <select id={id} className={`campo ${erro ? 'border-red-500' : ''}`} value={valor} onChange={(e) => aoMudar(e.target.value)}>
        {opcoes.map((o) => (
          <option key={o.valor} value={o.valor}>{o.rotulo}</option>
        ))}
      </select>
    </Campo>
  )
}

/** Botões lado a lado para escolher uma opção (poucas opções). */
export function Alternativas<T extends string>({
  rotulo,
  valor,
  aoMudar,
  opcoes,
}: {
  rotulo: string
  valor: T
  aoMudar: (valor: T) => void
  opcoes: { valor: T; rotulo: string }[]
}) {
  return (
    <fieldset>
      <legend className="rotulo">{rotulo}</legend>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${opcoes.length}, minmax(0, 1fr))` }}>
        {opcoes.map((o) => (
          <button
            key={o.valor}
            type="button"
            onClick={() => aoMudar(o.valor)}
            aria-pressed={valor === o.valor}
            className={valor === o.valor ? 'botao-primario px-2' : 'botao-secundario px-2'}
          >
            {o.rotulo}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="cartao space-y-4">
      <h2 className="font-semibold">{titulo}</h2>
      {children}
    </section>
  )
}

/** Linha "rótulo ........ valor" para fichas. */
export function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-slate-500 dark:text-slate-400">{rotulo}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  )
}
