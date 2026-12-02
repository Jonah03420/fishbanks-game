import { IconTag } from '../icons'

// SECONDARY ship market: distress sale / emergency buy (max 2 each per round).
// The trades are sent with the round decision (useDecisionDraft).
export default function QuickTrade({ activeTeam, draft, buyCount, sellCount, emergencyBuyPrice, distressSalePrice }) {
    return (
        <div className="bg-orange-500/5 border border-orange-400/20 rounded-lg p-2.5 mb-2">
            <div className="text-xs font-bold text-orange-300/90 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                <IconTag className="w-3.5 h-3.5" /> Quick Trade <span className="text-orange-500/70 font-normal normal-case tracking-normal">— emergency only · unfavorable prices</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {/* Distress Sale */}
                <div className="bg-white/5 border border-white/10 rounded-lg p-2.5">
                    <div className="text-xs font-bold text-orange-300 mb-1">Distress Sale <span className="text-blue-400 font-normal">({sellCount}/2 used)</span></div>
                    <button
                        onClick={draft.handleBootVerkaufen}
                        disabled={activeTeam.fleet <= 1 || sellCount >= 2}
                        className="w-full bg-white/15 hover:bg-white/25 disabled:opacity-40 disabled:cursor-not-allowed font-medium py-1.5 px-2 max-sm:min-h-11 rounded-lg transition-colors text-xs text-blue-100 border border-white/10 mb-1.5"
                    >
                        {sellCount >= 2 ? 'Used this round' : `Sell 1 Ship – receive ${distressSalePrice.toLocaleString()}€`}
                        {activeTeam.fleet <= 1 && sellCount < 2 && <span className="block text-xs text-blue-400 mt-0.5">(min. 1 ship)</span>}
                    </button>
                    <div className="text-xs text-orange-400/80">½ market price · max 2/round</div>
                </div>

                {/* Emergency Buy */}
                <div className="bg-white/5 border border-white/10 rounded-lg p-2.5">
                    <div className="text-xs font-bold text-orange-300 mb-1">Emergency Buy <span className="text-blue-400 font-normal">({buyCount}/2 used)</span></div>
                    <button
                        onClick={draft.handleBootKaufen}
                        disabled={buyCount >= 2}
                        className="w-full bg-white/15 hover:bg-white/25 disabled:opacity-40 disabled:cursor-not-allowed font-medium py-1.5 px-2 max-sm:min-h-11 rounded-lg transition-colors text-xs text-blue-100 border border-white/10 mb-1.5"
                    >
                        {buyCount >= 2 ? 'Used this round' : `Buy 1 Ship – pay ${emergencyBuyPrice.toLocaleString()}€`}
                        {activeTeam.bankBalance < emergencyBuyPrice && buyCount < 2 && <span className="block text-xs text-orange-400 mt-0.5">(will go negative)</span>}
                    </button>
                    {draft.buyConfirm && <div className="text-xs text-green-300 mb-1">+1 ship purchased for {emergencyBuyPrice.toLocaleString()}€</div>}
                    <div className="text-xs text-orange-400/80">1.5× market price · max 2/round</div>
                </div>
            </div>
        </div>
    )
}
