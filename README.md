# Ladder Quest

A game for learning and practicing PLC programming with ladder logic, modeled on the
concepts used in industrial controllers and their IEC 61131-3 / tag-based programming
environments.

> Ladder Quest is an independent learning project. It is not affiliated with, endorsed by,
> or sponsored by any PLC vendor. Vendor and product names are used only to describe
> concepts a player may meet on the job.

## The idea

You play a controls technician at a small plant. Each level is a machine that needs a
program: a conveyor, a tank fill station, a traffic light, a bottle capper. You build
the ladder logic in an editor, hit **Run**, and watch a simulated machine respond to
your rungs in real time. If the boxes fall off the end of the belt, you debug and try again.

## What players will learn

- Contacts and coils: XIC (examine if closed), XIO (examine if open), OTE (output energize)
- Latching: seal-in circuits, OTL / OTU
- Timers: TON, TOF, RTO, and their .EN / .TT / .DN bits
- Counters: CTU, RES (CTD later)
- Compare and math: EQU, NEQ, GRT, LES, LIM, ADD, SUB, MOV
- Tags and data types: BOOL, DINT, REAL, TIMER, COUNTER, arrays and UDTs
- The scan cycle: read inputs, solve logic top to bottom, write outputs
- Troubleshooting: live power-flow highlighting, forcing I/O, reading tag values

## Core loop (first draft)

1. **Brief**: a short description of the machine and what "working" means.
2. **Build**: drag instructions onto rungs and assign tags.
3. **Simulate**: run the scan loop against a simulated machine with sensors and actuators.
4. **Check**: automated test cases score the program (correctness, rung count, scan safety).
5. **Unlock**: new instructions and harder machines.

## Status

Version 1 (the Beginner track) is complete: six playable levels, from a push-button lamp
to a tank fill station with a simulated liquid level. The engine supports XIC, XIO, OTE,
OTL, OTU, branches, TON, TOF, CTU and RES. Progress and programs are saved in the
browser, and there's a getting-started guide and a free-play practice bench.

The Intermediate track has started: DINT and REAL tags, MOV, ADD, SUB, MUL, DIV, the
compares (EQU, NEQ, GRT, GEQ, LES, LEQ, LIM) and SCP scaling, with a batch scale, an
analog water tower, a traffic light sequence, pump station alarms (latch, acknowledge,
reset) and a troubleshooting level where you fix someone else's buggy program.

The HMI track has five levels where the controller program is already written and you build
the operator screen: push buttons, toggles, indicators, number displays and entries with
limits, bar graphs, trends, alarm banners, screen navigation and Maintenance-only security.
The last level is fixing a badly built screen from operator complaints.

The Advanced track has four structured text levels with a small ST interpreter (assignments,
IF/ELSIF, CASE, math, timer and counter calls, T#5s literals) and friendly line-numbered errors.
The levels revisit earlier machines so you can compare ladder and ST side by side.

Play it at https://salazar-co.github.io/Ladder-quest/.

Built for beginners first: instructions show friendly names ("Is it on?") with the real
mnemonics (XIC) alongside, and early levels are guided.

## Development

Requires Node.js 22 or newer.

```sh
npm install
npm run dev     # start the dev server at http://localhost:5173
npm test        # run unit tests (Vitest)
npm run lint    # lint (oxlint)
npm run build   # type-check and build to dist/
```

Pushes to `main` deploy to GitHub Pages through `.github/workflows/deploy.yml`.

## Tech stack

TypeScript, React, Vite, Vitest, SVG for machine graphics, and GitHub Pages for hosting.

## License

To be decided.
