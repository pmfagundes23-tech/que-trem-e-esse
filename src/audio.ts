// Ambient music and small sound effects, all synthesized with Web Audio (no files to load).

let ctx: AudioContext | null = null
let master: GainNode | null = null
let music: GainNode | null = null
let started = false
let timer: number | undefined
const KEY = 'qte-som'

export function soundOn() {
  return localStorage.getItem(KEY) !== 'off'
}

function ensure() {
  if (ctx) return ctx
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  ctx = new AC()
  master = ctx.createGain()
  master.gain.value = soundOn() ? 0.9 : 0
  master.connect(ctx.destination)
  music = ctx.createGain()
  music.gain.value = 0.32
  music.connect(master)
  return ctx
}

export function setSound(on: boolean) {
  localStorage.setItem(KEY, on ? 'on' : 'off')
  const c = ensure()
  if (!c || !master) return
  if (c.state === 'suspended') c.resume()
  master.gain.setTargetAtTime(on ? 0.9 : 0, c.currentTime, 0.2)
  if (on) startMusic()
}

// A minor-ish, calm progression in a low register (frequencies in Hz).
const CHORDS = [
  [110, 164.81, 220, 261.63],
  [87.31, 130.81, 174.61, 220],
  [98, 146.83, 196, 246.94],
  [82.41, 123.47, 164.81, 196],
]
const PLINK = [440, 523.25, 587.33, 659.25, 783.99, 880]

function pad(c: AudioContext, freqs: number[], t: number, dur: number) {
  const g = c.createGain()
  const f = c.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.value = 700
  f.Q.value = 0.4
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(0.11, t + dur * 0.35)
  g.gain.linearRampToValueAtTime(0, t + dur)
  f.connect(g)
  g.connect(music!)
  for (const fr of freqs) {
    for (const det of [-4, 4]) {
      const o = c.createOscillator()
      o.type = 'triangle'
      o.frequency.value = fr
      o.detune.value = det
      o.connect(f)
      o.start(t)
      o.stop(t + dur + 0.1)
    }
  }
}

function plink(c: AudioContext, t: number, fr: number, vol = 0.05, out: AudioNode = music!) {
  const o = c.createOscillator()
  const g = c.createGain()
  const d = c.createDelay()
  const fb = c.createGain()
  o.type = 'sine'
  o.frequency.value = fr
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(vol, t + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2)
  d.delayTime.value = 0.42
  fb.gain.value = 0.35
  o.connect(g)
  g.connect(out)
  g.connect(d)
  d.connect(fb)
  fb.connect(d)
  d.connect(out)
  o.start(t)
  o.stop(t + 2.4)
}

export function startMusic() {
  const c = ensure()
  if (!c || started) return
  if (c.state === 'suspended') c.resume()
  started = true
  let i = 0
  let next = c.currentTime + 0.1
  const DUR = 8
  const schedule = () => {
    while (next < c.currentTime + DUR * 1.5) {
      pad(c, CHORDS[i % CHORDS.length], next, DUR + 2)
      for (let k = 0; k < 3; k++) {
        if (Math.random() < 0.6) plink(c, next + 1 + Math.random() * (DUR - 2), PLINK[Math.floor(Math.random() * PLINK.length)])
      }
      next += DUR
      i++
    }
  }
  schedule()
  timer = window.setInterval(schedule, 2000)
}

export function stopMusic() {
  if (timer) clearInterval(timer)
  started = false
}

function noise(c: AudioContext, t: number, dur: number, freq: number, vol: number) {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length)
  const s = c.createBufferSource()
  const f = c.createBiquadFilter()
  const g = c.createGain()
  s.buffer = buf
  f.type = 'lowpass'
  f.frequency.value = freq
  g.gain.value = vol
  s.connect(f)
  f.connect(g)
  g.connect(master!)
  s.start(t)
}

export type Sfx = 'dig' | 'reveal' | 'c14' | 'place' | 'tap'

export function sfx(kind: Sfx) {
  const c = ensure()
  if (!c || !soundOn()) return
  if (c.state === 'suspended') c.resume()
  const t = c.currentTime + 0.01
  if (kind === 'dig') {
    noise(c, t, 0.25, 500, 0.6)
    noise(c, t + 0.28, 0.25, 420, 0.5)
    noise(c, t + 0.56, 0.35, 380, 0.6)
  } else if (kind === 'reveal') {
    ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => plink(c, t + i * 0.09, f, 0.08, master!))
  } else if (kind === 'c14') {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(300, t)
    o.frequency.exponentialRampToValueAtTime(1400, t + 1.1)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.1)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3)
    o.connect(g)
    g.connect(master!)
    o.start(t)
    o.stop(t + 1.4)
    ;[0, 0.18, 0.36].forEach((d) => plink(c, t + 1.2 + d, 1318.5, 0.06, master!))
  } else if (kind === 'place') {
    plink(c, t, 392, 0.09, master!)
    plink(c, t + 0.08, 587.33, 0.07, master!)
  } else {
    plink(c, t, 880, 0.03, master!)
  }
}
