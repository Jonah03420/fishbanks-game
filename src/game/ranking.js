// Rank by net worth with ties sharing a rank (1, 1, 3, …):
// rank = 1 + number of teams with a strictly higher net worth.
export function rankOf(team, teams) {
    return 1 + teams.filter(t => t.netWorth > team.netWorth).length
}

// "1st", "2nd", "3rd", "4th", …
export function ordinal(n) {
    const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th')
    return `${n}${suffix}`
}
