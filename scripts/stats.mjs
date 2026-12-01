// Escribe en el README, entre <!-- cifras --> y <!-- /cifras -->, los commits
// y las PR por año, contando también los repositorios privados. Solo salen
// cifras: ningún nombre de repositorio ni de organización.
//
// Uso: GH_TOKEN=<token con repo y read:org> node scripts/stats.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const USER = 'Garridok'
const TOKEN = process.env.GH_TOKEN
if (!TOKEN) throw new Error('Falta GH_TOKEN')

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// La búsqueda tiene un límite que salta con ráfagas: va una cada 3 s y, si
// responde 403 o 429, se espera lo que diga `retry-after` y se repite.
async function count(kind, q, attempt = 1) {
  await sleep(3000)
  const res = await fetch(
    `https://api.github.com/search/${kind}?per_page=1&q=${encodeURIComponent(q)}`,
    {
      headers: {
        authorization: `Bearer ${TOKEN}`,
        accept: 'application/vnd.github+json',
        'user-agent': 'profile-stats',
      },
    },
  )
  if ((res.status === 403 || res.status === 429) && attempt <= 5) {
    await sleep((Number(res.headers.get('retry-after')) || 60) * 1000)
    return count(kind, q, attempt + 1)
  }
  if (!res.ok) throw new Error(`${q}: ${res.status} ${await res.text()}`)
  return (await res.json()).total_count
}

const thisYear = new Date().getUTCFullYear()
const rows = []
for (const year of [thisYear, thisYear - 1, thisYear - 2]) {
  const range = `${year}-01-01..${year}-12-31`
  rows.push({
    label: String(year),
    commits: await count('commits', `author:${USER} author-date:${range}`),
    prs: await count('issues', `author:${USER} type:pr created:${range}`),
  })
}
const commits = await count('commits', `author:${USER}`)
const prs = await count('issues', `author:${USER} type:pr`)
const merged = await count('issues', `author:${USER} type:pr is:merged`)
rows.push({
  label: 'Antes',
  commits: commits - rows.reduce((sum, r) => sum + r.commits, 0),
  prs: prs - rows.reduce((sum, r) => sum + r.prs, 0),
})

// «de-DE» y no «es-ES»: el español no pone punto a los números de cuatro cifras.
const fmt = (n) => n.toLocaleString('de-DE')
const table = [
  '| | Commits | PR |',
  '|---|--:|--:|',
  ...rows.map((r) => `| ${r.label} | ${fmt(r.commits)} | ${fmt(r.prs)} |`),
  `| Total | ${fmt(commits)} | ${fmt(prs)} |`,
  '',
  `De las ${fmt(prs)} PR, ${fmt(merged)} están mergeadas.`,
].join('\n')

const readme = readFileSync('README.md', 'utf8')
const next = readme.replace(
  /<!-- cifras -->[\s\S]*<!-- \/cifras -->/,
  `<!-- cifras -->\n${table}\n<!-- /cifras -->`,
)
if (next === readme && !readme.includes(table)) throw new Error('No encuentro los marcadores en el README')
writeFileSync('README.md', next)
console.log(table)
