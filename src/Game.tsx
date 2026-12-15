import { useEffect, useMemo, useRef, useState } from 'react'
import {
  claimInterrupt,
  roomUpdate,
  sendInput,
  setupPresence,
  vote,
  watchRoom,
  watchSecret,
  writeSecrets,
  writeStep,
} from './firebase'
import {
  advance,
  allFinds,
  BOT_NAMES,
  botKey,
  botTick,
  arr,
  books,
  CARD_BY_ID,
  deck,
  findsOf,
  hostTick,
  name,
  order,
  pickTie,
  report,
  startGame,
  turnUid,
} from './game/logic'
import type { Room, SecretType } from './game/types'
import { LAYERS } from './game/types'
import { CardBack, CardView } from './components/CardView'
import { Logo, Shovel } from './components/Logo'

export const TEST_MODE = new URLSearchParams(location.search).has('teste')

const TITLES: Record<Room['phase'], string> = {
  lobby: 'Sala de espera',
  tutorial: 'Como jogar',
  chooseLayer: 'Escolha da camada',
  dig: 'Escavação',
  interpret: 'Interpretação',
  interruptWindow: 'Alguém vai aprontar?',
  tremTrocado: 'Trem Trocado!',
  causo: 'Causo!',
  causoVote: 'Qual história vai para os livros?',
  dated: 'Carbono 14',
  museumVote: 'Museu do Futuro',
  museumTiebreak: 'Desempate do museu',
  firstStep: 'O primeiro passo hoje',
  final: 'Encerramento',
}

const SECRET_INFO: Record<SecretType, { title: string; quote: string; text: string }> = {
  trem: {
    title: 'Trem Trocado',
    quote: 'Uai, isso aí veio parar na escavação errada!',
    text: 'Troque um dos seus achados com um dos achados do jogador da vez. Ele tem 15 segundos para explicar como aquele trem foi parar na civilização dele. Se você ainda não escavou nada, o achado trocado vem de uma camada sorteada.',
  },
  causo: {
    title: 'Causo',
    quote: 'Não foi bem assim, não, sô…',
    text: 'Conte a sua versão de para que servia um dos achados do jogador da vez. Todo mundo vota em qual história vai para os livros: a dele ou o seu causo.',
  },
}

function useNow(offset: number) {
  const [now, setNow] = useState(() => Date.now() + offset)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset), 250)
    return () => clearInterval(t)
  }, [offset])
  return now
}

export function Game({ code, uid, offset, onLeave }: { code: string; uid: string; offset: number; onLeave: () => void }) {
  const [room, setRoom] = useState<Room | null | undefined>(undefined)
  const [secret, setSecret] = useState<{ type: SecretType; used?: boolean } | null>(null)
  const [err, setErr] = useState('')
  const roomRef = useRef<Room | null>(null)
  const busy = useRef(false)
  const botSince = useRef<{ key: string; at: number }>({ key: '', at: 0 })
  const now = useNow(offset)
  const serverNow = () => Date.now() + offset

  useEffect(() => watchRoom(code, (r) => { roomRef.current = r; setRoom(r) }, () => setRoom(null)), [code])
  useEffect(() => setupPresence(code, uid), [code, uid])
  const started = room ? room.phase !== 'lobby' : false
  useEffect(() => (started ? watchSecret(code, uid, setSecret) : undefined), [code, uid, started])

  const isHost = !!room && room.hostId === uid

  async function hostApply(u: Record<string, unknown> | null) {
    if (!u) return
    busy.current = true
    try {
      await roomUpdate(code, u)
    } catch (e) {
      console.error(e)
      setErr('Ops, não consegui salvar. Confere a internet.')
    } finally {
      busy.current = false
    }
  }

  // The host's device is the authority: it applies inputs, timers and votes.
  useEffect(() => {
    if (!isHost) return
    const run = () => {
      const r = roomRef.current
      if (!r || busy.current) return
      const t = Date.now() + offset
      const key = botKey(r)
      if (key !== botSince.current.key) botSince.current = { key, at: Date.now() }
      const u = hostTick(r, t) || botTick(r, t, Date.now() - botSince.current.at)
      if (u) hostApply(u)
    }
    run()
    const t = setInterval(run, 300)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, room, offset])

  if (room === undefined) return <Center>Carregando a escavação…</Center>
  if (room === null)
    return (
      <Center>
        <p>Essa sala não existe mais (as salas duram 24 horas).</p>
        <button className="b am" onClick={onLeave}>Voltar ao início</button>
      </Center>
    )
  if (!room.players?.[uid])
    return (
      <Center>
        <p>Você não está nessa sala.</p>
        <button className="b am" onClick={onLeave}>Voltar ao início</button>
      </Center>
    )

  const r = room
  const turn = turnUid(r)
  const myTurn = turn === uid
  const remaining = r.timerEndsAt ? Math.max(0, Math.ceil((r.timerEndsAt - now) / 1000)) : null
  const showAdvance = isHost && r.phase !== 'lobby' && r.phase !== 'final'

  async function start() {
    const { updates, secrets } = startGame(r)
    busy.current = true
    try {
      await writeSecrets(code, secrets)
      await roomUpdate(code, updates)
    } catch (e) {
      console.error(e)
      setErr('Não consegui começar. Tenta de novo.')
    } finally {
      busy.current = false
    }
  }

  const act = (input: Parameters<typeof sendInput>[2]) => sendInput(code, uid, input).catch(() => setErr('Não consegui enviar. Confere a internet.'))

  let title = TITLES[r.phase]
  if (r.phase === 'chooseLayer' || r.phase === 'dig' || r.phase === 'interpret') title = `Vez de ${name(r, turn)}`

  return (
    <div className="game">
      <header className="top">
        <Logo size="small" />
        <div className="top-mid">
          <span className="room-code">Sala {code}</span>
          <h1>{title}</h1>
        </div>
        <div className="top-right">
          {remaining !== null && (
            <span className={`timer ${remaining <= 5 ? 'hot' : ''}`} aria-live="off">
              {remaining}s
            </span>
          )}
          {showAdvance && (
            <button className="b sm am" onClick={() => hostApply(advance(r, serverNow()))} title="Pula o cronômetro ou destrava o jogo">
              Avançar ⏭
            </button>
          )}
        </div>
      </header>
      {r.timerEndsAt && remaining !== null && <TimerBar endsAt={r.timerEndsAt} now={now} phase={r.phase} />}

      <Players room={r} uid={uid} />

      {err && (
        <p className="error banner" role="alert" onClick={() => setErr('')}>
          {err}
        </p>
      )}

      <main className="stage">
        <PhaseView room={r} uid={uid} isHost={isHost} myTurn={myTurn} act={act} start={start} hostApply={hostApply} code={code} onLeave={onLeave} />
      </main>

      {started && secret && r.phase !== 'final' && <Secret room={r} uid={uid} secret={secret} code={code} />}
    </div>
  )
}

function Center({ children }: { children: React.ReactNode }) {
  return (
    <main className="home">
      <div className="home-in">
        <Logo />
        {children}
      </div>
    </main>
  )
}

function TimerBar({ endsAt, now, phase }: { endsAt: number; now: number; phase: string }) {
  const total = phase === 'interpret' ? 60000 : phase === 'causo' ? 30000 : 15000
  const pct = Math.max(0, Math.min(100, ((endsAt - now) / total) * 100))
  return (
    <div className="timerbar" aria-hidden="true">
      <div style={{ width: `${pct}%` }} />
    </div>
  )
}

function Players({ room, uid }: { room: Room; uid: string }) {
  const turn = turnUid(room)
  const ids = order(room).length ? order(room) : Object.keys(room.players || {}).sort((a, b) => room.players![a].joinedAt - room.players![b].joinedAt)
  const inGame = room.phase !== 'lobby'
  return (
    <ul className="players" aria-label="Arqueólogos">
      {ids.map((id) => {
        const p = room.players?.[id]
        if (!p) return null
        const isTurn = inGame && id === turn && ['chooseLayer', 'dig', 'interpret', 'interruptWindow', 'tremTrocado', 'causo', 'causoVote', 'dated'].includes(room.phase)
        return (
          <li key={id} className={`${isTurn ? 'turn' : ''} ${p.online === false ? 'off' : ''}`}>
            <span className="dot" />
            {p.name}
            {id === uid && ' (você)'}
            {id === room.hostId && <em> anfitrião</em>}
            {inGame && <small> · {findsOf(room, id).length} achados</small>}
          </li>
        )
      })}
    </ul>
  )
}

function Waiting({ children }: { children: React.ReactNode }) {
  return <p className="waiting">{children}</p>
}

type PhaseProps = {
  room: Room
  uid: string
  isHost: boolean
  myTurn: boolean
  act: (i: Parameters<typeof sendInput>[2]) => void
  start: () => void
  hostApply: (u: Record<string, unknown> | null) => void
  code: string
  onLeave: () => void
}

function PhaseView(p: PhaseProps) {
  const { room, uid, isHost, myTurn, act } = p
  const turn = turnUid(room)
  const turnName = name(room, turn)
  const cur = room.current
  const it = room.interrupt

  switch (room.phase) {
    case 'lobby': {
      const n = Object.keys(room.players || {}).length
      const link = `${location.origin}/?sala=${room.code}`
      return (
        <section className="center-col">
          <p className="lead">Passa o código pra turma. Cada um abre o mesmo link, toca em Entrar e digita:</p>
          <div className="big-code">{room.code}</div>
          <p className="small">
            Link direto: <a href={link}>{link.replace(/^https?:\/\//, '')}</a>
          </p>
          <p className="lead">{n} de 5 arqueólogos na sala</p>
          {isHost && TEST_MODE && (
            <div className="test-box">
              <b>Modo de teste</b>
              <span>Os robôs jogam sozinhos. Você joga como professor e usa o Avançar quando quiser pular.</span>
              <button
                className="b tq"
                disabled={n >= 5}
                onClick={() => {
                  const used = Object.keys(room.players || {}).filter((u) => u.startsWith('robo-')).length
                  const id = `robo-${used + 1}`
                  p.hostApply({ [`players/${id}`]: { name: BOT_NAMES[used % BOT_NAMES.length], joinedAt: Date.now(), online: true } })
                }}
              >
                + Adicionar robô
              </button>
            </div>
          )}
          {isHost ? (
            <>
              <button className="b am big" disabled={n < 2} onClick={p.start}>
                Começar
              </button>
              {n < 2 && <span className="small">Precisa de pelo menos 2 arqueólogos.</span>}
            </>
          ) : (
            <Waiting>Esperando o anfitrião começar…</Waiting>
          )}
        </section>
      )
    }

    case 'tutorial':
      return (
        <section className="center-col">
          <div className="tuto">
            <div>
              <span className="num">1</span>
              <h3>Escavar e interpretar</h3>
              <p>Na sua vez, escolha uma camada e escave 3 achados. Você tem 60 segundos para contar em voz alta: “Esta civilização usava isso para…”. Depois, o Carbono 14 revela o sinal real de hoje por trás de cada trem.</p>
            </div>
            <div>
              <span className="num">2</span>
              <h3>Aprontar</h3>
              <p>Cada um recebeu em segredo uma carta: Trem Trocado ou Causo. Ela vale uma vez no jogo, na janela “Alguém vai aprontar?”. Só 1 interrupção por turno, e vale quem tocar primeiro.</p>
            </div>
            <div>
              <span className="num">3</span>
              <h3>Museu do Futuro</h3>
              <p>No fim, todo mundo vota nos 3 trens que merecem existir de verdade e escreve o primeiro passo para hoje. Ninguém ganha nem perde: é um jogo cooperativo.</p>
            </div>
          </div>
          {isHost ? (
            <button className="b am big" onClick={() => p.hostApply(advance(room, Date.now()))}>
              Bora!
            </button>
          ) : (
            <Waiting>Quando todo mundo tiver lido, o anfitrião toca em Bora!</Waiting>
          )}
        </section>
      )

    case 'chooseLayer':
      return (
        <section className="center-col">
          <p className="lead">{myTurn ? 'Sua vez! Escolha uma camada para escavar.' : `${turnName} está escolhendo a camada.`}</p>
          <div className="layers">
            {LAYERS.map((l) => {
              const left = deck(room, l).length
              return (
                <button key={l} className="layer" disabled={!myTurn || left < 3} onClick={() => act({ kind: 'layer', layer: l })}>
                  <span className="layer-year">{l}</span>
                  <span className="layer-left">
                    {left} carta{left === 1 ? '' : 's'}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )

    case 'dig':
      if (!cur) return null
      return (
        <section>
          <p className="lead">{myTurn ? 'Toque nas cartas para escavar, uma de cada vez.' : `${turnName} está escavando a camada ${cur.layer}…`}</p>
          <div className="cards">
            {arr(cur.cards).map((id, i) =>
              i < cur.revealed ? (
                <CardView key={id} card={CARD_BY_ID[id]} />
              ) : (
                <CardBack key={id} layer={cur.layer} disabled={!myTurn || i !== cur.revealed} onClick={myTurn && i === cur.revealed ? () => act({ kind: 'reveal' }) : undefined} />
              ),
            )}
          </div>
        </section>
      )

    case 'interpret':
      if (!cur) return null
      return (
        <section>
          <p className="lead prompt">{myTurn ? 'Conta pra turma, em voz alta: “Esta civilização usava isso para…”' : `${turnName} conta para que aquela civilização usava esses 3 trens.`}</p>
          <div className="cards">
            {arr(cur.cards).map((id) => (
              <CardView key={id} card={CARD_BY_ID[id]} />
            ))}
          </div>
        </section>
      )

    case 'interruptWindow':
      return (
        <section className="center-col">
          <div className="alert-big">Alguém vai aprontar?</div>
          <p className="lead">
            {myTurn ? 'Segura aí: os outros podem usar a carta secreta agora.' : 'Se você tem carta secreta, a hora é agora: toque em “Usar agora!”.'}
          </p>
          <Mini room={room} />
        </section>
      )

    case 'tremTrocado':
      return <TremView {...p} />

    case 'causo':
      if (!it || !cur) return null
      return (
        <section>
          <div className="interrupt-banner">
            <b>{name(room, it.by)} usou o Causo!</b> “{SECRET_INFO.causo.quote}”
          </div>
          {it.stage === 'choose' ? (
            it.by === uid ? (
              <>
                <p className="lead">Escolha o achado de {turnName} sobre o qual você vai contar o seu causo.</p>
                <div className="cards">
                  {arr(cur.cards).map((id) => (
                    <CardView key={id} card={CARD_BY_ID[id]} compact onSelect={() => act({ kind: 'causoCard', cardId: id })} badge="Contar causo deste" />
                  ))}
                </div>
              </>
            ) : (
              <Waiting>{name(room, it.by)} está escolhendo o achado…</Waiting>
            )
          ) : (
            <>
              <p className="lead prompt">
                {it.by === uid ? 'Conta o seu causo em voz alta: para que servia esse trem, de verdade?' : `${name(room, it.by)} está contando o causo de “${CARD_BY_ID[it.cardId!]?.nome}”.`}
              </p>
              <div className="cards one">{it.cardId && <CardView card={CARD_BY_ID[it.cardId]} />}</div>
            </>
          )}
        </section>
      )

    case 'causoVote': {
      if (!it) return null
      const mine = room.votes?.causo?.[uid]
      const count = Object.keys(room.votes?.causo || {}).length
      return (
        <section className="center-col">
          <p className="lead">Sobre “{CARD_BY_ID[it.cardId!]?.nome}”, qual história vai para os livros?</p>
          <div className="vote-row">
            <button className={`b vote ${mine === 'turn' ? 'chosen' : ''}`} onClick={() => vote(p.code, 'causo', uid, 'turn')}>
              A versão de {turnName}
            </button>
            <button className={`b vote ${mine === 'causo' ? 'chosen' : ''}`} onClick={() => vote(p.code, 'causo', uid, 'causo')}>
              O causo de {name(room, it.by)}
            </button>
          </div>
          <p className="small">
            {count} de {order(room).length} votaram{mine ? '. Você pode mudar o voto até todo mundo votar.' : '.'}
          </p>
        </section>
      )
    }

    case 'dated': {
      if (!cur) return null
      const book = books(room).find((b) => b.turn === turn && b.cardId && cur.cards.includes(b.cardId))
      const last = (room.turnIndex ?? 0) + 1 >= order(room).length
      return (
        <section>
          {it?.type === 'trem' && it.gave && it.took && (
            <div className="interrupt-banner">
              Trem Trocado: “{CARD_BY_ID[it.took]?.nome}” foi para {name(room, it.by)}, e “{CARD_BY_ID[it.gave]?.nome}” veio parar aqui.
            </div>
          )}
          {book && (
            <div className="interrupt-banner">
              Causo de {name(room, book.by)}: {book.winner === 'empate' ? `empate (${book.turnVotes} x ${book.causoVotes}).` : `foi para os livros ${book.winner === 'turn' ? `a versão de ${turnName}` : `o causo de ${name(room, book.by)}`} (${book.turnVotes} x ${book.causoVotes}).`}
            </div>
          )}
          <p className="lead">Toque em Datar em cada achado para ver o Carbono 14.</p>
          <div className="cards">
            {arr(cur.cards).map((id) => (
              <CardView key={id} card={CARD_BY_ID[id]} canDate />
            ))}
          </div>
          <div className="center-col">
            {myTurn || isHost ? (
              <button className="b am big" onClick={() => (myTurn ? act({ kind: 'next' }) : p.hostApply(advance(room, Date.now())))}>
                {last ? 'Ir para o Museu do Futuro' : 'Próximo arqueólogo'}
              </button>
            ) : (
              <Waiting>Quando todos tiverem datado, {turnName} passa a vez.</Waiting>
            )}
          </div>
        </section>
      )
    }

    case 'museumVote':
      return <MuseumVote {...p} />

    case 'museumTiebreak': {
      const tie = room.museum?.tie
      const sure = arr(room.museum?.showcase)
      return (
        <section>
          <p className="lead">
            Deu empate! {isHost ? `Você é o anfitrião: escolha ${tie?.slots === 1 ? 'qual achado vai' : `os ${tie?.slots} achados que vão`} para a vitrine.` : 'O anfitrião está desempatando…'}
          </p>
          {sure.length > 0 && <p className="small">Já garantidos: {sure.map((id) => CARD_BY_ID[id]?.nome).join(', ')}</p>}
          <div className="gallery">
            {arr(tie?.candidates).map((id) => (
              <CardView key={id} card={CARD_BY_ID[id]} compact onSelect={isHost ? () => p.hostApply(pickTie(room, id)) : undefined} badge={isHost ? 'Escolher' : undefined} />
            ))}
          </div>
        </section>
      )
    }

    case 'firstStep':
      return <FirstStep {...p} />

    case 'final':
      return <Final {...p} />
  }
}

function Mini({ room }: { room: Room }) {
  const cur = room.current
  if (!cur) return null
  return (
    <div className="mini-row">
      {arr(cur.cards).map((id) => (
        <span key={id} className="mini">
          #{id} {CARD_BY_ID[id]?.nome}
        </span>
      ))}
    </div>
  )
}

function TremView({ room, uid, act }: PhaseProps) {
  const it = room.interrupt
  const cur = room.current
  const [mine, setMine] = useState<string | null>(null)
  const [theirs, setTheirs] = useState<string | null>(null)
  if (!it || !cur) return null
  const turn = turnUid(room)
  const turnName = name(room, turn)
  const myFinds = findsOf(room, uid)
  const header = (
    <div className="interrupt-banner">
      <b>{name(room, it.by)} usou o Trem Trocado!</b> “{SECRET_INFO.trem.quote}”
    </div>
  )
  if (it.stage === 'choose') {
    if (it.by !== uid)
      return (
        <section>
          {header}
          <Waiting>{name(room, it.by)} está escolhendo qual trem trocar…</Waiting>
        </section>
      )
    return (
      <section>
        {header}
        <p className="lead">1. Escolha um achado de {turnName}:</p>
        <div className="gallery">
          {arr(cur.cards).map((id) => (
            <CardView key={id} card={CARD_BY_ID[id]} compact selected={theirs === id} onSelect={() => setTheirs(id)} badge={theirs === id ? 'Esse!' : undefined} />
          ))}
        </div>
        {myFinds.length > 0 ? (
          <>
            <p className="lead">2. Escolha um achado seu para mandar no lugar:</p>
            <div className="gallery">
              {myFinds.map((id) => (
                <CardView key={id} card={CARD_BY_ID[id]} compact selected={mine === id} onSelect={() => setMine(id)} badge={mine === id ? 'Esse!' : undefined} />
              ))}
            </div>
          </>
        ) : (
          <p className="small">Você ainda não escavou nada: o achado que vai no lugar vem de uma camada sorteada.</p>
        )}
        <div className="center-col">
          <button className="b am big" disabled={!theirs || (myFinds.length > 0 && !mine)} onClick={() => act({ kind: 'swap', theirs: theirs!, mine })}>
            Trocar!
          </button>
        </div>
      </section>
    )
  }
  return (
    <section>
      {header}
      <p className="lead prompt">
        {turn === uid
          ? `Você tem 15 segundos para explicar como “${CARD_BY_ID[it.gave!]?.nome}” foi parar na sua civilização!`
          : `${turnName} tem 15 segundos para explicar como “${CARD_BY_ID[it.gave!]?.nome}” foi parar na civilização que escavou.`}
      </p>
      <div className="cards one">{it.gave && <CardView card={CARD_BY_ID[it.gave]} />}</div>
      <p className="small center">“{CARD_BY_ID[it.took!]?.nome}” foi para os achados de {name(room, it.by)}.</p>
    </section>
  )
}

function MuseumVote({ room, uid, code }: PhaseProps) {
  const submitted = arr(room.votes?.museum?.[uid] as string[] | undefined)
  const [sel, setSel] = useState<string[]>(submitted)
  const [editing, setEditing] = useState(submitted.length === 0)
  const finds = allFinds(room)
  const count = Object.keys(room.votes?.museum || {}).length
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 3 ? s : [...s, id]))
  return (
    <section>
      <p className="lead">Todos os achados da escavação estão na galeria. Quais 3 trens merecem existir de verdade?</p>
      <p className="small">
        Escolha até 3. {count} de {order(room).length} já votaram. Os 3 mais votados viram as vitrines; o anfitrião desempata.
      </p>
      <div className="gallery">
        {finds.map(({ id, uid: owner }) => (
          <CardView
            key={id}
            card={CARD_BY_ID[id]}
            compact
            selected={sel.includes(id)}
            onSelect={editing ? () => toggle(id) : undefined}
            badge={sel.includes(id) ? '★ meu voto' : `de ${name(room, owner)}`}
          />
        ))}
      </div>
      <div className="center-col sticky-actions">
        {editing ? (
          <button
            className="b am big"
            disabled={sel.length === 0}
            onClick={() => {
              vote(code, 'museum', uid, sel)
              setEditing(false)
            }}
          >
            Votar ({sel.length}/3)
          </button>
        ) : (
          <>
            <Waiting>Voto registrado! Esperando o resto da turma…</Waiting>
            <button className="b ghost" onClick={() => setEditing(true)}>
              Mudar voto
            </button>
          </>
        )}
      </div>
    </section>
  )
}

function Showcase({ room }: { room: Room }) {
  const ranking = arr(room.museum?.ranking)
  return (
    <div className="cards showcase">
      {arr(room.museum?.showcase).map((id, i) => {
        const v = ranking.find((r) => r.id === id)?.votes ?? 0
        return (
          <div key={id} className="vitrine">
            <div className="vitrine-label">
              Vitrine {i + 1} · {v} voto{v === 1 ? '' : 's'}
            </div>
            <CardView card={CARD_BY_ID[id]} dated />
          </div>
        )
      })}
    </div>
  )
}

function FirstStep({ room, uid, code }: PhaseProps) {
  const saved = room.steps?.[uid] || ''
  const [text, setText] = useState(saved)
  const count = Object.values(room.steps || {}).filter((s) => s && s.trim()).length
  return (
    <section>
      <p className="lead">As vitrines do Museu do Futuro:</p>
      <Showcase room={room} />
      <div className="step-box">
        <label>
          <b>O primeiro passo hoje.</b> Escreva uma frase sobre o que você pode fazer em 2026 para que esse futuro aconteça ou seja evitado.
          <textarea maxLength={280} rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ainda este ano, eu vou…" />
        </label>
        <div className="row">
          <button className="b am" disabled={!text.trim() || text.trim() === saved.trim()} onClick={() => writeStep(code, uid, text.trim())}>
            {saved ? 'Atualizar' : 'Enviar'}
          </button>
          <span className="small">
            {count} de {order(room).length} já escreveram.
          </span>
        </div>
      </div>
    </section>
  )
}

function Final({ room, onLeave }: PhaseProps) {
  const [copied, setCopied] = useState(false)
  const text = useMemo(() => report(room), [room])
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }
  return (
    <section>
      <p className="lead">Escavação encerrada! Estes são os trens que a turma quer ver existindo de verdade:</p>
      <Showcase room={room} />
      <h2 className="sec-title">O primeiro passo hoje</h2>
      <ul className="steps">
        {order(room).map((u) => (
          <li key={u}>
            <b>{name(room, u)}:</b> {(room.steps?.[u] || '').trim() || <em>não escreveu</em>}
          </li>
        ))}
      </ul>
      <div className="center-col">
        <button className="b tq-fill big" onClick={copy}>
          {copied ? 'Copiado!' : 'Copiar relatório'}
        </button>
        <button className="b ghost" onClick={onLeave}>
          Nova escavação
        </button>
      </div>
    </section>
  )
}

function Secret({ room, uid, secret, code }: { room: Room; uid: string; secret: { type: SecretType; used?: boolean }; code: string }) {
  const [open, setOpen] = useState(false)
  const [trying, setTrying] = useState(false)
  const [msg, setMsg] = useState('')
  const info = SECRET_INFO[secret.type]
  const canUse = room.phase === 'interruptWindow' && !secret.used && turnUid(room) !== uid && !room.interrupt
  useEffect(() => {
    if (room.phase !== 'interruptWindow') setMsg('')
  }, [room.phase])
  async function use() {
    setTrying(true)
    const ok = await claimInterrupt(code, uid, secret.type)
    setTrying(false)
    if (!ok) setMsg('Alguém foi mais rápido, sô! Guarda a carta para outra vez.')
  }
  return (
    <aside className={`secret ${canUse ? 'ready' : ''} ${open ? 'open' : ''}`}>
      <button className="secret-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Shovel size={22} />
        <span>
          <small>Sua carta secreta</small>
          {info.title}
        </span>
      </button>
      {open && (
        <div className="secret-body">
          <p className="quote">“{info.quote}”</p>
          <p>{info.text}</p>
        </div>
      )}
      {secret.used ? (
        <span className="secret-used">Já usada</span>
      ) : (
        <button className="b am sm use" disabled={!canUse || trying} onClick={use}>
          Usar agora!
        </button>
      )}
      {msg && <p className="secret-msg">{msg}</p>}
    </aside>
  )
}
