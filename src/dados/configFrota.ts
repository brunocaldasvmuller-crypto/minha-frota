import { useApp } from '../contexto'
import { ID_CONFIG, modulosLigados, type ConfigFrota, type Modulo } from '../dominio/modulos'
import { agoraIso } from '../dominio/datas'
import { useColecao } from './hooks'

/** Configuração comum aos dois celulares (dados/config.json): módulos ligados, encargos, tolerância. */
export function useConfigFrota() {
  const { config: aparelho } = useApp()
  const colecao = useColecao<ConfigFrota>('config')
  const atual = colecao.itens.find((c) => c.id === ID_CONFIG)
  const modulos = modulosLigados(atual)

  async function salvar(mudancas: Partial<Omit<ConfigFrota, 'id' | 'criado_em' | 'atualizado_em' | 'registrado_por'>>, mensagem: string) {
    if (!aparelho.usuario) return
    const agora = agoraIso()
    const registro: ConfigFrota = {
      ...(atual ?? { id: ID_CONFIG, criado_em: agora }),
      ...mudancas,
      atualizado_em: agora,
      registrado_por: aparelho.usuario,
    } as ConfigFrota
    await colecao.salvar([registro], mensagem)
  }

  return { config: atual, modulos, ligado: (m: Modulo) => modulos[m], salvar, carregando: colecao.carregando }
}
