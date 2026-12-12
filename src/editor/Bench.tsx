import { useState } from 'react'
import type { Program } from '../engine'
import { BENCH_DEVICES, BENCH_PROGRAM, BENCH_TAGS } from './bench'
import { Workbench } from './Workbench'

/** Free-play bench with no goal: wire up buttons, lights and a motor. */
export function Bench() {
  const [program, setProgram] = useState<Program>(BENCH_PROGRAM)
  return <Workbench tags={BENCH_TAGS} devices={BENCH_DEVICES} program={program} onProgramChange={setProgram} />
}
