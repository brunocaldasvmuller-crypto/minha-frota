import { ErroGithub } from './github'

export interface Explicacao {
  titulo: string
  ajuda?: string
}

export const AJUDA_TOKEN =
  'Gere outro no GitHub: foto de perfil → Settings → Developer settings → Personal access tokens → ' +
  'Fine-grained tokens → Generate new token. Em "Repository access" escolha só o repositório de dados; ' +
  'em "Permissions", Contents: Read and write. Depois cole o token novo em Configurações.'

/** Transforma qualquer erro numa mensagem para mostrar na tela. */
export function explicarErro(erro: unknown): Explicacao {
  if (erro instanceof ErroGithub) {
    switch (erro.tipo) {
      case 'token':
        return { titulo: erro.message, ajuda: AJUDA_TOKEN }
      case 'permissao':
        return {
          titulo: erro.message,
          ajuda: 'Confira se o token tem "Contents: Read and write" e acesso ao repositório de dados. ' + AJUDA_TOKEN,
        }
      case 'nao-encontrado':
        return {
          titulo: erro.message,
          ajuda: 'Confira o nome do repositório (usuario/frota-dados) e se o token foi criado com acesso a ele.',
        }
      case 'conflito':
        return { titulo: 'Não foi possível salvar depois de várias tentativas, porque o outro aparelho também estava salvando. Tente de novo.' }
      default:
        return { titulo: erro.message }
    }
  }
  return { titulo: erro instanceof Error ? erro.message : 'Erro desconhecido.' }
}
