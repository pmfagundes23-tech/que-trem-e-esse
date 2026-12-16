export type Layer = 2100 | 2200 | 2300 | 2500

export type Card = {
  id: string
  nome: string
  camada: Layer
  area: string
  oQueE: string
  comoFuncionava: string
  pista: string
  sinal: string
  fonteNome: string
  fonteUrl: string
  ano: number | null
  imagem: string
  /** what the lab thinks it was: shown in the C14 report, after the group's guess */
  oQueEra?: string
  /** short line about the world this find comes from; the museum stitches these into the group's text */
  frase: string
}

export type Phase = 'lobby' | 'rules' | 'site' | 'questions' | 'museum' | 'final'

export type Player = { name: string; joinedAt: number; online?: boolean }

export type Wing = 'want' | 'avoid' | 'dispute'

export const PLAQUE_START: Record<Wing, string> = {
  want: 'Neste futuro, vive-se assim:',
  avoid: 'Neste futuro, vive-se assim:',
  dispute: 'Aqui não concordamos, porque',
}

export const WING_NAMES: Record<Wing, string> = {
  want: 'Futuro desejado',
  avoid: 'Futuro a evitar',
  dispute: 'Em disputa',
}

/** Ficha open for everyone: who dug it and whether it was dated already. */
export type OpenCard = { id: string; by: string; dated?: boolean; reader?: string }

export type Input =
  | { kind: 'next'; phase: Phase; step: number }
  | { kind: 'back'; phase: Phase; step: number }
  | { kind: 'layer'; layer: Layer }
  | { kind: 'dig'; id: string }
  | { kind: 'date'; id: string }
  | { kind: 'close' }
  | { kind: 'reopen'; id: string }
  | { kind: 'place'; id: string; wing: Wing | null }
  | { kind: 'again' }
  | { kind: 'restart' }
  | { kind: 'note'; text: string }
  | { kind: 'plaque'; wing: Wing; text: string }
  | { kind: 'vote'; id: string; wing: 'want' | 'avoid' }
  | { kind: 'reveal' }
  | { kind: 'nextVote' }
  | { kind: 'closeVote'; id: string }
  | { kind: 'more' }

export type SentInput = Input & { n: string; at: number }

export type Room = {
  code: string
  hostId: string
  createdAt: number
  phase: Phase
  step?: number
  players?: Record<string, Player>
  input?: Record<string, SentInput>
  seen?: Record<string, string>
  layer?: Layer | null
  /** shuffled card ids per layer, so every expedition has a different soil */
  sites?: Record<string, string[]>
  dug?: string[]
  dugBy?: Record<string, string>
  /** who was drawn to read each ficha aloud */
  readBy?: Record<string, string>
  open?: OpenCard | null
  museum?: Record<string, Wing>
  /** when the last tap was applied (robots wait for quiet moments) */
  lastAct?: number
  expedition?: number
  /** the exhibition title the group writes (required to inaugurate) */
  note?: string
  /** the little plaque the group writes under each wing that has finds */
  plaques?: Partial<Record<Wing, string>>
  /** secret votes in the museum: card id -> player -> wing */
  ballots?: Record<string, Record<string, 'want' | 'avoid'>>
  /** the find whose votes are on screen right now (everyone sees them at once) */
  reveal?: string | null
  /** soft timer: when the current countdown started, and what it is for (card:ID, q:N, museum) */
  timerAt?: number
  timerKey?: string
}

export const LAYERS: Layer[] = [2100, 2200, 2300, 2500]

export const LAYER_INFO: Record<Layer, { nota: string; texto: string }> = {
  2100: {
    nota: 'já existe hoje, só precisa se espalhar',
    texto: 'Os objetos desta camada nasceram de coisas que já são produto ou prática no seu tempo. Só faltou virarem rotina.',
  },
  2200: {
    nota: 'pede infraestrutura nova ou outro clima',
    texto: 'Aqui o mundo precisou construir muita coisa nova, ou o clima mudou o bastante para tudo se reorganizar.',
  },
  2300: {
    nota: 'muda instituições ou o corpo humano',
    texto: 'Para estes objetos existirem, mudaram as leis, os governos, a medicina ou o próprio corpo das pessoas.',
  },
  2500: {
    nota: 'a sociedade se reorganiza em volta dele',
    texto: 'A camada mais funda. Aqui a vida inteira gira em torno do objeto: poder, memória, nascimento, tempo de vida.',
  },
}

export const MIN_FINDS = 3
export const MAX_FINDS = 5
export const MIN_PLAYERS = 2

/** Soft timer, in seconds: it only warns, nothing locks. */
export const TIMER_SEC = { card: 45, question: 45, museum: 120, talk: 45 }
export const MAX_PLAYERS = 5

export const QUESTIONS: { t: string; dica: string }[] = [
  {
    t: 'Como vivia a gente que usava essas coisas?',
    dica: 'Imaginem um dia comum de quem tinha esses objetos em casa. O que fazia de manhã? Com quem conversava?',
  },
  {
    t: 'O que aconteceu antes para o mundo chegar aqui?',
    dica: 'Voltem do achado até o seu tempo. Que passos, decisões ou acidentes vieram no caminho?',
  },
  {
    t: 'Quem ganha e quem perde nesse futuro?',
    dica: 'Tem alguém que ficou de fora? Quem manda nesses objetos? Pensem também em bichos, rios e florestas.',
  },
  {
    t: 'Vocês gostariam de viver nesse futuro?',
    dica: 'Cada um responde por si. Não precisa haver acordo: discordar também é um achado.',
  },
  {
    t: 'O que vocês fariam hoje para chegar lá, ou para evitar?',
    dica: 'Um passo pequeno, que caberia na semana que vem. Quem faria? Onde?',
  },
]

export const RULES: { t: string; txt: string; icon: 'dig' | 'c14' | 'museum' }[] = [
  {
    icon: 'dig',
    t: '1. Escolham uma camada; cada um vira um achado',
    txt: 'Quanto mais funda a camada, mais distante e estranho o futuro. O grupo cava numa camada só. Cada arqueólogo vira um achado na sua vez (de 3 a 5 no total), e quem virou lê a ficha.',
  },
  {
    icon: 'c14',
    t: '2. A cada achado, discutam o cenário',
    txt: 'Quem virou lê a ficha em voz alta. Discutam: que trem é esse, como vivia quem usava, o que aconteceu antes. Um cronômetro de 45 segundos ajuda no ritmo, mas não trava nada. Depois mandem pro laboratório: o C14 entrega o sinal de hoje que deu origem ao achado.',
  },
  {
    icon: 'museum',
    t: '3. Decidam juntos o futuro de cada achado',
    txt: 'Depois de cinco perguntas para imaginar esse mundo, cada achado vai para uma ala do museu: Futuro desejado ou Futuro a evitar. Para cada achado, cada um vota em segredo no celular, e os votos aparecem todos de uma vez: 1, 2, 3, já! Todo mundo igual, o achado vai direto para a ala. Deu diferença? Conversem por 45 segundos: quem votou diferente defende, e qualquer um pode trocar o voto. No fim vale a maioria; empate vai para Em disputa. Se quiserem, deem um título à exposição e inaugurem.',
  },
]
