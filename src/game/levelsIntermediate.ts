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

/* -------------------------------------------------------------------------- */
/* Intermediate 3: traffic light sequence                                      */
/* -------------------------------------------------------------------------- */

export const trafficLight: LevelPlay = {
  brief: [
    'A crossroads has a main road and a side road, each with red, yellow and green lights. The cycle repeats forever:',
    'Step 0: main green, side red, for 6 s. Step 1: main yellow, side red, for 2 s. Step 2: main red, side green, for 4 s. Step 3: main red, side yellow, for 2 s. Then back to step 0.',
    'Both roads must never be green or yellow at the same time.',
  ],
  tags: [
    { name: 'Main_Red', type: 'BOOL', io: 'output', description: 'Main road red' },
    { name: 'Main_Yellow', type: 'BOOL', io: 'output', description: 'Main road yellow' },
    { name: 'Main_Green', type: 'BOOL', io: 'output', description: 'Main road green' },
    { name: 'Side_Red', type: 'BOOL', io: 'output', description: 'Side road red' },
    { name: 'Side_Yellow', type: 'BOOL', io: 'output', description: 'Side road yellow' },
    { name: 'Side_Green', type: 'BOOL', io: 'output', description: 'Side road green' },
    { name: 'Step', type: 'DINT', io: 'internal', description: 'Which step of the cycle we are in (0-3)' },
    { name: 'T_Step0', type: 'TIMER', io: 'internal', description: 'Times step 0 (6 s)' },
    { name: 'T_Step1', type: 'TIMER', io: 'internal', description: 'Times step 1 (2 s)' },
    { name: 'T_Step2', type: 'TIMER', io: 'internal', description: 'Times step 2 (4 s)' },
    { name: 'T_Step3', type: 'TIMER', io: 'internal', description: 'Times step 3 (2 s)' },
  ],
  devices: [
    { tag: 'Main_Red', kind: 'lamp', label: 'Main red', color: 'red' },
    { tag: 'Main_Yellow', kind: 'lamp', label: 'Main yellow', color: 'amber' },
    { tag: 'Main_Green', kind: 'lamp', label: 'Main green', color: 'green' },
    { tag: 'Side_Red', kind: 'lamp', label: 'Side red', color: 'red' },
    { tag: 'Side_Yellow', kind: 'lamp', label: 'Side yellow', color: 'amber' },
    { tag: 'Side_Green', kind: 'lamp', label: 'Side green', color: 'green' },
    { tag: 'Step', kind: 'display', label: 'Step' },
  ],
  start: emptyStart,
  hints: [
    'A step number is a clean way to build a sequence: a DINT that says where you are. Each step has a timer, and when it’s done you MOV the next step number in. Step starts at 0 at power-up.',
    'Step 0: “Is it equal?” (EQU) A = Step, B = 0 → TON T_Step0, 6 s. Next rung: “Is it on?” T_Step0.DN → MOV Source 1, Dest Step. The timer resets by itself once Step is no longer 0.',
    'Do the same for steps 1, 2 and 3 (2 s, 4 s, 2 s). Step 3’s done bit moves 0 back into Step.',
    'Lights come straight from the step: EQU Step 0 → Main_Green. EQU Step 1 → Main_Yellow. “Is A at least B?” (GEQ) Step 2 → Main_Red. EQU Step 2 → Side_Green. EQU Step 3 → Side_Yellow. “Is A at most B?” (LEQ) Step 1 → Side_Red.',
  ],
  tests: [
    {
      name: 'Main green for 6 s, then yellow for 2 s',
      steps: [
        { scans: 2, expect: { Main_Green: true, Main_Yellow: false, Main_Red: false, Side_Red: true, Side_Green: false }, fail: 'At power-up the main road should be green and the side road red.' },
        { scans: 55, expect: { Main_Green: true, Side_Red: true }, fail: 'The main green ended before 6 seconds.' },
        { scans: 10, expect: { Main_Green: false, Main_Yellow: true, Side_Red: true }, fail: 'After 6 seconds the main road should turn yellow (side stays red).' },
      ],
    },
    {
      name: 'Side road gets green, then yellow',
      steps: [
        { scans: 85, expect: { Main_Red: true, Main_Yellow: false, Side_Green: true, Side_Red: false }, fail: 'After main yellow, the main road should be red and the side road green.' },
        { scans: 40, expect: { Main_Red: true, Side_Yellow: true, Side_Green: false }, fail: 'After 4 seconds of side green, the side road should turn yellow.' },
      ],
    },
    {
      name: 'The cycle repeats',
      steps: [
        { scans: 145, expect: { Main_Green: true, Side_Red: true, Side_Yellow: false }, fail: 'After the side yellow, the cycle should start again with main green.' },
        { scans: 140, expect: { Main_Green: true }, fail: 'The second cycle didn’t come back around to main green.' },
      ],
    },
    {
      name: 'Never two greens at once',
      steps: Array.from({ length: 30 }, (_, i) => ({
        scans: 5,
        expect: {},
        range: { Step: [0, 3] as [number, number] },
        fail: i === 0 ? '' : 'Step went outside 0 to 3.',
      })),
    },
  ],
  solution: {
    rungs: [
      rung(num('EQU', 'Step', '0'), { kind: 'instruction', op: 'TON', tag: 'T_Step0', preset: 6000 }),
      rung(XIC('T_Step0.DN'), num('MOV', '1', 'Step')),
      rung(num('EQU', 'Step', '1'), { kind: 'instruction', op: 'TON', tag: 'T_Step1', preset: 2000 }),
      rung(XIC('T_Step1.DN'), num('MOV', '2', 'Step')),
      rung(num('EQU', 'Step', '2'), { kind: 'instruction', op: 'TON', tag: 'T_Step2', preset: 4000 }),
      rung(XIC('T_Step2.DN'), num('MOV', '3', 'Step')),
      rung(num('EQU', 'Step', '3'), { kind: 'instruction', op: 'TON', tag: 'T_Step3', preset: 2000 }),
      rung(XIC('T_Step3.DN'), num('MOV', '0', 'Step')),
      rung(num('EQU', 'Step', '0'), OTE('Main_Green')),
      rung(num('EQU', 'Step', '1'), OTE('Main_Yellow')),
      rung(num('GEQ', 'Step', '2'), OTE('Main_Red')),
      rung(num('EQU', 'Step', '2'), OTE('Side_Green')),
      rung(num('EQU', 'Step', '3'), OTE('Side_Yellow')),
      rung(num('LEQ', 'Step', '1'), OTE('Side_Red')),
    ],
  },
}

/* -------------------------------------------------------------------------- */
/* Intermediate 4: pump station alarms                                         */
/* -------------------------------------------------------------------------- */

export const pumpAlarms: LevelPlay = {
  brief: [
    'A pump station needs proper alarms. There are two: High Pressure (pressure above 120 psi) and Motor Overload (the overload relay trips).',
    'When an alarm happens: latch it, light its lamp, sound the horn, and stop the pump. Acknowledge (Ack) silences the horn, but the lamp stays on. Reset clears an alarm only if its cause has gone away. The pump runs when the Run switch is on and there are no alarms.',
    'Use the Pressure dial and the Overload switch on the machine to cause trouble.',
  ],
  tags: [
    { name: 'Run_Sw', type: 'BOOL', io: 'input', description: 'Run switch' },
    { name: 'Pressure', type: 'REAL', io: 'input', description: 'Discharge pressure, psi' },
    { name: 'Motor_OL', type: 'BOOL', io: 'input', description: 'Overload relay (ON when tripped)' },
    { name: 'Ack_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Acknowledge push button' },
    { name: 'Reset_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Alarm reset push button' },
    { name: 'Pump', type: 'BOOL', io: 'output', description: 'Pump motor' },
    { name: 'Horn', type: 'BOOL', io: 'output', description: 'Alarm horn' },
    { name: 'HP_Lamp', type: 'BOOL', io: 'output', description: 'High pressure alarm lamp' },
    { name: 'OL_Lamp', type: 'BOOL', io: 'output', description: 'Overload alarm lamp' },
    { name: 'HP_Alarm', type: 'BOOL', io: 'internal', description: 'High pressure alarm (latched)' },
    { name: 'OL_Alarm', type: 'BOOL', io: 'internal', description: 'Overload alarm (latched)' },
    { name: 'Acked', type: 'BOOL', io: 'internal', description: 'Alarms have been acknowledged' },
  ],
  devices: [
    { tag: 'Run_Sw', kind: 'switch', label: 'Run' },
    { tag: 'Pressure', kind: 'dial', label: 'Pressure', min: 0, max: 150, step: 5, unit: 'psi' },
    { tag: 'Motor_OL', kind: 'switch', label: 'Overload' },
    { tag: 'Ack_PB', kind: 'pushbutton', label: 'Ack' },
    { tag: 'Reset_PB', kind: 'pushbutton', label: 'Reset' },
    { tag: 'Pump', kind: 'motor', label: 'Pump' },
    { tag: 'Horn', kind: 'lamp', label: 'Horn', color: 'amber' },
    { tag: 'HP_Lamp', kind: 'lamp', label: 'High press.', color: 'red' },
    { tag: 'OL_Lamp', kind: 'lamp', label: 'Overload', color: 'red' },
  ],
  start: emptyStart,
  hints: [
    'Alarms are latched so a short blip isn’t missed. “Is A bigger?” (GRT) Pressure, 120 → “Latch on” HP_Alarm. And “Is it on?” Motor_OL → “Latch on” OL_Alarm.',
    'Reset only clears an alarm whose cause is gone: “Is it on?” Reset_PB → “Is A at most B?” (LEQ) Pressure, 120 → “Unlatch” HP_Alarm. Same for the overload with “Is it off?” Motor_OL.',
    'Acknowledge: “Is it on?” Ack_PB → “Latch on” Acked. When no alarms are left, clear it so the next alarm sounds again: “Is it off?” HP_Alarm → “Is it off?” OL_Alarm → “Unlatch” Acked.',
    'Horn: a branch of HP_Alarm OR OL_Alarm → “Is it off?” Acked → “Turn on” Horn. Lamps: HP_Alarm → HP_Lamp, OL_Alarm → OL_Lamp.',
    'Pump: “Is it on?” Run_Sw → “Is it off?” HP_Alarm → “Is it off?” OL_Alarm → “Turn on” Pump. This is called an interlock.',
  ],
  tests: [
    {
      name: 'Pump runs normally',
      steps: [{ set: { Run_Sw: true, Pressure: 80 }, expect: { Pump: true, Horn: false, HP_Lamp: false }, fail: 'With the Run switch on and no alarms, the pump should run and everything else should be quiet.' }],
    },
    {
      name: 'High pressure trips the pump and sounds the horn',
      steps: [
        { set: { Run_Sw: true, Pressure: 80 }, expect: { Pump: true }, fail: 'The pump didn’t run.' },
        { set: { Pressure: 130 }, expect: { Pump: false, Horn: true, HP_Lamp: true }, fail: 'Above 120 psi the pump should stop, the horn should sound and the High Pressure lamp should light.' },
        { set: { Pressure: 90 }, expect: { Pump: false, HP_Lamp: true }, fail: 'The alarm cleared by itself when the pressure dropped. It should stay latched until Reset.' },
      ],
    },
    {
      name: 'Ack silences the horn but keeps the lamp',
      steps: [
        { set: { Run_Sw: true, Pressure: 130 }, expect: { Horn: true }, fail: 'The horn didn’t sound on high pressure.' },
        { press: ['Ack_PB'], expect: {}, fail: '' },
        { release: ['Ack_PB'], expect: { Horn: false, HP_Lamp: true }, fail: 'After Ack the horn should be silent and the lamp should stay on.' },
      ],
    },
    {
      name: 'Reset works only once the cause is gone',
      steps: [
        { set: { Run_Sw: true, Pressure: 130 }, expect: { HP_Lamp: true }, fail: 'The High Pressure alarm didn’t latch.' },
        { press: ['Reset_PB'], expect: { HP_Lamp: true }, fail: 'Reset cleared the alarm while the pressure was still above 120 psi.' },
        { release: ['Reset_PB'], set: { Pressure: 90 }, expect: {}, fail: '' },
        { press: ['Reset_PB'], expect: {}, fail: '' },
        { release: ['Reset_PB'], expect: { HP_Lamp: false, Horn: false, Pump: true }, fail: 'After the pressure dropped, Reset should clear the alarm and let the pump run again.' },
      ],
    },
    {
      name: 'Motor overload alarm',
      steps: [
        { set: { Run_Sw: true, Motor_OL: true }, expect: { Pump: false, Horn: true, OL_Lamp: true }, fail: 'When the overload trips, the pump should stop, the horn sound and the Overload lamp light.' },
        { set: { Motor_OL: false }, press: ['Reset_PB'], expect: {}, fail: '' },
        { release: ['Reset_PB'], expect: { OL_Lamp: false, Pump: true }, fail: 'After the overload was reset, Reset should clear the alarm and the pump should run.' },
      ],
    },
    {
      name: 'A new alarm sounds the horn again after a reset',
      steps: [
        { set: { Run_Sw: true, Pressure: 130 }, press: ['Ack_PB'], expect: { Horn: false }, fail: 'Ack should silence the horn.' },
        { release: ['Ack_PB'], set: { Pressure: 90 }, press: ['Reset_PB'], expect: {}, fail: '' },
        { release: ['Reset_PB'], set: { Motor_OL: true }, expect: { Horn: true }, fail: 'After all alarms were reset, a new alarm should sound the horn again. Clear Acked when there are no alarms left.' },
      ],
    },
  ],
  solution: {
    rungs: [
      rung(num('GRT', 'Pressure', '120'), OTL('HP_Alarm')),
      rung(XIC('Motor_OL'), OTL('OL_Alarm')),
      rung(XIC('Reset_PB'), num('LEQ', 'Pressure', '120'), OTU('HP_Alarm')),
      rung(XIC('Reset_PB'), XIO('Motor_OL'), OTU('OL_Alarm')),
      rung(XIC('Ack_PB'), OTL('Acked')),
      rung(XIO('HP_Alarm'), XIO('OL_Alarm'), OTU('Acked')),
      rung(branch([XIC('HP_Alarm')], [XIC('OL_Alarm')]), XIO('Acked'), OTE('Horn')),
      rung(XIC('HP_Alarm'), OTE('HP_Lamp')),
      rung(XIC('OL_Alarm'), OTE('OL_Lamp')),
      rung(XIC('Run_Sw'), XIO('HP_Alarm'), XIO('OL_Alarm'), OTE('Pump')),
    ],
  },
}

/* -------------------------------------------------------------------------- */
/* Intermediate 5: troubleshooting                                             */
/* -------------------------------------------------------------------------- */

export const fixMixer: LevelPlay = {
  brief: [
    'Troubleshooting time. A dough mixer was programmed by someone in a hurry, and operators say it’s broken. The program is already loaded. Your job is to find and fix the bugs.',
    'How it should work: Start runs the mixer and it keeps running (seal-in) until Stop is pressed. Stop is a normally closed button. Jog runs the mixer only while held, for cleaning. The mixer must never run, by Start or Jog, unless the safety guard is closed.',
    'There are three bugs. Run the program, try each button, and watch which instructions light up.',
  ],
  tags: [
    { name: 'Start_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Start push button (normally open)' },
    { name: 'Stop_PB', type: 'BOOL', io: 'input', momentary: true, normallyClosed: true, description: 'Stop push button (normally closed: ON until pressed)' },
    { name: 'Jog_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Jog push button (runs only while held)' },
    { name: 'Guard_Closed', type: 'BOOL', io: 'input', description: 'Safety guard switch (ON when the guard is closed)' },
    { name: 'Run_Latch', type: 'BOOL', io: 'internal', description: 'Remembers that Start was pressed' },
    { name: 'Mixer', type: 'BOOL', io: 'output', description: 'Mixer motor' },
  ],
  devices: [
    { tag: 'Guard_Closed', kind: 'switch', label: 'Guard closed' },
    { tag: 'Start_PB', kind: 'pushbutton', label: 'Start' },
    { tag: 'Stop_PB', kind: 'stopbutton', label: 'Stop' },
    { tag: 'Jog_PB', kind: 'pushbutton', label: 'Jog' },
    { tag: 'Mixer', kind: 'motor', label: 'Mixer' },
  ],
  start: {
    rungs: [
      rung(branch([XIC('Start_PB')], [XIC('Start_PB')]), XIO('Stop_PB'), XIC('Guard_Closed'), OTE('Run_Latch')),
      rung(branch([XIC('Run_Latch'), XIC('Guard_Closed')], [XIC('Jog_PB')]), OTE('Mixer')),
    ],
  },
  hints: [
    'Close the guard, press Run, and hold Start. Nothing happens. Look along rung 0 to see where the green stops. Remember, Stop_PB is ON while nobody presses it.',
    'Bug 1: Stop_PB is examined with “Is it off?” (XIO), so the rung is blocked whenever Stop is NOT pressed. Delete it and put “Is it on?” (XIC) Stop_PB in its place.',
    'Bug 2: look at the seal-in branch on rung 0. Both paths check Start_PB, so nothing holds the rung on after you let go. The lower path should check Run_Latch. Change its tag.',
    'Bug 3: open the guard and hold Jog. The mixer runs! On rung 1 the guard check is only on the top path. Move Guard_Closed out of the branch so it’s after the branch and protects both paths.',
  ],
  tests: [
    {
      name: 'Start runs the mixer and it keeps running',
      steps: [
        { set: { Guard_Closed: true }, press: ['Start_PB'], expect: { Mixer: true }, fail: 'With the guard closed, Start didn’t run the mixer.' },
        { release: ['Start_PB'], expect: { Mixer: true }, fail: 'The mixer stopped when Start was released. The seal-in isn’t working.' },
      ],
    },
    {
      name: 'Stop stops it',
      steps: [
        { set: { Guard_Closed: true }, press: ['Start_PB'], expect: {}, fail: '' },
        { release: ['Start_PB'], press: ['Stop_PB'], expect: { Mixer: false }, fail: 'Stop didn’t stop the mixer.' },
        { release: ['Stop_PB'], expect: { Mixer: false }, fail: 'The mixer restarted after Stop was released.' },
      ],
    },
    {
      name: 'Opening the guard stops the mixer',
      steps: [
        { set: { Guard_Closed: true }, press: ['Start_PB'], expect: {}, fail: '' },
        { release: ['Start_PB'], set: { Guard_Closed: false }, expect: { Mixer: false }, fail: 'The mixer kept running with the guard open.' },
        { set: { Guard_Closed: true }, expect: { Mixer: false }, fail: 'Closing the guard restarted the mixer by itself. It should need Start again.' },
      ],
    },
    {
      name: 'Jog runs only while held',
      steps: [
        { set: { Guard_Closed: true }, press: ['Jog_PB'], expect: { Mixer: true }, fail: 'Holding Jog didn’t run the mixer.' },
        { release: ['Jog_PB'], expect: { Mixer: false }, fail: 'The mixer kept running after Jog was released.' },
      ],
    },
    {
      name: 'Jog is blocked with the guard open',
      steps: [{ set: { Guard_Closed: false }, press: ['Jog_PB'], expect: { Mixer: false }, fail: 'The mixer ran on Jog with the guard OPEN. That’s a serious safety bug.' }],
    },
  ],
  solution: {
    rungs: [
      rung(branch([XIC('Start_PB')], [XIC('Run_Latch')]), XIC('Stop_PB'), XIC('Guard_Closed'), OTE('Run_Latch')),
      rung(branch([XIC('Run_Latch')], [XIC('Jog_PB')]), XIC('Guard_Closed'), OTE('Mixer')),
    ],
  },
}
