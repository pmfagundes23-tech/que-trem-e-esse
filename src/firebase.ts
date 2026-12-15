import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth'
import {
  connectDatabaseEmulator,
  get,
  getDatabase,
  onDisconnect,
  onValue,
  ref,
  set,
  update,
} from 'firebase/database'
import type { Input, Room } from './game/types'
import { startRoomFields, type Updates } from './game/logic'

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

const DAY = 24 * 60 * 60 * 1000

export async function createRoom(uid: string, playerName: string, now: number): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = String(Math.floor(1000 + Math.random() * 9000))
    // A room older than a day can't be read anymore (rules), which means its code is free again.
    const existing = await get(ref(db, `rooms/${code}`))
      .then((snap) => snap.val() as Room | null)
      .catch(() => null)
    if (existing && existing.createdAt > now - DAY) continue
    const room: Room = {
      code,
      hostId: uid,
      createdAt: now,
      phase: 'lobby',
      step: 0,
      ...startRoomFields(),
      players: { [uid]: { name: playerName, joinedAt: now, online: true } },
    }
    await set(ref(db, `rooms/${code}`), room)
    return code
  }
  throw new Error('Não consegui gerar um código de sala. Tente de novo.')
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

export function sendInput(code: string, uid: string, input: Input) {
  const n = Math.random().toString(36).slice(2, 10)
  return set(ref(db, `rooms/${code}/input/${uid}`), { ...input, n, at: Date.now() })
}
