export interface LevelInfo {
  /** 1-based level number */
  number: number
  machine: string
  goal: string
  /** Friendly names first, with the real instruction mnemonics in brackets */
  teaches: string[]
}

export const LEVELS: LevelInfo[] = [
  {
    number: 1,
    machine: 'Push-button lamp',
    goal: 'Turn the lamp on while the button is held.',
    teaches: ['Is it on? (XIC)', 'Turn on (OTE)'],
  },
  {
    number: 2,
    machine: 'Safety stop',
    goal: 'Keep the lamp on unless the emergency stop is pressed.',
    teaches: ['Is it off? (XIO)', 'Branches'],
  },
  {
    number: 3,
    machine: 'Motor start/stop',
    goal: 'Start runs the motor until Stop is pressed.',
    teaches: ['Seal-in circuit', 'Latch (OTL)', 'Unlatch (OTU)'],
  },
  {
    number: 4,
    machine: 'Delayed fan',
    goal: 'The fan starts 5 s after the heater and runs 10 s after it stops.',
    teaches: ['On-delay timer (TON)', 'Off-delay timer (TOF)'],
  },
  {
    number: 5,
    machine: 'Box counter',
    goal: 'Stop the conveyor after 6 boxes pass the sensor.',
    teaches: ['Count up (CTU)', 'Reset (RES)'],
  },
  {
    number: 6,
    machine: 'Tank fill station',
    goal: 'Fill to the high level, mix for 8 s, then drain to low.',
    teaches: ['Everything so far, together'],
  },
]
