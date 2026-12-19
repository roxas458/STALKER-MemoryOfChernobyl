// Short mechanical detents and band-limited wind, synthesized locally after a gesture.
let ctx: AudioContext | undefined
let output: GainNode
let noise: AudioBuffer
let level = 0.35

export function volume(value: number) {
  level = value
  if (ctx) output.gain.setTargetAtTime(level, ctx.currentTime, 0.02)
}

function start() {
  if (!window.AudioContext) return
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume()
    return
  }
  ctx = new AudioContext()
  output = ctx.createGain()
  output.gain.value = level
  output.connect(ctx.destination)
  noise = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const wind = ctx.createBufferSource()
  wind.buffer = noise
  wind.loop = true
  const low = ctx.createBiquadFilter()
  low.type = 'lowpass'
  low.frequency.value = 230
  const cycle = ctx.createOscillator()
  const depth = ctx.createGain()
  depth.gain.value = 105
  cycle.frequency.value = 0.085
  cycle.connect(depth).connect(low.frequency)
  cycle.start()
  wind.connect(low).connect(output)
  wind.start()
}

export function click(sound: 'hover' | 'press' | 'radio' = 'press') {
  if (sound !== 'hover') start()
  if (!ctx || !level) return
  const gain = ctx.createGain()
  const filter = ctx.createBiquadFilter()
  const source = ctx.createBufferSource()
  const time = ctx.currentTime
  const length = sound === 'radio' ? 0.19 : sound === 'press' ? 0.095 : 0.045
  source.buffer = noise
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(sound === 'hover' ? 1800 : 940, time)
  filter.frequency.exponentialRampToValueAtTime(340, time + length)
  gain.gain.setValueAtTime(sound === 'hover' ? 0.23 : 0.62, time)
  gain.gain.exponentialRampToValueAtTime(0.001, time + length)
  source.connect(filter).connect(gain).connect(output)
  source.start()
  source.stop(time + length)
}
