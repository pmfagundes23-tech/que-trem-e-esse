import { useEffect, useRef, useState } from 'react'
import type { Card, Layer } from '../game/types'
import { Shovel } from './Logo'

export function Photo({ card, small }: { card: Card; small?: boolean }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className={`photo ${small ? 'photo-sm' : ''}`}>
      <div className="ph-placeholder" aria-hidden={!failed}>
        <div className="ph-spot" />
        <div className="ph-object">
          <Shovel size={small ? 40 : 84} stroke="#6a6e76" blade="#3FC1C9" />
        </div>
        <div className="ph-pedestal" />
      </div>
      {!failed && <img src={card.imagem} alt={card.nome} loading="lazy" onError={() => setFailed(true)} />}
      {!small && (
        <span className="ph-tag">
          #{card.id} · {card.camada}
        </span>
      )}
    </div>
  )
}

/** Still in the ground: only the layer is known. */
export function FichaEnterrada({ layer, onDig, onCancel, busy }: { layer: Layer; onDig: () => void; onCancel: () => void; busy?: boolean }) {
  return (
    <article className="ficha ficha-buried">
      <div className="soil-tex">
        <span className="stamp">Camada {layer}</span>
        <Shovel size={90} />
        <p>Achado ainda enterrado</p>
      </div>
      <div className="ficha-actions">
        <button className="b am big" onClick={onDig} disabled={busy}>
          Desenterrar
        </button>
        <button className="b ghost" onClick={onCancel}>
          Deixar quieto
        </button>
      </div>
    </article>
  )
}

export function Ficha({
  card,
  dated,
  by,
  reader,
  onDate,
  onClose,
  closeLabel = 'Voltar ao sítio',
}: {
  card: Card
  dated?: boolean
  by?: string
  reader?: string
  onDate?: () => void
  onClose?: () => void
  closeLabel?: string
}) {
  const [verFicha, setVerFicha] = useState(false)
  // suspense: when the ficha goes to the lab while open, everyone waits ~2 s for the laudo
  const [lab, setLab] = useState(false)
  const wasDated = useRef(!!dated)
  useEffect(() => {
    if (dated && !wasDated.current) {
      setLab(true)
      const t = setTimeout(() => setLab(false), 2200)
      wasDated.current = true
      return () => clearTimeout(t)
    }
    wasDated.current = !!dated
  }, [dated])
  const showLaudo = dated && !lab
  const showPaper = !showLaudo || verFicha
  return (
    <article className={`ficha ${dated ? 'is-dated' : ''}`}>
      <header className="ficha-h">
        <b>Achado nº {card.id}</b>
        <span>
          Camada {card.camada} · {card.area}
        </span>
      </header>
      <div className="ficha-body">
      <div className="ficha-photo">
        <Photo card={card} />
        {dated && <div className="scanline" aria-hidden="true" />}
      </div>
      <div className="ficha-main">
      <h2 className="ficha-nome">{card.nome}</h2>
      {by && (dated || !reader) && <p className="ficha-by">desenterrado por {by}</p>}
      {reader && !dated && (
        <p className="ficha-reader">
          <b>{reader}</b> lê a ficha em voz alta
        </p>
      )}
      {lab && (
        <div className="lab" role="status">
          <span className="lab-dot" />
          Analisando no laboratório do C14…
        </div>
      )}
      {showLaudo && (
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={!verFicha} className={!verFicha ? 'on' : ''} onClick={() => setVerFicha(false)}>
            Laudo C14
          </button>
          <button role="tab" aria-selected={verFicha} className={verFicha ? 'on' : ''} onClick={() => setVerFicha(true)}>
            Ficha do achado
          </button>
        </div>
      )}
      {showPaper && (
        <div className="paper">
          <p>
            <b>O que é</b>
            {card.oQueE}
          </p>
          <p>
            <b>Como funcionava</b>
            {card.comoFuncionava}
          </p>
          <div className="pista">
            <b>Nota de campo:</b> {card.pista}
          </div>
        </div>
      )}
      {showLaudo && !verFicha && (
        <div className="laudo">
          <span className="c14-stamp" aria-hidden="true">LAUDO C14</span>
          <div className="laudo-h">
            <span>Carbono 14 · de onde veio esse trem</span>
            <span className="laudo-ano">{card.ano ? `sinal datado de ${card.ano}` : 'sinal do seu tempo'}</span>
          </div>
          <p className="laudo-big">Isso já começou a existir no seu tempo.</p>
          {card.oQueEra && (
            <p className="laudo-sinal">
              <b>O que o laboratório acha que era</b>
              {card.oQueEra[0].toUpperCase() + card.oQueEra.slice(1)}
            </p>
          )}
          <p className="laudo-sinal">
            <b>Sinal de hoje</b>
            {card.sinal}
          </p>
          <a href={card.fonteUrl} target="_blank" rel="noreferrer">
            Fonte: {card.fonteNome} ↗
          </a>
        </div>
      )}
      {(onDate || onClose) && (
        <div className="ficha-actions">
          {!dated && onDate && (
            <button className="b tq-fill big" onClick={onDate}>
              Mandar pro laboratório (C14)
            </button>
          )}
          {onClose && (
            <button className={`b ${dated ? 'am big' : 'ghost'}`} onClick={onClose}>
              {closeLabel}
            </button>
          )}
        </div>
      )}
      </div>
      </div>
    </article>
  )
}

export function MiniCard({ card, onClick, selected }: { card: Card; onClick?: () => void; selected?: boolean }) {
  return (
    <button className={`mini ${selected ? 'sel' : ''}`} onClick={onClick} type="button">
      <Photo card={card} small />
      <span>
        <b>#{card.id}</b> {card.nome}
      </span>
    </button>
  )
}
