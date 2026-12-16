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

/** Explorer hat: marks the expedition leader (whoever created the room). */
export function Hat({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.62} viewBox="0 0 52 32" aria-hidden="true" className="hat">
      <path d="M14 22 C13 12 16 5 26 5 C36 5 39 12 38 22 Z" fill="#8a5a2b" />
      <path d="M21 8 Q26 12 31 8" fill="none" stroke="#6b4320" strokeWidth="2" strokeLinecap="round" />
      <rect x="13.5" y="17" width="25" height="4.5" fill="#3a2614" />
      <ellipse cx="26" cy="23" rx="24" ry="6" fill="#a86f38" />
      <ellipse cx="26" cy="22" rx="14" ry="2.5" fill="#8a5a2b" />
    </svg>
  )
}
