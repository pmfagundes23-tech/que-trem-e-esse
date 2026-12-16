import cardsJson from '../data/cards.json'
import {
  LAYERS,
  MAX_FINDS,
  MAX_PLAYERS,
  MIN_FINDS,
  MIN_PLAYERS,
  QUESTIONS,
  RULES,
  TIMER_SEC,
  type Card,
  type Input,
  type Layer,
  type OpenCard,
  type Phase,
  type Room,
  type Wing,
  WING_NAMES,
  PLAQUE_START,
} from './types'

export type Updates = Record<string, unknown>

export const CARDS = cardsJson as Card[]
export const CARD_BY_ID: Record<string, Card> = Object.fromEntries(CARDS.map((c) => [c.id, c]))

export function arr<T>(v: T[] | Record<string, T> | undefined | null): T[] {
  if (!v) return []
  return Array.isArray(v) ? v.filter((x) => x != null) : Object.values(v)
}

export function shuffle<T>(a: T[]): T[] {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

export function playersByJoin(room: Room) {
  return Object.entries(room.players || {}).sort((a, b) => a[1].joinedAt - b[1].joinedAt)
}

export function name(room: Room, uid?: string | null) {
  if (!uid) return ''
  return room.players?.[uid]?.name || 'Alguém'
}

export function newSites(): Record<string, string[]> {
  const s: Record<string, string[]> = {}
  for (const l of LAYERS) s[l] = shuffle(CARDS.filter((c) => c.camada === l).map((c) => c.id))
  return s
}

export function dugOf(room: Room) {
  return arr(room.dug)
}

/** One find per archaeologist: 3 to 5 in all. */
export function targetFinds(room: Room) {
  const n = Object.keys(room.players || {}).length
  return Math.max(MIN_FINDS, Math.min(MAX_FINDS, n))
}

/** Whose turn it is to dig the next find: players in the order they joined, round and round. */
export function turnOf(room: Room, dugCount: number): string {
  const ids = playersByJoin(room).map(([id]) => id)
  if (!ids.length) return room.hostId
  return ids[dugCount % ids.length]
}

export function timerKeyOf(phase: Phase, step: number, open: OpenCard | null, talk: string | null = null): string {
  if (phase === 'site' && open) return `card:${open.id}`
  if (phase === 'museum' && talk) return `talk:${talk}`
  if (phase === 'questions') return `q:${step}`
  if (phase === 'museum') return 'museum'
  return ''
}

export function timerSeconds(key: string): number {
  if (key.startsWith('card:')) return TIMER_SEC.card
  if (key.startsWith('q:')) return TIMER_SEC.question
  if (key.startsWith('talk:')) return TIMER_SEC.talk
  if (key === 'museum') return TIMER_SEC.museum
  return 0
}

/** Is the room ready to go on from where it is? Used by the Avançar button. */
export function canAdvance(room: Room): { ok: boolean; why?: string } {
  const dug = dugOf(room)
  switch (room.phase) {
    case 'lobby': {
      const n = Object.keys(room.players || {}).length
      return n >= MIN_PLAYERS ? { ok: true } : { ok: false, why: `Esperando pelo menos ${MIN_PLAYERS} arqueólogos` }
    }
    case 'site':
      if (room.open) return { ok: false, why: 'Fechem a ficha aberta primeiro' }
      if (dug.length < targetFinds(room)) return { ok: false, why: `Cada um vira um achado (${dug.length} de ${targetFinds(room)})` }
      return { ok: true }
    case 'museum': {
      const placed = dug.filter((id) => room.museum?.[id]).length
      if (placed < dug.length) return { ok: false, why: `Votem em todos os achados (${placed} de ${dug.length})` }
      if (room.reveal) return { ok: false, why: room.museum?.[room.reveal] ? 'Vejam o resultado e toquem em Próximo' : 'Terminem a conversa do achado' }
      return { ok: true }
    }
    case 'final':
      return { ok: false }
    default:
      return { ok: true }
  }
}

type State = {
  phase: Phase
  step: number
  layer: Layer | null
  dug: string[]
  dugBy: Record<string, string>
  readBy: Record<string, string>
  open: OpenCard | null
  museum: Record<string, Wing>
  sites: Record<string, string[]>
  expedition: number
  note: string
  plaques: Partial<Record<Wing, string>>
  ballots: Record<string, Record<string, 'want' | 'avoid'>>
  reveal: string | null
  timerAt: number
  timerKey: string
}

function stateOf(room: Room): State {
  return {
    phase: room.phase,
    step: room.step || 0,
    layer: room.layer || null,
    dug: dugOf(room),
    dugBy: { ...(room.dugBy || {}) },
    readBy: { ...(room.readBy || {}) },
    open: room.open ? { ...room.open } : null,
    museum: { ...(room.museum || {}) },
    sites: room.sites || newSites(),
    expedition: room.expedition || 1,
    note: room.note || '',
    plaques: { ...(room.plaques || {}) },
    ballots: JSON.parse(JSON.stringify(room.ballots || {})),
    reveal: room.reveal || null,
    timerAt: room.timerAt || 0,
    timerKey: room.timerKey || '',
  }
}

/** The next find waiting for votes, in the order it was dug. */
export function voteTarget(dug: string[], museum: Record<string, Wing>): string | null {
  return dug.find((id) => !museum[id]) || null
}

/** Achado being talked over: votes shown, still open to change. */
export function talkOf(room: { reveal?: string | null; museum?: Record<string, Wing> }): string | null {
  return room.reveal && !room.museum?.[room.reveal] ? room.reveal : null
}

/** Votes are shown all at once. Everyone the same -> that wing at once; otherwise the group talks first. */
function openVotes(s: State, id: string) {
  const v = Object.values(s.ballots[id] || {})
  s.reveal = id
  if (v.length && v.every((x) => x === v[0])) s.museum[id] = v[0]
}

/** End of the talk: the majority wins; a tie goes to Em disputa. */
function closeVotes(s: State, id: string) {
  const v = Object.values(s.ballots[id] || {})
  const want = v.filter((x) => x === 'want').length
  const avoid = v.length - want
  s.museum[id] = want > avoid ? 'want' : avoid > want ? 'avoid' : 'dispute'
}

function apply(s: State, room: Room, uid: string, inp: Input): boolean {
  if (inp.kind === 'more') {
    if (uid !== room.hostId || !s.timerKey) return false
    s.timerAt += 30000
    return true
  }
  switch (inp.kind) {
    case 'next': {
      if (inp.phase !== s.phase || (inp.step || 0) !== s.step) return false
      const fake = { ...room, phase: s.phase, dug: s.dug, open: s.open, museum: s.museum, note: s.note, plaques: s.plaques, reveal: s.reveal } as Room
      if (!canAdvance(fake).ok) return false
      if (s.phase === 'lobby') {
        if (uid !== room.hostId) return false
        s.phase = 'rules'
        s.step = 0
      } else if (s.phase === 'rules') {
        if (s.step < RULES.length - 1) s.step++
        else {
          s.phase = 'site'
          s.step = 0
        }
      } else if (s.phase === 'site') {
        s.phase = 'questions'
        s.step = 0
      } else if (s.phase === 'questions') {
        if (s.step < QUESTIONS.length - 1) s.step++
        else {
          s.phase = 'museum'
          s.step = 0
        }
      } else if (s.phase === 'museum') {
        s.phase = 'final'
        s.step = 0
      } else return false
      return true
    }
    case 'back': {
      if (inp.phase !== s.phase || (inp.step || 0) !== s.step) return false
      if ((s.phase === 'rules' || s.phase === 'questions') && s.step > 0) s.step--
      else if (s.phase === 'questions') s.phase = 'site'
      else if (s.phase === 'site' && !s.open) {
        s.phase = 'rules'
        s.step = RULES.length - 1
      }
      else if (s.phase === 'museum') {
        s.phase = 'questions'
        s.step = QUESTIONS.length - 1
      } else return false
      return true
    }
    case 'layer':
      if (s.phase !== 'site' || s.open || !LAYERS.includes(inp.layer)) return false
      s.layer = inp.layer
      return true
    case 'dig': {
      if (s.phase !== 'site' || s.open || !s.layer) return false
      if (!s.sites[s.layer]?.includes(inp.id) || s.dug.includes(inp.id) || s.dug.length >= targetFinds(room)) return false
      if (uid !== turnOf(room, s.dug.length)) return false
      s.dug.push(inp.id)
      s.dugBy[inp.id] = uid
      s.readBy[inp.id] = uid
      s.open = { id: inp.id, by: uid, reader: s.readBy[inp.id] }
      return true
    }
    case 'date':
      if (!s.open || s.open.id !== inp.id || s.open.dated) return false
      s.open.dated = true
      return true
    case 'close':
      if (!s.open) return false
      s.open = null
      return true
    case 'reopen':
      if (s.phase !== 'site' || s.open || !s.dug.includes(inp.id)) return false
      s.open = { id: inp.id, by: s.dugBy[inp.id] || uid, dated: true, reader: s.readBy[inp.id] }
      return true
    case 'place':
      if (s.phase !== 'museum' || !s.dug.includes(inp.id)) return false
      if (inp.wing) s.museum[inp.id] = inp.wing
      else delete s.museum[inp.id]
      return true
    case 'note':
      if (s.phase !== 'museum' && s.phase !== 'final') return false
      s.note = String(inp.text || '').slice(0, 120)
      return true
    case 'vote': {
      if (s.phase !== 'museum' || inp.id !== voteTarget(s.dug, s.museum)) return false
      if (s.reveal && s.reveal !== inp.id) return false
      if (inp.wing !== 'want' && inp.wing !== 'avoid') return false
      s.ballots[inp.id] = { ...(s.ballots[inp.id] || {}), [uid]: inp.wing }
      if (s.reveal) return true // changing one's mind during the talk
      const ids = Object.keys(room.players || {})
      if (ids.every((p) => s.ballots[inp.id]?.[p])) openVotes(s, inp.id)
      return true
    }
    case 'reveal': {
      const id = voteTarget(s.dug, s.museum)
      if (s.phase !== 'museum' || s.reveal || !id || uid !== room.hostId || !Object.keys(s.ballots[id] || {}).length) return false
      openVotes(s, id)
      return true
    }
    case 'closeVote': {
      const id = talkOf(s)
      if (s.phase !== 'museum' || !id || inp.id !== id) return false
      closeVotes(s, id)
      return true
    }
    case 'nextVote':
      if (s.phase !== 'museum' || !s.reveal || !s.museum[s.reveal]) return false
      s.reveal = null
      return true
    case 'plaque':
      if (s.phase !== 'museum' || !['want', 'avoid', 'dispute'].includes(inp.wing)) return false
      s.plaques[inp.wing] = String(inp.text || '').slice(0, 400)
      return true
    case 'restart':
    case 'again':
      if (s.phase === 'lobby' || (inp.kind === 'again' && s.phase !== 'final')) return false
      Object.assign(s, {
        phase: 'site',
        step: 0,
        layer: null,
        dug: [],
        dugBy: {},
        readBy: {},
        open: null,
        museum: {},
        sites: newSites(),
        expedition: s.expedition + 1,
        note: '',
        plaques: {},
        ballots: {},
        reveal: null,
        timerKey: '',
        timerAt: 0,
      })
      return true
  }
  return false
}

function writeState(s: State, u: Updates) {
  u.phase = s.phase
  u.step = s.step
  u.layer = s.layer
  u.dug = s.dug
  u.dugBy = s.dugBy
  u.readBy = s.readBy
  u.open = s.open
  u.museum = s.museum
  u.sites = s.sites
  u.expedition = s.expedition
  u.note = s.note
  u.plaques = s.plaques
  u.ballots = s.ballots
  u.reveal = s.reveal
  u.timerAt = s.timerAt
  u.timerKey = s.timerKey
}

/** Host device only: apply everyone's taps, in the order they arrived. */
export function hostTick(room: Room, now: number): Updates | null {
  const pending = Object.entries(room.input || {})
    .filter(([uid, inp]) => inp && room.players?.[uid] && room.seen?.[uid] !== inp.n)
    .sort((a, b) => (a[1].at || 0) - (b[1].at || 0))
  if (!pending.length) return null
  const s = stateOf(room)
  const u: Updates = {}
  let changed = false
  for (const [uid, inp] of pending) {
    u[`seen/${uid}`] = inp.n
    if (apply(s, room, uid, inp)) changed = true
  }
  if (changed) {
    const key = timerKeyOf(s.phase, s.step, s.open, talkOf(s))
    if (key !== s.timerKey) {
      s.timerKey = key
      s.timerAt = now
    }
    writeState(s, u)
    u.lastAct = now
  }
  return u
}

export function startRoomFields(): Updates {
  return { sites: newSites(), dug: [], dugBy: {}, readBy: {}, museum: {}, open: null, layer: null, expedition: 1 }
}

// ---------- robots (test mode) ----------

export const BOT_NAMES = ['Robô Zé', 'Robô Tonha', 'Robô Tião', 'Robô Dita']
export const isBot = (uid: string) => uid.startsWith('robo-')
export function botsIn(room: Room) {
  return Object.keys(room.players || {}).filter(isBot)
}

export function newBot(room: Room, now: number): Updates | null {
  const n = Object.keys(room.players || {}).length
  if (n >= MAX_PLAYERS || room.phase !== 'lobby') return null
  const used = new Set(Object.values(room.players || {}).map((p) => p.name))
  const nm = BOT_NAMES.find((b) => !used.has(b)) || `Robô ${n}`
  const uid = `robo-${Math.random().toString(36).slice(2, 8)}`
  return { [`players/${uid}`]: { name: nm, joinedAt: now, online: true } }
}

/** Robots wait for the humans to be quiet for a few seconds, then do one small thing. */
export function botTick(room: Room, now: number): Updates | null {
  const bots = botsIn(room)
  if (!bots.length) return null
  if (now - (room.lastAct || 0) < 5000) return null
  let bot = bots[Math.floor(Math.random() * bots.length)]
  let inp: Input | null = null
  const dug = dugOf(room)
  if (room.phase === 'site') {
    if (room.open) inp = null
    else if (!room.layer) inp = { kind: 'layer', layer: LAYERS[Math.floor(Math.random() * LAYERS.length)] }
    else if (dug.length < targetFinds(room) && isBot(turnOf(room, dug.length))) {
      // a robot only digs on its own turn
      bot = turnOf(room, dug.length)
      const left = arr(room.sites?.[room.layer]).filter((id) => !dug.includes(id))
      if (left.length) inp = { kind: 'dig', id: left[Math.floor(Math.random() * left.length)] }
    }
  } else if (room.phase === 'museum' && !room.reveal) {
    const id = voteTarget(dug, room.museum || {})
    const waiting = bots.filter((b) => !room.ballots?.[id || '']?.[b])
    if (id && waiting.length) {
      bot = waiting[0]
      inp = { kind: 'vote', id, wing: Math.random() < 0.5 ? 'want' : 'avoid' }
    }
  }
  if (!inp) return { lastAct: now }
  const fake: Room = { ...room, input: { [bot]: { ...inp, n: `b${now}`, at: now } } }
  const u = hostTick(fake, now) || {}
  delete u[`seen/${bot}`]
  u.lastAct = now
  return u
}

// ---------- report ----------

export function report(room: Room): string {
  const dug = dugOf(room)
  const line = (id: string) => {
    const c = CARD_BY_ID[id]
    const b = room.ballots?.[id] || {}
    const votes = Object.entries(b).map(([p, w]) => `${name(room, p)}: ${w === 'want' ? 'desejado' : 'a evitar'}`).join('; ')
    return `• #${c.id} ${c.nome} (camada ${c.camada}, ${c.area}). Sinal de hoje: ${c.sinal} Fonte: ${c.fonteNome}, ${c.fonteUrl}${votes ? ` Votos: ${votes}.` : ''}`
  }
  const want = dug.filter((id) => room.museum?.[id] === 'want')
  const avoid = dug.filter((id) => room.museum?.[id] === 'avoid')
  const dispute = dug.filter((id) => room.museum?.[id] === 'dispute')
  const plq = (w: Wing) => (room.plaques?.[w] ? [`${PLAQUE_START[w]} ${room.plaques[w]}`] : [])
  const who = playersByJoin(room)
    .map(([, p]) => p.name)
    .join(', ')
  return [
    'QUE TREM É ESSE?! · Relatório da escavação',
    `Sala ${room.code} · arqueólogos: ${who}`,
    room.layer ? `Camada escavada: ${room.layer}` : '',
    '',
    ...(room.note ? [`EXPOSIÇÃO: ${room.note}`, ''] : []),
    `MUSEU DO FUTURO · ${WING_NAMES.want}`,
    ...(plq('want')),
    ...(want.length ? want.map(line) : ['(vazia)']),
    '',
    `MUSEU DO FUTURO · ${WING_NAMES.avoid}`,
    ...(plq('avoid')),
    ...(avoid.length ? avoid.map(line) : ['(vazia)']),
    ...(dispute.length ? ['', `MUSEU DO FUTURO · ${WING_NAMES.dispute}`, ...plq('dispute'), ...dispute.map(line)] : []),
    '',
    'Perguntas que guiaram a conversa:',
    ...QUESTIONS.map((q, i) => `${i + 1}. ${q.t}`),
  ]
    .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
    .join('\n')
}
