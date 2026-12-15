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

## Two ladder editors

- **Pro editor** (the default) is laid out like the Logix-style tools used on the job: a
  white ladder sheet with rung numbers and an (End) rung, tag names and descriptions above
  contacts, box instructions (TON shows Timer / Preset / Accum with EN and DN), an
  instruction toolbar with Favorites, Bit, Timer/Counter, Compare and Compute/Math tabs, a
  controller organizer, Rem Run / Rem Prog mode, an Errors pane and a Monitor Tags grid
  with expandable timers and counters. Select a rung or an instruction and click a toolbar
  instruction to add it after the selection. Double-click a rung number to type the rung
  as text, e.g. `XIC(Start)[XIO(Stop),XIC(Run)]OTE(Motor);` or
  `BST XIC A NXB XIC B BND OTE Motor`. Del deletes the selection. Timer presets are in ms.
- **I/O like a real chassis**: every input and output tag is an alias for a point on a
  simulated module (digital in slot 1, digital out slot 2, analog in slot 3, analog out
  slot 4), so `Start_PB` is also `Local:1:I.Data.0`. The I/O Configuration tree shows the
  modules with live point lights, contacts show `<Local:1:I.Data.0>` under the tag, the
  tag monitor has an Alias For column and module tags, and you can type addresses in
  rung text or structured text.
- **Pro structured text editor** for the Advanced track: same window, coloured keywords,
  comments and tags, line numbers, Language Elements snippets, comment/indent tools,
  Ln/Col and an Errors pane.
- **Beginner editor** has big buttons with friendly names ("Is it on?"). Switch with the
  button in the editor's title bar; the choice is remembered.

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

The Networks track covers industrial communications. You give devices IP addresses and read
their status lights, add a remote I/O drop to the controller's I/O configuration (slots, keying,
RPI and alias tags), then run a VFD over the network: start, stop, a speed reference in 0.01 Hz,
status feedback, fault codes and safe fault resets. Then you read a count from another controller
with a message (read vs write, paths, triggering), share a tag with produced and consumed tags,
and troubleshoot a dead line from its status lights. The last two levels go down to CAN bus:
wiring a CAN device network (terminators, node addresses, bit rate, scan list), then frame IDs,
arbitration and reading hex data bytes.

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

## Android app

The `android/` folder is a [Capacitor](https://capacitorjs.com/) wrapper that ships the
same build as an installable APK. The game runs fully offline in the app, and progress is
saved on the phone.

`.github/workflows/android.yml` builds the APK on every pull request (download it from the
run's **Artifacts**) and, on every push to `main`, publishes it to the
[Android app (latest)](https://github.com/salazar-co/Ladder-quest/releases/tag/android-latest)
release.

To install: open that release page on your Android phone, tap `ladder-quest.apk`, and allow
installs from your browser when Android asks. Newer APKs install over older ones and keep
your progress, because every build is signed with the same sideload key in
`android/app/sideload.keystore`. That key is only for sideloading and is not meant for the
Play Store.

To build locally you need Node.js 24 or newer, JDK 21 and the Android SDK:

```sh
npm run android:sync          # build the web app and copy it into android/
cd android && ./gradlew assembleDebug
```

To regenerate the app icon and splash screen from `assets/logo.png`:

```sh
npx capacitor-assets generate --android --iconBackgroundColor '#1f2937' --splashBackgroundColor '#111827'
```

## Linux desktop app (CachyOS, Arch and others)

The `desktop/` folder is an [Electron](https://www.electronjs.org/) wrapper that opens the
same build in its own window, with an app-menu entry and icon. It runs offline and keeps
your progress between launches (separately from the website and the phone app).

`.github/workflows/linux.yml` builds it on every pull request (download it from the run's
**Artifacts**) and, on every push to `main`, publishes it to the
[Linux app (latest)](https://github.com/salazar-co/Ladder-quest/releases/tag/linux-latest)
release.

To install on CachyOS or any Arch-based system, download `ladder-quest-x86_64.pkg.tar.xz`
from that release and run:

```sh
sudo pacman -U ~/Downloads/ladder-quest-x86_64.pkg.tar.xz
```

Ladder Quest then shows up in your app menu (and `ladder-quest` works in a terminal).
Install a newer package the same way to update; `sudo pacman -R ladder-quest` removes it.

On other distros, download `ladder-quest.AppImage`, make it executable
(`chmod +x ladder-quest.AppImage`) and double-click it.

To build locally (Debian/Ubuntu also need `libarchive-tools` for the Arch package):

```sh
npm run build                 # build the web app into dist/
cd desktop && npm ci
npm start                     # run it in a window
npm run dist                  # build the AppImage and Arch package into desktop/release/
```

## Tech stack

TypeScript, React, Vite, Vitest, SVG for machine graphics, and GitHub Pages for hosting.

## License

To be decided.
