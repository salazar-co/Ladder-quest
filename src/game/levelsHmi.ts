import { OTE, OTL, OTU, XIC, XIO, branch, rung, type Instruction, type Op } from '../engine'
import type { HmiObject, HmiPlay } from '../hmi/types'
import type { Plant } from './io'

const num = (op: Op, ...operands: string[]): Instruction => ({ kind: 'instruction', op, tag: '', operands })
let nextId = 0
const o = (kind: HmiObject['kind'], tag: string, label: string, extra: Partial<HmiObject> = {}): HmiObject => ({
  id: `l${nextId++}`,
  kind,
  tag,
  label,
  ...extra,
})

/* -------------------------------------------------------------------------- */
/* HMI 1: first operator screen                                                */
/* -------------------------------------------------------------------------- */

export const hmiConveyor: HmiPlay = {
  brief: [
    'New track, new job. A conveyor has no buttons on the machine at all: operators run it from a touch screen called an HMI (human-machine interface). The controller program is already written. Your job is to build the screen.',
    'An HMI doesn’t control anything by itself. Every object on the screen is tied to a controller tag: buttons write to tags, lights and numbers read them. The program decides what happens.',
    'Build a screen with a Start button, a Stop button, a Running light for the conveyor, and a Jam light.',
  ],
  tags: [
    { name: 'HMI_Start', type: 'BOOL', io: 'internal', description: 'Written by the HMI Start button' },
    { name: 'HMI_Stop', type: 'BOOL', io: 'internal', description: 'Written by the HMI Stop button' },
    { name: 'Jam', type: 'BOOL', io: 'input', description: 'Jam sensor (ON when boxes are jammed)' },
    { name: 'Conveyor', type: 'BOOL', io: 'output', description: 'Conveyor motor' },
  ],
  devices: [
    { tag: 'Jam', kind: 'switch', label: 'Jam sensor' },
    { tag: 'Conveyor', kind: 'motor', label: 'Conveyor' },
  ],
  program: {
    rungs: [rung(branch([XIC('HMI_Start')], [XIC('Conveyor')]), XIO('HMI_Stop'), XIO('Jam'), OTE('Conveyor'))],
  },
  start: { screens: [{ name: 'Main', objects: [] }] },
  hints: [
    'Look at the program first (it’s below the screen). The conveyor starts when HMI_Start turns on and stops when HMI_Stop turns on. Those are internal tags that only the HMI writes to.',
    'Click “Push button” in the palette to add one to the screen. In its settings, set the label to Start and the tag to HMI_Start. A push button is ON only while it’s pressed, just like a real one.',
    'Add another push button for Stop, tied to HMI_Stop. Note that an HMI stop button is for convenience only. A real machine also needs a hard-wired emergency stop, because a screen can freeze.',
    'Add an “Indicator” tied to Conveyor (green, label Running) and another tied to Jam (red). Then press Run, try your screen, and flip the Jam sensor on the machine.',
  ],
  requirements: [
    { name: 'Start button', kind: 'button', tag: 'HMI_Start', fail: 'There’s no way to start the conveyor. Add a push button tied to HMI_Start.' },
    { name: 'Stop button', kind: 'button', tag: 'HMI_Stop', fail: 'There’s no way to stop the conveyor. Add a push button tied to HMI_Stop.' },
    { name: 'Running light', kind: 'indicator', tag: 'Conveyor', fail: 'The operator can’t see if the conveyor is running. Add an indicator tied to Conveyor.' },
    { name: 'Jam light', kind: ['indicator', 'alarm'], tag: 'Jam', fail: 'The operator can’t see a jam. Add an indicator tied to Jam.' },
  ],
  solution: {
    screens: [
      {
        name: 'Main',
        objects: [
          o('button', 'HMI_Start', 'Start'),
          o('button', 'HMI_Stop', 'Stop'),
          o('indicator', 'Conveyor', 'Running', { color: 'green' }),
          o('indicator', 'Jam', 'Jam', { color: 'red' }),
        ],
      },
    ],
  },
}

/* -------------------------------------------------------------------------- */
/* HMI 2: tank overview                                                        */
/* -------------------------------------------------------------------------- */

/** Drains 2%/s, the pump adds 6%/s. The level sensor reads in percent. */
export const hmiTankPlant: Plant = {
  initial: { level: 30 },
  step: (s, out, dt) => {
    let level = s.level - (2 * dt) / 1000
    if (out.Pump) level += (6 * dt) / 1000
    return { level: Math.max(0, Math.min(100, level)) }
  },
  sensors: (s) => ({ Level: Math.round(s.level * 10) / 10 }),
}

const tankTags: HmiPlay['tags'] = [
  { name: 'HMI_Auto', type: 'BOOL', io: 'internal', description: 'Auto mode, written by the HMI' },
  { name: 'Fill_SP', type: 'REAL', io: 'internal', description: 'Fill setpoint in %, written by the HMI' },
  { name: 'Level', type: 'REAL', io: 'input', sensor: true, description: 'Tank level in %' },
  { name: 'Pump', type: 'BOOL', io: 'output', description: 'Fill pump' },
]

const tankProgram: HmiPlay['program'] = { rungs: [rung(XIC('HMI_Auto'), num('LES', 'Level', 'Fill_SP'), OTE('Pump'))] }

export const hmiTank: HmiPlay = {
  brief: [
    'A storage tank fills with a pump and drains into the plant. In Auto, the program runs the pump whenever the level is below the setpoint (Fill_SP).',
    'Operators want an overview screen: an Auto switch, the pump status, the level as a number and as a bar graph, and a place to type the setpoint.',
    'Someone once typed 150 into a setpoint and flooded the floor, so the setpoint entry must only accept 10 to 95%.',
  ],
  tags: tankTags,
  devices: [
    { tag: 'level', kind: 'tank', label: 'Tank' },
    { tag: 'Pump', kind: 'motor', label: 'Pump' },
  ],
  program: tankProgram,
  plant: hmiTankPlant,
  initial: { Fill_SP: 50 },
  start: { screens: [{ name: 'Main', objects: [] }] },
  hints: [
    'Auto is a mode that stays on, so use a “Toggle switch” tied to HMI_Auto, not a push button. Add an indicator for Pump too.',
    'Add a “Number display” tied to Level with the unit %, and a “Bar graph” tied to Level with min 0 and max 100.',
    'Add a “Number entry” tied to Fill_SP. Set its minimum to 10 and maximum to 95. The HMI refuses anything outside those limits before it reaches the controller.',
    'Press Run, turn Auto on, and try a few setpoints. Watch the bar graph follow.',
  ],
  requirements: [
    { name: 'Auto switch', kind: 'toggle', tag: 'HMI_Auto', fail: 'There’s no way to turn Auto on. Add a toggle switch tied to HMI_Auto.' },
    { name: 'Pump status', kind: 'indicator', tag: 'Pump', fail: 'The operator can’t see if the pump is running. Add an indicator tied to Pump.' },
    { name: 'Level number', kind: 'numeric', tag: 'Level', fail: 'Add a number display tied to Level, so the operator can read the exact level.' },
    { name: 'Level bar graph', kind: 'bar', tag: 'Level', fail: 'Add a bar graph tied to Level, so the level can be seen at a glance.' },
    { name: 'Setpoint entry with limits', kind: 'entry', tag: 'Fill_SP', min: 10, max: 95, fail: 'There’s no way to change the setpoint. Add a number entry tied to Fill_SP.' },
  ],
  solution: {
    screens: [
      {
        name: 'Main',
        objects: [
          o('toggle', 'HMI_Auto', 'Auto'),
          o('indicator', 'Pump', 'Pump', { color: 'green' }),
          o('numeric', 'Level', 'Level', { unit: '%' }),
          o('bar', 'Level', 'Level', { min: 0, max: 100, unit: '%' }),
          o('entry', 'Fill_SP', 'Setpoint', { min: 10, max: 95, unit: '%' }),
        ],
      },
    ],
  },
}

/* -------------------------------------------------------------------------- */
/* HMI 3: alarms and trends                                                    */
/* -------------------------------------------------------------------------- */

export const hmiAlarms: HmiPlay = {
  brief: [
    'Back at the pump station. The alarm logic is written: High Pressure latches above 120 psi, Motor Overload latches when the overload relay trips, and either one stops the pump.',
    'Build the operator screen: a Run switch, alarm banners with clear messages, Acknowledge and Reset buttons, and a trend of the pressure so the operator can see what led up to a trip.',
  ],
  tags: [
    { name: 'HMI_Run', type: 'BOOL', io: 'internal', description: 'Run command, written by the HMI' },
    { name: 'HMI_Ack', type: 'BOOL', io: 'internal', description: 'Acknowledge, written by the HMI' },
    { name: 'HMI_Reset', type: 'BOOL', io: 'internal', description: 'Alarm reset, written by the HMI' },
    { name: 'Pressure', type: 'REAL', io: 'input', description: 'Discharge pressure, psi' },
    { name: 'Motor_OL', type: 'BOOL', io: 'input', description: 'Overload relay (ON when tripped)' },
    { name: 'Pump', type: 'BOOL', io: 'output', description: 'Pump motor' },
    { name: 'HP_Alarm', type: 'BOOL', io: 'internal', description: 'High pressure alarm (latched)' },
    { name: 'OL_Alarm', type: 'BOOL', io: 'internal', description: 'Overload alarm (latched)' },
    { name: 'Acked', type: 'BOOL', io: 'internal', description: 'Alarms have been acknowledged' },
    { name: 'Horn', type: 'BOOL', io: 'output', description: 'Alarm horn' },
  ],
  devices: [
    { tag: 'Pressure', kind: 'dial', label: 'Pressure', min: 0, max: 150, step: 5, unit: 'psi' },
    { tag: 'Motor_OL', kind: 'switch', label: 'Overload' },
    { tag: 'Pump', kind: 'motor', label: 'Pump' },
    { tag: 'Horn', kind: 'lamp', label: 'Horn', color: 'amber' },
  ],
  program: {
    rungs: [
      rung(num('GRT', 'Pressure', '120'), OTL('HP_Alarm')),
      rung(XIC('Motor_OL'), OTL('OL_Alarm')),
      rung(XIC('HMI_Reset'), num('LEQ', 'Pressure', '120'), OTU('HP_Alarm')),
      rung(XIC('HMI_Reset'), XIO('Motor_OL'), OTU('OL_Alarm')),
      rung(XIC('HMI_Ack'), OTL('Acked')),
      rung(XIO('HP_Alarm'), XIO('OL_Alarm'), OTU('Acked')),
      rung(branch([XIC('HP_Alarm')], [XIC('OL_Alarm')]), XIO('Acked'), OTE('Horn')),
      rung(XIC('HMI_Run'), XIO('HP_Alarm'), XIO('OL_Alarm'), OTE('Pump')),
    ],
  },
  start: { screens: [{ name: 'Main', objects: [] }] },
  hints: [
    'Run is a mode, so it’s a toggle switch tied to HMI_Run. Ack and Reset are push buttons tied to HMI_Ack and HMI_Reset.',
    'Add an “Alarm banner” tied to HP_Alarm. Give it a message that says what happened and what to check, like “High discharge pressure. Check the discharge valve.” Do the same for OL_Alarm.',
    'Add a “Trend” tied to Pressure, with min 0 and max 150. Press Run, wiggle the Pressure dial, and watch the line.',
    'Try a full alarm: run the pump, push pressure above 120, Ack, bring pressure down, Reset.',
  ],
  requirements: [
    { name: 'Run switch', kind: 'toggle', tag: 'HMI_Run', fail: 'There’s no way to run the pump. Add a toggle switch tied to HMI_Run.' },
    { name: 'High pressure alarm', kind: 'alarm', tag: 'HP_Alarm', message: true, fail: 'The operator never sees the High Pressure alarm. Add an alarm banner tied to HP_Alarm.' },
    { name: 'Overload alarm', kind: 'alarm', tag: 'OL_Alarm', message: true, fail: 'The operator never sees the Overload alarm. Add an alarm banner tied to OL_Alarm.' },
    { name: 'Acknowledge button', kind: 'button', tag: 'HMI_Ack', fail: 'There’s no way to silence the horn. Add a push button tied to HMI_Ack.' },
    { name: 'Reset button', kind: 'button', tag: 'HMI_Reset', fail: 'There’s no way to clear alarms. Add a push button tied to HMI_Reset.' },
    { name: 'Pressure trend', kind: 'trend', tag: 'Pressure', fail: 'Add a trend tied to Pressure, so the operator can see what happened before a trip.' },
  ],
  solution: {
    screens: [
      {
        name: 'Main',
        objects: [
          o('toggle', 'HMI_Run', 'Run'),
          o('alarm', 'HP_Alarm', 'High pressure', { message: 'High discharge pressure. Check the discharge valve.' }),
          o('alarm', 'OL_Alarm', 'Overload', { message: 'Pump motor overload tripped. Check the motor.' }),
          o('button', 'HMI_Ack', 'Ack'),
          o('button', 'HMI_Reset', 'Reset'),
          o('trend', 'Pressure', 'Pressure', { min: 0, max: 150, unit: 'psi' }),
        ],
      },
    ],
  },
}

/* -------------------------------------------------------------------------- */
/* HMI 4: screens and security                                                 */
/* -------------------------------------------------------------------------- */

export const hmiScreens: HmiPlay = {
  brief: [
    'The tank screen from before has a problem: anyone walking past can change the setpoint. Real HMIs have more than one screen and log people in at different levels.',
    'Move the setpoint entry to a new Setup screen and make it Maintenance only. Add buttons to go from Main to Setup and back. The level and the Auto switch stay on Main for operators.',
  ],
  tags: tankTags,
  devices: [
    { tag: 'level', kind: 'tank', label: 'Tank' },
    { tag: 'Pump', kind: 'motor', label: 'Pump' },
  ],
  program: tankProgram,
  plant: hmiTankPlant,
  initial: { Fill_SP: 50 },
  start: {
    screens: [
      {
        name: 'Main',
        objects: [
          o('toggle', 'HMI_Auto', 'Auto'),
          o('numeric', 'Level', 'Level', { unit: '%' }),
          o('entry', 'Fill_SP', 'Setpoint', { min: 10, max: 95, unit: '%' }),
        ],
      },
      { name: 'Setup', objects: [] },
    ],
  },
  hints: [
    'Click the Setpoint entry on Main to select it. In its settings, change “Screen” to Setup. It moves over.',
    'With it still selected, set Security to Maintenance. In Run mode, operators see it locked until someone logs in as Maintenance.',
    'On Main, add a “Go to screen” button that opens Setup. Switch to the Setup tab and add one that opens Main.',
    'Press Run and try it as an Operator, then log in as Maintenance.',
  ],
  requirements: [
    { name: 'Level on Main', kind: ['numeric', 'bar'], tag: 'Level', screen: 'Main', fail: 'Operators need to see the level on Main. Add a number display tied to Level there.' },
    { name: 'Auto on Main', kind: 'toggle', tag: 'HMI_Auto', screen: 'Main', security: 'operator', fail: 'Operators need the Auto switch on Main.' },
    { name: 'Setpoint on Setup', kind: 'entry', tag: 'Fill_SP', screen: 'Setup', fail: 'The setpoint entry is missing. Put a number entry tied to Fill_SP on Setup.' },
    { name: 'Setpoint is Maintenance only', kind: 'entry', tag: 'Fill_SP', security: 'maintenance', fail: 'The setpoint entry is missing.' },
    { name: 'Setpoint limits kept', kind: 'entry', tag: 'Fill_SP', min: 10, max: 95, fail: 'The setpoint entry is missing.' },
    { name: 'Main opens Setup', kind: 'nav', target: 'Setup', screen: 'Main', fail: 'There’s no way to get to Setup. Add a “Go to screen” button on Main that opens Setup.' },
    { name: 'Setup goes back to Main', kind: 'nav', target: 'Main', screen: 'Setup', fail: 'Setup is a dead end. Add a “Go to screen” button on Setup that opens Main.' },
  ],
  solution: {
    screens: [
      {
        name: 'Main',
        objects: [
          o('toggle', 'HMI_Auto', 'Auto'),
          o('numeric', 'Level', 'Level', { unit: '%' }),
          o('nav', '', 'Setup', { target: 'Setup' }),
        ],
      },
      {
        name: 'Setup',
        objects: [o('entry', 'Fill_SP', 'Setpoint', { min: 10, max: 95, unit: '%', security: 'maintenance' }), o('nav', '', 'Back to Main', { target: 'Main' })],
      },
    ],
  },
}

/* -------------------------------------------------------------------------- */
/* HMI 5: diagnose the screen                                                  */
/* -------------------------------------------------------------------------- */

/** The pump runs when commanded and not tripped. Its contactor reports back on Motor_Running. */
export const feedbackPlant: Plant = {
  initial: { level: 40, running: 0 },
  step: (s, out, dt) => {
    const running = out.Motor_Cmd && !out.Motor_OL ? 1 : 0
    let level = s.level - (2 * dt) / 1000
    if (running) level += (6 * dt) / 1000
    return { level: Math.max(0, Math.min(100, level)), running }
  },
  sensors: (s) => ({ Motor_Running: s.running === 1, Level_Raw: Math.round(4000 + s.level * 160) }),
}

export const hmiDiagnose: HmiPlay = {
  brief: [
    'Operators have filed three complaints about the transfer pump screen. The program is fine (it’s been checked). The screen is the problem.',
    '1. “Once Start is pressed, Stop doesn’t always stop the pump.” 2. “The Running light stays on when the overload trips and the pump has actually stopped.” 3. “The tank level shows numbers like 10400, and it’s supposed to be a percent.”',
    'Run it, reproduce each complaint, and fix the screen.',
  ],
  tags: [
    { name: 'HMI_Start', type: 'BOOL', io: 'internal', description: 'Written by the HMI Start button' },
    { name: 'HMI_Stop', type: 'BOOL', io: 'internal', description: 'Written by the HMI Stop button' },
    { name: 'Motor_OL', type: 'BOOL', io: 'input', description: 'Overload relay (ON when tripped)' },
    { name: 'Motor_Running', type: 'BOOL', io: 'input', sensor: true, description: 'Feedback from the motor contactor (ON when the motor really runs)' },
    { name: 'Level_Raw', type: 'DINT', io: 'input', sensor: true, description: 'Raw level from the analog card, 4000 to 20000' },
    { name: 'Level', type: 'REAL', io: 'internal', description: 'Tank level in %, scaled by the program' },
    { name: 'Motor_Cmd', type: 'BOOL', io: 'output', description: 'Command to the motor contactor coil' },
  ],
  devices: [
    { tag: 'Motor_OL', kind: 'switch', label: 'Overload trip' },
    { tag: 'Motor_Running', kind: 'motor', label: 'Pump' },
    { tag: 'level', kind: 'tank', label: 'Tank' },
  ],
  program: {
    rungs: [
      rung(branch([XIC('HMI_Start')], [XIC('Motor_Cmd')]), XIO('HMI_Stop'), OTE('Motor_Cmd')),
      rung(num('SCP', 'Level_Raw', '4000', '20000', '0', '100', 'Level')),
    ],
  },
  plant: feedbackPlant,
  start: {
    screens: [
      {
        name: 'Main',
        objects: [
          o('toggle', 'HMI_Start', 'Start'),
          o('button', 'HMI_Stop', 'Stop'),
          o('indicator', 'Motor_Cmd', 'Running', { color: 'green' }),
          o('numeric', 'Level_Raw', 'Tank level', { unit: '%' }),
        ],
      },
    ],
  },
  hints: [
    'Complaint 1: press Start, then Stop. Watch HMI_Start in the tag table. Start is a toggle switch, so it stays ON and keeps re-starting the pump through the top branch. Delete it and add a push button tied to HMI_Start.',
    'Complaint 2: start the pump and flip the overload trip. Motor_Cmd is what the controller asks for, not what the motor does. Tie the Running light to Motor_Running, the feedback from the contactor.',
    'Complaint 3: Level_Raw is the raw number from the analog card. The program already scales it into Level. Tie the display to Level instead.',
  ],
  requirements: [
    { name: 'Stop always stops the pump', kind: 'button', tag: 'HMI_Start', fail: 'There’s no momentary Start button. Start needs a push button tied to HMI_Start.' },
    { name: 'Running light shows the real motor', kind: 'indicator', tag: 'Motor_Running', fail: 'The Running light still doesn’t show whether the motor really runs. Which tag comes back from the motor?' },
    { name: 'Level shows percent', kind: ['numeric', 'bar'], tag: 'Level', fail: 'The level still isn’t shown in percent. Which tag holds the scaled level?' },
  ],
  solution: {
    screens: [
      {
        name: 'Main',
        objects: [
          o('button', 'HMI_Start', 'Start'),
          o('button', 'HMI_Stop', 'Stop'),
          o('indicator', 'Motor_Running', 'Running', { color: 'green' }),
          o('numeric', 'Level', 'Tank level', { unit: '%' }),
        ],
      },
    ],
  },
}
