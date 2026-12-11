import { campoVisivel, opcoesDe, type CampoEsquema, type ErrosGenericos, type FormGenerico } from '../dominio/esquema'
import type { Motorista } from '../dominio/motoristas'
import { nomeVeiculo, type Veiculo } from '../dominio/veiculos'
import { Alternativas, CampoData, CampoDinheiro, CampoNumero, CampoSelecao, CampoTexto, Campo } from './Campos'

interface Props {
  esquema: CampoEsquema[]
  form: FormGenerico
  erros: ErrosGenericos
  aoMudar: (chave: string, valor: string) => void
  veiculos: Veiculo[]
  motoristas: Motorista[]
  /** prefixo dos ids dos campos (para dois formulários na mesma tela) */
  prefixo?: string
}

/** Mostra os campos de um esquema. Campos "metade" ficam lado a lado. */
export function FormEsquema({ esquema, form, erros, aoMudar, veiculos, motoristas, prefixo = '' }: Props) {
  const visiveis = esquema.filter((c) => campoVisivel(c, form))
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-4">
      {visiveis.map((c) => (
        <div key={c.chave} className={c.metade ? 'col-span-1 min-w-0' : 'col-span-2 min-w-0'}>
          <CampoDoEsquema c={c} form={form} erros={erros} aoMudar={aoMudar} veiculos={veiculos} motoristas={motoristas} id={`${prefixo}${c.chave}`} />
        </div>
      ))}
    </div>
  )
}

function CampoDoEsquema({
  c,
  form,
  erros,
  aoMudar,
  veiculos,
  motoristas,
  id,
}: { c: CampoEsquema; id: string } & Omit<Props, 'esquema' | 'prefixo'>) {
  const comum = { id, rotulo: c.rotulo, valor: form[c.chave] ?? '', aoMudar: (v: string) => aoMudar(c.chave, v), erro: erros[c.chave], dica: c.dica }
  switch (c.tipo) {
    case 'dinheiro':
      return <CampoDinheiro {...comum} placeholder={c.placeholder ?? '0,00'} />
    case 'data':
      return <CampoData {...comum} />
    case 'datahora':
      return <CampoTexto {...comum} type="datetime-local" />
    case 'inteiro':
      return <CampoNumero {...comum} placeholder={c.placeholder} />
    case 'decimal':
      return <CampoTexto {...comum} inputMode="decimal" placeholder={c.placeholder} />
    case 'cpf':
      return <CampoTexto {...comum} inputMode="numeric" autoComplete="off" placeholder="000.000.000-00" />
    case 'telefone':
      return <CampoTexto {...comum} type="tel" inputMode="tel" autoComplete="off" placeholder={c.placeholder ?? '(11) 91234-5678'} />
    case 'area':
      return (
        <Campo id={id} rotulo={c.rotulo} erro={erros[c.chave]} dica={c.dica}>
          <textarea id={id} className="campo min-h-24" value={form[c.chave] ?? ''} onChange={(e) => aoMudar(c.chave, e.target.value)} placeholder={c.placeholder} />
        </Campo>
      )
    case 'sim-nao':
      return (
        <Alternativas
          rotulo={c.rotulo}
          valor={(form[c.chave] ?? 'nao') as 'sim' | 'nao'}
          aoMudar={(v) => aoMudar(c.chave, v)}
          opcoes={[
            { valor: 'sim', rotulo: 'Sim' },
            { valor: 'nao', rotulo: 'Não' },
          ]}
        />
      )
    case 'selecao':
      return <CampoSelecao {...comum} opcoes={[...(c.obrigatorio && c.padrao ? [] : [{ valor: '', rotulo: 'Escolha…' }]), ...opcoesDe(c)]} />
    case 'carro': {
      const lista = veiculos
        .filter((v) => v.situacao !== 'vendido' || v.id === form[c.chave])
        .sort((a, b) => nomeVeiculo(a).localeCompare(nomeVeiculo(b)))
      return <CampoSelecao {...comum} opcoes={[{ valor: '', rotulo: 'Escolha…' }, ...lista.map((v) => ({ valor: v.id, rotulo: `${nomeVeiculo(v)} (${v.placa})` }))]} />
    }
    case 'motorista': {
      const lista = motoristas
        .filter((m) => m.situacao !== 'cancelado' || m.id === form[c.chave])
        .sort((a, b) => a.nome.localeCompare(b.nome))
      return (
        <CampoSelecao
          {...comum}
          dica={c.dica ?? (lista.length === 0 ? 'Nenhum motorista cadastrado (Mais → Motoristas).' : undefined)}
          opcoes={[{ valor: '', rotulo: lista.length ? 'Escolha…' : 'Nenhum cadastrado' }, ...lista.map((m) => ({ valor: m.id, rotulo: m.nome }))]}
        />
      )
    }
    default:
      return <CampoTexto {...comum} placeholder={c.placeholder} />
  }
}
