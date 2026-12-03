// Room cleanup (server/rooms.js): an ended game stays 30 min after its end,
// so a reload of the end screen can show the results again.
import { describe, it, expect, beforeEach } from 'vitest'
import { rooms, cleanupRooms } from '../server/rooms.js'
import { ENDED_KEEP_MS } from '../server/config.js'

const MIN = 60 * 1000
function endedRoom(code, endedAt) {
  rooms.set(code, { code, phase: 'ended', endedAt, lastActivity: endedAt, slots: [] })
}

describe('cleanup of ended rooms', () => {
  beforeEach(() => rooms.clear())
  it('keeps the room for 30 min after the end, even without connected players', () => {
    expect(ENDED_KEEP_MS).toBe(30 * MIN)
    endedRoom('ABCD', 0)
    expect(cleanupRooms(29 * MIN)).toEqual([])
    expect(rooms.has('ABCD')).toBe(true)
  })
  it('deletes it after 30 min', () => {
    endedRoom('ABCD', 0)
    expect(cleanupRooms(31 * MIN)).toEqual(['ABCD'])
  })
  it('counts from the end, not from the last reload', () => {
    endedRoom('ABCD', 0)
    rooms.get('ABCD').lastActivity = 25 * MIN
    expect(cleanupRooms(31 * MIN)).toEqual(['ABCD'])
  })
})
