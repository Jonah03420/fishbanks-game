import { toast } from 'sonner'
import { Handshake } from 'lucide-react'
import { IconAlertTriangle, IconGavel, IconTag } from '../icons'

// One auction notification ({ id, type, msg } from useGameSocket's
// listingToasts) as a Sonner toast: same message, same id (no duplicates),
// 5 s like before. Colours per type, AA on their own background.
const STYLE = {
    outbid: { Icon: IconAlertTriangle, bg: '#7f1d1d', text: '#fee2e2', border: 'rgb(239 68 68 / 0.5)' }, // red-900 / red-100
    bid:    { Icon: IconGavel,         bg: '#1e40af', text: '#dbeafe', border: 'rgb(96 165 250 / 0.5)' }, // blue-800 / blue-100
    new:    { Icon: IconTag,           bg: '#14532d', text: '#dcfce7', border: 'rgb(34 197 94 / 0.5)' },  // green-900 / green-100
    // fishing agreement notices (src/game/agreement.js agreementNotices), 8 s
    agreement: { Icon: Handshake,      bg: '#164e63', text: '#cffafe', border: 'rgb(34 211 238 / 0.5)', duration: 8000 }, // cyan-900 / cyan-100
}

export function showAuctionToast({ id, type, msg }) {
    const s = STYLE[type] ?? STYLE.new
    toast(msg, {
        id,
        duration: s.duration ?? 5000,
        icon: <s.Icon />,
        style: { '--normal-bg': s.bg, '--normal-text': s.text, '--normal-border': s.border },
    })
}
