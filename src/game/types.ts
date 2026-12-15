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
}

export type Phase = 'lobby' | 'rules' | 'site' | 'questions' | 'museum' | 'final'

export type Player = { name: string; joinedAt: number; online?: boolean }

export type Wing = 'want' | 'avoid'

/** Ficha open for everyone: who dug it and whether it was dated already. */
export type OpenCard = { id: string; by: string; dated?: boolean }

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
  open?: OpenCard | null
  museum?: Record<string, Wing>
  /** when the last tap was applied (robots wait for quiet moments) */
  lastAct?: number
  expedition?: number
  /** optional line the group writes about the future it wants */
  note?: string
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
    t: '1. Escolham uma camada e cavem',
    txt: 'Quanto mais funda, mais distante e estranho o futuro. Qualquer um pode tocar num achado enterrado. Desenterrem de 3 a 5, no ritmo da conversa.',
  },
  {
    icon: 'c14',
    t: '2. Olhem, conversem, datem',
    txt: 'Leiam a ficha em voz alta e tentem adivinhar o que era. Depois toquem em Carbono 14: ele mostra o sinal real, do seu tempo, que deu origem ao objeto.',
  },
  {
    icon: 'museum',
    t: '3. Imaginem e montem o museu',
    txt: 'Cinco perguntas ajudam a imaginar esse mundo. No fim, arrastem cada achado para uma ala: o futuro que queremos ou o futuro que evitamos. O que cada um quer ou não quer, vocês dizem em voz alta.',
  },
]
