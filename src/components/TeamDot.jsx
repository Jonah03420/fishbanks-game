import { teamHex } from '../game/teamColors'

// Small colored dot for a team (GamePage, EndPage)
export default function TeamDot({ farbe }) {
    return <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: teamHex(farbe) }} />
}
