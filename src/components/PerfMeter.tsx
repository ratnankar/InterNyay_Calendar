import { useEffect, useState } from 'react'
import { Pressable, Text } from 'react-native'

const TICK = 50

// Diagnostic only (the "perf" build profile). A timer that fires late means the JavaScript thread was busy,
// so the lateness is how long taps and redraws had to wait. Tap the box to reset.
export default function PerfMeter() {
  const [stall, setStall] = useState({ last: 0, worst: 0, total: 0 })
  useEffect(() => {
    let due = Date.now() + TICK
    const timer = setInterval(() => {
      const late = Date.now() - due
      due = Date.now() + TICK
      if (late > 80) setStall(s => ({ last: late, worst: Math.max(s.worst, late), total: s.total + late }))
    }, TICK)
    return () => clearInterval(timer)
  }, [])
  return (
    <Pressable
      onPress={() => setStall({ last: 0, worst: 0, total: 0 })}
      style={{ position: 'absolute', left: 8, bottom: 40, padding: 8, borderRadius: 8, backgroundColor: '#000c' }}
    >
      <Text style={{ color: '#fff', fontSize: 12 }}>{`JS busy  last ${stall.last}  worst ${stall.worst}  total ${stall.total} ms`}</Text>
    </Pressable>
  )
}
