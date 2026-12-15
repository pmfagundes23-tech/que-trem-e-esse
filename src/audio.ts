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
  music.gain.value = 0.28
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

function plink(c: AudioContext, t: number, fr: number, vol = 0.05, out: AudioNode = music!) {
  const o = c.createOscillator()
  const g = c.createGain()
  const d = c.createDelay()
  const fb = c.createGain()
  o.type = 'sine'
  o.frequency.value = fr
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(vol, t + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6)
  d.delayTime.value = 0.29
  fb.gain.value = 0.3
  o.connect(g)
  g.connect(out)
  g.connect(d)
  d.connect(fb)
  fb.connect(d)
  d.connect(out)
  o.start(t)
  o.stop(t + 1.8)
}

// Upbeat "discovery" loop: C – G – Am – F, ~104 BPM, plucked arpeggios, bass, light shaker and bells.
const BPM = 104
const PROG: { root: number; notes: number[] }[] = [
  { root: 65.41, notes: [261.63, 329.63, 392, 523.25] },
  { root: 98, notes: [246.94, 293.66, 392, 493.88] },
  { root: 110, notes: [220, 261.63, 329.63, 440] },
  { root: 87.31, notes: [220, 261.63, 349.23, 440] },
]
const MELODY = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]

function pluck(c: AudioContext, t: number, fr: number, vol: number, len = 0.35, type: OscillatorType = 'triangle') {
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.value = fr
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g)
  g.connect(music!)
  o.start(t)
  o.stop(t + len + 0.05)
}

let shakerBuf: AudioBuffer | null = null
function shaker(c: AudioContext, t: number, vol: number) {
  if (!shakerBuf) {
    shakerBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.06), c.sampleRate)
    const d = shakerBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length)
  }
  const src = c.createBufferSource()
  const f = c.createBiquadFilter()
  const g = c.createGain()
  src.buffer = shakerBuf
  f.type = 'highpass'
  f.frequency.value = 6000
  g.gain.value = vol
  src.connect(f)
  f.connect(g)
  g.connect(music!)
  src.start(t)
}

export function startMusic() {
  const c = ensure()
  if (!c || started) return
  if (c.state === 'suspended') c.resume()
  started = true
  const eighth = 60 / BPM / 2
  let n = 0
  let next = c.currentTime + 0.1
  const ARP = [0, 1, 2, 3, 2, 1, 2, 3]
  const schedule = () => {
    while (next < c.currentTime + 1.5) {
      const bar = Math.floor(n / 8) % PROG.length
      const pos = n % 8
      const ch = PROG[bar]
      pluck(c, next, ch.notes[ARP[pos]], pos % 2 ? 0.05 : 0.08)
      if (pos === 0 || pos === 4) pluck(c, next, ch.root, 0.22, 0.5, 'sine')
      if (pos === 6) pluck(c, next, ch.root * 2, 0.08, 0.2, 'sine')
      if (pos % 2 === 1) shaker(c, next, 0.12)
      if (Math.floor(n / 32) % 2 === 1 && (pos === 0 || pos === 3 || pos === 6) && Math.random() < 0.7)
        plink(c, next, MELODY[Math.floor(Math.random() * MELODY.length)], 0.035)
      next += eighth
      n++
    }
  }
  schedule()
  timer = window.setInterval(schedule, 400)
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
