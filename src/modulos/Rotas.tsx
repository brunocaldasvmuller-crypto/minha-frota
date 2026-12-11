import { Layout } from '../componentes/Layout'
import { useConfigFrota } from '../dados/configFrota'
import type { RegistroModulo } from '../dominio/registroModulo'
import { link } from '../rotas'
import type { DefinicaoRegistro } from './definicao'
import { FichaRegistro, FormRegistro, ListaRegistros } from './Telas'

/** Rotas de uma coleção de módulo: lista, novo, ficha e editar. */
export function RotaModulo({
  def,
  segunda,
  terceira,
  parametros,
}: {
  def: DefinicaoRegistro<RegistroModulo>
  segunda?: string
  terceira?: string
  parametros: URLSearchParams
}) {
  const { ligado, carregando } = useConfigFrota()
  if (!carregando && !ligado(def.modulo)) {
    return (
      <Layout aba="mais" titulo={def.plural} voltar="mais">
        <div className="cartao space-y-3">
          <p>Este módulo está desligado.</p>
          <a className="botao-primario w-full" href={link('mais/configuracoes')}>Ligar em Configurações</a>
        </div>
      </Layout>
    )
  }
  const voltar = parametros.get('voltar') ?? undefined
  const sub = segunda ? def.subrotas?.[segunda] : undefined
  if (sub) {
    return (
      <Layout aba="mais" titulo={sub.titulo} voltar={voltar ?? def.rota}>
        <sub.Tela parametros={parametros} />
      </Layout>
    )
  }
  if (segunda === 'novo') {
    const padrao = Object.fromEntries(def.esquema.flatMap((c) => (parametros.get(c.chave) ? [[c.chave, parametros.get(c.chave)!]] : [])))
    return (
      <Layout aba="lancar" titulo={def.lancar?.nome ?? `Novo registro`} voltar={voltar ?? def.rota}>
        <FormRegistro key={parametros.toString()} def={def} padrao={padrao} voltarPara={voltar} />
      </Layout>
    )
  }
  if (segunda && terceira === 'editar') {
    return (
      <Layout aba="mais" titulo={`Editar ${def.singular}`} voltar={`${def.rota}/${segunda}`}>
        <FormRegistro key={segunda} def={def} id={segunda} />
      </Layout>
    )
  }
  if (segunda) {
    return (
      <Layout aba="mais" titulo={def.plural.replace(/s$/, '')} voltar={voltar ?? def.rota}>
        <FichaRegistro key={segunda} def={def} id={segunda} />
      </Layout>
    )
  }
  const veiculo = parametros.get('veiculo')
  const motorista = parametros.get('motorista')
  const novo = `${def.rota}/novo${veiculo ? `?veiculoId=${veiculo}` : motorista ? `?motoristaId=${motorista}` : ''}`
  return (
    <Layout aba="mais" titulo={def.plural} voltar="mais" acao={<a href={link(novo)} className="botao-primario">+ {def.feminino ? 'Nova' : 'Novo'}</a>}>
      <ListaRegistros def={def} veiculo={veiculo} motorista={motorista} />
    </Layout>
  )
}
