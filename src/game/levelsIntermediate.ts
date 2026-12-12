import { OTE, OTL, OTU, XIC, XIO, branch, rung, type Instruction, type Op, type Program } from '../engine'
import type { Plant } from './io'
import type { LevelPlay } from './levels'

const emptyStart: Program = { rungs: [rung()] }
const num = (op: Op, ...operands: string[]): Instruction => ({ kind: 'instruction', op, tag: '', operands })

/* -------------------------------------------------------------------------- */
/* Intermediate 1: batch scale                                                 */
/* -------------------------------------------------------------------------- */

/** A bin on a scale: the feed gate adds 5 kg/s, the dump gate empties it at 20 kg/s. */
export const scalePlant: Plant = {
  initial: { weight: 0 },
  step: (s, out, dt) => {
    let w = s.weight
    if (out.Feed_Gate) w += (5 * dt) / 1000
    if (out.Dump_Gate) w -= (20 * dt) / 1000
    return { weight: Math.max(0, Math.min(60, w)) }
  },
  sensors: (s) => ({ Weight: s.weight }),
}

export const batchScale: LevelPlay = {
  brief: [
    'Welcome to the Intermediate track, where you work with numbers, not just ON/OFF bits.',
    'A bakery weighs flour into a bin on a scale. There are two recipes: small (25 kg) and large (40 kg), picked with the Large recipe switch. Press Start with an empty bin and the feed gate opens until the bin reaches the target weight, then closes.',
    'When filling is done, light the In Spec lamp if the weight is within 1 kg of the target. Holding Empty opens the dump gate to empty the bin, but never while filling.',
  ],
  tags: [
    { name: 'Start_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Start batch' },
    { name: 'Recipe_Sw', type: 'BOOL', io: 'input', description: 'Recipe: OFF = small (25 kg), ON = large (40 kg)' },
    { name: 'Empty_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Hold to empty the bin' },
    { name: 'Weight', type: 'REAL', io: 'input', sensor: true, description: 'Scale reading in kg' },
    { name: 'Feed_Gate', type: 'BOOL', io: 'output', description: 'Feed gate (adds 5 kg/s)' },
    { name: 'Dump_Gate', type: 'BOOL', io: 'output', description: 'Dump gate (empties the bin)' },
    { name: 'In_Spec', type: 'BOOL', io: 'output', description: 'In Spec lamp' },
    { name: 'Target', type: 'DINT', io: 'internal', description: 'Target weight for this batch, kg' },
    { name: 'Low', type: 'REAL', io: 'internal', description: 'Lowest acceptable weight' },
    { name: 'High', type: 'REAL', io: 'internal', description: 'Highest acceptable weight' },
    { name: 'Filling', type: 'BOOL', io: 'internal', description: 'Step bit: filling' },
  ],
  devices: [
    { tag: 'Start_PB', kind: 'pushbutton', label: 'Start' },
    { tag: 'Recipe_Sw', kind: 'switch', label: 'Large recipe' },
    { tag: 'Empty_PB', kind: 'pushbutton', label: 'Empty' },
    { tag: 'weight', kind: 'tank', label: 'Bin', full: 50 },
    { tag: 'Weight', kind: 'display', label: 'Scale', unit: 'kg' },
    { tag: 'Target', kind: 'display', label: 'Target', unit: 'kg' },
    { tag: 'Feed_Gate', kind: 'lamp', label: 'Feed gate', color: 'green' },
    { tag: 'Dump_Gate', kind: 'lamp', label: 'Dump gate', color: 'amber' },
    { tag: 'In_Spec', kind: 'lamp', label: 'In spec', color: 'green' },
  ],
  plant: scalePlant,
  start: emptyStart,
  hints: [
    'Numbers live in DINT (whole number) and REAL (decimal) tags. “Copy value” (MOV) copies a number into a tag while its rung is true. Rung 0: “Is it off?” Recipe_Sw → MOV with Source 25 and Dest Target. Rung 1: “Is it on?” Recipe_Sw → MOV 40 into Target.',
    'Math instructions work the same way. Add a rung with just SUB: A = Target, B = 1, Dest = Low. And one with ADD: Target + 1 into High. A rung with no conditions runs every scan.',
    'Compares are like contacts for numbers. Start filling: “Is it on?” Start_PB → “Is A smaller?” (LES) A = Weight, B = 1 (the bin is empty) → “Latch on” Filling.',
    'Stop filling: “Is it on?” Filling → “Is A at least B?” (GEQ) A = Weight, B = Target → “Unlatch” Filling. Then drive the gate: “Is it on?” Filling → “Turn on” Feed_Gate.',
    'In Spec: “Is it off?” Filling → “Is it in range?” (LIM) Low = Low, Test = Weight, High = High → “Turn on” In_Spec. Last, emptying: “Is it on?” Empty_PB → “Is it off?” Filling → “Turn on” Dump_Gate.',
  ],
  tests: [
    {
      name: 'Small recipe fills to 25 kg',
      steps: [
        { press: ['Start_PB'], expect: { Feed_Gate: true }, fail: 'Pressing Start with an empty bin didn’t open the feed gate.' },
        { release: ['Start_PB'], scans: 40, expect: { Feed_Gate: true, In_Spec: false }, fail: 'The feed gate closed (or In Spec lit) before the bin reached 25 kg.' },
        { scans: 20, expect: { Feed_Gate: false, In_Spec: true }, range: { Weight: [24, 26], Target: [25, 25] }, fail: 'The bin should stop at the 25 kg target and light In Spec.' },
      ],
    },
    {
      name: 'Large recipe fills to 40 kg',
      steps: [
        { set: { Recipe_Sw: true }, press: ['Start_PB'], expect: { Feed_Gate: true }, fail: 'Pressing Start didn’t open the feed gate.' },
        { release: ['Start_PB'], scans: 70, expect: { Feed_Gate: true }, fail: 'With the large recipe the gate closed too early.' },
        { scans: 20, expect: { Feed_Gate: false, In_Spec: true }, range: { Weight: [39, 41], Target: [40, 40] }, fail: 'The large recipe should stop at 40 kg and light In Spec.' },
      ],
    },
    {
      name: 'Start is ignored until the bin is emptied',
      steps: [
        { press: ['Start_PB'], scans: 2, expect: {}, fail: '' },
        { release: ['Start_PB'], scans: 60, expect: { Feed_Gate: false }, fail: 'The first batch didn’t finish.' },
        { press: ['Start_PB'], scans: 3, expect: { Feed_Gate: false }, fail: 'Start opened the feed gate again with a full bin.' },
        { release: ['Start_PB'], press: ['Empty_PB'], scans: 20, expect: { Dump_Gate: true }, range: { Weight: [0, 1] }, fail: 'Holding Empty should open the dump gate and empty the bin.' },
        { release: ['Empty_PB'], press: ['Start_PB'], expect: { Feed_Gate: true, Dump_Gate: false }, fail: 'After emptying, Start should begin a new batch.' },
      ],
    },
    {
      name: 'Empty does nothing while filling',
      steps: [
        { press: ['Start_PB'], scans: 2, expect: {}, fail: '' },
        { release: ['Start_PB'], press: ['Empty_PB'], scans: 3, expect: { Dump_Gate: false }, fail: 'The dump gate opened while the bin was filling.' },
      ],
    },
  ],
  solution: {
    rungs: [
      rung(XIO('Recipe_Sw'), num('MOV', '25', 'Target')),
      rung(XIC('Recipe_Sw'), num('MOV', '40', 'Target')),
      rung(num('SUB', 'Target', '1', 'Low')),
      rung(num('ADD', 'Target', '1', 'High')),
      rung(XIC('Start_PB'), num('LES', 'Weight', '1'), OTL('Filling')),
      rung(XIC('Filling'), num('GEQ', 'Weight', 'Target'), OTU('Filling')),
      rung(XIC('Filling'), OTE('Feed_Gate')),
      rung(XIO('Filling'), num('LIM', 'Low', 'Weight', 'High'), OTE('In_Spec')),
      rung(XIC('Empty_PB'), XIO('Filling'), OTE('Dump_Gate')),
    ],
  },
}

/* -------------------------------------------------------------------------- */
/* Intermediate 2: analog tank level                                           */
/* -------------------------------------------------------------------------- */

/** A water tower: customers use 2%/s, the pump adds 6%/s. The level sensor sends 4-20 mA as 4000-20000 counts. */
export const towerPlant: Plant = {
  initial: { level: 50 },
  step: (s, out, dt) => {
    let level = s.level - (2 * dt) / 1000
    if (out.Pump) level += (6 * dt) / 1000
    return { level: Math.max(0, Math.min(100, level)) }
  },
  sensors: (s) => ({ Level_Raw: Math.round(4000 + s.level * 160) }),
}

export const analogTank: LevelPlay = {
  brief: [
    'A water tower feeds a small town. Its level sensor is analog: it sends 4 mA when empty and 20 mA when full, which the input card turns into a number from 4000 to 20000 in Level_Raw.',
    'Turn that raw number into a percent (0 to 100) in Level, and into gallons in Gallons (the tower holds 500 gallons). Keep the tower between 20% and 80%: start the pump below 20% and stop it above 80%, as long as Pump Enable is on.',
    'If the level ever drops below 10%, light the Low Alarm.',
  ],
  tags: [
    { name: 'Level_Raw', type: 'DINT', io: 'input', sensor: true, description: 'Level sensor, 4000 (empty) to 20000 (full)' },
    { name: 'Pump_Enable', type: 'BOOL', io: 'input', description: 'Pump enable switch' },
    { name: 'Pump', type: 'BOOL', io: 'output', description: 'Fill pump (adds 6%/s; town uses 2%/s)' },
    { name: 'Low_Alarm', type: 'BOOL', io: 'output', description: 'Low level alarm lamp' },
    { name: 'Level', type: 'REAL', io: 'internal', description: 'Level in percent' },
    { name: 'Gallons', type: 'REAL', io: 'internal', description: 'Water in the tower, gallons' },
  ],
  devices: [
    { tag: 'Pump_Enable', kind: 'switch', label: 'Pump enable' },
    { tag: 'level', kind: 'tank', label: 'Tower' },
    { tag: 'Level_Raw', kind: 'display', label: 'Raw input', unit: 'counts' },
    { tag: 'Level', kind: 'display', label: 'Level', unit: '%' },
    { tag: 'Gallons', kind: 'display', label: 'Gallons', unit: 'gal' },
    { tag: 'Pump', kind: 'motor', label: 'Pump' },
    { tag: 'Low_Alarm', kind: 'lamp', label: 'Low alarm', color: 'red' },
  ],
  plant: towerPlant,
  start: emptyStart,
  hints: [
    '“Scale” (SCP) converts one range to another. Rung 0: SCP with Input = Level_Raw, In min 4000, In max 20000, Out min 0, Out max 100, Dest = Level. Run it and compare Raw input with Level.',
    'Gallons is just Level × 5 (100% = 500 gallons). Add a rung with “Multiply” (MUL): A = Level, B = 5, Dest = Gallons.',
    'Start the pump: “Is it on?” Pump_Enable → “Is A smaller?” (LES) Level, 20 → “Latch on” Pump. Using a latch means the pump keeps running between 20% and 80%. That gap is called a deadband, and it stops the pump from switching on and off constantly.',
    'Stop the pump: a branch with “Is A bigger?” (GRT) Level, 80 on top and “Is it off?” Pump_Enable underneath → “Unlatch” Pump.',
    'Low alarm: “Is A smaller?” Level, 10 → “Turn on” Low_Alarm. To see it, turn Pump Enable off and wait.',
  ],
  tests: [
    {
      name: 'Level and gallons are scaled from the raw input',
      steps: [{ scans: 1, range: { Level: [49, 50.5], Gallons: [245, 252] }, expect: {}, fail: 'At about 12000 counts the tower is half full: Level should read about 50% and Gallons about 250.' }],
    },
    {
      name: 'The pump keeps the level between 20% and 80%',
      steps: [
        { set: { Pump_Enable: true }, scans: 140, expect: { Pump: false }, fail: 'The pump started while the level was still above 20%.' },
        { scans: 20, expect: { Pump: true }, fail: 'The level fell below 20% but the pump didn’t start.' },
        { scans: 130, expect: { Pump: true }, fail: 'The pump stopped before the level reached 80%. Keep it running across the deadband.' },
        { scans: 40, expect: { Pump: false }, fail: 'The level went above 80% but the pump kept running.' },
      ],
    },
    {
      name: 'Turning Pump Enable off stops the pump',
      steps: [
        { set: { Pump_Enable: true }, scans: 160, expect: { Pump: true }, fail: 'The pump didn’t start below 20%.' },
        { set: { Pump_Enable: false }, expect: { Pump: false }, fail: 'The pump kept running after Pump Enable was turned off.' },
      ],
    },
    {
      name: 'Low alarm below 10%',
      steps: [
        { scans: 190, expect: { Low_Alarm: false }, fail: 'The low alarm came on above 10%.' },
        { scans: 20, expect: { Low_Alarm: true }, fail: 'The level dropped below 10% but the Low Alarm didn’t light.' },
      ],
    },
  ],
  solution: {
    rungs: [
      rung(num('SCP', 'Level_Raw', '4000', '20000', '0', '100', 'Level')),
      rung(num('MUL', 'Level', '5', 'Gallons')),
      rung(XIC('Pump_Enable'), num('LES', 'Level', '20'), OTL('Pump')),
      rung(branch([num('GRT', 'Level', '80')], [XIO('Pump_Enable')]), OTU('Pump')),
      rung(num('LES', 'Level', '10'), OTE('Low_Alarm')),
    ],
  },
}
