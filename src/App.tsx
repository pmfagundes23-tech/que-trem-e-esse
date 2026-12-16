import { useEffect, useState } from 'react'
import type { User } from 'firebase/auth'
import { createRoom, ensureSignedIn, fetchRoom, joinRoom, watchServerOffset, watchUser } from './firebase'
import { Logo } from './components/Logo'
import { Game, RuleArt } from './Game'
import { ErrorBoundary } from './components/ErrorBoundary'

const SESSION_KEY = 'qte-sala'
const NAME_KEY = 'qte-nome'

type View = 'home' | 'create' | 'join' | 'howto'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [offset, setOffset] = useState(0)
  const [code, setCode] = useState<string | null>(null)
  const [view, setView] = useState<View>('home')
  const [nameInput, setNameInput] = useState(() => localStorage.getItem(NAME_KEY) || '')
  const [codeInput, setCodeInput] = useState(() => new URLSearchParams(location.search).get('sala') || '')
  const [busy, setBusy] = useState(false)
  const codeFromLink = /^\d{4}$/.test(new URLSearchParams(location.search).get('sala') || '')
  const [error, setError] = useState('')

  useEffect(
    () =>
      watchUser((u) => {
        setUser(u)
        if (u) setAuthReady(true)
        else ensureSignedIn().catch(() => setError('Não consegui conectar. Confira a internet e recarregue a página.'))
      }),
    [],
  )
  useEffect(() => watchServerOffset(setOffset), [])
  useEffect(() => {
    if (new URLSearchParams(location.search).get('sala')) setView('join')
  }, [])

  // A reload always lands on the start screen; the last room is offered as a button, never reopened by itself.
  const [lastRoom, setLastRoom] = useState<string | null>(null)
  useEffect(() => {
    if (!authReady || !user || code) return
    const saved = localStorage.getItem(SESSION_KEY)
    if (!saved) return
    fetchRoom(saved)
      .then((r) => {
        const v2 = r && r.sites && ['lobby', 'rules', 'site', 'questions', 'museum', 'final'].includes(r.phase)
        if (r && v2 && r.players?.[user.uid]) setLastRoom(saved)
        else localStorage.removeItem(SESSION_KEY)
      })
      .catch(() => localStorage.removeItem(SESSION_KEY))
  }, [authReady, user, code])

  const now = () => Date.now() + offset

  async function handleCreate() {
    const n = nameInput.trim()
    if (!n) return setError('Digite seu nome primeiro.')
    setBusy(true)
    setError('')
    try {
      const u = await ensureSignedIn()
      const c = await createRoom(u.uid, n.slice(0, 24), now())
      localStorage.setItem(NAME_KEY, n)
      localStorage.setItem(SESSION_KEY, c)
      setCode(c)
    } catch (e) {
      console.error(e)
      setError('Não deu para criar a sala. Confira a internet e tente de novo.')
    } finally {
      setBusy(false)
    }
  }

  async function handleJoin() {
    const n = nameInput.trim()
    const c = codeInput.trim()
    if (!/^\d{4}$/.test(c)) return setError('O código tem 4 números.')
    if (!n) return setError('Digite seu nome primeiro.')
    setBusy(true)
    setError('')
    try {
      const u = await ensureSignedIn()
      const r = await fetchRoom(c)
      if (!r) throw new Error('Não achei essa sala. Confira o código.')
      const already = !!r.players?.[u.uid]
      if (!already) {
        if (r.phase !== 'lobby') throw new Error('Essa expedição já começou. Peça para quem criou abrir outra sala.')
        if (Object.keys(r.players || {}).length >= 5) throw new Error('A sala já está cheia: 5 arqueólogos.')
        await joinRoom(c, u.uid, n.slice(0, 24), now())
      }
      localStorage.setItem(NAME_KEY, n)
      localStorage.setItem(SESSION_KEY, c)
      setCode(c)
    } catch (e) {
      console.error(e)
      setError(e instanceof Error && e.message.length < 120 && !e.message.includes('PERMISSION') ? e.message : 'Não deu para entrar. Confira o código e a internet.')
    } finally {
      setBusy(false)
    }
  }

  function leave() {
    localStorage.removeItem(SESSION_KEY)
    setLastRoom(null)
    setCode(null)
    setView('home')
    const q = new URLSearchParams(location.search)
    q.delete('sala')
    history.replaceState(null, '', location.pathname + (q.toString() ? `?${q}` : ''))
  }

  if (code && user)
    return (
      <ErrorBoundary onReset={leave}>
        <Game code={code} uid={user.uid} offset={offset} onLeave={leave} />
      </ErrorBoundary>
    )

  return (
    <main className="home">
      <div className="home-in">
        <p className="dept">Museu do Futuro · Departamento de Escavações</p>
        <div className="pedestal">
          <Logo />
        </div>
        {view === 'home' && (
          <>
            <p className="welcome">
              Ano 3000. Vocês são arqueólogos escavando o que a nossa época deixou enterrado. Cada um desenterra um achado, mandem pro laboratório do <b>C14</b> e decidam
              juntos o que é futuro desejado e o que é futuro a evitar.
            </p>
            <div className="btns">
              <button className="b am" onClick={() => { setError(''); setView('create') }}>
                Criar expedição
              </button>
              <button className="b tq" onClick={() => { setError(''); setView('join') }}>
                Entrar com código
              </button>
            </div>
            <button className="b tq-soft" onClick={() => setView('howto')}>
              Como jogar?
            </button>
            {lastRoom && (
              <button className="b ghost sm" onClick={() => setCode(lastRoom)}>
                Voltar para a sala {lastRoom}
              </button>
            )}
            <span className="small">2 a 5 arqueólogos, todos juntos · uns 25 minutos · notebook ou celular</span>
            <p className="vies">Futuros imaginados com viés de fábrica. Use com senso crítico e muita imaginação.</p>
            <p className="vies">O nome é uma homenagem a Minas Gerais e à PUC Minas, onde este jogo nasceu como trabalho final. Em Minas, “trem” é qualquer coisa, inclusive um achado do futuro.</p>
            {new URLSearchParams(location.search).has('teste') && <span className="test-tag">Modo de teste: crie a expedição e adicione robôs</span>}
          </>
        )}
        {view === 'howto' && <HowTo onBack={() => setView('home')} />}
        {view !== 'home' && view !== 'howto' && (
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault()
              if (view === 'create') handleCreate()
              else handleJoin()
            }}
          >
            <h2>{view === 'create' ? 'Criar expedição' : `Entrar na expedição${codeFromLink ? ' ' + codeInput : ''}`}</h2>
            {view === 'join' && !codeFromLink && (
              <label>
                Código da sala
                <input
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  placeholder="0000"
                  className="code-input"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                />
              </label>
            )}
            <label>
              Seu nome
              <input
                maxLength={24}
                autoComplete="nickname"
                placeholder="Como a turma chama você?"
                autoFocus
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
              />
            </label>
            {view === 'create' && <p className="small">Quem cria a expedição joga junto e mostra o código para a turma entrar.</p>}
            {error && <p className="error" role="alert">{error}</p>}
            <div className="btns">
              <button type="button" className="b ghost" onClick={() => setView('home')} disabled={busy}>
                Voltar
              </button>
              <button type="submit" className={`b ${view === 'create' ? 'am' : 'tq-fill'}`} disabled={busy || !authReady}>
                {busy ? 'Só um instante…' : view === 'create' ? 'Criar expedição' : 'Entrar'}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  )
}

function HowTo({ onBack }: { onBack: () => void }) {
  const steps: { t: string; txt: string; art?: 'dig' | 'c14' | 'museum' }[] = [
    { t: 'Quem conduz cria a expedição', txt: 'Toque em Criar expedição e mostre o código, o QR code ou o link para a turma. Quem cria vira o líder da expedição e ganha o chapéu de explorador.' },
    { t: 'A turma entra', txt: 'Cada pessoa aponta a câmera para o QR code ou abre o link e digita só o nome. De 2 a 5 arqueólogos, todos juntos, sem turnos.' },
    { t: 'Escolham uma camada e cavem', txt: 'O solo tem quatro camadas: 2100, 2200, 2300 e 2500. Quanto mais funda, mais distante o futuro. Cada um vira um achado na sua vez (de 3 a 5 no total).', art: 'dig' },
    { t: 'Leiam, discutam e mandem pro laboratório', txt: 'Quem virou lê a ficha em voz alta. Discutam que trem é esse; um cronômetro de 45 segundos ajuda no ritmo. Depois, o laboratório do C14 entrega o sinal real, do nosso tempo, que deu origem ao achado.', art: 'c14' },
    { t: 'Conversem', txt: 'Cinco perguntas ajudam a imaginar como era viver nesse futuro. É tudo por voz: ninguém precisa escrever.' },
    { t: 'Montem o Museu do Futuro', txt: 'Um achado por vez, cada um vota em segredo: desejado ou a evitar. Os votos aparecem juntos; deu diferença, conversem e troquem se quiserem. Vale a maioria; empate vai para Em disputa. Título da exposição é opcional.', art: 'museum' },
  ]
  return (
    <section className="howto">
      <h2>Como jogar</h2>
      <p className="small">Uns 25 minutos. O botão Avançar fica sempre embaixo; ↺ Recomeçar e Sair ficam no topo.</p>
      <ol>
        {steps.map((s, i) => (
          <li key={i}>
            <span className="howto-n">{i + 1}</span>
            <div>
              <b>{s.t}</b>
              <p>{s.txt}</p>
            </div>
            {s.art && <RuleArt kind={s.art} />}
          </li>
        ))}
      </ol>
      <button className="b am" onClick={onBack}>
        Entendi, vamos lá
      </button>
    </section>
  )
}
