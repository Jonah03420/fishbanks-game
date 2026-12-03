// Reports → Fishery Data: the rows and columns of the raw data table and its
// CSV export. Pure functions (unit-tested in tests/fisheryData.test.js).
//
// Input is the game state AS THE TEAM GETS IT (teamView(), src/game/visibility.js).
// In the 'Original (hidden stock)' mode the stock, the total catch and the
// growth are null there; those columns (and the "Start" row, which only holds
// the hidden starting stock) are then left out entirely, so neither the table
// nor the CSV can show anything the team doesn't see. What stays: the round,
// the public ship market price and the team's own catch.

import { GAME_CONFIG } from '../game/fishLogic.js'
import { rsKey } from '../game/constants.js'
import { keptByRound } from '../game/agreement.js'

// id, label, key: shown on phones (< 768 px) by default, scope: 'fishery'
// (hidden in the 'Original' mode) | 'public' | 'own' (needs a team slot) |
// 'agreement' (own team, only when it was bound by a fishing agreement in
// at least one round: 'yes' / 'no' per round, empty when not bound)
export const FISHERY_COLUMNS = [
    { id: 'runde',       label: 'Round',           scope: 'public',  key: true },
    { id: 'stock',       label: 'Fish Stock',      scope: 'fishery', key: true },
    { id: 'totalCatch',  label: 'Total Catch',     scope: 'fishery', key: true },
    { id: 'growth',      label: 'Growth',          scope: 'fishery', key: false },
    { id: 'shipPrice',   label: 'Ship Price (€)',  scope: 'public',  key: false },
    { id: 'ownCatch',    label: 'Your Catch',      scope: 'own',     key: false },
    { id: 'ownPerShip',  label: 'Your Catch/Ship', scope: 'own',     key: true },
    { id: 'agreementKept', label: 'Agreement Kept', scope: 'agreement', key: false },
]

// true when the team's view has the stock hidden ('Original' mode, or a
// state from teamView() in which the stock was replaced by null)
export const fisheryHidden = gameState => gameState.fischbestand == null

// Columns this team can see in this game state
export function fisheryColumns(gameState, activeSlot) {
    const hidden = fisheryHidden(gameState)
    const own = Number.isInteger(activeSlot)
    const bound = own && Object.keys(keptByRound(gameState, activeSlot)).length > 0
    return FISHERY_COLUMNS.filter(c =>
        (c.scope !== 'fishery' || !hidden) && (c.scope !== 'own' || own) && (c.scope !== 'agreement' || bound))
}

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

// Rows: one per completed round, plus the "Start" row (runde 0, only the
// starting stock) when the stock is visible. Missing values are undefined.
export function fisheryRows(gameState, activeSlot) {
    const hidden = fisheryHidden(gameState)
    const own = Number.isInteger(activeSlot)
    const verlauf = gameState.verlauf || []
    const kept = own ? keptByRound(gameState, activeSlot) : {}
    const rows = []
    if (!hidden && verlauf.length > 0) {
        rows.push({ runde: 0, isStart: true, stock: num(gameState.params?.startingFishStock ?? GAME_CONFIG.startFischbestand) })
    }
    verlauf.forEach((v, i) => {
        const row = { runde: v.runde, shipPrice: num(v.marketShipPrice) }
        if (!hidden) {
            // same calculation as the table before: growth = stock after − stock before + total catch
            const fishAfter = i + 1 < verlauf.length ? (verlauf[i + 1].fischbestand ?? 0) : gameState.fischbestand
            row.stock = v.fischbestand ?? 0
            row.totalCatch = v.gesamtFang ?? 0
            row.growth = fishAfter - (v.fischbestand ?? 0) + (v.gesamtFang ?? 0)
        }
        if (own) {
            // the latest round summary may only be on the team (as in the Annual Report)
            const rs = v[rsKey(activeSlot)] ?? (i === verlauf.length - 1 ? gameState.teams?.[activeSlot]?.roundSummary : null)
            if (rs) {
                const deployed = Math.max(1, (rs.coastalShips || 0) + (rs.deepSeaShips || 0))
                row.ownCatch = rs.fang || 0
                row.ownPerShip = +((rs.fang || 0) / deployed).toFixed(2)
            }
            if (v.runde in kept) row.agreementKept = kept[v.runde] ? 'yes' : 'no'
        }
        rows.push(row)
    })
    return rows
}

// CSV field: raw number (no thousands separator, no unit, dot as decimal
// separator) or text, quoted when needed
function csvField(v) {
    if (v == null) return ''
    const s = String(v)
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// CSV of every column and row this team can see (round order, independent of
// the table's sorting and column toggles): UTF-8 with BOM, comma separator,
// CRLF line ends (RFC 4180). The "Start" row has round 0.
export function fisheryCsv(gameState, activeSlot) {
    const cols = fisheryColumns(gameState, activeSlot)
    const rows = fisheryRows(gameState, activeSlot)
    const lines = [cols.map(c => csvField(c.label)).join(',')]
    for (const r of rows) lines.push(cols.map(c => csvField(r[c.id])).join(','))
    return '\uFEFF' + lines.join('\r\n') + '\r\n'
}

// fishbanks-<ROOM>-round-<N>.csv, N = last completed round
export function fisheryCsvFilename(roomCode, gameState) {
    const verlauf = gameState.verlauf || []
    const n = verlauf.length ? verlauf[verlauf.length - 1].runde : 0
    const room = String(roomCode || 'game').replace(/[^A-Za-z0-9_-]/g, '')
    return `fishbanks-${room}-round-${n}.csv`
}
