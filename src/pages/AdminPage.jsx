import { useId, useState } from 'react'
import { RotateCcw, Save, Settings } from 'lucide-react'
import { getAdminSettings, saveAdminSettings, resetAdminSettings, ADMIN_DEFAULTS } from '../game/adminSettings'
import { teamHex } from '../game/teamColors'
import { shipCount } from '../game/listingFormat'
import { cn } from '@/lib/utils'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import InfoTip from '../components/InfoTip'
import SettingToggle from '../components/SettingToggle'

const TEAM_FARBEN = ['🔴', '🟡', '🟢', '🔵']

function ColorDot({ farbe }) {
  return <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: teamHex(farbe) }} />
}
const PERSONALITIES = ['gierig', 'kooperativ', 'rational']
const PERSONALITY_LABEL = { gierig: 'Greedy', kooperativ: 'Cooperative', rational: 'Rational' }

// The parameter groups; all open at first (an instructor can fold them away)
const SECTIONS = ['game', 'economics', 'fish', 'ai', 'info']

function Section({ value, title, children }) {
  return (
    <AccordionItem value={value} className="bg-white/5 border! border-white/10 rounded-xl px-4">
      <AccordionTrigger className="min-h-11 items-center py-3 text-label hover:no-underline hover:text-white">{title}</AccordionTrigger>
      {/* h-auto: the generated inner div is pinned to the height measured on
          open, which clips the rows when the width changes later */}
      <AccordionContent className="pb-1 h-auto">
        <div className="divide-y divide-white/[0.06]">{children}</div>
      </AccordionContent>
    </AccordionItem>
  )
}

// One parameter: label (+ tooltip) and hint on the left, control on the right
// (below the label on phones). htmlFor: id of the number input in this row;
// without it the row holds a toggle group, labelled by the row's label.
function Row({ label, tip, hint, htmlFor, children }) {
  const autoId = useId()
  const labelId = `${htmlFor ?? autoId}-label`
  const hintId = `${htmlFor ?? autoId}-hint`
  return (
    <Field
      {...(htmlFor ? {} : { 'aria-labelledby': labelId })}
      className="flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 py-3 sm:*:w-auto"
    >
      <FieldContent className="min-w-0">
        <div className="flex items-center gap-1.5">
          {htmlFor
            ? <FieldLabel id={labelId} htmlFor={htmlFor} className="text-sm font-medium text-white leading-tight">{label}</FieldLabel>
            : <span id={labelId} className="text-sm font-medium text-white leading-tight">{label}</span>}
          {tip && <InfoTip label={typeof label === 'string' ? label : 'this setting'}>{tip}</InfoTip>}
        </div>
        {hint && <FieldDescription id={hintId} className="text-xs text-muted-foreground mt-0.5">{hint}</FieldDescription>}
      </FieldContent>
      <div className="sm:flex-none">{children}</div>
    </Field>
  )
}

function NumInput({ id, value, onChange, min, max, step = 1, prefix = '', suffix = '' }) {
  return (
    <div className="flex items-center gap-1.5">
      {prefix && <span className="text-muted-foreground text-xs">{prefix}</span>}
      <Input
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
        className="w-24 h-11 rounded-lg bg-white/10! border-white/20 px-2 text-sm md:text-sm text-right font-semibold"
      />
      {suffix && <span className="text-muted-foreground text-xs">{suffix}</span>}
    </div>
  )
}

// Option buttons of a row (toggle group); compact text
function Options({ className, ...props }) {
  return <SettingToggle className={cn('w-auto', className)} itemClassName="text-xs px-2.5 flex-none" {...props} />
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
          <Settings className="size-4" aria-hidden="true" />
          <div>
            <h1 className="font-bold text-sm leading-tight">Instructor Settings</h1>
            <p className="text-muted-foreground text-xs">Applied to the rooms you create on this device (and to your waiting room)</p>
          </div>
        </div>
        <div className="flex gap-2 ml-auto">
          <Button
            variant="outline"
            onClick={handleReset}
            className="h-11 px-3 rounded-xl text-xs bg-orange-500/15! hover:bg-orange-500/25! border-orange-500/30! text-orange-200 hover:text-orange-100"
          >
            <RotateCcw aria-hidden="true" />
            Reset to Defaults
          </Button>
          <Button
            onClick={handleSave}
            className="h-11 px-4 rounded-xl text-xs font-bold bg-good-fill hover:bg-green-800"
          >
            <Save aria-hidden="true" />
            Save & Return
          </Button>
        </div>
      </div>

      {/* Content: one column on phones and tablets, two on desktop */}
      <div className="flex-1 p-3 sm:p-5">
        <div className="w-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">

          {/* Left column */}
          <Accordion type="multiple" defaultValue={SECTIONS} className="gap-4">

            <Section value="game" title="Game Settings">
              <Row label="Number of teams" hint="Empty slots are filled by AI"
                tip="How many teams play. Slots without a player are played by the AI.">
                <Options
                  value={settings.numTeams}
                  options={[2, 3, 4, 5, 6].map(n => ({
                    value: n, label: String(n), disabled: n < minTeams,
                    title: n < minTeams ? 'Slot taken by a player' : undefined,
                  }))}
                  onChange={v => set('numTeams', v)}
                />
              </Row>
              <Row label="Starting fleet" htmlFor="set-startBoote" hint={`Default: ${shipCount(ADMIN_DEFAULTS.startBoote)}/team`}
                tip="Ships each team owns at the start of the game.">
                <NumInput id="set-startBoote" value={settings.startBoote} onChange={v => set('startBoote', v)} min={1} max={10} suffix={settings.startBoote === 1 ? 'ship' : 'ships'} />
              </Row>
              <Row label="Number of rounds" hint="Game length"
                tip="The game ends after this many rounds.">
                <Options
                  value={settings.maxRunden}
                  options={[{value:10,label:'10'},{value:15,label:'15'},{value:20,label:'20'}]}
                  onChange={v => set('maxRunden', v)}
                />
              </Row>
            </Section>

            <Section value="economics" title="Economics">
              <Row label="Fish price" htmlFor="set-fishPrice" hint={`Default: ${ADMIN_DEFAULTS.fishPrice}\u00a0€/fish`}
                tip="Revenue per fish caught.">
                <NumInput id="set-fishPrice" value={settings.fishPrice} onChange={v => set('fishPrice', v)} min={1} max={200} suffix="€/fish" />
              </Row>
              <Row label="New ship price (Shipyard)" htmlFor="set-newShipPrice" hint={`Default: ${ADMIN_DEFAULTS.newShipPrice}\u00a0€`}
                tip="Price of a new ship ordered at the shipyard.">
                <NumInput id="set-newShipPrice" value={settings.newShipPrice} onChange={v => set('newShipPrice', v)} min={50} max={2000} step={50} suffix="€" />
              </Row>
              <Row label="Interest rate" htmlFor="set-interestRate" hint={`Default: ${ADMIN_DEFAULTS.interestRate * 100}%/round on min balance`}
                tip="Interest per round on the lowest balance a team had during the round. A negative lowest balance costs 5 % instead.">
                <NumInput id="set-interestRate"
                  value={Math.round(settings.interestRate * 1000) / 10}
                  onChange={v => set('interestRate', v / 100)}
                  min={0} max={20} step={0.5}
                  suffix="%"
                />
              </Row>
              <Row label="Harbor cost/ship" htmlFor="set-harborCost" hint={`Default: ${ADMIN_DEFAULTS.harborCost}\u00a0€/round (no catch)`}
                tip="Cost per round for each ship that stays in the harbor. Harbor ships catch nothing.">
                <NumInput id="set-harborCost" value={settings.harborCost} onChange={v => set('harborCost', v)} min={0} max={500} step={5} suffix="€/round" />
              </Row>
              <Row label="Coastal cost/ship" htmlFor="set-coastalCost" hint={`Default: ${ADMIN_DEFAULTS.coastalCost}\u00a0€/round (max 15\u00a0fish/ship)`}
                tip="Operating cost per round for each ship fishing in the coastal zone.">
                <NumInput id="set-coastalCost" value={settings.coastalCost} onChange={v => set('coastalCost', v)} min={0} max={500} step={5} suffix="€/round" />
              </Row>
              <Row label="Deep Sea cost/ship" htmlFor="set-deepSeaCost" hint={`Default: ${ADMIN_DEFAULTS.deepSeaCost}\u00a0€/round (max 25\u00a0fish/ship)`}
                tip="Operating cost per round for each ship fishing in the deep sea.">
                <NumInput id="set-deepSeaCost" value={settings.deepSeaCost} onChange={v => set('deepSeaCost', v)} min={0} max={500} step={5} suffix="€/round" />
              </Row>
              <Row label="Starting capital" htmlFor="set-startingCapital" hint={`Default: ${ADMIN_DEFAULTS.startingCapital.toLocaleString()}\u00a0€/team`}
                tip="Money each team starts with.">
                <NumInput id="set-startingCapital" value={settings.startingCapital} onChange={v => set('startingCapital', v)} min={500} max={50000} step={500} suffix="€" />
              </Row>
            </Section>

          </Accordion>

          {/* Right column */}
          <Accordion type="multiple" defaultValue={SECTIONS} className="gap-4">

            <Section value="fish" title="Fish Population">
              <Row label="Max fish population" htmlFor="set-maxFishPopulation" hint={`Default: ${ADMIN_DEFAULTS.maxFishPopulation.toLocaleString()} (carrying capacity)`}
                tip="Carrying capacity: the most fish the ocean can hold. Regrowth slows down as the stock gets close to it.">
                <NumInput id="set-maxFishPopulation" value={settings.maxFishPopulation} onChange={v => set('maxFishPopulation', Math.max(v, settings.startingFishStock))} min={1000} max={20000} step={500} />
              </Row>
              <Row label="Starting fish stock" htmlFor="set-startingFishStock" hint={`Default: ${ADMIN_DEFAULTS.startingFishStock.toLocaleString()} (capped to max)`}
                tip="Fish in the ocean when the game starts (at most the maximum population).">
                <NumInput id="set-startingFishStock"
                  value={Math.min(settings.startingFishStock, maxFish)}
                  onChange={v => set('startingFishStock', Math.min(v, maxFish))}
                  min={100} max={maxFish} step={100}
                />
              </Row>
              <Row label="Reproduction rate" htmlFor="set-fishReproductionRate" hint={`Default: ${ADMIN_DEFAULTS.fishReproductionRate * 100}%/round (logistic growth)`}
                tip="How fast the stock regrows each round. Logistic growth: slow when few fish are left and near the maximum, fastest in between.">
                <NumInput id="set-fishReproductionRate"
                  value={Math.round(settings.fishReproductionRate * 1000) / 10}
                  onChange={v => set('fishReproductionRate', v / 100)}
                  min={1} max={30} step={0.5}
                  suffix="%"
                />
              </Row>
            </Section>

            <Section value="ai" title="AI Settings">
              <Row label="AI difficulty" hint="Applies to all AI-controlled slots"
                tip="Easy: plausible but deliberately not optimal choices (at most one new ship per round). Hard: weighs expected profit per zone, watches the stock trend and cuts back its fleet when the stock drops fast.">
                <Options
                  value={settings.schwierigkeitsgrad}
                  options={[
                    {value:'leicht', label:'Easy'},
                    {value:'schwer', label:'Hard', activeClass:'data-[state=on]:bg-orange-700 data-[state=on]:hover:bg-orange-700'},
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
                  <Options
                    value={settings.aiPersonalities[slot] || 'gierig'}
                    options={PERSONALITIES.map(p => ({ value: p, label: PERSONALITY_LABEL[p] }))}
                    onChange={v => setPersonality(slot, v)}
                  />
                </Row>
              ))}
            </Section>

            <Section value="info" title="Information (Asymmetry)">
              <Row label="Information mode" hint="Original: teams only see their own catch per ship; stock and other teams' catches and balances are revealed at the end"
                tip="Full information: every team sees the fish stock and all teams' results. Original (hidden stock): as in the MIT original.">
                <Options
                  value={settings.infoMode}
                  options={[
                    {value:'full', label:'Full information'},
                    {value:'hidden', label:'Original (hidden stock)', activeClass:'data-[state=on]:bg-highlight-fill data-[state=on]:hover:bg-highlight-fill'},
                  ]}
                  onChange={v => set('infoMode', v)}
                />
              </Row>
            </Section>

          </Accordion>
        </div>
      </div>
    </div>
  )
}
