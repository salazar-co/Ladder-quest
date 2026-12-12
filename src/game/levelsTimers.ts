import { CTU, OTE, OTL, OTU, RES, TOF, TON, XIC, XIO, branch, rung, type Program } from '../engine'
import type { TestStep } from './checker'
import type { Plant } from './io'
import type { LevelPlay } from './levels'

const emptyStart: Program = { rungs: [rung()] }

/* -------------------------------------------------------------------------- */
/* Level 4: delayed fan                                                        */
/* -------------------------------------------------------------------------- */

export const level4: LevelPlay = {
  brief: [
    'A paint-drying oven has a heater and a cooling fan. The heater follows the Heat switch.',
    'Starting the fan with the heater wastes energy, so the fan should start 5 seconds after the heater turns on. When the heater turns off, the fan keeps running for 10 more seconds to cool things down, then stops.',
    'If the heater is only on for a moment (less than 5 s), the fan never needs to start.',
  ],
  tags: [
    { name: 'Heat_Switch', type: 'BOOL', io: 'input', description: 'Heat selector switch' },
    { name: 'Heater', type: 'BOOL', io: 'output', description: 'Heater contactor' },
    { name: 'Fan', type: 'BOOL', io: 'output', description: 'Cooling fan motor' },
    { name: 'Fan_Delay', type: 'TIMER', io: 'internal', description: 'Timer for the 5 s start delay' },
    { name: 'Cool_Down', type: 'TIMER', io: 'internal', description: 'Timer for the 10 s run-on' },
  ],
  devices: [
    { tag: 'Heat_Switch', kind: 'switch', label: 'Heat' },
    { tag: 'Heater', kind: 'lamp', label: 'Heater', color: 'red' },
    { tag: 'Fan', kind: 'motor', label: 'Fan' },
  ],
  start: emptyStart,
  hints: [
    'First, rung 0: “Is it on?” Heat_Switch → “Turn on” Heater.',
    '“Wait, then on” (TON) is an on-delay timer. While its rung has power it counts up, and when it reaches its preset its .DN (done) bit turns on. Add a rung: “Is it on?” Heater → TON Fan_Delay with a preset of 5 seconds.',
    'Fan_Delay.DN now turns on 5 s after the heater. You could drive the fan with it directly, but then the fan would stop the instant the heater does.',
    '“Stay on, then off” (TOF) is an off-delay timer. Its .DN bit turns on right away and stays on for the preset after its rung loses power. Add a rung: “Is it on?” Fan_Delay.DN → TOF Cool_Down with 10 seconds.',
    'Last rung: “Is it on?” Cool_Down.DN → “Turn on” Fan. Run it, flip Heat on and off, and watch the timers count in the tag table.',
  ],
  tests: [
    {
      name: 'Fan waits 5 seconds after the heater starts',
      steps: [
        { set: { Heat_Switch: true }, expect: { Heater: true, Fan: false }, fail: 'The heater didn’t come on with the Heat switch, or the fan started right away.' },
        { scans: 44, expect: { Fan: false }, fail: 'The fan started before the heater had been on for 5 seconds.' },
        { scans: 6, expect: { Fan: true }, fail: 'The fan didn’t start about 5 seconds after the heater came on.' },
      ],
    },
    {
      name: 'Fan runs on for 10 seconds after the heater stops',
      steps: [
        { set: { Heat_Switch: true }, scans: 60, expect: { Fan: true }, fail: 'The fan didn’t start about 5 seconds after the heater came on.' },
        { set: { Heat_Switch: false }, expect: { Heater: false, Fan: true }, fail: 'The fan stopped the moment the heater turned off. It should run on for 10 seconds.' },
        { scans: 94, expect: { Fan: true }, fail: 'The fan stopped before 10 seconds of cool-down were up.' },
        { scans: 6, expect: { Fan: false }, fail: 'The fan was still running more than 10 seconds after the heater turned off.' },
      ],
    },
    {
      name: 'A short blip of heat doesn’t start the fan',
      steps: [
        { set: { Heat_Switch: true }, scans: 20, expect: { Fan: false }, fail: 'The fan started too early.' },
        { set: { Heat_Switch: false }, scans: 120, expect: { Fan: false }, fail: 'The heater was only on for 2 seconds, but the fan ran anyway.' },
      ],
    },
  ],
  solution: {
    rungs: [
      rung(XIC('Heat_Switch'), OTE('Heater')),
      rung(XIC('Heater'), TON('Fan_Delay', 5000)),
      rung(XIC('Fan_Delay.DN'), TOF('Cool_Down', 10000)),
      rung(XIC('Cool_Down.DN'), OTE('Fan')),
    ],
  },
}

/* -------------------------------------------------------------------------- */
/* Level 5: box counter                                                        */
/* -------------------------------------------------------------------------- */

/** Steps for `n` boxes passing the eye, checking `expect` after each. */
const boxes = (n: number, expect: TestStep['expect'], fail: string): TestStep[] =>
  Array.from({ length: n }, (): TestStep[] => [
    { press: ['Box_Eye'], scans: 2, expect: {}, fail: '' },
    { release: ['Box_Eye'], scans: 2, expect, fail },
  ]).flat()

export const level5: LevelPlay = {
  brief: [
    'Boxes ride a conveyor past a photo eye and drop into a shipping crate that holds 6 boxes.',
    'Start runs the conveyor and Stop stops it, like level 3. Each box that passes the eye counts once. After the 6th box, stop the conveyor and light the Crate Full lamp.',
    'When a worker swaps the crate they press Reset: the count goes back to 0, the lamp goes out, and Start works again.',
  ],
  tags: [
    { name: 'Start_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Start push button (normally open)' },
    { name: 'Stop_PB', type: 'BOOL', io: 'input', momentary: true, normallyClosed: true, description: 'Stop push button (normally closed)' },
    { name: 'Box_Eye', type: 'BOOL', io: 'input', momentary: true, description: 'Photo eye (ON while a box blocks it)' },
    { name: 'Reset_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Crate swapped, reset the count' },
    { name: 'Conveyor', type: 'BOOL', io: 'output', description: 'Conveyor motor' },
    { name: 'Full_Lamp', type: 'BOOL', io: 'output', description: 'Crate Full lamp' },
    { name: 'Box_Count', type: 'COUNTER', io: 'internal', description: 'Counts boxes into the crate' },
  ],
  devices: [
    { tag: 'Start_PB', kind: 'pushbutton', label: 'Start' },
    { tag: 'Stop_PB', kind: 'stopbutton', label: 'Stop' },
    { tag: 'Box_Eye', kind: 'pushbutton', label: 'Box at eye' },
    { tag: 'Reset_PB', kind: 'pushbutton', label: 'Reset' },
    { tag: 'Conveyor', kind: 'motor', label: 'Conveyor' },
    { tag: 'Full_Lamp', kind: 'lamp', label: 'Crate full', color: 'amber' },
    { tag: 'Box_Count', kind: 'counter', label: 'Boxes' },
  ],
  start: emptyStart,
  hints: [
    'Build the conveyor start/stop just like level 3, with Conveyor as the output.',
    '“Count up” (CTU) adds 1 each time its rung goes from off to on, not every scan. Add a rung: “Is it on?” Box_Eye → CTU Box_Count with a preset of 6. Press “Box at eye” a few times and watch Box_Count.ACC.',
    'Box_Count.DN turns on when the count reaches 6. Add “Is it off?” Box_Count.DN to the conveyor rung, after Stop_PB, so a full crate stops it and Start can’t restart it.',
    'Add a rung: “Is it on?” Box_Count.DN → “Turn on” Full_Lamp. And one more: “Is it on?” Reset_PB → “Reset” (RES) Box_Count.',
  ],
  tests: [
    {
      name: 'Start and Stop run the conveyor',
      steps: [
        { press: ['Start_PB'], expect: { Conveyor: true }, fail: 'Pressing Start didn’t run the conveyor.' },
        { release: ['Start_PB'], expect: { Conveyor: true }, fail: 'The conveyor stopped when Start was released.' },
        { press: ['Stop_PB'], expect: { Conveyor: false }, fail: 'Pressing Stop didn’t stop the conveyor.' },
        { release: ['Stop_PB'], expect: { Conveyor: false }, fail: 'The conveyor restarted on its own after Stop.' },
      ],
    },
    {
      name: 'Six boxes fill the crate',
      steps: [
        { press: ['Start_PB'], scans: 1, expect: {}, fail: '' },
        { release: ['Start_PB'], scans: 1, expect: { Conveyor: true }, fail: 'Pressing Start didn’t run the conveyor.' },
        ...boxes(5, { Conveyor: true, Full_Lamp: false }, 'The conveyor stopped or the lamp came on before 6 boxes had passed.'),
        { press: ['Box_Eye'], scans: 2, expect: {}, fail: '' },
        { release: ['Box_Eye'], scans: 2, expect: { Conveyor: false, Full_Lamp: true }, fail: 'After the 6th box the conveyor should stop and the Crate Full lamp should light.' },
        { press: ['Start_PB'], expect: { Conveyor: false }, fail: 'Start restarted the conveyor while the crate was still full.' },
      ],
    },
    {
      name: 'A box sitting in front of the eye counts once',
      steps: [
        { press: ['Start_PB'], scans: 1, expect: {}, fail: '' },
        { release: ['Start_PB'], press: ['Box_Eye'], scans: 50, expect: { Conveyor: true, Full_Lamp: false }, fail: 'One box held in front of the eye was counted more than once. Count when the eye turns on, not while it is on.' },
      ],
    },
    {
      name: 'Reset empties the crate',
      steps: [
        ...boxes(6, {}, ''),
        { press: ['Reset_PB'], expect: {}, fail: '' },
        { release: ['Reset_PB'], expect: { Full_Lamp: false }, fail: 'Reset didn’t clear the count: the Crate Full lamp is still on.' },
        { press: ['Start_PB'], expect: { Conveyor: true }, fail: 'After Reset, Start didn’t run the conveyor.' },
      ],
    },
  ],
  solution: {
    rungs: [
      rung(branch([XIC('Start_PB')], [XIC('Conveyor')]), XIC('Stop_PB'), XIO('Box_Count.DN'), OTE('Conveyor')),
      rung(XIC('Box_Eye'), CTU('Box_Count', 6)),
      rung(XIC('Box_Count.DN'), OTE('Full_Lamp')),
      rung(XIC('Reset_PB'), RES('Box_Count')),
    ],
  },
}

/* -------------------------------------------------------------------------- */
/* Level 6: tank fill station                                                  */
/* -------------------------------------------------------------------------- */

/** Percent per second. */
const FILL_RATE = 10
const DRAIN_RATE = 10

export const tankPlant: Plant = {
  initial: { level: 0 },
  step: (state, out, dt) => {
    let level = state.level
    if (out.Fill_Valve) level += (FILL_RATE * dt) / 1000
    if (out.Drain_Valve) level -= (DRAIN_RATE * dt) / 1000
    return { level: Math.max(0, Math.min(100, level)) }
  },
  sensors: (s) => ({ Low_Level: s.level >= 10, High_Level: s.level >= 90 }),
}

export const level6: LevelPlay = {
  brief: [
    'Your biggest job yet: a batch tank that mixes cleaning solution.',
    'When the tank is empty and someone presses Start, open the fill valve until the High level switch turns on. Then close it and run the mixer for 8 seconds. Then open the drain valve until the Low level switch turns off. Then it’s ready for the next batch.',
    'Never open the fill and drain valves at the same time, and ignore Start while a batch is running.',
  ],
  tags: [
    { name: 'Start_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Start batch push button' },
    { name: 'Low_Level', type: 'BOOL', io: 'input', sensor: true, description: 'Low level switch (ON when liquid covers it, at 10%)' },
    { name: 'High_Level', type: 'BOOL', io: 'input', sensor: true, description: 'High level switch (ON when liquid covers it, at 90%)' },
    { name: 'Fill_Valve', type: 'BOOL', io: 'output', description: 'Fill valve (fills 10% per second)' },
    { name: 'Mixer', type: 'BOOL', io: 'output', description: 'Mixer motor' },
    { name: 'Drain_Valve', type: 'BOOL', io: 'output', description: 'Drain valve (drains 10% per second)' },
    { name: 'Filling', type: 'BOOL', io: 'internal', description: 'Step bit: filling' },
    { name: 'Mixing', type: 'BOOL', io: 'internal', description: 'Step bit: mixing' },
    { name: 'Draining', type: 'BOOL', io: 'internal', description: 'Step bit: draining' },
    { name: 'Mix_Timer', type: 'TIMER', io: 'internal', description: 'Times the 8 s mix' },
  ],
  devices: [
    { tag: 'Start_PB', kind: 'pushbutton', label: 'Start' },
    { tag: 'level', kind: 'tank', label: 'Tank' },
    { tag: 'Fill_Valve', kind: 'lamp', label: 'Fill valve', color: 'green' },
    { tag: 'Mixer', kind: 'motor', label: 'Mixer' },
    { tag: 'Drain_Valve', kind: 'lamp', label: 'Drain valve', color: 'amber' },
  ],
  plant: tankPlant,
  start: emptyStart,
  hints: [
    'Machines that go step by step are easiest with one bit per step. You have three: Filling, Mixing and Draining. Latch on (OTL) a step when it starts and unlatch (OTU) it when it ends.',
    'Start the batch: “Is it on?” Start_PB → “Is it off?” Low_Level (tank empty) → “Is it off?” Mixing → “Is it off?” Draining → “Latch on” Filling.',
    'End filling: “Is it on?” Filling → “Is it on?” High_Level → “Unlatch” Filling → “Latch on” Mixing. You can put two outputs in a row on one rung.',
    'Time the mix: “Is it on?” Mixing → TON Mix_Timer, 8 seconds. Then: “Is it on?” Mix_Timer.DN → “Unlatch” Mixing → “Latch on” Draining.',
    'End draining: “Is it on?” Draining → “Is it off?” Low_Level → “Unlatch” Draining.',
    'Finally drive the outputs from the step bits: Filling → Fill_Valve, Mixing → Mixer, Draining → Drain_Valve. Press Run and Start, and watch a whole batch.',
  ],
  tests: [
    {
      name: 'Start fills the tank, then the fill valve closes at High',
      steps: [
        { expect: { Fill_Valve: false, Mixer: false, Drain_Valve: false }, fail: 'Something turned on before Start was pressed.' },
        { press: ['Start_PB'], expect: { Fill_Valve: true }, fail: 'Pressing Start with an empty tank didn’t open the fill valve.' },
        { release: ['Start_PB'], scans: 80, expect: { Fill_Valve: true, Drain_Valve: false }, fail: 'The fill valve closed before the tank was full (or the drain opened).' },
        { scans: 15, expect: { Fill_Valve: false, Mixer: true }, fail: 'When the High level switch turned on, the fill valve should close and the mixer should start.' },
      ],
    },
    {
      name: 'Mixes for 8 seconds, then drains until Low turns off',
      steps: [
        { press: ['Start_PB'], scans: 2, expect: {}, fail: '' },
        { release: ['Start_PB'], scans: 95, expect: { Mixer: true }, fail: 'The mixer didn’t start when the tank was full.' },
        { scans: 70, expect: { Mixer: true, Drain_Valve: false }, fail: 'The mixer stopped (or the drain opened) before 8 seconds of mixing.' },
        { scans: 15, expect: { Mixer: false, Drain_Valve: true }, fail: 'After 8 seconds of mixing the mixer should stop and the drain valve should open.' },
        { scans: 90, expect: { Drain_Valve: false, Fill_Valve: false, Mixer: false }, fail: 'When the tank was empty (Low level off), everything should be off and ready for the next batch.' },
      ],
    },
    {
      name: 'Start is ignored while a batch is running',
      steps: [
        { press: ['Start_PB'], scans: 2, expect: {}, fail: '' },
        { release: ['Start_PB'], scans: 120, expect: { Mixer: true }, fail: 'The mixer didn’t run.' },
        { press: ['Start_PB'], scans: 3, expect: { Fill_Valve: false }, fail: 'Pressing Start during mixing opened the fill valve. Start should only work when the tank is empty and idle.' },
      ],
    },
    {
      name: 'A second batch works',
      steps: [
        { press: ['Start_PB'], scans: 2, expect: {}, fail: '' },
        { release: ['Start_PB'], scans: 300, expect: { Fill_Valve: false, Mixer: false, Drain_Valve: false }, fail: 'The first batch didn’t finish.' },
        { press: ['Start_PB'], expect: { Fill_Valve: true }, fail: 'After a batch finished, Start didn’t begin a new one.' },
      ],
    },
  ],
  solution: {
    rungs: [
      rung(XIC('Start_PB'), XIO('Low_Level'), XIO('Mixing'), XIO('Draining'), OTL('Filling')),
      rung(XIC('Filling'), XIC('High_Level'), OTU('Filling'), OTL('Mixing')),
      rung(XIC('Mixing'), TON('Mix_Timer', 8000)),
      rung(XIC('Mix_Timer.DN'), OTU('Mixing'), OTL('Draining')),
      rung(XIC('Draining'), XIO('Low_Level'), OTU('Draining')),
      rung(XIC('Filling'), OTE('Fill_Valve')),
      rung(XIC('Mixing'), OTE('Mixer')),
      rung(XIC('Draining'), OTE('Drain_Valve')),
    ],
  },
}
