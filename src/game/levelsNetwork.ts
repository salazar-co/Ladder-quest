import { OTE, XIC, rung, type Instruction, type Op, type Program } from '../engine'
import { busOrder, frameProblems, parseCanId } from '../net/analyze'
import { aliasTo, connectedAt, deviceOk } from '../net/check'
import type { CanFrame, CanNode, NetCheck, NetDevice, NetPlay, NetProject } from '../net/types'
import { DRIVE_RAMP_HZ_PER_S, OVERLOAD_FAULT, drivePlant } from './drive'
import type { IoTag } from './io'
import type { LevelPlay } from './levels'

const num = (op: Op, ...operands: string[]): Instruction => ({ kind: 'instruction', op, tag: '', operands })

const MASK = '255.255.255.0'
const WIRING: NetDevice['wiring'] = {
  1: ['Start button', 'Stop button', 'Jam sensor', 'Box eye'],
  2: ['Conveyor motor', 'Jam light'],
}

/** The packing line's network, everything addressed correctly. */
const plc = (): NetDevice => ({ id: 'plc', kind: 'controller', name: 'Packer_PLC', ip: '192.168.1.10', mask: MASK, plugged: true, mine: true, locked: true })
const ioDrop = (ip = '192.168.1.20', locked = true): NetDevice => ({
  id: 'io',
  kind: 'adapter',
  name: 'Conveyor_IO',
  ip,
  mask: MASK,
  plugged: true,
  locked,
  modules: ['in8', 'out8'],
  wiring: WIRING,
})
const drive = (ip = '192.168.1.30', locked = true): NetDevice => ({ id: 'drv', kind: 'drive', name: 'Pump_Drive', ip, mask: MASK, plugged: true, locked })
const hmi = (ip = '192.168.1.40', locked = true): NetDevice => ({ id: 'hmi', kind: 'hmi', name: 'Packer_HMI', ip, mask: MASK, plugged: true, locked })

/* -------------------------------------------------------------------------- */
/* Networks 1: IP addresses                                                    */
/* -------------------------------------------------------------------------- */

export const netAddresses: NetPlay = {
  brief: [
    'New track! Big machines don’t wire every sensor back to the controller. Remote I/O racks, motor drives and operator screens sit out on the machine, connected by one Ethernet network.',
    'Every device on the network needs its own IP address, like a house number. On this line the plan is: controller 192.168.1.10, remote I/O drop .20, pump drive .30, HMI screen .40.',
    'The electrician just plugged everything in and nothing works. Give each device the right address so every light goes solid green.',
  ],
  hints: [
    'Click a device to see its settings and what its lights mean. The controller is already set to 192.168.1.10. Leave it alone.',
    'An IP address has a network part and a device part. With subnet mask 255.255.255.0, the first three numbers (192.168.1) are the network and must match on every device. The last number is the device and must be different on each one.',
    'Conveyor_IO has no address yet. The controller’s I/O configuration expects it at 192.168.1.20, so type that in.',
    'Pump_Drive was set to 192.168.1.10, the same as the controller. That’s a duplicate, and it knocks both of them out (solid red). Change it to 192.168.1.30.',
    'Packer_HMI still has its out-of-the-box address, 192.168.0.20. The third number is 0, so it’s on a different network and can’t see the controller. Change it to 192.168.1.40.',
  ],
  panels: ['io'],
  ioReadOnly: true,
  start: {
    devices: [plc(), ioDrop('', false), drive('192.168.1.10', false), hmi('192.168.0.20', false)],
    io: [
      { id: 'e-io', kind: 'adapter', name: 'Conveyor_IO', ip: '192.168.1.20', modules: ['in8', 'out8'], rpi: 20, locked: true },
      { id: 'e-drv', kind: 'drive', name: 'Pump_Drive', ip: '192.168.1.30', modules: [], rpi: 20, locked: true },
    ],
    aliases: [],
  },
  checks: [
    { name: 'The controller is online', test: deviceOk('Packer_PLC') },
    { name: 'The remote I/O drop is connected', test: deviceOk('Conveyor_IO') },
    { name: 'The pump drive is connected', test: deviceOk('Pump_Drive') },
    { name: 'The HMI can reach the controller', test: deviceOk('Packer_HMI') },
  ],
  solution: {
    devices: [plc(), ioDrop('192.168.1.20', false), drive('192.168.1.30', false), hmi('192.168.1.40', false)],
    io: [
      { id: 'e-io', kind: 'adapter', name: 'Conveyor_IO', ip: '192.168.1.20', modules: ['in8', 'out8'], rpi: 20, locked: true },
      { id: 'e-drv', kind: 'drive', name: 'Pump_Drive', ip: '192.168.1.30', modules: [], rpi: 20, locked: true },
    ],
    aliases: [],
  },
}

/* -------------------------------------------------------------------------- */
/* Networks 2: remote I/O and alias tags                                       */
/* -------------------------------------------------------------------------- */

const aliasList = (box = '', jam = '', conv = '') => [
  { name: 'Box_Eye', description: 'Photo eye that sees each box go past', address: box },
  { name: 'Jam_Sensor', description: 'ON when boxes jam on the belt', address: jam },
  { name: 'Conveyor', description: 'Conveyor motor starter (an output)', address: conv },
]

const driveEntry = { id: 'e-drv', kind: 'drive' as const, name: 'Pump_Drive', ip: '192.168.1.30', modules: [], rpi: 20, locked: true }

export const netRemoteIo: NetPlay = {
  brief: [
    'Every address is right now, but the controller only talks to devices listed in its I/O configuration (often called the I/O tree). Someone already added the pump drive. The conveyor’s remote I/O drop is missing.',
    'A remote I/O drop is a network adapter (slot 0) with I/O cards beside it. You tell the controller what’s in each slot. If it doesn’t match the real rack, the card refuses the connection.',
    'Then give the program friendly alias tags for three of the wires, so nobody has to remember that the box eye is Conveyor_IO:1:I.Data.3.',
  ],
  hints: [
    'Click Conveyor_IO in the network to see what’s really in its rack and what’s wired to each point.',
    'In the I/O configuration, click “+ Remote I/O drop”. Name it Conveyor_IO and give it the address 192.168.1.20.',
    'Slot 1 is an 8-point input card. Add a second slot and make it the output card, to match the real rack.',
    'RPI (requested packet interval) is how often the drop sends its inputs. Boxes pass the eye in about 30 ms, so a 50 ms RPI could miss one. Set it to 20.',
    'Now the alias table lists every point. The wiring list says the box eye is on slot 1, point 3, so Box_Eye is Conveyor_IO:1:I.Data.3. Do the same for the jam sensor and the conveyor motor (slot 2 is outputs, so it’s O, not I).',
  ],
  panels: ['io', 'aliases'],
  start: { devices: [plc(), ioDrop(), drive(), hmi()], io: [driveEntry], aliases: aliasList() },
  checks: [
    { name: 'The I/O drop is connected', test: connectedAt('192.168.1.20', 'The I/O drop') },
    {
      name: 'Inputs update fast enough',
      test: (p) => {
        const e = p.io.find((x) => x.ip.trim() === '192.168.1.20')
        if (!e) return 'Add the I/O drop first.'
        return e.rpi <= 20 ? null : `With an RPI of ${e.rpi} ms the controller could miss a box that passes the eye in 30 ms. Set the RPI to 20 ms or less.`
      },
    },
    { name: 'Box_Eye points at the box eye', test: aliasTo('Box_Eye', 'Box eye') },
    { name: 'Jam_Sensor points at the jam sensor', test: aliasTo('Jam_Sensor', 'Jam sensor') },
    { name: 'Conveyor points at the conveyor motor', test: aliasTo('Conveyor', 'Conveyor motor') },
  ],
  solution: {
    devices: [plc(), ioDrop(), drive(), hmi()],
    io: [driveEntry, { id: 'e-io', kind: 'adapter', name: 'Conveyor_IO', ip: '192.168.1.20', modules: ['in8', 'out8'], rpi: 20 }],
    aliases: aliasList('Conveyor_IO:1:I.Data.3', 'Conveyor_IO:1:I.Data.2', 'Conveyor_IO:2:O.Data.0'),
  },
}

/* -------------------------------------------------------------------------- */
/* Networks 3: run a drive over the network                                    */
/* -------------------------------------------------------------------------- */

const DRIVE = 'Pump_Drive'
const d = (member: string) => `${DRIVE}:${member}`

const driveTags: IoTag[] = [
  { name: 'Start_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Start push button' },
  { name: 'Stop_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Stop push button (ON while pressed)' },
  { name: 'Speed_Set', type: 'DINT', io: 'input', description: 'Speed dial, in Hz (0 to 60)' },
  { name: 'Running_Lamp', type: 'BOOL', io: 'output', description: 'Pump running lamp' },
  { name: d('O.Start'), type: 'BOOL', io: 'output', description: 'To drive: start the motor' },
  { name: d('O.Stop'), type: 'BOOL', io: 'output', description: 'To drive: stop the motor' },
  { name: d('O.FreqCommand'), type: 'DINT', io: 'output', description: 'To drive: speed, in 0.01 Hz (6000 = 60 Hz)' },
  { name: d('I.Active'), type: 'BOOL', io: 'input', sensor: true, description: 'From drive: motor is running' },
  { name: d('I.OutputFreq'), type: 'DINT', io: 'input', sensor: true, description: 'From drive: actual speed, in 0.01 Hz' },
]

const driveSolution: Program = {
  rungs: [
    rung(XIC('Start_PB'), OTE(d('O.Start'))),
    rung(XIC('Stop_PB'), OTE(d('O.Stop'))),
    rung(num('MUL', 'Speed_Set', '100', d('O.FreqCommand'))),
    rung(XIC(d('I.Active')), OTE('Running_Lamp')),
  ],
}

/** Scans for the drive to ramp from 0 to 60 Hz, plus a little. */
const RAMP_SCANS = Math.ceil((60 / DRIVE_RAMP_HZ_PER_S) * 10) + 5

export const driveControl: LevelPlay = {
  brief: [
    'The pump drive is in the I/O configuration, so the controller now has tags for it. A drive (VFD) turns a motor at any speed you ask for. Instead of wires, every command and status travels over the network.',
    'Tags that start with Pump_Drive:O are outputs the controller sends to the drive. Tags that start with Pump_Drive:I are inputs the drive sends back.',
    'Make Start and Stop run the pump, let the Speed dial set its speed, and light the Running lamp only when the drive says the motor is really turning.',
  ],
  tags: driveTags,
  devices: [
    { tag: 'Start_PB', kind: 'pushbutton', label: 'Start' },
    { tag: 'Stop_PB', kind: 'stopbutton', label: 'Stop' },
    { tag: 'Speed_Set', kind: 'dial', label: 'Speed', min: 0, max: 60, step: 1, unit: 'Hz' },
    { tag: DRIVE, kind: 'drive', label: 'Pump drive' },
    { tag: d('I.Active'), kind: 'motor', label: 'Pump' },
    { tag: 'Running_Lamp', kind: 'lamp', label: 'Running', color: 'green' },
  ],
  start: { rungs: [rung()] },
  hints: [
    'This drive works like a 3-wire start/stop circuit built in: a pulse on Pump_Drive:O.Start starts it and it keeps running, a pulse on O.Stop stops it. So you don’t need a seal-in.',
    'Rung 0: “Is it on?” Start_PB, then “Turn on” Pump_Drive:O.Start. Add a rung that does the same from Stop_PB to Pump_Drive:O.Stop.',
    'The drive wants its speed in hundredths of a hertz: 45 Hz is 4500. Add a rung with just a Multiply (MUL): Speed_Set times 100, into Pump_Drive:O.FreqCommand. With nothing before it, it runs every scan.',
    'Last rung: “Is it on?” Pump_Drive:I.Active, then “Turn on” Running_Lamp. That’s the drive’s own answer, so the lamp tells the truth even if the drive refuses to start.',
    'Run it, turn the Speed dial up, and press Start. Watch the keypad ramp up to speed.',
  ],
  tests: [
    {
      name: 'The pump is stopped at power-up',
      steps: [{ expect: { [d('I.Active')]: false, Running_Lamp: false }, fail: 'The pump or the Running lamp came on before anyone pressed Start.' }],
    },
    {
      name: 'Start runs the pump and lights the lamp',
      steps: [
        { set: { Speed_Set: 30 }, press: ['Start_PB'], expect: { [d('I.Active')]: true }, fail: 'Pressing Start didn’t start the drive. Send Start_PB to Pump_Drive:O.Start.' },
        { release: ['Start_PB'], expect: { [d('I.Active')]: true, Running_Lamp: true }, fail: 'The pump runs, but the Running lamp is off. Light it from Pump_Drive:I.Active.' },
      ],
    },
    {
      name: 'The speed dial sets the speed',
      steps: [
        { set: { Speed_Set: 45 }, press: ['Start_PB'], expect: {}, fail: '' },
        {
          release: ['Start_PB'],
          scans: RAMP_SCANS,
          expect: { [d('I.OutputFreq')]: 4500 },
          fail: 'The dial was at 45 Hz but the drive didn’t settle at 45 Hz. FreqCommand is in hundredths of a hertz, so send Speed_Set × 100.',
        },
        { set: { Speed_Set: 20 }, scans: RAMP_SCANS, expect: { [d('I.OutputFreq')]: 2000 }, fail: 'Turning the dial down to 20 Hz didn’t slow the pump. The speed must follow the dial all the time.' },
      ],
    },
    {
      name: 'Stop stops the pump',
      steps: [
        { set: { Speed_Set: 30 }, press: ['Start_PB'], expect: {}, fail: '' },
        { release: ['Start_PB'], press: ['Stop_PB'], expect: { [d('I.Active')]: false }, fail: 'Pressing Stop didn’t stop the drive. Send Stop_PB to Pump_Drive:O.Stop.' },
        { release: ['Stop_PB'], expect: { [d('I.Active')]: false, Running_Lamp: false }, fail: 'The pump started again, or the lamp stayed on, after Stop was let go.' },
      ],
    },
    {
      name: 'The lamp shows what the drive is really doing',
      steps: [
        {
          set: { Speed_Set: 30 },
          press: ['Stop_PB', 'Start_PB'],
          expect: { Running_Lamp: false },
          fail: 'With Stop held the drive refused to start, but the Running lamp came on anyway. Light it from the drive’s feedback (Pump_Drive:I.Active), not from your own Start command.',
        },
      ],
    },
  ],
  solution: driveSolution,
}

/* -------------------------------------------------------------------------- */
/* Networks 4: drive faults                                                    */
/* -------------------------------------------------------------------------- */

export const driveFaults: LevelPlay = {
  brief: [
    'Something keeps blocking the pump. When the motor is overloaded the drive protects itself: it trips on a fault, coasts to a stop and refuses to run until the fault is cleared.',
    'The operators can’t see the drive’s keypad from the control panel. Add a Fault lamp, show the drive’s fault code on the panel display, and make the Reset button clear the fault.',
    'Use the Pump blocked switch to cause a fault. It’s a test switch for you, not something the program should read.',
  ],
  tags: [
    ...driveTags,
    { name: 'Reset_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Fault reset push button' },
    { name: 'Pump_Blocked', type: 'BOOL', io: 'input', description: 'Test switch: blocks the pump so the drive faults' },
    { name: 'Fault_Lamp', type: 'BOOL', io: 'output', description: 'Drive fault lamp' },
    { name: 'Fault_Code', type: 'DINT', io: 'output', description: 'Panel display: drive fault code' },
    { name: d('O.ClearFaults'), type: 'BOOL', io: 'output', description: 'To drive: clear the fault (on its rising edge)' },
    { name: d('I.Faulted'), type: 'BOOL', io: 'input', sensor: true, description: 'From drive: tripped on a fault' },
    { name: d('I.FaultCode'), type: 'DINT', io: 'input', sensor: true, description: 'From drive: fault number (0 = none)' },
  ],
  devices: [
    { tag: 'Start_PB', kind: 'pushbutton', label: 'Start' },
    { tag: 'Stop_PB', kind: 'stopbutton', label: 'Stop' },
    { tag: 'Reset_PB', kind: 'pushbutton', label: 'Reset' },
    { tag: 'Speed_Set', kind: 'dial', label: 'Speed', min: 0, max: 60, step: 1, unit: 'Hz' },
    { tag: 'Pump_Blocked', kind: 'switch', label: 'Pump blocked' },
    { tag: DRIVE, kind: 'drive', label: 'Pump drive' },
    { tag: d('I.Active'), kind: 'motor', label: 'Pump' },
    { tag: 'Running_Lamp', kind: 'lamp', label: 'Running', color: 'green' },
    { tag: 'Fault_Lamp', kind: 'lamp', label: 'Fault', color: 'red' },
    { tag: 'Fault_Code', kind: 'display', label: 'Fault code' },
  ],
  plant: drivePlant(DRIVE, 'Pump_Blocked'),
  start: driveSolution,
  hints: [
    'Your program from the last level is already here. Run it, start the pump, then flip Pump blocked. After a second the keypad shows FAULT F7: code 7 is a motor overload.',
    'Add a rung: “Is it on?” Pump_Drive:I.Faulted, then “Turn on” Fault_Lamp.',
    'Add a rung with just a Copy value (MOV) from Pump_Drive:I.FaultCode to Fault_Code, so the panel shows the same number as the keypad.',
    'Add a rung: “Is it on?” Reset_PB, then “Turn on” Pump_Drive:O.ClearFaults. The drive clears its fault when that bit turns on, but only if the cause is gone. Try resetting while the pump is still blocked.',
    'After a reset the pump stays stopped until someone presses Start again. That’s on purpose: a machine must never restart by itself after a fault.',
  ],
  tests: [
    {
      name: 'The Fault lamp shows a drive fault',
      steps: [
        { set: { Speed_Set: 30, Pump_Blocked: true }, press: ['Start_PB'], expect: {}, fail: '' },
        { release: ['Start_PB'], scans: 15, expect: { [d('I.Faulted')]: true, Fault_Lamp: true }, fail: 'The drive tripped on a fault, but the Fault lamp stayed off. Light it from Pump_Drive:I.Faulted.' },
      ],
    },
    {
      name: 'The panel shows the fault code',
      steps: [
        { set: { Speed_Set: 30, Pump_Blocked: true }, press: ['Start_PB'], expect: {}, fail: '' },
        {
          release: ['Start_PB'],
          scans: 15,
          expect: { Fault_Code: OVERLOAD_FAULT },
          fail: `The drive shows fault ${OVERLOAD_FAULT}, but the panel display doesn’t. Copy (MOV) Pump_Drive:I.FaultCode into Fault_Code.`,
        },
      ],
    },
    {
      name: 'Reset clears the fault once the pump is free',
      steps: [
        { set: { Speed_Set: 30, Pump_Blocked: true }, press: ['Start_PB'], expect: {}, fail: '' },
        { release: ['Start_PB'], scans: 15, expect: {}, fail: '' },
        { set: { Pump_Blocked: false }, press: ['Reset_PB'], expect: { Fault_Lamp: false, Fault_Code: 0 }, fail: 'Pressing Reset didn’t clear the fault. Send Reset_PB to Pump_Drive:O.ClearFaults.' },
      ],
    },
    {
      name: 'The pump doesn’t restart by itself after a reset',
      steps: [
        { set: { Speed_Set: 30, Pump_Blocked: true }, press: ['Start_PB'], expect: {}, fail: '' },
        { release: ['Start_PB'], scans: 15, expect: {}, fail: '' },
        { set: { Pump_Blocked: false }, press: ['Reset_PB'], expect: {}, fail: '' },
        {
          release: ['Reset_PB'],
          scans: 10,
          expect: { [d('I.Active')]: false },
          fail: 'The pump started again by itself after the reset. Only the Start button should start it, so don’t hold Pump_Drive:O.Start on.',
        },
        { press: ['Start_PB'], expect: { [d('I.Active')]: true }, fail: 'After the reset, pressing Start didn’t run the pump again.' },
      ],
    },
    {
      name: 'Normal start and stop still work',
      steps: [
        { set: { Speed_Set: 30 }, press: ['Start_PB'], expect: { Running_Lamp: true, Fault_Lamp: false }, fail: 'Start no longer runs the pump, or the Fault lamp is on with no fault.' },
        { release: ['Start_PB'], press: ['Stop_PB'], expect: { [d('I.Active')]: false }, fail: 'Stop no longer stops the pump.' },
      ],
    },
  ],
  solution: {
    rungs: [
      ...driveSolution.rungs,
      rung(XIC(d('I.Faulted')), OTE('Fault_Lamp')),
      rung(num('MOV', d('I.FaultCode'), 'Fault_Code')),
      rung(XIC('Reset_PB'), OTE(d('O.ClearFaults'))),
    ],
  },
}

/** Level 3 needs its own drive model (no blocking switch). */
driveControl.plant = drivePlant(DRIVE)

/* -------------------------------------------------------------------------- */
/* Networks 5: a message to another controller                                 */
/* -------------------------------------------------------------------------- */

const ioEntry = { id: 'e-io', kind: 'adapter' as const, name: 'Conveyor_IO', ip: '192.168.1.20', modules: ['in8' as const, 'out8' as const], rpi: 20 }

const packerTags = (): NetDevice['tags'] => [
  { name: 'Pallets_Done', type: 'DINT', description: 'Pallets finished today, for the HMI' },
  { name: 'Filler_Speed', type: 'REAL', description: 'Filler line speed, bottles per minute' },
]
const plcWithTags = (): NetDevice => ({ ...plc(), tags: packerTags() })
const palletizer = (): NetDevice => ({
  id: 'pal',
  kind: 'controller',
  name: 'Palletizer_PLC',
  ip: '192.168.1.50',
  mask: MASK,
  plugged: true,
  locked: true,
  slot: 0,
  tags: [
    { name: 'Pallet_Target', type: 'DINT', description: 'Pallets to build today' },
    { name: 'Pallet_Count', type: 'DINT', description: 'Pallets finished today' },
    { name: 'Wrapper_Ready', type: 'BOOL', description: 'Stretch wrapper is ready' },
  ],
})

const emptyMsg = { type: '' as const, remoteTag: '', localTag: 'Pallets_Done', targetIp: '', slot: '', trigger: '' as const }

export const netMessage: NetPlay = {
  brief: [
    'The palletizer at the end of the line has its own controller. The packer’s HMI should show how many pallets are finished, but that number lives in the palletizer, in a tag called Pallet_Count.',
    'A message (MSG instruction) asks another controller for data over the network. You set the message type, which tag to read, where to put it, and the path to the other controller.',
    'Set up a message that keeps Pallets_Done up to date with the palletizer’s Pallet_Count.',
  ],
  hints: [
    'Click Palletizer_PLC in the network to see its address and its tags, with live values.',
    'You want data from the other controller, so the message type is Read. The remote tag is Pallet_Count and the destination here is Pallets_Done.',
    'The path is how the message finds the other controller: out the Ethernet port, to 192.168.1.50, then across its rack to the slot the controller sits in. Its slot is 0.',
    'A message only fires when its rung goes from false to true. If the rung is always true it fires once and the number freezes. If it re-fires the instant it’s done, it floods the network. A 1 second timer is the usual answer.',
  ],
  panels: ['msg'],
  start: { devices: [plcWithTags(), ioDrop(), drive(), hmi(), palletizer()], io: [driveEntry, ioEntry], aliases: [], msg: emptyMsg },
  checks: [
    { name: 'The message gets through', test: (_, a) => (a.msg?.ok ? null : (a.msg?.problem ?? 'There’s no message set up.')) },
    {
      name: 'It reads rather than writes',
      test: (p) =>
        p.msg?.type === 'read'
          ? null
          : 'A Write would send your number to the palletizer and overwrite its count! You want to Read the palletizer’s data into this controller.',
    },
    {
      name: 'Pallets_Done gets the finished count',
      test: (p) =>
        p.msg?.remoteTag.trim().toLowerCase() === 'pallet_count' && p.msg.localTag.trim().toLowerCase() === 'pallets_done'
          ? null
          : 'Read the palletizer’s Pallet_Count (pallets finished) into Pallets_Done. Pallet_Target is how many it should build, not how many it has.',
    },
    {
      name: 'The count stays up to date without flooding the network',
      test: (p) =>
        p.msg?.trigger === 'timer'
          ? null
          : p.msg?.trigger === 'once'
            ? 'With the rung always true the message fires once at power-up and never again, so Pallets_Done freezes. Re-fire it with a timer.'
            : 'Re-firing the moment it’s done sends a message every few scans, hundreds a second, to get a number that changes every few minutes. That hogs the network. Use a 1 second timer.',
    },
  ],
  solution: {
    devices: [plcWithTags(), ioDrop(), drive(), hmi(), palletizer()],
    io: [driveEntry, ioEntry],
    aliases: [],
    msg: { type: 'read', remoteTag: 'Pallet_Count', localTag: 'Pallets_Done', targetIp: '192.168.1.50', slot: '0', trigger: 'timer' },
  },
}

/* -------------------------------------------------------------------------- */
/* Networks 6: produced and consumed tags                                      */
/* -------------------------------------------------------------------------- */

const filler = (produced = false): NetDevice => ({
  id: 'fill',
  kind: 'controller',
  name: 'Filler_PLC',
  ip: '192.168.1.60',
  mask: MASK,
  plugged: true,
  locked: true,
  tags: [
    { name: 'Bottle_Count', type: 'DINT', description: 'Bottles filled today' },
    { name: 'Line_Speed', type: 'REAL', description: 'Bottles per minute', produced },
    { name: 'Filler_Running', type: 'BOOL', description: 'Filler is running' },
  ],
})

export const netProduced: NetPlay = {
  brief: [
    'The packer must run at the same speed as the filler upstream, or bottles pile up. The filler controller knows its Line_Speed. The packer needs it all the time, quickly.',
    'For data that must flow constantly, controllers use produced and consumed tags instead of messages. The filler produces Line_Speed, and the packer consumes it into its own Filler_Speed tag. The data is sent on a schedule (the RPI) without any rungs.',
    'Set up both ends so Filler_Speed in the packer follows the filler’s Line_Speed.',
  ],
  hints: [
    'Click Filler_PLC and tick Produced next to Line_Speed. Now the filler is willing to send it.',
    'The consumer needs a connection to the producer, like any I/O. In the I/O configuration click “+ Controller”, name it Filler_PLC and give it the address 192.168.1.60.',
    'In Consumed tags click “+ Consumed tag”. Name it Filler_Speed, pick Filler_PLC as the producer, and type Line_Speed as the remote tag.',
    'Both ends must match exactly in type. Line_Speed is a REAL (it has decimals), so the consumed tag must be a REAL too.',
  ],
  panels: ['io', 'produce'],
  start: { devices: [plcWithTags(), ioDrop(), drive(), hmi(), filler()], io: [driveEntry, ioEntry], aliases: [], consumed: [] },
  checks: [
    { name: 'The filler controller is in the I/O configuration', test: connectedAt('192.168.1.60', 'The filler controller') },
    {
      name: 'The filler produces Line_Speed',
      test: (p) => (p.devices.find((d) => d.id === 'fill')?.tags?.find((t) => t.name === 'Line_Speed')?.produced ? null : 'Line_Speed isn’t marked Produced in Filler_PLC, so it never goes out on the network.'),
    },
    {
      name: 'Filler_Speed receives it',
      test: (p, a) => {
        const c = (p.consumed ?? []).find((x) => x.name === 'Filler_Speed')
        if (!c) return 'Add a consumed tag named Filler_Speed in the packer.'
        return a.consumed[c.id].ok ? null : a.consumed[c.id].problem!
      },
    },
  ],
  solution: {
    devices: [plcWithTags(), ioDrop(), drive(), hmi(), filler(true)],
    io: [driveEntry, ioEntry, { id: 'e-fill', kind: 'controller', name: 'Filler_PLC', ip: '192.168.1.60', modules: [], rpi: 50 }],
    aliases: [],
    consumed: [{ id: 'c1', name: 'Filler_Speed', type: 'REAL', producer: 'Filler_PLC', remoteTag: 'Line_Speed', rpi: 50 }],
  },
}

/* -------------------------------------------------------------------------- */
/* Networks 7: network down! (diagnose)                                        */
/* -------------------------------------------------------------------------- */

export const netDiagnose: NetPlay = {
  brief: [
    'Night shift calls: “The packer line is dead and the screen is black!” You walk up with your laptop. Three different things are wrong.',
    'Don’t guess. Read the lights first. Each device’s link and NS lights, and the warnings in the I/O configuration, tell you where to look.',
    'Fix all three so every light is solid green.',
  ],
  hints: [
    'Start with the lights. LINK off means a cable problem. NS solid red means a duplicate address. Flashing red on a device means the controller tried to connect and failed.',
    'Packer_HMI has no link light at all. Someone knocked its cable out of the switch. Click it and tick “Cable plugged into the switch”.',
    'Conveyor_IO and Pump_Drive are both solid red. Somebody replaced the drive and the new one came up at 192.168.1.20, the I/O drop’s address. The I/O configuration expects the drive at 192.168.1.30.',
    'Conveyor_IO is still flashing red. Open its entry in the I/O configuration: one card doesn’t match what’s really in the rack.',
  ],
  panels: ['io'],
  cables: true,
  start: {
    devices: [plc(), { ...ioDrop(), locked: false }, drive('192.168.1.20', false), { ...hmi('192.168.1.40', false), plugged: false }],
    io: [{ ...driveEntry, locked: false }, { ...ioEntry, modules: ['in8', 'in8'] }],
    aliases: [],
  },
  checks: [
    { name: 'The HMI is back', test: deviceOk('Packer_HMI') },
    { name: 'The pump drive is connected', test: deviceOk('Pump_Drive') },
    { name: 'The remote I/O drop is connected', test: deviceOk('Conveyor_IO') },
  ],
  solution: {
    devices: [plc(), { ...ioDrop(), locked: false }, drive('192.168.1.30', false), hmi('192.168.1.40', false)],
    io: [{ ...driveEntry, locked: false }, ioEntry],
    aliases: [],
  },
}

/* -------------------------------------------------------------------------- */
/* Networks 8: wire up a CAN device network                                    */
/* -------------------------------------------------------------------------- */

const canNodes = (fixed: boolean): CanNode[] => [
  { id: 'scn', name: 'Scanner', kind: 'scanner', what: 'Card in the controller rack', address: '0', baud: 125, scanned: true, locked: true },
  { id: 'pe1', name: 'Eye_Infeed', kind: 'node', what: 'Photo eye', address: fixed ? '1' : '63', baud: 125, scanned: true },
  { id: 'pe2', name: 'Eye_Outfeed', kind: 'node', what: 'Photo eye', address: fixed ? '2' : '63', baud: 125, scanned: true },
  { id: 'vlv', name: 'Valve_Bank', kind: 'node', what: 'Air valve manifold', address: '5', baud: fixed ? 125 : 500, scanned: true },
  { id: 'mtr', name: 'Starter_1', kind: 'node', what: 'Motor starter', address: '10', baud: 125, scanned: fixed },
]

const canNodeOk =
  (name: string): NetCheck['test'] =>
  (p, a) => {
    const n = p.can?.nodes.find((x) => x.name === name)
    const s = n && a.can?.nodes[n.id]
    if (!s) return `${name} is missing.`
    return s.ok ? null : `${name}: ${s.notes[0]}`
  }

export const canWiring: NetPlay = {
  brief: [
    'Down to the wires. Small devices like photo eyes and valves often sit on a device network built on CAN bus (DeviceNet is the best known one). It’s a single trunk cable with two signal wires, CAN high and CAN low, and every node hears everything.',
    'A CAN network has three rules. Every node has its own address from 0 to 63. Every node runs at the same bit rate. And the trunk needs a 121 Ω terminating resistor at each end, and nowhere else, so signals don’t bounce back.',
    'A new section of conveyor just went in and its network is a mess. Make every node’s light solid green.',
  ],
  hints: [
    'Fit a terminating resistor at each end of the trunk by clicking the “open end” buttons. With one missing, every node shows flashing red because frames get garbled.',
    'Both photo eyes are still at address 63, the factory default. The second one refuses to go online (solid red). Give them their own addresses, for example 1 and 2.',
    'Valve_Bank is set to 500 kbit/s but the scanner runs at 125. It can’t understand anything and goes “bus off”. Set it to 125 kbit/s.',
    'Starter_1 is flashing green: it’s healthy but nobody is talking to it. Like the I/O tree on Ethernet, the scanner only exchanges data with nodes in its scan list. Tick it.',
  ],
  panels: ['can'],
  start: { devices: [], io: [], aliases: [], can: { nodes: canNodes(false), termStart: false, termEnd: false } },
  checks: [
    {
      name: 'The trunk is terminated at both ends',
      test: (_, a) => a.can?.bus ?? null,
    },
    { name: 'Eye_Infeed is online', test: canNodeOk('Eye_Infeed') },
    { name: 'Eye_Outfeed is online', test: canNodeOk('Eye_Outfeed') },
    { name: 'Valve_Bank is online', test: canNodeOk('Valve_Bank') },
    { name: 'Starter_1 is online', test: canNodeOk('Starter_1') },
  ],
  solution: { devices: [], io: [], aliases: [], can: { nodes: canNodes(true), termStart: true, termEnd: true } },
}

/* -------------------------------------------------------------------------- */
/* Networks 9: CAN frames and arbitration                                      */
/* -------------------------------------------------------------------------- */

const frameList = (ids: [string, string, string, string]): CanFrame[] => [
  { id: 'temp', name: 'Temperature log', sender: 'Oven sensor', canId: ids[0], data: '00 B4' },
  { id: 'speed', name: 'Motor speed', sender: 'Conveyor drive', canId: ids[1], data: '05 DC' },
  { id: 'jam', name: 'Jam alarm', sender: 'Jam sensor', canId: ids[2], data: '01' },
  { id: 'estop', name: 'E-stop pressed', sender: 'Safety relay', canId: ids[3], data: '01' },
]

const PRIORITY = ['estop', 'jam', 'speed', 'temp']
const PRIORITY_NAMES = 'E-stop, then jam alarm, then motor speed, then temperature log'

const frameOrderProblem = (p: NetProject): string | null => {
  const frames = p.frames ?? []
  const bad = frameProblems(frames)
  const first = Object.keys(bad)[0]
  if (first) return `${frames.find((f) => f.id === first)!.name}: ${bad[first]}`
  return null
}

export const canFrames: NetPlay = {
  brief: [
    'On a raw CAN bus there are no addresses on the messages. Each frame starts with an ID that says what the data is, and any node that cares listens for it.',
    'When two nodes start talking at the same instant, they settle it bit by bit as they send their IDs. A 0 bit overrides a 1, so the lowest ID always wins and the other node waits. That’s called arbitration, and it makes the ID the priority.',
    `Someone numbered these frames backwards: the temperature log beats the E-stop! Renumber them so the order is ${PRIORITY_NAMES}. Then answer two questions.`,
  ],
  hints: [
    'Look at “If everyone talks at once”. Right now the temperature log goes first. You want the E-stop on top.',
    'Lower ID means higher priority. One answer: E-stop 0x010, jam alarm 0x020, motor speed 0x100, temperature log 0x400. Any IDs in the right order work, as long as they’re unique and no higher than 0x7FF.',
    'Use “Watch two frames race” to see where two IDs first differ. The one with the 0 at that bit wins.',
    'Data bytes are in hex. 05 DC as one number is 0x05DC. That’s 5 × 256 + 220 (DC in hex is 220).',
    '0x0F0 is 000 1111 0000 and 0x0F8 is 000 1111 1000. Find the first bit where they differ.',
  ],
  panels: ['frames'],
  questions: [
    { id: 'rpm', question: 'The motor speed frame carries 05 DC: the speed in RPM as one number, high byte first. What’s the speed?', placeholder: 'RPM' },
    { id: 'race', question: 'Frames with IDs 0x0F0 and 0x0F8 start at the same instant. Which ID gets the bus first?', placeholder: 'e.g. 0x123' },
  ],
  start: { devices: [], io: [], aliases: [], frames: frameList(['0x080', '0x100', '0x200', '0x400']), answers: {} },
  checks: [
    { name: 'Every ID is valid and unique', test: frameOrderProblem },
    {
      name: 'The E-stop always wins',
      test: (p) => {
        if (frameOrderProblem(p)) return 'Fix the IDs first.'
        return busOrder(p.frames ?? [])[0]?.id === 'estop' ? null : 'Another frame has a lower ID than the E-stop, so it could make the E-stop wait. The E-stop needs the lowest ID of all.'
      },
    },
    {
      name: 'The rest are in priority order',
      test: (p) => {
        if (frameOrderProblem(p)) return 'Fix the IDs first.'
        const order = busOrder(p.frames ?? []).map((f) => f.id)
        return order.join() === PRIORITY.join() ? null : `They win the bus in the wrong order. It should be ${PRIORITY_NAMES}: give each a lower ID than the one after it.`
      },
    },
    {
      name: 'You read the motor speed',
      test: (p) => (Number(p.answers?.rpm?.trim()) === 0x05dc ? null : 'Not quite. 0x05DC = 5 × 256 + 13 × 16 + 12.'),
    },
    {
      name: 'You picked the arbitration winner',
      test: (p) => (parseCanId(p.answers?.race ?? '') === 0x0f0 ? null : 'Not quite. Compare the bits from the left: where they first differ, the one with a 0 wins.'),
    },
  ],
  solution: { devices: [], io: [], aliases: [], frames: frameList(['0x400', '0x100', '0x020', '0x010']), answers: { rpm: '1500', race: '0x0F0' } },
}
