import type { Op } from '../engine'

/** Box titles, as printed inside instruction blocks in a Logix-style editor. */
export const BOX_TITLES: Partial<Record<Op, string>> = {
  TON: 'Timer On Delay',
  TOF: 'Timer Off Delay',
  CTU: 'Count Up',
  MOV: 'Move',
  ADD: 'Add',
  SUB: 'Subtract',
  MUL: 'Multiply',
  DIV: 'Divide',
  EQU: 'Equal',
  NEQ: 'Not Equal',
  GRT: 'Greater Than (A>B)',
  GEQ: 'Grtr Than or Eql (A>=B)',
  LES: 'Less Than (A<B)',
  LEQ: 'Less Than or Eql (A<=B)',
  LIM: 'Limit Test',
  SCP: 'Scale w/Parameters',
}

/** Operand row names inside the boxes, keyed by the engine's short labels. */
export const ROW_NAMES: Partial<Record<Op, string[]>> = {
  MOV: ['Source', 'Dest'],
  ADD: ['Source A', 'Source B', 'Dest'],
  SUB: ['Source A', 'Source B', 'Dest'],
  MUL: ['Source A', 'Source B', 'Dest'],
  DIV: ['Source A', 'Source B', 'Dest'],
  EQU: ['Source A', 'Source B'],
  NEQ: ['Source A', 'Source B'],
  GRT: ['Source A', 'Source B'],
  GEQ: ['Source A', 'Source B'],
  LES: ['Source A', 'Source B'],
  LEQ: ['Source A', 'Source B'],
  LIM: ['Low Limit', 'Test', 'High Limit'],
  SCP: ['Input', 'Input Min', 'Input Max', 'Scaled Min', 'Scaled Max', 'Output'],
}

