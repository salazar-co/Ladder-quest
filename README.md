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
- Counters: CTU, CTD, RES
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

Just started. Nothing is built yet; the tech stack and level list are still to be decided.

## License

To be decided.
