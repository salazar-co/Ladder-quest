import { rung, type Program, type TagValues } from '../engine'
import type { LevelTest } from './checker'
import type { HmiPlay } from '../hmi/types'
import type { NetPlay } from '../net/types'
import type { Device, IoTag, Plant } from './io'
import { stMotor, stOven, stTower, stTraffic, type StPlay } from './levelsAdvanced'
import { hmiAlarms, hmiConveyor, hmiDiagnose, hmiScreens, hmiTank } from './levelsHmi'
import { analogTank, batchScale, fixMixer, pumpAlarms, trafficLight } from './levelsIntermediate'
import { canFrames, canWiring, driveControl, driveFaults, netAddresses, netDiagnose, netMessage, netProduced, netRemoteIo } from './levelsNetwork'
import { level4, level5, level6 } from './levelsTimers'

export type Track = 'beginner' | 'intermediate' | 'hmi' | 'advanced' | 'network'

export interface LevelInfo {
  /** Unique level number, used in links and saved progress. */
  number: number
  track: Track
  machine: string
  goal: string
  /** Friendly names first, with the real instruction mnemonics in brackets */
  teaches: string[]
  /** Everything needed to play a ladder level. Missing means "coming soon". */
  play?: LevelPlay
  /** HMI levels: the program is written and the player builds screens. */
  hmi?: HmiPlay
  /** Structured text levels: the program is typed, not drawn. */
  st?: StPlay
  /** Network levels: the player configures devices and connections. */
  net?: NetPlay
}

export const isPlayable = (level: LevelInfo): boolean => Boolean(level.play || level.hmi || level.st || level.net)

export interface LevelPlay {
  /** A short story: what the machine is and what "working" means. */
  brief: string[]
  tags: IoTag[]
  devices: Device[]
  start: Program
  /** Guided steps for beginners, shown in order. */
  hints: string[]
  tests: LevelTest[]
  /** A program that passes, used to test the level itself. */
  solution: Program
  /** Simulated machine physics, for levels with sensors (e.g. a tank). */
  plant?: Plant
  /** Tag values at power-up, e.g. a recipe target. */
  initial?: TagValues
}

const emptyStart: Program = { rungs: [rung()] }

/* -------------------------------------------------------------------------- */
/* Level 1: push-button lamp                                                   */
/* -------------------------------------------------------------------------- */

const level1: LevelPlay = {
  brief: [
    'Welcome to your first job! A panel has a push button and a lamp, wired to the controller. Nobody has programmed it yet.',
    'Make the lamp light up while someone holds the button, and go out when they let go.',
  ],
  tags: [
    { name: 'Button', type: 'BOOL', io: 'input', momentary: true, description: 'Push button (ON while held)' },
    { name: 'Lamp', type: 'BOOL', io: 'output', description: 'Panel lamp' },
  ],
  devices: [
    { tag: 'Button', kind: 'pushbutton', label: 'Button' },
    { tag: 'Lamp', kind: 'lamp', label: 'Lamp', color: 'amber' },
  ],
  start: emptyStart,
  hints: [
    'A rung is like a wire from the left rail to the right rail. Power flows left to right, and an output at the end does something when power reaches it.',
    'Click “Is it on?” (XIC) in the palette, then click the yellow + on rung 0. Pick the tag Button. It passes power only while the button is ON.',
    'Click “Turn on” (OTE), then click the + to the right of your first instruction. Pick the tag Lamp. It turns the lamp ON while power reaches it.',
    'Press Run, then hold the Button on the machine. Watch the wire turn green and the lamp light. When it works, press Check my program.',
  ],
  tests: [
    {
      name: 'Lamp stays off at first',
      steps: [{ expect: { Lamp: false }, fail: 'The lamp is on before anyone touches the button. It should start off.' }],
    },
    {
      name: 'Lamp lights while the button is held',
      steps: [{ press: ['Button'], expect: { Lamp: true }, fail: 'Holding the button didn’t light the lamp.' }],
    },
    {
      name: 'Lamp goes out on release',
      steps: [
        { press: ['Button'], expect: { Lamp: true }, fail: 'Holding the button didn’t light the lamp.' },
        { release: ['Button'], expect: { Lamp: false }, fail: 'The lamp stayed on after the button was released. It should go out.' },
      ],
    },
  ],
  solution: { rungs: [{ elements: [{ kind: 'instruction', op: 'XIC', tag: 'Button' }, { kind: 'instruction', op: 'OTE', tag: 'Lamp' }] }] },
}

/* -------------------------------------------------------------------------- */
/* Level 2: safety stop                                                        */
/* -------------------------------------------------------------------------- */

const level2: LevelPlay = {
  brief: [
    'A conveyor has a “running” lamp, a Run switch, and a big red emergency stop (E-stop). There’s also a Lamp Test button so operators can check the bulb.',
    'The lamp should be on when the Run switch is on and the E-stop is NOT pressed. The Lamp Test button lights it any time, no matter what.',
  ],
  tags: [
    { name: 'Run_Switch', type: 'BOOL', io: 'input', description: 'Run selector switch (ON in Run)' },
    { name: 'E_Stop', type: 'BOOL', io: 'input', description: 'E-stop (ON while pressed in)' },
    { name: 'Lamp_Test', type: 'BOOL', io: 'input', momentary: true, description: 'Lamp test push button (ON while held)' },
    { name: 'Running_Lamp', type: 'BOOL', io: 'output', description: 'Conveyor running lamp' },
  ],
  devices: [
    { tag: 'Run_Switch', kind: 'switch', label: 'Run' },
    { tag: 'E_Stop', kind: 'switch', label: 'E-stop' },
    { tag: 'Lamp_Test', kind: 'pushbutton', label: 'Lamp test' },
    { tag: 'Running_Lamp', kind: 'lamp', label: 'Running', color: 'green' },
  ],
  start: emptyStart,
  hints: [
    'Two instructions in a row act like AND: power must pass both. “Is it off?” (XIO) passes power only when its tag is OFF, which is perfect for the E-stop.',
    'Place “Is it on?” Run_Switch on rung 0. Select it and click Add branch: that adds a second, parallel path underneath, which acts like OR.',
    'Inside the top path, use the + right after Run_Switch to add “Is it off?” E_Stop. On the bottom path, add “Is it on?” Lamp_Test. Keeping E_Stop inside the top path is what lets Lamp Test work even during an E-stop.',
    'After the branch, add “Turn on” Running_Lamp. Run it, flip the switches, hold Lamp test, then press Check my program.',
  ],
  tests: [
    {
      name: 'Lamp follows the Run switch',
      steps: [
        { expect: { Running_Lamp: false }, fail: 'The lamp is on with the Run switch off.' },
        { set: { Run_Switch: true }, expect: { Running_Lamp: true }, fail: 'Turning the Run switch on didn’t light the lamp.' },
        { set: { Run_Switch: false }, expect: { Running_Lamp: false }, fail: 'The lamp stayed on after the Run switch was turned off.' },
      ],
    },
    {
      name: 'E-stop turns the lamp off',
      steps: [
        { set: { Run_Switch: true }, expect: { Running_Lamp: true }, fail: 'Turning the Run switch on didn’t light the lamp.' },
        { set: { E_Stop: true }, expect: { Running_Lamp: false }, fail: 'The lamp stayed on with the E-stop pressed. The E-stop must always win.' },
      ],
    },
    {
      name: 'Lamp test lights the lamp any time',
      steps: [
        { press: ['Lamp_Test'], expect: { Running_Lamp: true }, fail: 'Holding Lamp Test with the Run switch off didn’t light the lamp.' },
        { set: { E_Stop: true }, expect: { Running_Lamp: true }, fail: 'Lamp Test didn’t light the lamp while the E-stop was pressed. It should work no matter what.' },
        { release: ['Lamp_Test'], expect: { Running_Lamp: false }, fail: 'The lamp stayed on after Lamp Test was released.' },
      ],
    },
  ],
  solution: {
    rungs: [
      {
        elements: [
          {
            kind: 'branch',
            paths: [
              [
                { kind: 'instruction', op: 'XIC', tag: 'Run_Switch' },
                { kind: 'instruction', op: 'XIO', tag: 'E_Stop' },
              ],
              [{ kind: 'instruction', op: 'XIC', tag: 'Lamp_Test' }],
            ],
          },
          { kind: 'instruction', op: 'OTE', tag: 'Running_Lamp' },
        ],
      },
    ],
  },
}

/* -------------------------------------------------------------------------- */
/* Level 3: motor start/stop                                                   */
/* -------------------------------------------------------------------------- */

const level3: LevelPlay = {
  brief: [
    'A fan motor has a green Start button and a red Stop button. Operators don’t want to hold Start the whole time.',
    'Press Start once and the motor keeps running. Press Stop and it stops, and stays stopped until Start is pressed again. If both are pressed, Stop wins.',
    'Heads up: the Stop button is normally closed, so its input is ON until someone presses it. That way a broken wire stops the motor instead of leaving it running.',
  ],
  tags: [
    { name: 'Start_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Start push button (normally open: ON while pressed)' },
    {
      name: 'Stop_PB',
      type: 'BOOL',
      io: 'input',
      momentary: true,
      normallyClosed: true,
      description: 'Stop push button (normally closed: ON until pressed)',
    },
    { name: 'Fan_Motor', type: 'BOOL', io: 'output', description: 'Fan motor starter' },
  ],
  devices: [
    { tag: 'Start_PB', kind: 'pushbutton', label: 'Start' },
    { tag: 'Stop_PB', kind: 'stopbutton', label: 'Stop' },
    { tag: 'Fan_Motor', kind: 'motor', label: 'Fan' },
  ],
  start: emptyStart,
  hints: [
    'Start with “Is it on?” Start_PB, then “Is it on?” Stop_PB, then “Turn on” Fan_Motor. Stop_PB is ON while nobody presses it, so XIC is right here. Run it: the fan only runs while you hold Start.',
    'To keep it running, the motor has to keep its own rung powered. This is called a seal-in. Select Start_PB and click Add branch.',
    'Put “Is it on?” Fan_Motor on the new lower path. Once the motor is on, that contact carries power around the Start button.',
    'Another way: use “Latch on” (OTL) with Start_PB on one rung and “Unlatch” (OTU) on a second rung with “Is it off?” Stop_PB. Both answers pass.',
  ],
  tests: [
    {
      name: 'Start runs the motor and it keeps running',
      steps: [
        { expect: { Fan_Motor: false }, fail: 'The fan is running before anyone pressed Start.' },
        { press: ['Start_PB'], expect: { Fan_Motor: true }, fail: 'Pressing Start didn’t start the fan.' },
        { release: ['Start_PB'], expect: { Fan_Motor: true }, fail: 'The fan stopped when you let go of Start. It should keep running.' },
      ],
    },
    {
      name: 'Stop stops it, and it stays stopped',
      steps: [
        { press: ['Start_PB'], expect: { Fan_Motor: true }, fail: 'Pressing Start didn’t start the fan.' },
        { release: ['Start_PB'], expect: { Fan_Motor: true }, fail: 'The fan stopped when you let go of Start.' },
        { press: ['Stop_PB'], expect: { Fan_Motor: false }, fail: 'Pressing Stop didn’t stop the fan.' },
        { release: ['Stop_PB'], expect: { Fan_Motor: false }, fail: 'The fan started again on its own after Stop was released. It should stay off until Start.' },
      ],
    },
    {
      name: 'Stop wins over Start',
      steps: [
        { press: ['Start_PB', 'Stop_PB'], expect: { Fan_Motor: false }, fail: 'With both buttons pressed the fan ran. Stop must always win.' },
      ],
    },
  ],
  solution: {
    rungs: [
      {
        elements: [
          {
            kind: 'branch',
            paths: [[{ kind: 'instruction', op: 'XIC', tag: 'Start_PB' }], [{ kind: 'instruction', op: 'XIC', tag: 'Fan_Motor' }]],
          },
          { kind: 'instruction', op: 'XIC', tag: 'Stop_PB' },
          { kind: 'instruction', op: 'OTE', tag: 'Fan_Motor' },
        ],
      },
    ],
  },
}

export const LEVELS: LevelInfo[] = [
  {
    track: 'beginner',
    number: 1,
    machine: 'Push-button lamp',
    goal: 'Turn the lamp on while the button is held.',
    teaches: ['Is it on? (XIC)', 'Turn on (OTE)'],
    play: level1,
  },
  {
    track: 'beginner',
    number: 2,
    machine: 'Safety stop',
    goal: 'Keep the lamp on unless the emergency stop is pressed.',
    teaches: ['Is it off? (XIO)', 'Branches'],
    play: level2,
  },
  {
    track: 'beginner',
    number: 3,
    machine: 'Motor start/stop',
    goal: 'Start runs the motor until Stop is pressed.',
    teaches: ['Seal-in circuit', 'Latch (OTL)', 'Unlatch (OTU)'],
    play: level3,
  },
  {
    track: 'beginner',
    number: 4,
    machine: 'Delayed fan',
    goal: 'The fan starts 5 s after the heater and runs 10 s after it stops.',
    teaches: ['On-delay timer (TON)', 'Off-delay timer (TOF)'],
    play: level4,
  },
  {
    track: 'beginner',
    number: 5,
    machine: 'Box counter',
    goal: 'Stop the conveyor after 6 boxes pass the sensor.',
    teaches: ['Count up (CTU)', 'Reset (RES)'],
    play: level5,
  },
  {
    track: 'beginner',
    number: 6,
    machine: 'Tank fill station',
    goal: 'Fill to the high level, mix for 8 s, then drain to low.',
    teaches: ['Step sequences', 'Everything so far, together'],
    play: level6,
  },
  {
    track: 'intermediate',
    number: 7,
    machine: 'Batch scale',
    goal: 'Weigh flour to a 25 or 40 kg recipe and check it’s in spec.',
    teaches: ['Copy value (MOV)', 'Add (ADD), Subtract (SUB)', 'Compares (LES, GEQ, LIM)'],
    play: batchScale,
  },
  {
    track: 'intermediate',
    number: 8,
    machine: 'Water tower',
    goal: 'Scale a 4-20 mA level sensor and keep the tower between 20% and 80%.',
    teaches: ['Scale (SCP)', 'Multiply (MUL)', 'Deadband control', 'Analog alarms'],
    play: analogTank,
  },
  {
    track: 'intermediate',
    number: 9,
    machine: 'Traffic light',
    goal: 'Run a four-step traffic light cycle with a step number.',
    teaches: ['Step sequences with a DINT', 'Equal (EQU)', 'Timers per step'],
    play: trafficLight,
  },
  {
    track: 'intermediate',
    number: 10,
    machine: 'Pump station alarms',
    goal: 'Latch alarms, sound a horn, acknowledge and reset safely.',
    teaches: ['Alarm latching', 'Acknowledge and reset', 'Interlocks'],
    play: pumpAlarms,
  },
  {
    track: 'intermediate',
    number: 11,
    machine: 'Fix the mixer',
    goal: 'Find and fix three bugs in someone else’s program.',
    teaches: ['Troubleshooting', 'Reading power flow', 'Safety interlocks'],
    play: fixMixer,
  },
  {
    track: 'hmi',
    number: 12,
    machine: 'First operator screen',
    goal: 'Build a touch screen to start, stop and watch a conveyor.',
    teaches: ['Tying screen objects to tags', 'Push buttons and indicators', 'Why an HMI stop isn’t an E-stop'],
    hmi: hmiConveyor,
  },
  {
    track: 'hmi',
    number: 13,
    machine: 'Tank overview',
    goal: 'Show a tank level as a number and a bar, and let operators set it safely.',
    teaches: ['Toggle vs push button', 'Number displays and bar graphs', 'Entry limits'],
    hmi: hmiTank,
  },
  {
    track: 'hmi',
    number: 14,
    machine: 'Alarms and trends',
    goal: 'Give the pump station alarm banners, Ack and Reset, and a pressure trend.',
    teaches: ['Alarm messages', 'Acknowledge and reset from the HMI', 'Trends'],
    hmi: hmiAlarms,
  },
  {
    track: 'hmi',
    number: 15,
    machine: 'Screens and security',
    goal: 'Split the tank HMI into Main and Setup, and lock the setpoint to Maintenance.',
    teaches: ['Screen navigation', 'User security levels'],
    hmi: hmiScreens,
  },
  {
    track: 'hmi',
    number: 16,
    machine: 'Diagnose the screen',
    goal: 'Fix three operator complaints caused by a badly built HMI.',
    teaches: ['HMI troubleshooting', 'Command vs feedback', 'Raw vs scaled values'],
    hmi: hmiDiagnose,
  },
  {
    track: 'advanced',
    number: 17,
    machine: 'Start/stop in structured text',
    goal: 'Write your first structured text: the fan start/stop circuit.',
    teaches: ['Statements and :=', 'AND, OR, NOT', 'Seal-in as a formula'],
    st: stMotor,
  },
  {
    track: 'advanced',
    number: 18,
    machine: 'Oven timers in ST',
    goal: 'Call timers from structured text and build a run-on from an on-delay.',
    teaches: ['Timer calls (IN, PT)', 'Time literals like T#5s', 'Reading .DN'],
    st: stOven,
  },
  {
    track: 'advanced',
    number: 19,
    machine: 'Water tower in ST',
    goal: 'Scale an analog input with a formula and control a pump with IF.',
    teaches: ['Math formulas', 'IF / ELSIF / END_IF', 'Assigning a compare'],
    st: stTower,
  },
  {
    track: 'advanced',
    number: 20,
    machine: 'Traffic light state machine',
    goal: 'Rebuild the traffic light as a CASE state machine.',
    teaches: ['CASE state machines', 'Step transitions', 'Timers per state'],
    st: stTraffic,
  },
  {
    track: 'network',
    number: 21,
    machine: 'Addresses on the line',
    goal: 'Give every device on the packing line a working IP address.',
    teaches: ['IP addresses and subnet masks', 'Duplicate addresses', 'Reading network status lights'],
    net: netAddresses,
  },
  {
    track: 'network',
    number: 22,
    machine: 'Remote I/O drop',
    goal: 'Add a remote I/O rack to the controller and give its wires friendly names.',
    teaches: ['The I/O configuration (I/O tree)', 'Slots, cards and keying', 'RPI', 'Alias tags'],
    net: netRemoteIo,
  },
  {
    track: 'network',
    number: 23,
    machine: 'Pump drive over the network',
    goal: 'Start, stop and set the speed of a VFD with network tags instead of wires.',
    teaches: ['Drive output and input tags (:O and :I)', 'Speed reference units', 'Command vs feedback'],
    play: driveControl,
  },
  {
    track: 'network',
    number: 24,
    machine: 'Drive faults',
    goal: 'Show a drive fault and its code on the panel, and reset it safely.',
    teaches: ['Fault status and fault codes', 'Clearing faults', 'No restart after a fault'],
    play: driveFaults,
  },
  {
    track: 'network',
    number: 25,
    machine: 'Ask the palletizer',
    goal: 'Read a count from another controller with a message.',
    teaches: ['MSG read vs write', 'Message paths', 'Triggering a message with a timer'],
    net: netMessage,
  },
  {
    track: 'network',
    number: 26,
    machine: 'Share the line speed',
    goal: 'Send a tag between controllers on a schedule with produced and consumed tags.',
    teaches: ['Produced and consumed tags', 'Matching data types', 'When to use them instead of a message'],
    net: netProduced,
  },
  {
    track: 'network',
    number: 27,
    machine: 'Network down!',
    goal: 'Read the status lights and fix three network faults on a dead line.',
    teaches: ['Troubleshooting from status lights', 'Link vs address vs configuration faults'],
    net: netDiagnose,
  },
  {
    track: 'network',
    number: 28,
    machine: 'Wire up the CAN bus',
    goal: 'Get every node on a CAN device network online.',
    teaches: ['CAN trunk and terminating resistors', 'Node addresses 0 to 63', 'Bit rate', 'Scan lists'],
    net: canWiring,
  },
  {
    track: 'network',
    number: 29,
    machine: 'Who talks first?',
    goal: 'Number CAN frames so the E-stop always wins, and read a frame’s data.',
    teaches: ['CAN frame IDs', 'Arbitration: lowest ID wins', 'Reading hex data bytes'],
    net: canFrames,
  },
]

export const TRACKS: { id: Track; name: string; blurb: string; needs?: Track }[] = [
  { id: 'beginner', name: 'Beginner', blurb: 'Contacts, coils, latches, timers and counters. Start here.' },
  {
    id: 'intermediate',
    name: 'Intermediate',
    blurb: 'Real ladder programs: numbers, math, compares, analog sensors, sequences, alarms and troubleshooting.',
    needs: 'beginner',
  },
  { id: 'hmi', name: 'HMI', blurb: 'Build operator screens on top of your programs, and use them to find faults.', needs: 'beginner' },
  { id: 'advanced', name: 'Advanced', blurb: 'Beyond ladder: structured text, with formulas, IF and CASE state machines.', needs: 'intermediate' },
  {
    id: 'network',
    name: 'Networks',
    blurb: 'Industrial Ethernet, drives and CAN bus: IP addresses, remote I/O, running a VFD over the network, messages between controllers, finding comms faults, and CAN wiring and frames.',
    needs: 'intermediate',
  },
]

/** "Level 3" for beginners, "Intermediate 1" for the other tracks. */
export function levelTitle(level: LevelInfo): string {
  if (level.track === 'beginner') return `Level ${level.number}`
  const track = TRACKS.find((t) => t.id === level.track)!
  const index = LEVELS.filter((l) => l.track === level.track).indexOf(level) + 1
  return `${track.name} ${index}`
}
