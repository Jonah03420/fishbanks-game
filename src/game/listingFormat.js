// Display helpers for auction listings. A listing's price (asking price, bid,
// sale price) is always the price of the WHOLE lot; for lots of several ships
// the per-ship price is shown as well.

const eur = n => `${Math.round(Number(n) || 0).toLocaleString()} €`

export function shipsLabel(ships) {
    const n = Math.max(1, ships || 1)
    return `${n} ship${n !== 1 ? 's' : ''}`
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
