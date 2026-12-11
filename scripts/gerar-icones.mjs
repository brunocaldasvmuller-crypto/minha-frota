// Gera os ícones PNG do PWA a partir do mesmo desenho de public/favicon.svg, sem dependências.
// Uso: node scripts/gerar-icones.mjs
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const AZUL = [0x1d, 0x4e, 0xd8]
const BRANCO = [0xff, 0xff, 0xff]
const ESCURO = [0x0f, 0x17, 0x2a]

// Curva quadrática → pontos
function quad(p0, c, p1, n = 12) {
  const pts = []
  for (let i = 1; i <= n; i++) {
    const t = i / n
    pts.push([(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]])
  }
  return pts
}

const carroceria = [
  [96, 300], [132, 212], ...quad([132, 212], [142, 186], [172, 186]), [340, 186],
  ...quad([340, 186], [370, 186], [380, 212]), [416, 300], ...quad([416, 300], [440, 306], [440, 332]),
  [440, 368], ...quad([440, 368], [440, 384], [424, 384]), [88, 384], ...quad([88, 384], [72, 384], [72, 368]),
  [72, 332], ...quad([72, 332], [72, 306], [96, 300]),
]
const janela = [[146, 292], [170, 226], ...quad([170, 226], [174, 214], [188, 214]), [324, 214], ...quad([324, 214], [338, 214], [342, 226]), [366, 292]]

function dentro(poli, x, y) {
  let d = false
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const [xi, yi] = poli[i], [xj, yj] = poli[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d
  }
  return d
}

// Cor de um ponto no desenho de 512x512 (null = transparente)
function cor(x, y, { arredondado }) {
  if (arredondado) {
    const r = 96
    const cx = Math.min(Math.max(x, r), 512 - r), cy = Math.min(Math.max(y, r), 512 - r)
    if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) return null
  }
  for (const cxr of [162, 350]) {
    const d = Math.hypot(x - cxr, y - 384)
    if (d <= 40 - 6) return ESCURO
    if (d <= 40 + 6) return BRANCO
  }
  if (dentro(janela, x, y)) return AZUL
  if (dentro(carroceria, x, y)) return BRANCO
  return AZUL
}

function desenhar(tamanho, { arredondado = true, escala = 1 } = {}) {
  const amostras = 4
  const px = Buffer.alloc(tamanho * tamanho * 4)
  for (let py = 0; py < tamanho; py++) {
    for (let pxl = 0; pxl < tamanho; pxl++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let sy = 0; sy < amostras; sy++) {
        for (let sx = 0; sx < amostras; sx++) {
          const u = ((pxl + (sx + 0.5) / amostras) / tamanho) * 512
          const v = ((py + (sy + 0.5) / amostras) / tamanho) * 512
          // escala < 1 encolhe o carro no centro (área segura do ícone "maskable")
          const x = 256 + (u - 256) / escala, y = 256 + (v - 256) / escala
          const fundo = cor(u, v, { arredondado })
          if (!fundo) continue
          const c = x < 0 || x > 512 || y < 0 || y > 512 ? AZUL : cor(x, y, { arredondado: false })
          r += c[0]; g += c[1]; b += c[2]; a += 255
        }
      }
      const n = amostras * amostras, i = (py * tamanho + pxl) * 4
      const alfa = a / n
      px[i] = alfa ? (r / n) * (255 / alfa) : 0
      px[i + 1] = alfa ? (g / n) * (255 / alfa) : 0
      px[i + 2] = alfa ? (b / n) * (255 / alfa) : 0
      px[i + 3] = alfa
    }
  }
  return png(tamanho, px)
}

const tabelaCrc = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) c = tabelaCrc[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function bloco(tipo, dados) {
  const t = Buffer.from(tipo, 'ascii')
  const tam = Buffer.alloc(4); tam.writeUInt32BE(dados.length)
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, dados])))
  return Buffer.concat([tam, t, dados, crc])
}
function png(tamanho, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(tamanho, 0); ihdr.writeUInt32BE(tamanho, 4)
  ihdr[8] = 8; ihdr[9] = 6
  const linhas = Buffer.alloc((tamanho * 4 + 1) * tamanho)
  for (let y = 0; y < tamanho; y++) rgba.copy(linhas, y * (tamanho * 4 + 1) + 1, y * tamanho * 4, (y + 1) * tamanho * 4)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', ihdr), bloco('IDAT', deflateSync(linhas, { level: 9 })), bloco('IEND', Buffer.alloc(0)),
  ])
}

writeFileSync('public/pwa-64x64.png', desenhar(64))
writeFileSync('public/pwa-192x192.png', desenhar(192))
writeFileSync('public/pwa-512x512.png', desenhar(512))
writeFileSync('public/maskable-icon-512x512.png', desenhar(512, { arredondado: false, escala: 0.8 }))
writeFileSync('public/apple-touch-icon-180x180.png', desenhar(180, { arredondado: false, escala: 0.85 }))
console.log('Ícones gerados em public/')
