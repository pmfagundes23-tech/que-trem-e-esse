export type Phase =
  | 'lobby'
  | 'tutorial'
  | 'chooseLayer'
  | 'dig'
  | 'interpret'
  | 'interruptWindow'
  | 'tremTrocado'
  | 'causo'
  | 'causoVote'
  | 'dated'
  | 'museumVote'
  | 'museumTiebreak'
  | 'firstStep'
  | 'final'

export type SecretType = 'trem' | 'causo'

export interface Card {
  id: string
  nome: string
  camada: number
  area: string
  legenda: string
  carbono14: string
  fonteNome: string
  fonteUrl: string
  imagem: string
}

export interface Player {
  name: string
  joinedAt: number
  online?: boolean
}

export interface Interrupt {
  by: string
  type: SecretType
  stage: 'choose' | 'explain' | 'tell'
  cardId?: string
  gave?: string
  took?: string
}

export interface BookEntry {
  turn: string
  by: string
  cardId: string
  turnVotes: number
  causoVotes: number
  winner: 'turn' | 'causo' | 'empate'
}

export interface Input {
  kind: 'layer' | 'reveal' | 'swap' | 'causoCard' | 'next'
  layer?: number
  mine?: string | null
  theirs?: string
  cardId?: string
  at?: number
}

export interface MuseumState {
  ranking?: { id: string; votes: number }[]
  showcase?: string[]
  tie?: { candidates: string[]; slots: number } | null
}

export interface Room {
  code: string
  hostId: string
  createdAt: number
  phase: Phase
  players?: Record<string, Player>
  order?: string[]
  turnIndex?: number
  decks?: Record<string, string[]>
  finds?: Record<string, string[]>
  current?: { layer: number; cards: string[]; revealed: number } | null
  timerEndsAt?: number | null
  interrupt?: Interrupt | null
  books?: Record<string, BookEntry> | BookEntry[]
  input?: Record<string, Input>
  votes?: {
    causo?: Record<string, 'turn' | 'causo'>
    museum?: Record<string, string[]>
  }
  steps?: Record<string, string>
  museum?: MuseumState | null
  botSecrets?: Record<string, { type: SecretType; used?: boolean }> | null
}

export const LAYERS = [2100, 2150, 2200, 2300] as const

export const TIMES = {
  interpret: 60_000,
  interruptWindow: 15_000,
  tremExplain: 15_000,
  causoTell: 30_000,
}
