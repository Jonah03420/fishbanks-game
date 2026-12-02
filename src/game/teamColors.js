// Team colour (farbe = slot colour emoji, server/config.js SLOT_COLOR_EMOJI)
// → hex for dots, bars and lines. Same hex values as the lobby (LobbyPage.jsx)
// and the theme tokens --team-1..6 / --chart-1..6 (src/index.css).
export const TEAM_COLOR_MAP = {
    '🔴': '#ef4444', '🟡': '#eab308', '🟢': '#22c55e',
    '🔵': '#3b82f6', '🟣': '#a855f7', '🟠': '#f97316',
}

export function teamHex(farbe) {
    return TEAM_COLOR_MAP[farbe] ?? '#6b7280'
}

// Chart colour of a team: the theme token --chart-1..6 (= --team-1..6, same
// order as TEAM_COLOR_MAP), so the charts follow the theme
const TEAM_ORDER = Object.keys(TEAM_COLOR_MAP)
export function teamChartColor(farbe) {
    const i = TEAM_ORDER.indexOf(farbe)
    return i >= 0 ? `var(--chart-${i + 1})` : teamHex(farbe)
}
