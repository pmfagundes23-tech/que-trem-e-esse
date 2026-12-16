import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import QRCode from 'qrcode'
import { roomUpdate, sendInput, setupPresence, watchRoom } from './firebase'
import { botTick, botsIn, canAdvance, CARD_BY_ID, dugOf, hostTick, isBot, name, newBot, playersByJoin, report, targetFinds, timerSeconds, turnOf, voteTarget } from './game/logic'
import {
  LAYERS,
  MAX_PLAYERS,
  QUESTIONS,
  RULES,
  type Input,
  type Room,
  type Wing,
  WING_NAMES,
  PLAQUE_START,
} from './game/types'
import { Hat, Logo, Shovel } from './components/Logo'
import { Ficha, FichaEnterrada, MiniCard } from './components/Ficha'
import { setSound, sfx, soundOn, startMusic } from './audio'

const TEST_MODE = new URLSearchParams(location.search).has('teste')
const COLORS = ['#F2A541', '#3FC1C9', '#e58f7a', '#b8c98a', '#c9a7e8']

type Props = { code: string; uid: string; offset: number; onLeave: () => void }

export function Game({ code, uid, offset, onLeave }: Props) {
  const [room, setRoom] = useState<Room | null>(null)
  const [missing, setMissing] = useState(false)
  const [err, setErr] = useState('')
  const [sound, setSoundState] = useState(soundOn())
  const busy = useRef(false)
  const roomRef = useRef<Room | null>(null)

  useEffect(
    () =>
      watchRoom(
        code,
        (r) => {
          roomRef.current = r
          setRoom(r)
          setMissing(!r)
        },
        () => setErr('Perdi a conexão com a sala. Recarregue a página.'),
      ),
    [code],
  )
  useEffect(() => setupPresence(code, uid), [code, uid])

  const isHost = room?.hostId === uid
  const now = () => Date.now() + offset

  // Host device runs the game: applies taps and moves the robots.
  useEffect(() => {
    if (!isHost) return
    const run = async () => {
      const r = roomRef.current
      if (!r || busy.current) return
      const u = hostTick(r, now()) || botTick(r, now())
      if (!u) return
      busy.current = true
      try {
        await roomUpdate(code, u)
      } catch (e) {
        console.error(e)
      } finally {
        busy.current = false
      }
    }
    run()
    const t = setInterval(run, 400)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, code, room])

  // Sounds follow what happens in the room, on every device.
  const prev = useRef<Room | null>(null)
  useEffect(() => {
    const p = prev.current
    prev.current = room
    if (!p || !room) return
    if (room.open?.id && room.open.id !== p.open?.id && !room.open.dated) {
      sfx('dig')
      setTimeout(() => sfx('reveal'), 300)
    }
    if (room.open?.dated && !p.open?.dated && room.open.id === p.open?.id) sfx('c14')
    if (room.reveal && room.reveal !== p.reveal) sfx('c14')
    else if (JSON.stringify(room.museum || {}) !== JSON.stringify(p.museum || {})) sfx('place')
    if (room.phase !== p.phase || room.step !== p.step) sfx('tap')
  }, [room])

  if (missing) {
    return (
      <main className="home">
        <div className="home-in">
          <Logo />
          <p>Essa sala não existe mais.</p>
          <button className="b am" onClick={onLeave}>
            Voltar ao início
          </button>
        </div>
      </main>
    )
  }
  if (!room) return <main className="home"><p className="waiting">Abrindo a escavação…</p></main>
  if (!['lobby', 'rules', 'site', 'questions', 'museum', 'final'].includes(room.phase) || !room.sites) {
    return (
      <main className="home">
        <div className="home-in">
          <Logo />
          <p>Essa sala é de uma versão antiga do jogo.</p>
          <button className="b am" onClick={onLeave}>
            Começar do zero
          </button>
        </div>
      </main>
    )
  }

  const send = (inp: Input) => {
    startMusicIfOn()
    sendInput(code, uid, inp).catch(() => setErr('Não consegui enviar. Confira a internet.'))
  }
  const startMusicIfOn = () => {
    if (soundOn()) startMusic()
  }
  const toggleSound = () => {
    const on = !sound
    setSound(on)
    setSoundState(on)
  }

  return (
    <div className={`game ph-${room.phase}`} onPointerDown={startMusicIfOn}>
      <Header room={room} uid={uid} sound={sound} onSound={toggleSound} onLeave={onLeave} onRestart={() => send({ kind: 'restart' })} />
      {err && (
        <p className="error banner" onClick={() => setErr('')}>
          {err}
        </p>
      )}
      <main className="stage">
        {room.phase === 'lobby' && <Lobby room={room} uid={uid} isHost={isHost} now={now} />}
        {room.phase === 'rules' && <Rules step={room.step || 0} />}
        {room.phase === 'site' && <Site room={room} uid={uid} send={send} timer={<Timer room={room} isHost={isHost} now={now} send={send} />} />}
        {room.phase === 'questions' && <Questions room={room} timer={<Timer room={room} isHost={isHost} now={now} send={send} />} />}
        {room.phase === 'museum' && <Museum room={room} uid={uid} isHost={isHost} send={send} timer={<Timer room={room} isHost={isHost} now={now} send={send} />} />}
        {room.phase === 'final' && <Final room={room} isHost={isHost} onLeave={onLeave} />}
      </main>
      <BottomBar room={room} uid={uid} isHost={isHost} send={send} />
    </div>
  )
}

function Header({
  room,
  uid,
  sound,
  onSound,
  onLeave,
  onRestart,
}: {
  room: Room
  uid: string
  sound: boolean
  onSound: () => void
  onLeave: () => void
  onRestart: () => void
}) {
  const players = playersByJoin(room)
  const [ask, setAsk] = useState(false)
  return (
    <header className="top">
      <Logo size="small" />
      <div className="top-mid">
        <span className="dept">Museu do Futuro · Departamento de Escavações</span>
      </div>
      <div className="avatars" aria-label="Arqueólogos na sala">
        {players.map(([id, p], i) => (
          <span
            key={id}
            title={`${p.name}${id === room.hostId ? ' (líder da expedição)' : ''}${p.online === false ? ' (fora do ar)' : ''}`}
            className={`av ${p.online === false && !isBot(id) ? 'off' : ''} ${id === uid ? 'me' : ''}`}
            style={{ background: COLORS[i % COLORS.length] }}
          >
            {isBot(id) ? '🤖' : p.name.trim()[0]?.toUpperCase()}
            {id === room.hostId && (
              <span className="av-hat">
                <Hat size={24} />
              </span>
            )}
          </span>
        ))}
      </div>
      <span className="room-code">sala {room.code}</span>
      {room.phase !== 'lobby' && room.phase !== 'final' && (
        <button className="b sm ghost restart" onClick={() => setAsk(true)}>
          ↺ Recomeçar
        </button>
      )}
      {/* On <body>: the header's blur would trap a fixed overlay inside the header box. */}
      {ask && createPortal(
        <div className="overlay" onClick={() => setAsk(false)}>
          <div className="confirm" onClick={(e) => e.stopPropagation()}>
            <h2>Recomeçar a escavação?</h2>
            <p>O solo é embaralhado de novo e o museu fica vazio. A equipe continua a mesma.</p>
            <div className="btns">
              <button className="b ghost" onClick={() => setAsk(false)}>
                Continuar onde estamos
              </button>
              <button
                className="b am"
                onClick={() => {
                  setAsk(false)
                  onRestart()
                }}
              >
                Recomeçar
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
      <button className="icon-btn" onClick={onSound} aria-label={sound ? 'Desligar o som' : 'Ligar o som'} title={sound ? 'Som ligado' : 'Som desligado'}>
        {sound ? '♪' : '♪̸'}
        <span className="sr">{sound ? 'Som ligado' : 'Som desligado'}</span>
      </button>
      <button className="b sm ghost restart" onClick={onLeave} title="Sair da sala e voltar ao início">
        Sair
      </button>
    </header>
  )
}

// ---------- soft timer: only warns, never locks ----------

function Timer({ room, isHost, now, send }: { room: Room; isHost: boolean; now: () => number; send: (i: Input) => void }) {
  const key = room.timerKey || ''
  const total = timerSeconds(key)
  const [, tick] = useState(0)
  const warned = useRef('')
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 500)
    return () => clearInterval(t)
  }, [])
  if (!key || !total || !room.timerAt) return null
  const left = Math.max(0, Math.ceil(total - (now() - room.timerAt) / 1000))
  const out = left === 0
  if (out && warned.current !== key + room.timerAt) {
    warned.current = key + room.timerAt
    sfx('tap')
    // end of the talk over a find: the host's device closes the vote (majority wins)
    if (isHost && key.startsWith('talk:')) send({ kind: 'closeVote', id: key.slice(5) })
  }
  const mm = Math.floor(left / 60)
  const ss = String(left % 60).padStart(2, '0')
  return (
    <div className={`timer ${out ? 'out' : left <= 10 ? 'low' : ''}`} role="timer" aria-live="off">
      <span className="timer-clock">⏱ {mm}:{ss}</span>
      <span className="timer-txt">{out
          ? key === 'museum'
            ? 'Tempo! Fechem a decisão quando puderem.'
            : key.startsWith('talk:')
              ? 'Tempo! Vale a maioria.'
              : 'Tempo! Sigam quando quiserem.'
          : key.startsWith('talk:')
            ? 'conversa: dá para trocar o voto'
            : 'tempo de conversa'}</span>
      {isHost && (
        <button className="b sm ghost" onClick={() => send({ kind: 'more' })}>
          +30 s
        </button>
      )}
    </div>
  )
}

// ---------- bottom bar: Avançar always in the same place ----------

function BottomBar({ room, uid, isHost, send }: { room: Room; uid: string; isHost: boolean; send: (i: Input) => void }) {
  const step = room.step || 0
  const adv = canAdvance(room)
  const phase = room.phase
  if (phase === 'final') return null
  let label = 'Avançar'
  if (phase === 'lobby') label = 'Começar a expedição'
  if (phase === 'rules' && step === RULES.length - 1) label = 'Ir para o sítio'
  if (phase === 'site') label = 'Terminar escavação'
  if (phase === 'questions' && step === QUESTIONS.length - 1) label = 'Montar o museu'
  if (phase === 'museum') label = 'Inaugurar a exposição'
  const canBack = (phase === 'rules' && step > 0) || (phase === 'site' && !room.open) || phase === 'questions' || phase === 'museum'
  const lobbyGuest = phase === 'lobby' && !isHost
  const dots =
    phase === 'rules' ? RULES.length : phase === 'questions' ? QUESTIONS.length : 0
  return (
    <footer className="bottom">
      <div className="bottom-in">
        {canBack ? (
          <button className="b ghost" onClick={() => send({ kind: 'back', phase, step })}>
            ← Voltar
          </button>
        ) : (
          <span />
        )}
        <div className="bottom-mid">
          {dots > 0 && (
            <div className="dots" aria-label={`Passo ${step + 1} de ${dots}`}>
              {Array.from({ length: dots }, (_, i) => (
                <i key={i} className={i === step ? 'on' : i < step ? 'done' : ''} />
              ))}
            </div>
          )}
          {!adv.ok && adv.why && <span className="why">{adv.why}</span>}
          {lobbyGuest && adv.ok && <span className="why">Esperando {name(room, room.hostId)} começar</span>}
        </div>
        <button
          className="b am big next"
          disabled={!adv.ok || lobbyGuest}
          onClick={() => send({ kind: 'next', phase, step })}
          data-uid={uid}
        >
          {label} →
        </button>
      </div>
    </footer>
  )
}

// ---------- lobby ----------

function Lobby({ room, uid, isHost, now }: { room: Room; uid: string; isHost: boolean; now: () => number }) {
  const link = `${location.origin}/?sala=${room.code}`
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    QRCode.toDataURL(link, { margin: 1, width: 360, color: { dark: '#14161A', light: '#EDE6D8' } }).then(setQr).catch(() => {})
  }, [link])
  const players = playersByJoin(room)
  const full = players.length >= MAX_PLAYERS
  return (
    <section className="lobby">
      <div className="lobby-invite">
        <p className="kicker">Convoquem a equipe</p>
        <h1>Sala {room.code}</h1>
        <p>Quem estiver no celular aponta a câmera para o código. Quem estiver no computador abre o link. Só precisa digitar o nome.</p>
        {qr && <img className="qr" src={qr} alt={`QR code para entrar na sala ${room.code}`} width={200} height={200} />}
        <div className="linkbox">
          <code>{link.replace(/^https?:\/\//, '')}</code>
          <button
            className="b sm tq"
            onClick={() => {
              navigator.clipboard?.writeText(link).then(() => {
                setCopied(true)
                setTimeout(() => setCopied(false), 2000)
              })
            }}
          >
            {copied ? 'Copiado!' : 'Copiar link'}
          </button>
        </div>
      </div>
      <div className="lobby-team">
        <p className="kicker">
          Arqueólogos na sala · {players.length} de {MAX_PLAYERS}
        </p>
        <ul className="team">
          {players.map(([id, p], i) => (
            <li key={id} className={p.online === false && !isBot(id) ? 'off' : ''}>
              <span className="av" style={{ background: COLORS[i % COLORS.length] }}>
                {isBot(id) ? '🤖' : p.name.trim()[0]?.toUpperCase()}
                {id === room.hostId && (
                  <span className="av-hat">
                    <Hat size={24} />
                  </span>
                )}
              </span>
              <b>{p.name}</b>
              {id === room.hostId && <em>líder da expedição</em>}
              {id === uid && <small>você</small>}
            </li>
          ))}
          {Array.from({ length: Math.max(0, 2 - players.length) }, (_, i) => (
            <li key={`e${i}`} className="empty">
              esperando alguém…
            </li>
          ))}
        </ul>
        {isHost && (
          <p className="small">Você é o líder da expedição: ganha o chapéu, começa a partida, cava primeiro e pode dar mais tempo no cronômetro. Cada um vira um achado na sua vez; o resto é conversa por voz.</p>
        )}
        {TEST_MODE && isHost && (
          <div className="test-box">
            <b>Modo de teste</b>
            <p className="small">Robôs entram na sala e, quando ninguém mexe por alguns segundos, escolhem camada, cavam, datam e põem achados no museu.</p>
            <button
              className="b sm ghost"
              disabled={full}
              onClick={() => {
                const u = newBot(room, now())
                if (u) roomUpdate(room.code, u)
              }}
            >
              + Adicionar robô {botsIn(room).length ? `(${botsIn(room).length})` : ''}
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

// ---------- rules ----------

export function RuleArt({ kind }: { kind: 'dig' | 'c14' | 'museum' }) {
  if (kind === 'dig')
    return (
      <svg viewBox="0 0 240 160" className="rule-art" aria-hidden="true">
        <rect x="0" y="30" width="240" height="40" fill="#5a4330" />
        <rect x="0" y="70" width="240" height="30" fill="#4a3627" />
        <rect x="0" y="100" width="240" height="30" fill="#3a2a1f" />
        <rect x="0" y="130" width="240" height="30" fill="#271c15" />
        <path d="M0 30 Q60 24 120 30 T240 30" stroke="#6f8a4a" strokeWidth="4" fill="none" />
        <rect x="40" y="76" width="22" height="18" rx="3" fill="none" stroke="#F2A541" strokeDasharray="3 2" strokeWidth="2" />
        <rect x="120" y="105" width="22" height="18" rx="3" fill="none" stroke="#ede6d8" opacity=".4" strokeWidth="1.5" />
        <rect x="180" y="136" width="22" height="18" rx="3" fill="none" stroke="#ede6d8" opacity=".4" strokeWidth="1.5" />
        <g transform="translate(150 -6) rotate(25)">
          <path d="M14 30 C14 10 46 8 46 30 C46 44 30 44 30 58 L30 68" fill="none" stroke="#F2A541" strokeWidth="6" strokeLinecap="round" />
          <path d="M20 68 H40 L39 80 Q30 92 21 80 Z" fill="#3FC1C9" />
        </g>
      </svg>
    )
  if (kind === 'c14')
    return (
      <svg viewBox="0 0 240 160" className="rule-art" aria-hidden="true">
        <rect x="60" y="14" width="120" height="132" rx="10" fill="#1b1d22" stroke="#3A3F47" strokeWidth="2" />
        <rect x="72" y="26" width="96" height="60" rx="4" fill="#2a2e35" />
        <rect x="72" y="52" width="96" height="3" fill="#3FC1C9">
          <animate attributeName="y" values="28;82;28" dur="2.4s" repeatCount="indefinite" />
        </rect>
        <rect x="72" y="96" width="70" height="6" rx="3" fill="#ede6d8" opacity=".5" />
        <rect x="72" y="110" width="90" height="6" rx="3" fill="#ede6d8" opacity=".3" />
        <text x="72" y="134" fontFamily="IBM Plex Mono" fontSize="11" fill="#3FC1C9">C14 · 2024</text>
      </svg>
    )
  return (
    <svg viewBox="0 0 240 160" className="rule-art" aria-hidden="true">
      <rect x="10" y="20" width="100" height="120" rx="10" fill="rgba(63,193,201,.1)" stroke="#3FC1C9" strokeWidth="2" />
      <rect x="130" y="20" width="100" height="120" rx="10" fill="rgba(229,143,122,.1)" stroke="#e58f7a" strokeWidth="2" />
      <text x="60" y="40" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="11" fill="#3FC1C9">desejado</text>
      <text x="180" y="40" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="11" fill="#e58f7a">a evitar</text>
      <rect x="35" y="58" width="50" height="34" rx="4" fill="#3A3F47" />
      <rect x="155" y="58" width="50" height="34" rx="4" fill="#3A3F47" />
      <rect x="95" y="96" width="50" height="34" rx="4" fill="#3A3F47" stroke="#F2A541" strokeWidth="2" transform="rotate(-8 120 113)">
        <animateTransform attributeName="transform" type="translate" values="0 0; -40 -4; 0 0" dur="3s" repeatCount="indefinite" additive="sum" />
      </rect>
    </svg>
  )
}

function Rules({ step }: { step: number }) {
  const r = RULES[Math.min(step, RULES.length - 1)]
  return (
    <section className="rules">
      <p className="kicker">Como se joga · {step + 1} de {RULES.length}</p>
      {step === 0 && (
        <p className="intro">
          Ano 3000. Vocês são arqueólogos escavando o que a nossa época deixou enterrado. Ninguém ganha sozinho: é uma expedição só, de todo mundo. Quem criou a sala é o líder da expedição: usa o chapéu e cava primeiro.
        </p>
      )}
      <div className="rule-card" key={step}>
        <RuleArt kind={r.icon} />
        <h2>{r.t}</h2>
        <p>{r.txt}</p>
      </div>
      <p className="small center">Qualquer arqueólogo pode tocar em Avançar. Combinem por voz antes.</p>
    </section>
  )
}

// ---------- site: soil cross-section ----------

function Site({ room, uid, send, timer }: { room: Room; uid: string; send: (i: Input) => void; timer: React.ReactNode }) {
  const [peek, setPeek] = useState<string | null>(null)
  const dug = dugOf(room)
  const layer = room.layer || null
  const open = room.open
  const target = targetFinds(room)
  const full = dug.length >= target
  const turn = turnOf(room, dug.length)
  const myTurn = turn === uid
  const openCard = open ? CARD_BY_ID[open.id] : null

  useEffect(() => {
    if (open) setPeek(null)
  }, [open])

  return (
    <section className="site">
      <div className="soil" role="group" aria-label="Corte do solo com quatro camadas">
        <div className="surface">
          <span>superfície · hoje</span>
        </div>
        {LAYERS.map((l) => {
          const ids = room.sites?.[l] || []
          const chosen = layer === l
          return (
            <div key={l} className={`stratum s${l} ${chosen ? 'chosen' : ''} ${layer && !chosen ? 'dim' : ''}`}>
              <button className="stratum-label" onClick={() => send({ kind: 'layer', layer: l })} disabled={!!open || chosen}>
                <b>{l}</b>
                {!chosen && <em>{layer ? 'trocar para esta' : 'cavar aqui'}</em>}
              </button>
              <div className="finds">
                {ids.map((id, i) => {
                  const isDug = dug.includes(id)
                  const c = CARD_BY_ID[id]
                  const rot = ((i * 37 + l) % 17) - 8
                  if (isDug)
                    return (
                      <button
                        key={id}
                        className="find dug"
                        style={{ transform: `rotate(${rot / 2}deg)` }}
                        onClick={() => send({ kind: 'reopen', id })}
                        disabled={!!open}
                        title={c.nome}
                      >
                        <span className="find-n">{c.id}</span>
                        <span className="find-name">{c.nome}</span>
                      </button>
                    )
                  return (
                    <button
                      key={id}
                      className="find"
                      style={{ transform: `rotate(${rot}deg)` }}
                      disabled={!chosen || !!open || full || !myTurn}
                      onClick={() => setPeek(id)}
                      aria-label={`Achado enterrado na camada ${l}`}
                    >
                      ?
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      <aside className="side">
        {!layer ? (
          <>
            <p className="kicker">Primeiro passo</p>
            <h2>Escolham juntos uma camada</h2>
            <p>Quanto mais funda, mais longe no futuro. Toquem no ano da camada para começar a cavar.</p>
          </>
        ) : (
          <>
            <p className="kicker">Camada escolhida pelo grupo</p>
            <h2 className="side-year">{layer}</h2>
            <div className="progress">
              <div className="progress-h">
                <span>Achados virados</span>
                <b>
                  {dug.length} de {target}
                </b>
              </div>
              <div className="segs">
                {Array.from({ length: target }, (_, i) => (
                  <i key={i} className={i < dug.length ? 'on' : ''} />
                ))}
              </div>
            </div>
            <div className="hint-box">
              {open ? (
                <>
                  {open.dated ? (
                    <>O laudo do C14 chegou. Conversem e voltem ao sítio.</>
                  ) : (
                    <>
                      <b>{open.reader === uid ? 'Você' : name(room, open.reader || open.by)}</b> lê a ficha em voz alta.
                    </>
                  )}
                </>
              ) : full ? (
                <>Cada um já virou seu achado. Toquem em Terminar escavação.</>
              ) : myTurn ? (
                <>
                  <b>Sua vez!</b> Toque num “?” da camada {layer}. Quem vira, lê a ficha em voz alta.
                </>
              ) : (
                <>
                  Vez de <b>{name(room, turn)}</b>. Só {name(room, turn)} pode tocar num “?” agora.
                </>
              )}
            </div>
            {dug.length > 0 && (
              <div className="dug-list">
                {dug.map((id) => (
                  <button key={id} className="chip" onClick={() => send({ kind: 'reopen', id })} disabled={!!open}>
                    #{id} {CARD_BY_ID[id].nome}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </aside>

      {peek && !open && layer && (
        <div className="overlay" onClick={() => setPeek(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <FichaEnterrada
              layer={layer}
              onCancel={() => setPeek(null)}
              onDig={() => {
                send({ kind: 'dig', id: peek })
                setPeek(null)
              }}
            />
          </div>
        </div>
      )}
      {open && openCard && (
        <div className="overlay">
          <div className="dig-in wide" key={open.id}>
            {timer}
            <Ficha
              card={openCard}
              dated={open.dated}
              by={open.by === uid ? 'você' : name(room, open.by)}
              reader={open.reader ? (open.reader === uid ? 'Você' : name(room, open.reader)) : undefined}
              onDate={() => send({ kind: 'date', id: open.id })}
              onClose={() => send({ kind: 'close' })}
              closeLabel={open.dated ? 'Voltar ao sítio' : 'Fechar por enquanto'}
            />
          </div>
        </div>
      )}
    </section>
  )
}

// ---------- local viewer for finished fichas ----------

function useViewer() {
  const [id, setId] = useState<string | null>(null)
  const node = id ? (
    <div className="overlay" onClick={() => setId(null)}>
      <div className="wide" onClick={(e) => e.stopPropagation()}>
        <Ficha card={CARD_BY_ID[id]} dated onClose={() => setId(null)} closeLabel="Fechar" />
      </div>
    </div>
  ) : null
  return [setId, node] as const
}

// ---------- questions ----------

function Questions({ room, timer }: { room: Room; timer: React.ReactNode }) {
  const step = Math.min(room.step || 0, QUESTIONS.length - 1)
  const q = QUESTIONS[step]
  const dug = dugOf(room)
  const [view, viewer] = useViewer()
  return (
    <section className="questions">
      <p className="kicker">
        Imaginar o futuro · pergunta {step + 1} de {QUESTIONS.length}
      </p>
      {timer}
      <div className="q-card" key={step}>
        <h1>{q.t}</h1>
        <p>{q.dica}</p>
      </div>
      <p className="small center">Conversem em voz alta. Ninguém precisa escrever nada. Quando o grupo quiser, toquem em Avançar.</p>
      <div className="finds-row">
        {dug.map((id) => (
          <MiniCard key={id} card={CARD_BY_ID[id]} onClick={() => view(id)} />
        ))}
      </div>
      {viewer}
    </section>
  )
}

// ---------- museum: drag (or tap) into a wing ----------

function Museum({ room, uid, isHost, send, timer }: { room: Room; uid: string; isHost: boolean; send: (i: Input) => void; timer: React.ReactNode }) {
  const dug = dugOf(room)
  const museum = room.museum || {}
  const [sel, setSel] = useState<string | null>(null)
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; moved: boolean } | null>(null)
  const [over, setOver] = useState<Wing | 'tray' | null>(null)
  const [view, viewer] = useViewer()
  const start = useRef<{ x: number; y: number } | null>(null)

  const place = (id: string, wing: Wing | null) => {
    send({ kind: 'place', id, wing })
    setSel(null)
  }
  const zoneAt = (x: number, y: number): Wing | 'tray' | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-zone]') as HTMLElement | null
    return (el?.dataset.zone as Wing | 'tray') || null
  }

  const onDown = (id: string) => (e: React.PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    setDrag({ id, x: e.clientX, y: e.clientY, moved: false })
  }
  const onMove = (e: React.PointerEvent) => {
    if (!drag || !start.current) return
    const moved = drag.moved || Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 8
    setDrag({ ...drag, x: e.clientX, y: e.clientY, moved })
    if (moved) setOver(zoneAt(e.clientX, e.clientY))
  }
  const onUp = (e: React.PointerEvent) => {
    if (!drag) return
    if (drag.moved) {
      const z = zoneAt(e.clientX, e.clientY)
      if (z === 'want' || z === 'avoid' || z === 'dispute') place(drag.id, z)
      else if (z === 'tray') place(drag.id, null)
    } else setSel((s) => (s === drag.id ? null : drag.id))
    setDrag(null)
    setOver(null)
    start.current = null
  }

  const piece = (id: string) => {
    const c = CARD_BY_ID[id]
    return (
      <div
        key={id}
        className={`piece ${sel === id ? 'sel' : ''} ${drag?.id === id && drag.moved ? 'ghosted' : ''}`}
        onPointerDown={onDown(id)}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => {
          setDrag(null)
          setOver(null)
        }}
        role="button"
        tabIndex={0}
        aria-pressed={sel === id}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') setSel((s) => (s === id ? null : id))
        }}
      >
        <MiniCard card={c} />
        <button className="lupa" onPointerDown={(e) => e.stopPropagation()} onClick={() => view(id)} aria-label={`Ver ficha de ${c.nome}`}>
          ver
        </button>
      </div>
    )
  }

  const wing = (w: Wing, title: string, sub: string) => (
    <div
      className={`wing wing-${w} ${over === w ? 'over' : ''} ${sel ? 'armed' : ''}`}
      data-zone={w}
      onClick={() => sel && place(sel, w)}
    >
      <h2>{title}</h2>
      <p className="small">{sub}</p>
      <div className="wing-items">{dug.filter((id) => museum[id] === w).map(piece)}</div>
      {sel && <span className="drop-hint">Toque aqui para pôr o achado nesta ala</span>}
    </div>
  )

  const free = dug.filter((id) => !museum[id])
  const dc = drag?.moved ? CARD_BY_ID[drag.id] : null
  return (
    <section className="museum">
      <p className="kicker">Museu do Futuro</p>
      <h1 className="center">Cada achado vai para uma ala</h1>
      {timer}
      <p className="center lead">
        Um achado por vez, cada um vota em segredo: esse futuro é desejado ou é para evitar? Os votos aparecem todos juntos. Deu diferença? Conversem e troquem o voto se quiserem: no fim vale a maioria, e empate vai para Em disputa.
      </p>
      <VoteBox room={room} uid={uid} isHost={isHost} send={send} onView={view} />
      {!free.length && <p className="small center">Mudaram de ideia depois da conversa? Dá para arrastar um achado para outra ala.</p>}
      <div className="wings">
        {wing('want', WING_NAMES.want, 'o que vale a pena ajudar a existir')}
        {wing('avoid', WING_NAMES.avoid, 'o que precisamos impedir desde já')}
        {wing('dispute', WING_NAMES.dispute, 'o grupo não chegou a um acordo, e tudo bem')}
      </div>
      <NoteBox room={room} send={send} />
      {dc && drag && (
        <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>
          <MiniCard card={dc} />
        </div>
      )}
      {viewer}
    </section>
  )
}

const TITLE_IDEAS = [
  'O Mundo que Quase Foi',
  'Lembranças de Amanhã',
  'Trens do Futuro',
  'Coisas que Ainda Não Existem',
  'O Que Deixamos Enterrado',
  'Futuros em Disputa',
  'Achados e Perdidos do Ano 3000',
  'Antes Que Seja Tarde',
  'O Futuro Tem Dono?',
  'Saudade do Que Não Vivemos',
]

function NoteBox({ room, send }: { room: Room; send: (i: Input) => void }) {
  const dice = () => {
    const pool = TITLE_IDEAS.filter((t) => t !== room.note)
    send({ kind: 'note', text: pool[Math.floor(Math.random() * pool.length)] })
  }
  return (
    <div className="notebox">
      <Editable
        label="Exposição:"
        hint="opcional: deem um título para esse futuro, se quiserem"
        value={room.note || ''}
        rows={1}
        max={120}
        placeholder="o título que vocês escolherem"
        onSave={(text) => send({ kind: 'note', text })}
      />
      <button className="b sm ghost dice" onClick={dice} title="Sortear uma ideia de título">
        🎲 sortear ideia
      </button>
    </div>
  )
}

function VoteBox({
  room,
  uid,
  isHost,
  send,
  onView,
}: {
  room: Room
  uid: string
  isHost: boolean
  send: (i: Input) => void
  onView: (id: string) => void
}) {
  const dug = dugOf(room)
  const players = playersByJoin(room)
  if (room.reveal) {
    const id = room.reveal
    const c = CARD_BY_ID[id]
    const b = room.ballots?.[id] || {}
    const w = room.museum?.[id]
    const left = voteTarget(dug, room.museum || {})
    if (!w) {
      // the talk: votes are shown, anyone may still change theirs
      const mine = b[uid]
      const nw = Object.values(b).filter((x) => x === 'want').length
      const na = Object.values(b).filter((x) => x === 'avoid').length
      return (
        <div className="votebox reveal talk">
          <div className="vote-card">
            <MiniCard card={c} onClick={() => onView(id)} />
          </div>
          <div className="vote-main">
            <p className="kicker">1, 2, 3, já! · deu diferença</p>
            <ul className="ballots">
              {players.map(([p, pl]) => (
                <li key={p} className={b[p] ? `v-${b[p]}` : 'v-none'}>
                  <b>{pl.name}</b> {b[p] === 'want' ? 'desejado' : b[p] === 'avoid' ? 'a evitar' : 'não votou'}
                </li>
              ))}
            </ul>
            <h2>Conversem! Quem votou diferente, defenda seu voto.</h2>
            <p className="small">
              Agora: {nw} desejado × {na} a evitar. Dá para trocar o voto até o tempo acabar; no fim vale a maioria, e empate vai para Em disputa.
            </p>
            <div className="vote-btns">
              <button className={`b vote-want ${mine === 'want' ? 'on' : ''}`} onClick={() => send({ kind: 'vote', id, wing: 'want' })}>
                desejado
              </button>
              <button className={`b vote-avoid ${mine === 'avoid' ? 'on' : ''}`} onClick={() => send({ kind: 'vote', id, wing: 'avoid' })}>
                a evitar
              </button>
            </div>
            <button className="b sm ghost" onClick={() => send({ kind: 'closeVote', id })}>
              Já decidimos
            </button>
          </div>
        </div>
      )
    }
    const talked = Object.values(b).some((x) => x !== Object.values(b)[0])
    return (
      <div className={`votebox reveal wing-${w}`}>
        <div className="vote-card">
          <MiniCard card={c} onClick={() => onView(id)} />
        </div>
        <div className="vote-main">
          <p className="kicker">1, 2, 3, já!</p>
          <ul className="ballots">
            {players.map(([p, pl]) => (
              <li key={p} className={b[p] ? `v-${b[p]}` : 'v-none'}>
                <b>{pl.name}</b> {b[p] === 'want' ? 'desejado' : b[p] === 'avoid' ? 'a evitar' : 'não votou'}
              </li>
            ))}
          </ul>
          <h2>
            {w === 'dispute'
              ? 'Empate! Vai para Em disputa.'
              : talked
                ? `A maioria decidiu: ${WING_NAMES[w as Wing]}.`
                : `Todo mundo junto: ${WING_NAMES[w as Wing]}.`}
          </h2>
          <button className="b am" onClick={() => send({ kind: 'nextVote' })}>
            {left ? 'Próximo achado →' : 'Ver o museu →'}
          </button>
        </div>
      </div>
    )
  }
  const id = voteTarget(dug, room.museum || {})
  if (!id) return null
  const c = CARD_BY_ID[id]
  const b = room.ballots?.[id] || {}
  const mine = b[uid]
  const n = Object.keys(b).length
  return (
    <div className="votebox">
      <div className="vote-card">
        <MiniCard card={c} onClick={() => onView(id)} />
      </div>
      <div className="vote-main">
        <p className="kicker">
          Achado {dug.indexOf(id) + 1} de {dug.length} · voto secreto
        </p>
        <h2>Esse futuro é…</h2>
        <div className="vote-btns">
          <button className={`b vote-want ${mine === 'want' ? 'on' : ''}`} onClick={() => send({ kind: 'vote', id, wing: 'want' })}>
            desejado
          </button>
          <button className={`b vote-avoid ${mine === 'avoid' ? 'on' : ''}`} onClick={() => send({ kind: 'vote', id, wing: 'avoid' })}>
            a evitar
          </button>
        </div>
        <p className="small">
          {mine ? 'Seu voto está guardado; dá para trocar até o último votar. ' : 'Ninguém vê o seu voto até todo mundo votar. '}
          Já votaram {n} de {players.length}: {players.filter(([p]) => b[p]).map(([, pl]) => pl.name).join(', ') || 'ninguém ainda'}.
        </p>
        {isHost && n > 0 && n < players.length && (
          <button className="b sm ghost" onClick={() => send({ kind: 'reveal' })}>
            Revelar agora (alguém sumiu?)
          </button>
        )}
      </div>
    </div>
  )
}

/** Text the whole group shares: local while typing, saved on blur. */
function Editable({
  label,
  hint,
  value,
  rows,
  max,
  placeholder,
  className,
  onSave,
}: {
  label: string
  hint?: string
  value: string
  rows: number
  max: number
  placeholder: string
  className?: string
  onSave: (text: string) => void
}) {
  const [text, setText] = useState(value)
  const [editing, setEditing] = useState(false)
  const shown = editing ? text : value
  return (
    <label className={`editable ${className || ''}`} onClick={(e) => e.stopPropagation()}>
      <span>
        <b>{label}</b> {hint && <em>({hint})</em>}
      </span>
      <textarea
        rows={rows}
        maxLength={max}
        placeholder={placeholder}
        value={shown}
        onFocus={() => {
          setText(value)
          setEditing(true)
        }}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          setEditing(false)
          if (text !== value) onSave(text)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && rows === 1) {
            e.preventDefault()
            ;(e.target as HTMLTextAreaElement).blur()
          }
        }}
      />
    </label>
  )
}

// ---------- final ----------

function Final({ room, isHost, onLeave }: { room: Room; isHost: boolean; onLeave: () => void }) {
  const dug = dugOf(room)
  const [copied, setCopied] = useState(false)
  const [view, viewer] = useViewer()
  const text = useMemo(() => report(room), [room])
  const wing = (w: Wing, title: string) => {
    const ids = dug.filter((id) => room.museum?.[id] === w)
    return (
      <div className={`wing wing-${w} final-wing`}>
        <h2>{title}</h2>
        {ids.length === 0 && <p className="small">Nenhum achado nesta ala.</p>}
        {room.plaques?.[w] && (
          <blockquote className="wing-plaque">
            <span>{PLAQUE_START[w]}</span> {room.plaques[w]}
          </blockquote>
        )}
        {ids.map((id) => {
          const c = CARD_BY_ID[id]
          return (
            <button key={id} className="plaque" onClick={() => view(id)}>
              <b>
                #{c.id} {c.nome}
              </b>
              <span>
                camada {c.camada} · {c.area}
              </span>
              <span className="plaque-sig">Sinal de hoje: {c.sinal}</span>
            </button>
          )
        })}
      </div>
    )
  }
  return (
    <section className="final">
      <Shovel size={70} />
      <p className="kicker">Museu do Futuro · exposição inaugurada</p>
      <h1>{room.note ? `Exposição: ${room.note}` : 'A exposição de vocês'}</h1>
      <p className="lead">
        Cada objeto aqui nasceu de um sinal que já existe hoje. O futuro que vocês querem começa pelos sinais que escolhem fortalecer, e o que vocês evitam, pelos que
        escolhem enfraquecer.
      </p>
      <div className="wings">
        {wing('want', WING_NAMES.want)}
        {wing('avoid', WING_NAMES.avoid)}
        {dug.some((id) => room.museum?.[id] === 'dispute') && wing('dispute', WING_NAMES.dispute)}
      </div>
      <div className="btns">
        <button
          className="b tq"
          onClick={() => {
            navigator.clipboard?.writeText(text).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 2500)
            })
          }}
        >
          {copied ? 'Relatório copiado!' : 'Copiar relatório da escavação'}
        </button>
        <button className="b am" onClick={onLeave}>
          {isHost ? 'Nova expedição' : 'Voltar ao início'}
        </button>
      </div>
      <p className="vies">Futuros imaginados com viés de fábrica. Use com senso crítico e muita imaginação.</p>
      <p className="vies">O nome é uma homenagem a Minas Gerais e à PUC Minas, onde este jogo nasceu como trabalho final. Em Minas, “trem” é qualquer coisa, inclusive um achado do futuro.</p>
      <p className="small">O relatório traz os achados, os sinais de hoje e as fontes. Dá para colar num e-mail ou no trabalho.</p>
      {viewer}
    </section>
  )
}

