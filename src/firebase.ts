import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth'
import {
  connectDatabaseEmulator,
  get,
  getDatabase,
  onDisconnect,
  onValue,
  ref,
  runTransaction,
  set,
  update,
} from 'firebase/database'
import type { Input, Room, SecretType } from './game/types'
import type { Updates } from './game/logic'

// Public web config (it identifies the project; access is controlled by the security rules).
const env = import.meta.env
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyAsu81b0rsyZ41ehfLPGE2QfSBWn690xtY',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'que-trem-e-esse.firebaseapp.com',
  databaseURL: env.VITE_FIREBASE_DATABASE_URL || 'https://que-trem-e-esse-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'que-trem-e-esse',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'que-trem-e-esse.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '1006193862143',
  appId: env.VITE_FIREBASE_APP_ID || '1:1006193862143:web:fa7e9705a5e7523c29f3ca',
}

export const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const db = getDatabase(app)

// Local testing only: `VITE_USE_EMULATOR=1 npm run dev` talks to the Firebase emulators.
if (env.VITE_USE_EMULATOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectDatabaseEmulator(db, '127.0.0.1', 9000)
}

export function watchUser(cb: (u: User | null) => void) {
  return onAuthStateChanged(auth, cb)
}

export async function ensureSignedIn(): Promise<User> {
  if (auth.currentUser) return auth.currentUser
  const cred = await signInAnonymously(auth)
  return cred.user
}

export function watchServerOffset(cb: (ms: number) => void) {
  return onValue(ref(db, '.info/serverTimeOffset'), (s) => cb(s.val() || 0))
}

export function watchRoom(code: string, cb: (r: Room | null) => void, onError?: (e: Error) => void) {
  return onValue(
    ref(db, `rooms/${code}`),
    (s) => cb(s.exists() ? (s.val() as Room) : null),
    (e) => onError?.(e),
  )
}

export function watchSecret(code: string, uid: string, cb: (s: { type: SecretType; used?: boolean } | null) => void) {
  return onValue(
    ref(db, `secrets/${code}/${uid}`),
    (s) => cb(s.val()),
    () => cb(null),
  )
}

const DAY = 24 * 60 * 60 * 1000

export async function createRoom(uid: string, playerName: string, now: number): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = String(Math.floor(1000 + Math.random() * 9000))
    const snap = await get(ref(db, `rooms/${code}`))
    const existing = snap.val() as Room | null
    if (existing && existing.createdAt > now - DAY) continue
    const room: Room = {
      code,
      hostId: uid,
      createdAt: now,
      phase: 'lobby',
      players: { [uid]: { name: playerName, joinedAt: now, online: true } },
    }
    await set(ref(db, `rooms/${code}`), room)
    return code
  }
  throw new Error('Não consegui gerar um código de sala. Tenta de novo, sô.')
}

export async function fetchRoom(code: string): Promise<Room | null> {
  const s = await get(ref(db, `rooms/${code}`))
  return s.exists() ? (s.val() as Room) : null
}

export async function joinRoom(code: string, uid: string, playerName: string, now: number) {
  await set(ref(db, `rooms/${code}/players/${uid}`), { name: playerName, joinedAt: now, online: true })
}

export function setupPresence(code: string, uid: string) {
  const onlineRef = ref(db, `rooms/${code}/players/${uid}/online`)
  const connRef = ref(db, '.info/connected')
  return onValue(connRef, (s) => {
    if (s.val() !== true) return
    onDisconnect(onlineRef)
      .set(false)
      .then(() => set(onlineRef, true))
      .catch(() => {})
  })
}

export function roomUpdate(code: string, u: Updates) {
  const full: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(u)) full[`rooms/${code}/${k}`] = v
  return update(ref(db), full)
}

export async function writeSecrets(code: string, secrets: Record<string, SecretType>) {
  const full: Record<string, unknown> = {}
  for (const [uid, type] of Object.entries(secrets)) full[`secrets/${code}/${uid}`] = { type, used: false }
  await update(ref(db), full)
}

export function sendInput(code: string, uid: string, input: Input) {
  return set(ref(db, `rooms/${code}/input/${uid}`), { ...input, at: Date.now() })
}

export function vote(code: string, kind: 'causo' | 'museum', uid: string, value: unknown) {
  return set(ref(db, `rooms/${code}/votes/${kind}/${uid}`), value)
}

export function writeStep(code: string, uid: string, text: string) {
  return set(ref(db, `rooms/${code}/steps/${uid}`), text)
}

/** First valid "Usar agora!" wins: a transaction on the room's interrupt slot. */
export async function claimInterrupt(code: string, uid: string, type: SecretType): Promise<boolean> {
  try {
    const res = await runTransaction(
      ref(db, `rooms/${code}/interrupt`),
      (cur) => {
        if (cur) return undefined
        return { by: uid, type, stage: 'choose' }
      },
      { applyLocally: false },
    )
    if (res.committed) {
      await set(ref(db, `secrets/${code}/${uid}/used`), true)
      return true
    }
    return false
  } catch {
    return false
  }
}
