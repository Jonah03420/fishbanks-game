// Socket payload guards. Every socket handler runs through safeOn(): the
// payload is coerced to a plain object (null, primitives and arrays become {}),
// and any exception is logged instead of crashing the process. All rooms live
// in memory, so one uncaught throw would end every running session.

export function asObject(payload) {
  return payload !== null && typeof payload === 'object' && !Array.isArray(payload) ? payload : {}
}

export function safeOn(socket, event, handler) {
  socket.on(event, payload => {
    try {
      handler(asObject(payload))
    } catch (err) {
      console.error(`Error in '${event}' handler (socket ${socket.id}):`, err)
    }
  })
}

// Same guard for timer callbacks (listing countdowns, AI bid reactions).
export function safeTimeout(label, fn, ms) {
  return setTimeout(() => {
    try { fn() } catch (err) { console.error(`Error in timer '${label}':`, err) }
  }, ms)
}
