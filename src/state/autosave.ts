import {toLf} from '../model/lineEndings.ts'
import {parsePolicy} from '../model/parse.ts'
import {validatePolicy} from '../model/validate.ts'
import type {EditorState} from './editorReducer.ts'

const AUTOSAVE_KEY = 'policy-editor/v1'

type AutosaveStorage = Pick<Storage, 'getItem' | 'setItem'> | undefined

/** Stellt den Zustand aus dem Autosave wieder her; fehlt der Eintrag oder ist er beschädigt, kommt null zurück. */
export function loadAutosave(args: {storage: AutosaveStorage}): EditorState | null {
  try {
    const raw = args.storage?.getItem(AUTOSAVE_KEY)
    if (raw === null || raw === undefined) {
      return null
    }
    const data: unknown = JSON.parse(raw)
    if (typeof data !== 'object' || data === null) {
      return null
    }
    const {lineEnding, original, policy: stored} = data as {lineEnding?: unknown; original?: unknown; policy?: unknown}
    if (original !== null && typeof original !== 'string') {
      return null
    }
    if (typeof stored !== 'object' || stored === null) {
      return null
    }
    const shape = stored as {channels?: unknown; providers?: unknown; rights?: unknown}
    if (!Array.isArray(shape.channels) || !Array.isArray(shape.providers) || !Array.isArray(shape.rights)) {
      return null
    }
    const result = parsePolicy({text: JSON.stringify(stored)})
    if (!result.ok) {
      return null
    }
    return {
      error: null,
      findings: validatePolicy({policy: result.policy}),
      future: [],
      lastCoalesce: null,
      /* Ältere Einträge ohne Zeilenende: LF; das Original wird für den Vergleich ebenfalls auf LF gebracht */
      lineEnding: lineEnding === '\r\n' ? '\r\n' : '\n',
      original: original === null ? null : toLf({text: original}),
      parseFindings: [],
      past: [],
      policy: result.policy,
    }
  } catch {
    return null
  }
}

/** Schreibt den Zustand in den Autosave; ohne Policy oder bei Speicherfehlern geschieht nichts. */
export function saveAutosave(args: {state: EditorState; storage: AutosaveStorage}): void {
  if (args.state.policy === null || args.storage === undefined) {
    return
  }
  try {
    const {lineEnding, original, policy} = args.state
    args.storage.setItem(AUTOSAVE_KEY, JSON.stringify({lineEnding, original, policy}))
  } catch {
    /* Speicher voll oder gesperrt: Autosave ist nur eine Komfortfunktion */
  }
}
