# Minha Frota

App pessoal (PWA) para acompanhar carros numa gestora de frotas. Este repositório tem **só o código**:
nenhum dado, relatório ou token. Os dados ficam num repositório privado separado, acessado pela API do GitHub
com um token fine-grained guardado apenas em cada celular.

## Desenvolvimento

```
npm install
npm run dev      # servidor local
npm test         # testes (Vitest)
npm run build    # confere os tipos e gera dist/
```

Os ícones em `public/` são gerados por `node scripts/gerar-icones.mjs`.

A publicação no GitHub Pages é feita pelo workflow `.github/workflows/publicar.yml` a cada push na `main`.
