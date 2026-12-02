import { useSyncExternalStore } from 'react'

// true while the media query matches; follows changes (resize, rotation).
// serverValue: result for server-side rendering (tests), where there is no
// window.
export function useMediaQuery(query, serverValue = true) {
    return useSyncExternalStore(
        onChange => {
            const mql = window.matchMedia(query)
            mql.addEventListener('change', onChange)
            return () => mql.removeEventListener('change', onChange)
        },
        () => window.matchMedia(query).matches,
        () => serverValue,
    )
}
