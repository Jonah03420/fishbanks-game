// Server clock estimate for server-authoritative countdowns (auction timers).
// The server sends `serverNow` with listing updates; the difference to the
// local clock is applied to all countdowns, so a skewed client clock doesn't
// shorten or lengthen the timer.

let offsetMs = 0

export function syncServerClock(serverNow) {
    if (typeof serverNow === 'number' && Number.isFinite(serverNow)) offsetMs = serverNow - Date.now()
}

export function serverNow() {
    return Date.now() + offsetMs
}
