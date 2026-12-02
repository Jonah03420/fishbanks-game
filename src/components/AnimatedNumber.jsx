import NumberFlow from '@number-flow/react'

// A number that rolls to its new value when it changes (NumberFlow).
// - no animation on the first render (NumberFlow only animates updates)
// - none under prefers-reduced-motion (respectMotionPreference, default on)
// - tabular figures, same formatting as toLocaleString() (default locale)
// Only for values the team view actually contains: callers render "hidden"
// themselves when the server withheld a value (src/game/visibility.js).
export default function AnimatedNumber({ value, suffix = '', prefix = '', signed = false, className }) {
    return (
        <NumberFlow
            value={value}
            prefix={prefix}
            suffix={suffix}
            format={signed ? { signDisplay: 'exceptZero' } : undefined}
            respectMotionPreference
            className={className}
            style={{ fontVariantNumeric: 'tabular-nums' }}
        />
    )
}
