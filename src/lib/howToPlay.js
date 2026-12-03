// "How to play" dialog: shown once per browser, at the first game start.
// localStorage can throw (private mode, blocked storage, no window during the
// server-side render tests); then the dialog is simply shown again next time.
const KEY = 'fishbanks.howToPlaySeen'

export function hasSeenHowToPlay() {
  try { return window.localStorage.getItem(KEY) === '1' } catch { return false }
}

export function markHowToPlaySeen() {
  try { window.localStorage.setItem(KEY, '1') } catch { /* not stored: shown again next game */ }
}
