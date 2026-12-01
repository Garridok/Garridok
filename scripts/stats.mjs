// Genera assets/stats-dark.svg y assets/stats-light.svg con la actividad real,
// incluida la de repositorios privados. Solo publica cifras agregadas: ningún
// nombre de repositorio ni de organización sale del script.
//
// Uso: GH_TOKEN=<token con repo y read:org> node scripts/stats.mjs
import { mkdirSync, writeFileSync } from 'node:fs'

const USER = 'Garridok'
const TOKEN = process.env.GH_TOKEN
if (!TOKEN) throw new Error('Falta GH_TOKEN')

const headers = {
  authorization: `Bearer ${TOKEN}`,
  accept: 'application/vnd.github+json',
  'user-agent': 'profile-stats',
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// La búsqueda tiene un límite secundario que salta con ráfagas: si responde
// 403 o 429 se espera lo que diga `retry-after` (o un minuto) y se repite.
async function rest(path, attempt = 1) {
  const res = await fetch(`https://api.github.com/${path}`, { headers })
  if ((res.status === 403 || res.status === 429) && attempt <= 5) {
    const wait = Number(res.headers.get('retry-after')) || 60
    console.log(`límite de peticiones, espero ${wait} s (intento ${attempt})`)
    await sleep(wait * 1000)
    return rest(path, attempt + 1)
  }
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`)
  return res.json()
}

async function graphql(query) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers,
    body: JSON.stringify({ query }),
  })
  const body = await res.json()
  if (!res.ok || body.errors) throw new Error(JSON.stringify(body.errors ?? body))
  return body.data
}

// Una búsqueda cada 3 s: 15 búsquedas caben de sobra en las 30 por minuto.
const count = async (kind, q) => {
  await sleep(3000)
  return (await rest(`search/${kind}?per_page=1&q=${encodeURIComponent(q)}`)).total_count
}

// --- datos -----------------------------------------------------------------

const now = new Date()
const months = []
for (let i = 11; i >= 0; i--) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0))
  months.push({ start, end })
}
const day = (d) => d.toISOString().slice(0, 10)

// La búsqueda admite 30 peticiones por minuto: van en fila, no en paralelo.
for (const m of months) {
  m.commits = await count('commits', `author:${USER} author-date:${day(m.start)}..${day(m.end)}`)
}
const commits = await count('commits', `author:${USER}`)
const prs = await count('issues', `author:${USER} type:pr`)
const merged = await count('issues', `author:${USER} type:pr is:merged`)

const data = await graphql(`{
  user(login: "${USER}") {
    repositoriesContributedTo(first: 100, includeUserRepositories: true,
      contributionTypes: [COMMIT, PULL_REQUEST]) {
      totalCount
      nodes { languages(first: 10, orderBy: {field: SIZE, direction: DESC}) {
        edges { size node { name color } } } }
    }
  }
}`)
const contributed = data.user.repositoriesContributedTo

const bytes = new Map()
for (const repo of contributed.nodes) {
  for (const { size, node } of repo.languages.edges) {
    const entry = bytes.get(node.name) ?? { size: 0, color: node.color ?? '#8b949e' }
    entry.size += size
    bytes.set(node.name, entry)
  }
}
const totalBytes = [...bytes.values()].reduce((sum, l) => sum + l.size, 0)
const languages = [...bytes.entries()]
  .map(([name, l]) => ({ name, color: l.color, share: l.size / totalBytes }))
  .sort((a, b) => b.share - a.share)
  .slice(0, 6)

// --- dibujo ----------------------------------------------------------------

const themes = {
  dark: { bg: '#0d1117', border: '#30363d', text: '#e6edf3', muted: '#8b949e', accent: '#3fb950', track: '#21262d' },
  light: { bg: '#ffffff', border: '#d0d7de', text: '#1f2328', muted: '#656d76', accent: '#1a7f37', track: '#eaeef2' },
}

const fmt = (n) => n.toLocaleString('en-US')
const W = 840
const H = 300
const PAD = 28

function render(t) {
  const tiles = [
    ['Commits', fmt(commits)],
    ['Pull requests', fmt(prs)],
    ['Merged', `${Math.round((merged / prs) * 100)}%`],
    ['Repositories', fmt(contributed.totalCount)],
  ]
  const tileW = 170
  const tilesSvg = tiles
    .map(([label, value], i) => {
      const x = PAD + (i % 2) * tileW
      const y = 78 + Math.floor(i / 2) * 72
      return `<text x="${x}" y="${y}" class="num">${value}</text>
  <text x="${x}" y="${y + 20}" class="lbl">${label}</text>`
    })
    .join('\n  ')

  // Barras: commits por mes, últimos 12 meses.
  const chartX = 400
  const chartW = W - PAD - chartX
  const chartTop = 56
  const chartH = 120
  const max = Math.max(...months.map((m) => m.commits), 1)
  const step = chartW / months.length
  const barW = step - 8
  const bars = months
    .map((m, i) => {
      const h = Math.max((m.commits / max) * chartH, m.commits ? 2 : 0)
      const x = chartX + i * step + 4
      const y = chartTop + chartH - h
      const label = m.start.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })
      return `<rect x="${x.toFixed(1)}" y="${chartTop}" width="${barW.toFixed(1)}" height="${chartH}" rx="3" fill="${t.track}"/>
  <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${t.accent}"><title>${label}: ${m.commits} commits</title></rect>
  <text x="${(x + barW / 2).toFixed(1)}" y="${chartTop + chartH + 16}" class="tick" text-anchor="middle">${label[0]}</text>`
    })
    .join('\n  ')

  // Lenguajes: una barra apilada con su leyenda.
  const langY = 232
  const langW = W - PAD * 2
  let offset = 0
  const shown = languages.reduce((sum, l) => sum + l.share, 0)
  const segments = languages
    .map((l) => {
      const w = (l.share / shown) * langW
      const rect = `<rect x="${(PAD + offset).toFixed(1)}" y="${langY}" width="${Math.max(w - 2, 1).toFixed(1)}" height="8" rx="2" fill="${l.color}"/>`
      offset += w
      return rect
    })
    .join('\n  ')
  let legendX = PAD
  const legend = languages
    .map((l) => {
      const label = `${l.name} ${(l.share * 100).toFixed(l.share < 0.1 ? 1 : 0)}%`
      const item = `<circle cx="${legendX + 4}" cy="${langY + 30}" r="4" fill="${l.color}"/>
  <text x="${legendX + 14}" y="${langY + 34}" class="lbl">${label}</text>`
      legendX += 14 + label.length * 6.6 + 18
      return item
    })
    .join('\n  ')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${fmt(commits)} commits, ${fmt(prs)} pull requests, ${Math.round((merged / prs) * 100)}% merged, across ${contributed.totalCount} repositories">
  <style>
    text { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; }
    .num { font-size: 30px; font-weight: 600; fill: ${t.text}; font-variant-numeric: tabular-nums; }
    .lbl { font-size: 12px; fill: ${t.muted}; }
    .tick { font-size: 10px; fill: ${t.muted}; }
    .head { font-size: 12px; fill: ${t.muted}; letter-spacing: 0.06em; text-transform: uppercase; }
  </style>
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="10" fill="${t.bg}" stroke="${t.border}"/>
  <text x="${PAD}" y="34" class="head">All time · private work included</text>
  <text x="${chartX + 4}" y="34" class="head">Commits per month · last 12 months</text>
  ${tilesSvg}
  ${bars}
  ${segments}
  ${legend}
  <text x="${W - PAD}" y="${H - 14}" class="tick" text-anchor="end">Updated ${day(now)}</text>
</svg>
`
}

mkdirSync('assets', { recursive: true })
for (const [name, theme] of Object.entries(themes)) {
  writeFileSync(`assets/stats-${name}.svg`, render(theme))
}
console.log({ commits, prs, merged, repos: contributed.totalCount, months: months.map((m) => m.commits) })
