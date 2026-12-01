// Session tokens for rejoining a running game after a lost connection.
//
// The server hands out one token per team slot (room-created / room-joined).
// - localStorage keeps all sessions of this browser, so a reopened browser
//   (or a new tab) can return to a team whose player is disconnected.
// - sessionStorage keeps the session of THIS tab. Only that one is sent with
//   takeover=true, which lets a reloaded or reconnected tab replace its own
//   stale connection. Other tabs' sessions can't take over a team that is
//   still connected (e.g. two players in two tabs of the same browser).

const TAB_KEY = 'fishbanks.session'
const ALL_KEY = 'fishbanks.sessions'
const MAX_AGE_MS = 12 * 60 * 60 * 1000
const MAX_SESSIONS = 5

function read(storage, key, fallback) {
    try {
        const raw = storage.getItem(key)
        return raw ? JSON.parse(raw) : fallback
    } catch {
        return fallback
    }
}

function write(storage, key, value) {
    try {
        if (value == null) storage.removeItem(key)
        else storage.setItem(key, JSON.stringify(value))
    } catch {
        // storage unavailable (private mode, blocked): rejoin just won't work
    }
}

function allSessions() {
    const list = read(localStorage, ALL_KEY, [])
    const now = Date.now()
    return Array.isArray(list)
        ? list.filter(s => s && typeof s.token === 'string' && now - (s.savedAt || 0) < MAX_AGE_MS)
        : []
}

export function saveSession(roomCode, token) {
    if (!roomCode || !token) return
    const entry = { roomCode, token, savedAt: Date.now() }
    write(sessionStorage, TAB_KEY, entry)
    const others = allSessions().filter(s => s.token !== token)
    write(localStorage, ALL_KEY, [entry, ...others].slice(0, MAX_SESSIONS))
}

// Forget this tab's session (voluntary leave, game over, rejoin refused).
// With `onlyToken`, only if this tab's session still is that token.
export function clearSession(onlyToken = null) {
    const own = read(sessionStorage, TAB_KEY, null)
    if (onlyToken && own?.token !== onlyToken) return
    write(sessionStorage, TAB_KEY, null)
    if (own?.token) write(localStorage, ALL_KEY, allSessions().filter(s => s.token !== own.token))
}

// Forget every stored session of a room (e.g. that game has ended).
export function forgetRoom(roomCode) {
    const own = read(sessionStorage, TAB_KEY, null)
    if (own?.roomCode === roomCode) write(sessionStorage, TAB_KEY, null)
    write(localStorage, ALL_KEY, allSessions().filter(s => s.roomCode !== roomCode))
}

// Sessions to send with 'rejoin-room': this tab's own first (takeover allowed).
export function rejoinCandidates() {
    const own = read(sessionStorage, TAB_KEY, null)
    const list = []
    if (own?.token) list.push({ roomCode: own.roomCode, token: own.token, takeover: true })
    for (const s of allSessions()) {
        if (s.token !== own?.token) list.push({ roomCode: s.roomCode, token: s.token, takeover: false })
    }
    return list.slice(0, MAX_SESSIONS)
}

