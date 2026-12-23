#!/usr/bin/env node
// Санҷиши tz/discovery.md: код 0 = тайёр, 1 = норасоӣ ҳаст, 2 = файл нест.
import { readFileSync } from 'node:fs'

const path = process.argv[2] ?? 'tz/discovery.md'
let text
try {
  text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n')
} catch {
  console.error(`Файл ёфт нашуд: ${path}`)
  process.exit(2)
}

const TOPICS = 26
const errors = []
const section = (name) =>
  text.split(/^## /m).find((s) => s.startsWith(name + '\n')) ?? ''
const rows = (s) =>
  s.split('\n')
    .filter((l) => l.startsWith('|'))
    .slice(2)
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))

// Саволу ҷавобҳо
const items = section('Саволу ҷавобҳо').split(/^### /m).slice(1).map((block) => {
  const id = block.match(/^Q-\d{3,}/)?.[0]
  if (!id) errors.push(`Сарлавҳаи бе рақами Q: "${block.split('\n')[0]}"`)
  const field = (n) => block.match(new RegExp(`^- ${n}:[ \\t]*(.*)$`, 'm'))?.[1].trim() ?? ''
  return { id: id ?? '?', field }
})
const ids = new Set()
const open = new Set()
const topicsUsed = new Set()
for (const { id, field } of items) {
  if (ids.has(id)) errors.push(`${id}: рақам такрор шудааст`)
  ids.add(id)
}
for (const { id, field } of items) {
  const state = field('Ҳолат')
  const topic = Number(field('Мавзӯъ'))
  if (!(Number.isInteger(topic) && topic >= 1 && topic <= TOPICS)) errors.push(`${id}: мавзӯъ бояд аз 1 то ${TOPICS} бошад`)
  const required = ['Савол', 'Кӣ']
  const replaced = state.match(/^иваз шуд → (Q-\d{3,})$/)
  if (state === 'кушода') open.add(id)
  else if (state === 'ҳалшуда') {
    required.push('Ҷавоб', 'Қарор')
    topicsUsed.add(topic)
    if (!['MVP', 'баъдтар', 'намекунем'].includes(field('Марҳила'))) errors.push(`${id}: марҳила нодуруст ё холӣ`)
  } else if (replaced) {
    if (!ids.has(replaced[1]) || replaced[1] === id) errors.push(`${id}: ба ${replaced[1]} ишора мекунад, ки вуҷуд надорад`)
  } else errors.push(`${id}: ҳолати номаълум "${state}"`)
  for (const n of required) if (!field(n)) errors.push(`${id}: "${n}" холӣ аст`)
}

// Фарогирӣ
const coverage = rows(section('Фарогирӣ'))
let closed = 0
for (let n = 1; n <= TOPICS; n++) {
  const row = coverage.find((r) => Number(r[0]) === n)
  if (!row) { errors.push(`Мавзӯи ${n} дар ҷадвали фарогирӣ нест`); continue }
  const [, name, state] = row
  if (state !== 'пӯшида' && state !== 'намекунем') errors.push(`Мавзӯи ${n} (${name}): ${state || 'бе ҳолат'}`)
  else if (!topicsUsed.has(n)) errors.push(`Мавзӯи ${n} (${name}): "${state}", вале ягон қарори ҳалшуда надорад`)
  else closed++
}

// Саволҳои кушода
const listed = new Set()
for (const [q, , owner, blocks] of rows(section('Саволҳои кушода'))) {
  listed.add(q)
  if (!open.has(q)) errors.push(`${q}: дар ҷадвали кушода ҳаст, вале ҳолаташ "кушода" нест`)
  if (!owner) errors.push(`${q}: масъул навишта нашудааст`)
  if (!blocks) errors.push(`${q}: навишта нашудааст, ки чиро манъ мекунад`)
}
for (const q of open) if (!listed.has(q)) errors.push(`${q}: кушода аст, вале дар ҷадвали кушода нест`)

// Хулоса
for (const n of ['Идея', 'Корбарон', 'MVP', 'Баъдтар', 'Намекунем', 'Хатарҳои асосӣ']) {
  if (!new RegExp(`^- ${n}:[ \\t]*(\\S|\\n[ \\t]+- \\S)`, 'm').test(section('Хулоса'))) errors.push(`Хулоса: "${n}" холӣ аст`)
}

console.log(`Мавзӯъҳо: ${closed}/${TOPICS} · Саволҳо: ${items.length} · Кушода: ${open.size}`)
if (errors.length) {
  console.log(`\nНорасоӣ (${errors.length}):`)
  for (const e of errors) console.log(`- ${e}`)
  process.exit(1)
}
console.log('discovery: OK')
