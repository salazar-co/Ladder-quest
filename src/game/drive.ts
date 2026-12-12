import { bit, type TagValues } from '../engine'
import type { Plant } from './io'

/** Fault code a drive reports when the motor is overloaded (e.g. a blocked pump). */
export const OVERLOAD_FAULT = 7

/** Hertz per second the drive ramps its output frequency. */
export const DRIVE_RAMP_HZ_PER_S = 20

/**
 * A variable frequency drive controlled over the network, the way most drives
 * behave in "3-wire" network control:
 *
 * - A Start bit starts it, and it keeps running after Start goes off.
 * - A Stop bit stops it. Stop always wins.
 * - FreqCommand is the speed reference in hundredths of a hertz (6000 = 60 Hz).
 * - If `blockedTag` is ON while it runs for a second, it trips on an overload
 *   fault and coasts to a stop. A rising edge on ClearFaults clears the fault,
 *   but only once the cause is gone. Clearing never restarts the motor.
 *
 * State is kept in hundredths of a hertz; status comes back as `<name>:I.*` inputs.
 */
export function drivePlant(name: string, blockedTag?: string): Plant {
  const o = (m: string) => `${name}:O.${m}`
  return {
    initial: { freq: 0, running: 0, faulted: 0, code: 0, blockedMs: 0, lastClear: 0 },
    step: (s, out: TagValues, dt) => {
      let { running, faulted, code, blockedMs } = s
      const clear = bit(out, o('ClearFaults'))
      const blocked = blockedTag ? bit(out, blockedTag) : false
      if (faulted) {
        running = 0
        if (clear && !s.lastClear && !blocked) {
          faulted = 0
          code = 0
        }
      } else {
        if (bit(out, o('Stop'))) running = 0
        else if (bit(out, o('Start'))) running = 1
        blockedMs = running && blocked ? blockedMs + dt : 0
        if (blockedMs >= 1000) {
          faulted = 1
          code = OVERLOAD_FAULT
          running = 0
          blockedMs = 0
        }
      }
      const command = Math.max(0, Math.min(6000, Math.round(Number(out[o('FreqCommand')] ?? 0))))
      const target = running ? command : 0
      const stepSize = (DRIVE_RAMP_HZ_PER_S * 100 * dt) / 1000
      // A fault coasts the motor; otherwise ramp toward the target.
      let freq = faulted ? 0 : s.freq
      if (freq < target) freq = Math.min(target, freq + stepSize)
      else if (freq > target) freq = Math.max(target, freq - stepSize)
      return { freq, running, faulted, code, blockedMs, lastClear: clear ? 1 : 0 }
    },
    sensors: (s) => ({
      [`${name}:I.Active`]: s.running === 1,
      [`${name}:I.Ready`]: s.faulted === 0,
      [`${name}:I.Faulted`]: s.faulted === 1,
      [`${name}:I.FaultCode`]: s.code,
      [`${name}:I.OutputFreq`]: Math.round(s.freq),
    }),
  }
}
