import { cn } from '@/lib/utils'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

// One-of-n setting (lobby, Instructor Settings) as a shadcn toggle group:
// a radiogroup, arrow keys move between the options. The values may be
// numbers or strings; onChange gets the option's own value back. Clicking
// the active option again keeps it (Radix would clear the value).
// options: [{ value, label, disabled?, title?, activeClass? }]
// activeClass: fill of the chosen option (default: teal primary, like the
// main buttons; white on teal-700 = 5.5:1).
export default function SettingToggle({ value, options, onChange, className, itemClassName, ...rest }) {
  return (
    <ToggleGroup
      type="single"
      spacing={2}
      value={String(value)}
      onValueChange={v => {
        const opt = options.find(o => String(o.value) === v)
        if (opt && opt.value !== value) onChange(opt.value)
      }}
      className={cn('w-full flex-wrap', className)}
      {...rest}
    >
      {options.map(opt => (
        <ToggleGroupItem
          key={opt.value}
          value={String(opt.value)}
          disabled={opt.disabled}
          title={opt.title}
          className={cn(
            'h-11 min-w-11 flex-1 rounded-xl px-3 text-sm font-bold bg-white/10 text-blue-200 hover:bg-white/20 hover:text-white disabled:opacity-30',
            'data-[state=on]:text-white data-[state=on]:shadow-sm',
            opt.activeClass ?? 'data-[state=on]:bg-primary data-[state=on]:hover:bg-primary',
            itemClassName,
          )}
        >
          {opt.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
