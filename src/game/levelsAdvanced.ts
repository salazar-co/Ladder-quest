import type { LevelPlay } from './levels'
import { analogTank, trafficLight } from './levelsIntermediate'
import { level4 } from './levelsTimers'

/** A structured text level: same machine and tests as a ladder level, but the program is text. */
export type StPlay = Omit<LevelPlay, 'start' | 'solution'> & { start: string; solution: string }

/* -------------------------------------------------------------------------- */
/* Advanced 1: motor start/stop in ST                                          */
/* -------------------------------------------------------------------------- */

export const stMotor: StPlay = {
  brief: [
    'Welcome to structured text (ST). Instead of drawing rungs, you write statements, one per line, that run top to bottom every scan, just like rungs do.',
    'Same job as level 3: Start turns the fan on and it stays on until Stop is pressed. Stop is normally closed, so Stop_PB is ON while nobody presses it.',
    'In ST, := means “becomes”. Motor := A AND B; is the same as a rung with A and B in series. OR is a branch, NOT is “Is it off?”.',
  ],
  tags: [
    { name: 'Start_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Start push button (normally open)' },
    { name: 'Stop_PB', type: 'BOOL', io: 'input', momentary: true, normallyClosed: true, description: 'Stop push button (normally closed: ON until pressed)' },
    { name: 'Fan_Motor', type: 'BOOL', io: 'output', description: 'Fan motor starter' },
  ],
  devices: [
    { tag: 'Start_PB', kind: 'pushbutton', label: 'Start' },
    { tag: 'Stop_PB', kind: 'stopbutton', label: 'Stop' },
    { tag: 'Fan_Motor', kind: 'motor', label: 'Fan' },
  ],
  start: `(* Level 3, written as structured text.
   Every statement ends with a semicolon. *)

Fan_Motor := Start_PB;
`,
  hints: [
    'The starting program turns the fan on only while Start is held. Press Run and try it. That’s one rung: Start_PB → Fan_Motor.',
    'The seal-in rung had Start_PB OR Fan_Motor in a branch. In ST: (Start_PB OR Fan_Motor). Brackets matter, just like a branch.',
    'Then add Stop in series with AND: Fan_Motor := (Start_PB OR Fan_Motor) AND Stop_PB;',
  ],
  tests: [
    {
      name: 'Start runs the fan and it keeps running',
      steps: [
        { press: ['Start_PB'], expect: { Fan_Motor: true }, fail: 'Pressing Start didn’t turn the fan on.' },
        { release: ['Start_PB'], expect: { Fan_Motor: true }, fail: 'The fan stopped when you let go of Start. It needs to hold itself on (seal in).' },
      ],
    },
    {
      name: 'Stop stops it',
      steps: [
        { press: ['Start_PB'], expect: {}, fail: '' },
        { release: ['Start_PB'], press: ['Stop_PB'], expect: { Fan_Motor: false }, fail: 'Stop didn’t stop the fan.' },
        { release: ['Stop_PB'], expect: { Fan_Motor: false }, fail: 'The fan started again by itself after Stop was released.' },
      ],
    },
  ],
  solution: 'Fan_Motor := (Start_PB OR Fan_Motor) AND Stop_PB;',
}

/* -------------------------------------------------------------------------- */
/* Advanced 2: timers in ST                                                    */
/* -------------------------------------------------------------------------- */

export const stOven: StPlay = {
  ...level4,
  brief: [
    'The paint oven from level 4, in structured text. The heater follows the Heat switch. The fan starts 5 s after the heater, and runs on for 10 s after the heater stops.',
    'In ST you call a timer like a function: Fan_Delay(IN := Heater, PT := T#5s); then read Fan_Delay.DN. T#5s means 5 seconds. These timers are on-delay timers, so you’ll build the run-on from one too.',
  ],
  start: `Heater := Heat_Switch;

(* Call the start-delay timer here. *)

Fan := FALSE;
`,
  hints: [
    'Add Fan_Delay(IN := Heater, PT := T#5s); after the heater line. Fan_Delay.DN is now ON 5 s after the heater turns on.',
    'The fan latches itself on, like a seal-in: Fan := Fan_Delay.DN OR (Fan AND NOT Cool_Down.DN);',
    'Cool_Down should count while the fan runs but the delay is no longer done (the heater went off): Cool_Down(IN := Fan AND NOT Fan_Delay.DN, PT := T#10s); Put it before the Fan line.',
  ],
  solution: `Heater := Heat_Switch;
Fan_Delay(IN := Heater, PT := T#5s);
Cool_Down(IN := Fan AND NOT Fan_Delay.DN, PT := T#10s);
Fan := Fan_Delay.DN OR (Fan AND NOT Cool_Down.DN);`,
}

/* -------------------------------------------------------------------------- */
/* Advanced 3: IF and math                                                     */
/* -------------------------------------------------------------------------- */

export const stTower: StPlay = {
  ...analogTank,
  brief: [
    'The water tower from Intermediate 2, in structured text. This is where ST shines: math is just a formula, and IF reads like a sentence.',
    'Level_Raw is 4000 when empty and 20000 when full. Work out Level in % and Gallons (500 at full). Start the pump below 20% and stop it above 80%, only while Pump Enable is on. Light Low_Alarm below 10%.',
  ],
  start: `(* Scale the raw input: 4000..20000 -> 0..100 % *)
Level := 0;

Gallons := 0;
`,
  hints: [
    'Scaling is (raw − raw min) ÷ (raw span) × 100. The span is 16000, so Level := (Level_Raw - 4000) / 160.0; Use 160.0 so the result keeps its decimals.',
    'Gallons := Level * 5;',
    'IF Pump_Enable AND Level < 20 THEN Pump := TRUE; ELSIF Level > 80 OR NOT Pump_Enable THEN Pump := FALSE; END_IF; If neither is true, Pump keeps its value. That’s the deadband.',
    'A compare is already TRUE or FALSE, so you can assign it: Low_Alarm := Level < 10;',
  ],
  solution: `Level := (Level_Raw - 4000) / 160.0;
Gallons := Level * 5;
IF Pump_Enable AND Level < 20 THEN
  Pump := TRUE;
ELSIF Level > 80 OR NOT Pump_Enable THEN
  Pump := FALSE;
END_IF;
Low_Alarm := Level < 10;`,
}

/* -------------------------------------------------------------------------- */
/* Advanced 4: CASE state machine                                              */
/* -------------------------------------------------------------------------- */

export const stTraffic: StPlay = {
  ...trafficLight,
  brief: [
    'The traffic light from Intermediate 3, rebuilt as a state machine with CASE. This is how most real sequences are written in ST.',
    'Step 0: main green 6 s. Step 1: main yellow 2 s. Step 2: side green 4 s. Step 3: side yellow 2 s. Then back to 0. The red lights are on whenever the other road has green or yellow.',
  ],
  start: `CASE Step OF
  0: (* main green for 6 s *)
     T_Step0(IN := TRUE, PT := T#6s);
     IF T_Step0.DN THEN Step := 1; END_IF;

END_CASE;

(* Timers that aren't called keep their old state, so reset the others. *)
`,
  hints: [
    'Inside CASE, only the branch for the current Step runs. Step 0 is done for you. Add 1:, 2: and 3: the same way, with T_Step1 (2 s), T_Step2 (4 s) and T_Step3 (2 s). Step 3 goes back to 0.',
    'A timer that isn’t called keeps its old value. After the CASE, reset the timers of steps you’re not in: T_Step0(IN := Step = 0, PT := T#6s); does it for step 0, and works as the main call too. You can move all four calls out of the CASE this way.',
    'Lights straight from Step: Main_Green := Step = 0; Main_Yellow := Step = 1; Main_Red := Step >= 2; Side_Green := Step = 2; Side_Yellow := Step = 3; Side_Red := Step <= 1;',
  ],
  solution: `T_Step0(IN := Step = 0, PT := T#6s);
T_Step1(IN := Step = 1, PT := T#2s);
T_Step2(IN := Step = 2, PT := T#4s);
T_Step3(IN := Step = 3, PT := T#2s);
CASE Step OF
  0: IF T_Step0.DN THEN Step := 1; END_IF;
  1: IF T_Step1.DN THEN Step := 2; END_IF;
  2: IF T_Step2.DN THEN Step := 3; END_IF;
  3: IF T_Step3.DN THEN Step := 0; END_IF;
END_CASE;
Main_Green := Step = 0;
Main_Yellow := Step = 1;
Main_Red := Step >= 2;
Side_Green := Step = 2;
Side_Yellow := Step = 3;
Side_Red := Step <= 1;`,
}
