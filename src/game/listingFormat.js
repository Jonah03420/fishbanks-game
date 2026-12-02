// Display helpers for ship counts and auction listings. A listing's price
// (asking price, bid, sale price) is always the price of the WHOLE lot; for
// lots of several ships the per-ship price is shown as well.

const eur = n => `${Math.round(Number(n) || 0).toLocaleString()}\u00a0€`

// "0 ships", "1 ship", "2 ships" (with adjective: "1 new ship") — for every
// ship count shown in the UI. Number and unit are joined by a no-break
// space (U+00A0), as are amounts and € (eur), so they never wrap apart.
export function shipCount(n, adjective = '') {
    return `${n}\u00a0${adjective ? `${adjective}\u00a0` : ''}${n === 1 ? 'ship' : 'ships'}`
}

// Size of an auction lot (at least 1 ship)
export function shipsLabel(ships) {
    return shipCount(Math.max(1, ships || 1))
}

// "600 €" for one ship, "600 € total · 200 €/ship" for a lot
export function lotPrice(ships, total) {
    const n = Math.max(1, ships || 1)
    return n === 1 ? eur(total) : `${eur(total)} total · ${eur(total / n)}/ship`
}

// "1 ship · 600 €" / "3 ships · 600 € total · 200 €/ship"
export function lotLabel(ships, total) {
    return `${shipsLabel(ships)} · ${lotPrice(ships, total)}`
}
