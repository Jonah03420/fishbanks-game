import { useId, useState } from 'react'
import { getAdminSettings, saveAdminSettings, resetAdminSettings, ADMIN_DEFAULTS } from '../game/adminSettings'
import { IconGear } from '../components/icons'
import { teamHex } from '../game/teamColors'
import { shipCount } from '../game/listingFormat'

const TEAM_FARBEN = ['🔴', '🟡', '🟢', '🔵']

function ColorDot({ farbe }) {
  return <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: teamHex(farbe) }} />
}
const PERSONALITIES = ['gierig', 'kooperativ', 'rational']
const PERSONALITY_LABEL = { gierig: 'Greedy', kooperativ: 'Cooperative', rational: 'Rational' }

function Section({ title, children }) {
  return (
    <div className="bg-white/5 border border-white/10 rounded-xl px-4 pt-4 pb-1">
      <h3 className="text-xs font-bold text-blue-200 uppercase tracking-wider mb-1">{title}</h3>
      <div className="divide-y divide-white/[0.06]">{children}</div>
    </div>
  )
}

// htmlFor: id of the number input in this row (a <label> for it); without
// it the row holds a button group, which is labelled by the row's label.
function Row({ label, hint, htmlFor, children }) {
  const autoId = useId()
  const labelId = `${htmlFor ?? autoId}-label`
  const hintId = `${htmlFor ?? autoId}-hint`
  const LabelTag = htmlFor ? 'label' : 'div'
  return (
    // phone: control below the label; from sm: side by side
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 py-3">
      <div className="flex-1 min-w-0">
        <LabelTag id={labelId} htmlFor={htmlFor} className="block text-sm font-medium text-white leading-tight">{label}</LabelTag>
        {hint && <div id={hintId} className="text-xs text-blue-200 mt-0.5">{hint}</div>}
      </div>
      <div className="sm:flex-none" {...(htmlFor ? {} : { role: 'group', 'aria-labelledby': labelId })}>{children}</div>
    </div>
  )
}

function NumInput({ id, value, onChange, min, max, step = 1, prefix = '', suffix = '' }) {
  return (
    <div className="flex items-center gap-1.5">
      {prefix && <span className="text-blue-200 text-xs">{prefix}</span>}
      <input
        id={id}
        aria-describedby={`${id}-hint`}
        type="number"
        inputMode={step < 1 ? 'decimal' : 'numeric'}
        value={value}
        onChange={e => {
          const v = step < 1 ? parseFloat(e.target.value) : parseInt(e.target.value)
          if (!isNaN(v) && v >= min && v <= max) onChange(v)
        }}
        min={min}
        max={max}
        step={step}
        className="w-24 min-h-11 bg-white/10 border border-white/20 rounded-lg px-2 py-1.5 text-white text-sm text-right focus:outline-none focus:border-blue-400 transition-colors"
      />
      {suffix && <span className="text-blue-200 text-xs">{suffix}</span>}
    </div>
  )
}

function BtnGroup({ value, options, onChange }) {
  return (
    <div className="flex flex-wrap gap-1">
      {options.map(opt => (
        <button
          key={opt.value}
          onClick={() => onChange(opt.value)}
          disabled={opt.disabled}
          title={opt.title}
          className={`disabled:opacity-30 disabled:cursor-not-allowed px-2.5 py-1.5 min-h-11 min-w-11 rounded-lg text-xs font-bold transition-colors ${
            value === opt.value
              ? (opt.activeClass ?? 'bg-green-700 text-white')
              : 'bg-white/10 hover:bg-white/20 text-blue-200 hover:text-white'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

// Instructor-Konfiguration — in Abschnitt 4.4 (Ausblick) der Arbeit noch als
// nicht angebunden beschrieben, seit Schritt 3c angebunden: Gespeichert wird in localStorage
// (adminSettings.js); LobbyPage.jsx sendet die Werte beim Erstellen eines
// Raums mit (create-room) und, aus dem Warteraum geöffnet, über onSave
// (update-settings) an den bestehenden Raum. Der Server prüft jeden Wert
// (server/validation.js, Grenzen in src/game/settingsLimits.js).
// initialSettings: opened from the waiting room, the room's current values
// (fromRoomSettings), so saving keeps the lobby choices. minTeams: team counts
// below it are taken by players and can't be chosen (the server checks too).
export default function AdminPage({ onBack, onSave, initialSettings, minTeams = 2 }) {
  const [settings, setSettings] = useState(() => initialSettings ?? getAdminSettings())

  function set(key, value) {
    setSettings(s => ({ ...s, [key]: value }))
  }

  function setPersonality(slot, value) {
    setSettings(s => {
      const p = [...s.aiPersonalities]
      p[slot] = value
      return { ...s, aiPersonalities: p }
    })
  }

  function handleReset() {
    resetAdminSettings()
    setSettings({ ...ADMIN_DEFAULTS, numTeams: Math.max(ADMIN_DEFAULTS.numTeams, minTeams), aiPersonalities: [...ADMIN_DEFAULTS.aiPersonalities] })
  }

  function handleSave() {
    saveAdminSettings(settings)
    onSave?.(settings)
    onBack()
  }

  // ── Settings panel ────────────────────────────────────────────────────────
  const maxFish = settings.maxFishPopulation

  return (
    <div className="w-full min-h-dvh bg-blue-900 text-white flex flex-col">

      {/* Header (stays on top while scrolling, so Save is always reachable) */}
      <div className="sticky top-0 z-10 flex-none flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-white/10 bg-blue-950/95 backdrop-blur">
        <div className="flex items-center gap-3">
          <IconGear className="w-4 h-4" />
          <div>
            <h1 className="font-bold text-sm leading-tight">Instructor Settings</h1>
            <p className="text-blue-200 text-xs">Applied to the rooms you create on this device (and to your waiting room)</p>
          </div>
        </div>
        <div className="flex gap-2 ml-auto">
          <button
            onClick={handleReset}
            className="px-3 py-2 min-h-11 bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/30 text-orange-200 rounded-xl text-xs font-medium transition-colors"
          >
            Reset to Defaults
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 min-h-11 bg-green-700 hover:bg-green-600 rounded-xl text-xs font-bold transition-colors"
          >
            Save & Return
          </button>
        </div>
      </div>

      {/* Content: one column on phones and tablets, two on desktop */}
      <div className="flex-1 p-3 sm:p-5">
        <div className="w-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-2 gap-4">

          {/* Left column */}
          <div className="space-y-4">

            <Section title="Game Settings">
              <Row label="Number of teams" hint="Empty slots are filled by AI">
                <BtnGroup
                  value={settings.numTeams}
                  options={[2, 3, 4, 5, 6].map(n => ({
                    value: n, label: String(n), disabled: n < minTeams,
                    title: n < minTeams ? 'Slot taken by a player' : undefined,
                  }))}
                  onChange={v => set('numTeams', v)}
                />
              </Row>
              <Row label="Starting fleet" htmlFor="set-startBoote" hint={`Default: ${shipCount(ADMIN_DEFAULTS.startBoote)}/team`}>
                <NumInput id="set-startBoote" value={settings.startBoote} onChange={v => set('startBoote', v)} min={1} max={10} suffix={settings.startBoote === 1 ? 'ship' : 'ships'} />
              </Row>
              <Row label="Number of rounds" hint="Game length">
                <BtnGroup
                  value={settings.maxRunden}
                  options={[{value:10,label:'10'},{value:15,label:'15'},{value:20,label:'20'}]}
                  onChange={v => set('maxRunden', v)}
                />
              </Row>
            </Section>

            <Section title="Economics">
              <Row label="Fish price" htmlFor="set-fishPrice" hint={`Default: ${ADMIN_DEFAULTS.fishPrice}\u00a0€/fish`}>
                <NumInput id="set-fishPrice" value={settings.fishPrice} onChange={v => set('fishPrice', v)} min={1} max={200} suffix="€/fish" />
              </Row>
              <Row label="New ship price (Shipyard)" htmlFor="set-newShipPrice" hint={`Default: ${ADMIN_DEFAULTS.newShipPrice}\u00a0€`}>
                <NumInput id="set-newShipPrice" value={settings.newShipPrice} onChange={v => set('newShipPrice', v)} min={50} max={2000} step={50} suffix="€" />
              </Row>
              <Row label="Interest rate" htmlFor="set-interestRate" hint={`Default: ${ADMIN_DEFAULTS.interestRate * 100}%/round on min balance`}>
                <NumInput id="set-interestRate"
                  value={Math.round(settings.interestRate * 1000) / 10}
                  onChange={v => set('interestRate', v / 100)}
                  min={0} max={20} step={0.5}
                  suffix="%"
                />
              </Row>
              <Row label="Harbor cost/ship" htmlFor="set-harborCost" hint={`Default: ${ADMIN_DEFAULTS.harborCost}\u00a0€/round (no catch)`}>
                <NumInput id="set-harborCost" value={settings.harborCost} onChange={v => set('harborCost', v)} min={0} max={500} step={5} suffix="€/round" />
              </Row>
              <Row label="Coastal cost/ship" htmlFor="set-coastalCost" hint={`Default: ${ADMIN_DEFAULTS.coastalCost}\u00a0€/round (max 15\u00a0fish/ship)`}>
                <NumInput id="set-coastalCost" value={settings.coastalCost} onChange={v => set('coastalCost', v)} min={0} max={500} step={5} suffix="€/round" />
              </Row>
              <Row label="Deep Sea cost/ship" htmlFor="set-deepSeaCost" hint={`Default: ${ADMIN_DEFAULTS.deepSeaCost}\u00a0€/round (max 25\u00a0fish/ship)`}>
                <NumInput id="set-deepSeaCost" value={settings.deepSeaCost} onChange={v => set('deepSeaCost', v)} min={0} max={500} step={5} suffix="€/round" />
              </Row>
              <Row label="Starting capital" htmlFor="set-startingCapital" hint={`Default: ${ADMIN_DEFAULTS.startingCapital.toLocaleString()}\u00a0€/team`}>
                <NumInput id="set-startingCapital" value={settings.startingCapital} onChange={v => set('startingCapital', v)} min={500} max={50000} step={500} suffix="€" />
              </Row>
            </Section>

          </div>

          {/* Right column */}
          <div className="space-y-4">

            <Section title="Fish Population">
              <Row label="Max fish population" htmlFor="set-maxFishPopulation" hint={`Default: ${ADMIN_DEFAULTS.maxFishPopulation.toLocaleString()} (carrying capacity)`}>
                <NumInput id="set-maxFishPopulation" value={settings.maxFishPopulation} onChange={v => set('maxFishPopulation', Math.max(v, settings.startingFishStock))} min={1000} max={20000} step={500} />
              </Row>
              <Row label="Starting fish stock" htmlFor="set-startingFishStock" hint={`Default: ${ADMIN_DEFAULTS.startingFishStock.toLocaleString()} (capped to max)`}>
                <NumInput id="set-startingFishStock"
                  value={Math.min(settings.startingFishStock, maxFish)}
                  onChange={v => set('startingFishStock', Math.min(v, maxFish))}
                  min={100} max={maxFish} step={100}
                />
              </Row>
              <Row label="Reproduction rate" htmlFor="set-fishReproductionRate" hint={`Default: ${ADMIN_DEFAULTS.fishReproductionRate * 100}%/round (logistic growth)`}>
                <NumInput id="set-fishReproductionRate"
                  value={Math.round(settings.fishReproductionRate * 1000) / 10}
                  onChange={v => set('fishReproductionRate', v / 100)}
                  min={1} max={30} step={0.5}
                  suffix="%"
                />
              </Row>
            </Section>

            <Section title="AI Settings">
              <Row label="AI difficulty" hint="Applies to all AI-controlled slots">
                <BtnGroup
                  value={settings.schwierigkeitsgrad}
                  options={[
                    {value:'leicht', label:'Easy', activeClass:'bg-green-700 text-white'},
                    {value:'schwer', label:'Hard', activeClass:'bg-orange-700 text-white'},
                  ]}
                  onChange={v => set('schwierigkeitsgrad', v)}
                />
              </Row>
              {[1, 2, 3].map(slot => (
                <Row
                  key={slot}
                  label={<span className="flex items-center gap-1.5"><ColorDot farbe={TEAM_FARBEN[slot]} />Slot {slot + 1} personality</span>}
                  hint="Not used by the game yet (planned; the AI plays by its difficulty)"
                >
                  <BtnGroup
                    value={settings.aiPersonalities[slot] || 'gierig'}
                    options={PERSONALITIES.map(p => ({ value: p, label: PERSONALITY_LABEL[p] }))}
                    onChange={v => setPersonality(slot, v)}
                  />
                </Row>
              ))}
            </Section>

            <Section title="Information (Asymmetry)">
              <Row label="Information mode" hint="Original: teams only see their own catch per ship; stock and other teams' catches and balances are revealed at the end">
                <BtnGroup
                  value={settings.infoMode}
                  options={[
                    {value:'full', label:'Full information', activeClass:'bg-green-700 text-white'},
                    {value:'hidden', label:'Original (hidden stock)', activeClass:'bg-amber-700 text-white'},
                  ]}
                  onChange={v => set('infoMode', v)}
                />
              </Row>
            </Section>

          </div>
        </div>
      </div>
    </div>
  )
}
