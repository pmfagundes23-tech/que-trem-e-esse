export function Shovel({ size = 70, stroke = '#F2A541', blade = '#3FC1C9' }: { size?: number; stroke?: string; blade?: string }) {
  return (
    <svg width={size * (96 / 150)} height={size} viewBox="0 0 96 150" aria-hidden="true" className="shovel">
      <path d="M22 40 C22 14 74 10 74 42 C74 64 48 64 48 86 L48 104" fill="none" stroke={stroke} strokeWidth="11" strokeLinecap="round" />
      <path d="M30 104 H66 L64 124 Q48 146 32 124 Z" fill={blade} />
      <path d="M40 112 L56 112" stroke="#14161A" strokeWidth="3" strokeLinecap="round" opacity=".5" />
    </svg>
  )
}

export function Logo({ size = 'big' }: { size?: 'big' | 'small' }) {
  const small = size === 'small'
  return (
    <div className={`logo ${small ? 'logo-small' : ''}`} aria-label="Que Trem É Esse?!">
      <Shovel size={small ? 40 : 110} />
      <div className="logo-t">
        Que Trem<i>É Esse?!</i>
      </div>
    </div>
  )
}
