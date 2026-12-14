import { useState } from 'react'
import type { Card } from '../game/types'
import { Shovel } from './Logo'

function Photo({ card }: { card: Card }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className="photo">
      <div className="ph-placeholder" aria-hidden={!failed}>
        <div className="ph-spot" />
        <div className="ph-object">
          <Shovel size={96} stroke="#6a6e76" blade="#3FC1C9" />
        </div>
        <div className="ph-pedestal" />
        <div className="ph-tag">
          #{card.id} · {card.camada}
        </div>
      </div>
      {!failed && <img src={card.imagem} alt={card.nome} loading="lazy" onError={() => setFailed(true)} />}
    </div>
  )
}

export function CardBack({ layer, onClick, disabled }: { layer: number; onClick?: () => void; disabled?: boolean }) {
  return (
    <button className="card card-back" onClick={onClick} disabled={disabled || !onClick} aria-label={`Carta virada da camada ${layer}`}>
      <Shovel size={84} />
      <div className="back-layer">{layer}</div>
      <div className="back-hint">{onClick && !disabled ? 'Toque para escavar' : 'Escavando…'}</div>
    </button>
  )
}

export function CardView({
  card,
  dated,
  canDate,
  compact,
  selected,
  onSelect,
  badge,
}: {
  card: Card
  dated?: boolean
  canDate?: boolean
  compact?: boolean
  selected?: boolean
  onSelect?: () => void
  badge?: string
}) {
  const [open, setOpen] = useState(false)
  const show = dated || open
  return (
    <article className={`card ${compact ? 'card-compact' : ''} ${selected ? 'selected' : ''} ${onSelect ? 'selectable' : ''}`}>
      <div className="ch">
        <b>Achado #{card.id}</b>
        <span>Camada {card.camada} · ano 3000</span>
      </div>
      {onSelect ? (
        <button className="card-select" onClick={onSelect} aria-pressed={selected}>
          <Photo card={card} />
          {badge && <span className="badge">{badge}</span>}
        </button>
      ) : (
        <Photo card={card} />
      )}
      <div className="cb">
        <h3>{card.nome}</h3>
        <div className="chips">
          <span className="a">Camada {card.camada}</span>
          <span>{card.area}</span>
        </div>
        {!compact && <p className="cap">{card.legenda}</p>}
      </div>
      {(canDate || show) && (
        <div className={`c14 ${show ? 'on' : ''}`}>
          {!show && (
            <button className="datar" onClick={() => setOpen(true)}>
              Datar com Carbono 14
            </button>
          )}
          {show && (
            <div className="sig">
              <b>Uai, isso já existe hoje!</b>
              <p>{card.carbono14}</p>
              <a href={card.fonteUrl} target="_blank" rel="noreferrer">
                Fonte: {card.fonteNome}
              </a>
            </div>
          )}
        </div>
      )}
    </article>
  )
}
