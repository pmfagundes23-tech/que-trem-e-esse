import cardsData from '../data/cards.json'
import type { BookEntry, Card, Input, Room, SecretType } from './types'
import { LAYERS, TIMES } from './types'

export const CARDS = cardsData as Card[]
export const CARD_BY_ID: Record<string, Card> = Object.fromEntries(CARDS.map((c) => [c.id, c]))

/** Updates are relative to rooms/{code}. null deletes. */
export type Updates = Record<string, unknown>

/** RTDB turns arrays into objects and drops empty ones; normalize. */
export function arr<T>(x: T[] | Record<string, T> | null | undefined): T[] {
  if (!x) return []
  if (Array.isArray(x)) return x.filter((v) => v !== undefined && v !== null)
  return Object.keys(x)
    .sort((a, b) => Number(a) - Number(b))
    .map((k) => (x as Record<string, T>)[k])
    .filter((v) => v !== undefined && v !== null)
}

export function shuffle<T>(list: T[], rng: () => number = Math.random): T[] {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function playersByJoin(room: Room): string[] {
  const p = room.players || {}
  return Object.keys(p).sort((a, b) => p[a].joinedAt - p[b].joinedAt)
}

export function order(room: Room): string[] {
  return arr(room.order)
}

export function turnUid(room: Room): string | undefined {
  return order(room)[room.turnIndex ?? 0]
}

export function deck(room: Room, layer: number): string[] {
  return arr(room.decks?.[String(layer)])
}

export function findsOf(room: Room, uid: string): string[] {
  return arr(room.finds?.[uid])
}

export function allFinds(room: Room): { uid: string; id: string }[] {
  const out: { uid: string; id: string }[] = []
  for (const uid of order(room)) for (const id of findsOf(room, uid)) out.push({ uid, id })
  return out
}

export function books(room: Room): BookEntry[] {
  return arr(room.books as BookEntry[] | Record<string, BookEntry>)
}

export function name(room: Room, uid?: string): string {
  if (!uid) return '?'
  return room.players?.[uid]?.name ?? 'Arqueólogo'
}

/** Start: draw secrets half and half, set order and shuffle each layer. */
export function startGame(room: Room, rng: () => number = Math.random): { updates: Updates; secrets: Record<string, SecretType> } {
  const ord = playersByJoin(room)
  const n = ord.length
  const types: SecretType[] = []
  for (let i = 0; i < n; i++) types.push(i % 2 === 0 ? 'trem' : 'causo')
  // with an odd number the extra one is random
  if (n % 2 === 1 && rng() < 0.5) types[n - 1] = 'causo'
  const shuffled = shuffle(types, rng)
  const secrets: Record<string, SecretType> = {}
  ord.forEach((uid, i) => (secrets[uid] = shuffled[i]))
  const decks: Record<string, string[]> = {}
  for (const l of LAYERS) decks[String(l)] = shuffle(CARDS.filter((c) => c.camada === l).map((c) => c.id), rng)
  const botSecrets: Record<string, { type: SecretType; used: boolean }> = {}
  for (const uid of ord) if (uid.startsWith('robo-')) botSecrets[uid] = { type: secrets[uid], used: false }
  for (const uid of Object.keys(botSecrets)) delete secrets[uid]
  return {
    secrets,
    updates: {
      botSecrets: Object.keys(botSecrets).length ? botSecrets : null,
      phase: 'tutorial',
      order: ord,
      turnIndex: 0,
      decks,
      finds: null,
      current: null,
      timerEndsAt: null,
      interrupt: null,
      books: null,
      input: null,
      votes: null,
      steps: null,
      museum: null,
    },
  }
}

function drawLayer(room: Room, layer: number): Updates | null {
  const d = deck(room, layer)
  if (d.length < 3) return null
  const uid = turnUid(room)
  if (!uid) return null
  const cards = d.slice(0, 3)
  return {
    [`decks/${layer}`]: d.slice(3),
    [`finds/${uid}`]: [...findsOf(room, uid), ...cards],
    current: { layer, cards, revealed: 0 },
    phase: 'dig',
    timerEndsAt: null,
  }
}

function nextTurn(room: Room): Updates {
  const next = (room.turnIndex ?? 0) + 1
  const base: Updates = { current: null, interrupt: null, timerEndsAt: null, 'votes/causo': null }
  if (next < order(room).length) return { ...base, turnIndex: next, phase: 'chooseLayer' }
  return { ...base, turnIndex: next, phase: 'museumVote', 'votes/museum': null, museum: null }
}

function replace(list: string[], from: string, to: string): string[] {
  const i = list.indexOf(from)
  if (i < 0) return list
  const c = list.slice()
  c[i] = to
  return c
}

function applySwap(room: Room, input: Input, now: number, rng: () => number): Updates | null {
  const it = room.interrupt
  const turn = turnUid(room)
  const cur = room.current
  if (!it || !turn || !cur || !input.theirs || !cur.cards.includes(input.theirs)) return null
  const theirs = input.theirs
  const byFinds = findsOf(room, it.by)
  let mine = input.mine && byFinds.includes(input.mine) ? input.mine : null
  const u: Updates = {}
  if (!mine) {
    if (byFinds.length > 0) return null // must give one of their own finds
    // no finds yet: the swapped card comes from a random layer
    const layers = LAYERS.filter((l) => deck(room, l).length > 0)
    if (layers.length === 0) return null
    const l = layers[Math.floor(rng() * layers.length)]
    const d = deck(room, l)
    mine = d[0]
    u[`decks/${l}`] = d.slice(1)
    u[`finds/${it.by}`] = [theirs]
  } else {
    u[`finds/${it.by}`] = replace(byFinds, mine, theirs)
  }
  u[`finds/${turn}`] = replace(findsOf(room, turn), theirs, mine)
  u['current/cards'] = replace(cur.cards, theirs, mine)
  u.interrupt = { ...it, stage: 'explain', gave: mine, took: theirs }
  u.timerEndsAt = now + TIMES.tremExplain
  return u
}

/** A player's action, applied by the host. Returns null to just discard it. */
export function applyInput(room: Room, uid: string, input: Input, now: number, rng: () => number = Math.random): Updates | null {
  const turn = turnUid(room)
  switch (room.phase) {
    case 'chooseLayer':
      if (input.kind === 'layer' && uid === turn && input.layer) return drawLayer(room, input.layer)
      return null
    case 'dig':
      if (input.kind === 'reveal' && uid === turn && room.current) {
        const revealed = Math.min(3, (room.current.revealed ?? 0) + 1)
        if (revealed >= 3) return { 'current/revealed': 3, phase: 'interpret', timerEndsAt: now + TIMES.interpret }
        return { 'current/revealed': revealed }
      }
      return null
    case 'tremTrocado':
      if (input.kind === 'swap' && room.interrupt?.by === uid && room.interrupt.stage === 'choose') return applySwap(room, input, now, rng)
      return null
    case 'causo':
      if (input.kind === 'causoCard' && room.interrupt?.by === uid && room.interrupt.stage === 'choose' && input.cardId && room.current?.cards.includes(input.cardId))
        return { 'interrupt/cardId': input.cardId, 'interrupt/stage': 'tell', timerEndsAt: now + TIMES.causoTell }
      return null
    case 'dated':
      if (input.kind === 'next' && uid === turn) return nextTurn(room)
      return null
    default:
      return null
  }
}

function tallyCauso(room: Room): Updates {
  const votes = room.votes?.causo || {}
  let t = 0
  let c = 0
  for (const v of Object.values(votes)) v === 'turn' ? t++ : c++
  const it = room.interrupt
  const entry: BookEntry = {
    turn: turnUid(room) || '',
    by: it?.by || '',
    cardId: it?.cardId || '',
    turnVotes: t,
    causoVotes: c,
    winner: t > c ? 'turn' : c > t ? 'causo' : 'empate',
  }
  return { [`books/${room.turnIndex ?? 0}`]: entry, phase: 'dated', timerEndsAt: null }
}

export function tallyMuseum(room: Room): Updates {
  const counts: Record<string, number> = {}
  for (const f of allFinds(room)) counts[f.id] = 0
  for (const list of Object.values(room.votes?.museum || {})) for (const id of arr(list)) if (id in counts) counts[id]++
  const ranking = Object.entries(counts)
    .map(([id, votes]) => ({ id, votes }))
    .sort((a, b) => b.votes - a.votes || a.id.localeCompare(b.id))
  const slots = Math.min(3, ranking.length)
  if (ranking.length <= 3) return { museum: { ranking, showcase: ranking.map((r) => r.id), tie: null }, phase: 'firstStep', timerEndsAt: null }
  const cutoff = ranking[slots - 1].votes
  const sure = ranking.filter((r) => r.votes > cutoff).map((r) => r.id)
  const tied = ranking.filter((r) => r.votes === cutoff).map((r) => r.id)
  const left = slots - sure.length
  if (tied.length <= left) return { museum: { ranking, showcase: [...sure, ...tied], tie: null }, phase: 'firstStep', timerEndsAt: null }
  return { museum: { ranking, showcase: sure, tie: { candidates: tied, slots: left } }, phase: 'museumTiebreak', timerEndsAt: null }
}

/** The host breaks a museum tie by picking one of the tied finds. */
export function pickTie(room: Room, id: string): Updates | null {
  const m = room.museum
  const tie = m?.tie
  if (room.phase !== 'museumTiebreak' || !m || !tie) return null
  const candidates = arr(tie.candidates)
  if (!candidates.includes(id)) return null
  const showcase = [...arr(m.showcase), id]
  const rest = candidates.filter((c) => c !== id)
  const slots = tie.slots - 1
  if (slots <= 0) return { 'museum/showcase': showcase, 'museum/tie': null, phase: 'firstStep' }
  return { 'museum/showcase': showcase, 'museum/tie': { candidates: rest, slots } }
}

/** Avançar, or a timer that ran out. */
export function advance(room: Room, now: number, rng: () => number = Math.random): Updates | null {
  switch (room.phase) {
    case 'tutorial':
      return { phase: 'chooseLayer', timerEndsAt: null }
    case 'chooseLayer': {
      const ok = LAYERS.filter((l) => deck(room, l).length >= 3)
      if (ok.length === 0) return nextTurn(room)
      return drawLayer(room, ok[Math.floor(rng() * ok.length)])
    }
    case 'dig':
      return { 'current/revealed': 3, phase: 'interpret', timerEndsAt: now + TIMES.interpret }
    case 'interpret':
      return { phase: 'interruptWindow', interrupt: null, timerEndsAt: now + TIMES.interruptWindow }
    case 'interruptWindow':
      if (room.interrupt) return { phase: room.interrupt.type === 'trem' ? 'tremTrocado' : 'causo', timerEndsAt: null }
      return { phase: 'dated', timerEndsAt: null }
    case 'tremTrocado':
    case 'causo':
      if (room.interrupt?.stage === 'tell') return { phase: 'causoVote', 'votes/causo': null, timerEndsAt: null }
      return { phase: 'dated', timerEndsAt: null }
    case 'causoVote':
      return tallyCauso(room)
    case 'dated':
      return nextTurn(room)
    case 'museumVote':
      return tallyMuseum(room)
    case 'museumTiebreak': {
      const c = arr(room.museum?.tie?.candidates)
      if (c.length === 0) return { phase: 'firstStep' }
      return pickTie(room, c[Math.floor(rng() * c.length)])
    }
    case 'firstStep':
      return { phase: 'final', timerEndsAt: null }
    default:
      return null
  }
}

/** What the host does on its own: inputs, claimed interruptions, timers, everyone voted. */
export function hostTick(room: Room, now: number, rng: () => number = Math.random): Updates | null {
  const inputs = room.input || {}
  const uids = Object.keys(inputs)
  if (uids.length > 0) {
    const uid = uids[0]
    const u = applyInput(room, uid, inputs[uid], now, rng) || {}
    return { ...u, [`input/${uid}`]: null }
  }
  if (room.phase === 'interruptWindow' && room.interrupt) return advance(room, now, rng)
  if (room.timerEndsAt && now >= room.timerEndsAt) return advance(room, now, rng)
  const everyone = order(room)
  if (room.phase === 'causoVote' && everyone.every((u) => room.votes?.causo?.[u])) return tallyCauso(room)
  if (room.phase === 'museumVote' && everyone.every((u) => room.votes?.museum?.[u] !== undefined)) return tallyMuseum(room)
  if (room.phase === 'firstStep' && everyone.every((u) => (room.steps?.[u] || '').trim())) return { phase: 'final' }
  return null
}

export function report(room: Room): string {
  const L: string[] = []
  const date = new Date(room.createdAt).toLocaleDateString('pt-BR')
  L.push(`QUE TREM É ESSE?! Relatório da escavação (sala ${room.code}, ${date})`)
  L.push('')
  L.push('Arqueólogos: ' + order(room).map((u) => name(room, u)).join(', '))
  L.push('')
  L.push('ACHADOS')
  for (const uid of order(room)) {
    const list = findsOf(room, uid).map((id) => `#${id} ${CARD_BY_ID[id]?.nome}`)
    L.push(`- ${name(room, uid)}: ${list.join('; ') || 'nenhum'}`)
  }
  const bs = books(room)
  if (bs.length) {
    L.push('')
    L.push('CAUSOS')
    for (const b of bs) {
      const w = b.winner === 'turn' ? `a versão de ${name(room, b.turn)}` : b.winner === 'causo' ? `o causo de ${name(room, b.by)}` : 'empate'
      L.push(`- #${b.cardId} ${CARD_BY_ID[b.cardId]?.nome}: ${name(room, b.by)} contou um causo. Foi para os livros: ${w} (${b.turnVotes} x ${b.causoVotes}).`)
    }
  }
  L.push('')
  L.push('MUSEU DO FUTURO: as 3 vitrines')
  const ranking = arr(room.museum?.ranking)
  arr(room.museum?.showcase).forEach((id, i) => {
    const c = CARD_BY_ID[id]
    const v = ranking.find((r) => r.id === id)?.votes ?? 0
    L.push(`${i + 1}. #${id} ${c.nome} (camada ${c.camada}, ${c.area}), ${v} voto${v === 1 ? '' : 's'}`)
    L.push(`   Uai, isso já existe hoje! ${c.carbono14} Fonte: ${c.fonteNome}, ${c.fonteUrl}`)
  })
  L.push('')
  L.push('O PRIMEIRO PASSO HOJE')
  for (const uid of order(room)) {
    const s = (room.steps?.[uid] || '').trim()
    L.push(`- ${name(room, uid)}: ${s || '(não escreveu)'}`)
  }
  return L.join('\n')
}

/* ---------- Modo de teste: robôs (só com ?teste=1) ---------- */

export const BOT_NAMES = ['Robô Zé', 'Robô Tonha', 'Robô Tião', 'Robô Dita']
const BOT_STEPS = [
  'Vou conversar com minha família sobre o que a gente quer guardar de memória.',
  'Vou procurar uma iniciativa local que já testa isso e ajudar uma tarde por mês.',
  'Vou ler as regras de privacidade dos aplicativos que eu uso, uai.',
  'Vou levar esse assunto para a próxima reunião do condomínio.',
]

export function isBot(uid?: string) {
  return !!uid && uid.startsWith('robo-')
}

export function botsIn(room: Room): string[] {
  return order(room).filter(isBot)
}

/** Key that changes whenever a robot may need to act again. */
export function botKey(room: Room): string {
  return [room.phase, room.turnIndex, room.current?.revealed, room.interrupt?.by, room.interrupt?.stage].join('|')
}

function pick<T>(list: T[], rng: () => number): T {
  return list[Math.floor(rng() * list.length)]
}

/** What the robots do, applied by the host. `since` = ms since botKey last changed. */
export function botTick(room: Room, now: number, since: number, rng: () => number = Math.random): Updates | null {
  const bots = botsIn(room)
  if (bots.length === 0) return null
  const turn = turnUid(room)
  const botTurn = isBot(turn)
  const cur = room.current
  const it = room.interrupt
  const secrets = room.botSecrets || {}
  switch (room.phase) {
    case 'chooseLayer':
      if (botTurn && since > 2000) {
        const ok = LAYERS.filter((l) => deck(room, l).length >= 3)
        return ok.length ? drawLayer(room, pick(ok, rng)) : nextTurn(room)
      }
      return null
    case 'dig':
      if (botTurn && since > 1200) return applyInput(room, turn!, { kind: 'reveal' }, now, rng)
      return null
    case 'interpret':
      // a robot "talks" for 8 seconds instead of 60
      if (botTurn && since > 8000) return advance(room, now, rng)
      return null
    case 'interruptWindow': {
      if (it || since < 3500 || since > 3900) return null
      const ready = bots.filter((b) => b !== turn && secrets[b] && !secrets[b].used)
      if (ready.length === 0 || rng() < 0.4) return null
      const b = pick(ready, rng)
      return { interrupt: { by: b, type: secrets[b].type, stage: 'choose' }, [`botSecrets/${b}/used`]: true }
    }
    case 'tremTrocado':
      if (it && isBot(it.by) && it.stage === 'choose' && cur && since > 2500) {
        const mine = findsOf(room, it.by)
        return applySwap(room, { kind: 'swap', theirs: pick(cur.cards, rng), mine: mine.length ? pick(mine, rng) : null }, now, rng)
      }
      if (it && it.stage === 'explain' && botTurn && since > 6000) return advance(room, now, rng)
      return null
    case 'causo':
      if (it && isBot(it.by) && cur) {
        if (it.stage === 'choose' && since > 2500) return applyInput(room, it.by, { kind: 'causoCard', cardId: pick(cur.cards, rng) }, now, rng)
        if (it.stage === 'tell' && since > 8000) return advance(room, now, rng)
      }
      return null
    case 'causoVote': {
      if (since < 1500) return null
      const u: Updates = {}
      for (const b of bots) if (!room.votes?.causo?.[b]) u[`votes/causo/${b}`] = rng() < 0.5 ? 'turn' : 'causo'
      return Object.keys(u).length ? u : null
    }
    case 'dated':
      if (botTurn && since > 7000) return nextTurn(room)
      return null
    case 'museumVote': {
      if (since < 2500) return null
      const ids = allFinds(room).map((f) => f.id)
      const u: Updates = {}
      for (const b of bots) if (room.votes?.museum?.[b] === undefined) u[`votes/museum/${b}`] = shuffle(ids, rng).slice(0, 3)
      return Object.keys(u).length ? u : null
    }
    case 'firstStep': {
      if (since < 3000) return null
      const u: Updates = {}
      bots.forEach((b, i) => {
        if (!room.steps?.[b]) u[`steps/${b}`] = BOT_STEPS[i % BOT_STEPS.length]
      })
      return Object.keys(u).length ? u : null
    }
    default:
      return null
  }
}
