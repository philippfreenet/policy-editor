import {expect} from 'chai'
import {OperationError} from '../../../src/model/operations.ts'
import type {PolicyFile} from '../../../src/model/PolicyTypes.ts'
import {editorReducer, initialState} from '../../../src/state/editorReducer.ts'

const TEXT = JSON.stringify({channels: ['WEB'], providers: [], rights: []})

describe('editorReducer', () => {
  it('Erfolg: load setzt policy, original und findings', () => {
    const state = editorReducer(initialState, {text: TEXT, type: 'load'})
    expect(state.policy).to.deep.equal({channels: ['WEB'], providers: [], rights: []})
    expect(state.original).to.equal(TEXT)
    expect(state.error).to.equal(null)
    expect(state.parseFindings).to.deep.equal([])
    expect(state.findings).to.be.an('array')
  })

  it('Erfolg: load einer CRLF-Datei merkt CRLF und legt das Original mit LF ab', () => {
    const crlf = '{\r\n  "channels": ["WEB"],\r\n  "providers": [],\r\n  "rights": []\r\n}\r\n'
    const state = editorReducer(initialState, {text: crlf, type: 'load'})
    expect(state.lineEnding).to.equal('\r\n')
    expect(state.original).to.equal(crlf.replaceAll('\r\n', '\n'))
  })

  it('Erfolg: load einer LF-Datei und new setzen LF', () => {
    const loaded = editorReducer(initialState, {
      text: '{"channels": [], "providers": [], "rights": []}\n',
      type: 'load',
    })
    expect(loaded.lineEnding).to.equal('\n')
    const crlf = editorReducer(initialState, {
      text: '{\r\n"channels": [], "providers": [], "rights": []}',
      type: 'load',
    })
    expect(editorReducer(crlf, {type: 'new'}).lineEnding).to.equal('\n')
  })

  it('Fehlschlag: load mit ungültigem JSON behält bisherigen Stand und setzt error', () => {
    const loaded = editorReducer(initialState, {text: TEXT, type: 'load'})
    const state = editorReducer(loaded, {text: '{kaputt', type: 'load'})
    expect(state.policy).to.equal(loaded.policy)
    expect(state.original).to.equal(loaded.original)
    expect(state.findings).to.equal(loaded.findings)
    expect(state.error).to.be.a('string').and.not.equal('')
  })

  it('Erfolg: new setzt leere Policy ohne original', () => {
    const loaded = editorReducer(initialState, {text: TEXT, type: 'load'})
    const state = editorReducer(loaded, {type: 'new'})
    expect(state.policy).to.deep.equal({channels: [], providers: [], rights: []})
    expect(state.original).to.equal(null)
    expect(state.parseFindings).to.deep.equal([])
  })

  it('Erfolg: edit ersetzt policy und berechnet findings neu', () => {
    const loaded = editorReducer(initialState, {text: TEXT, type: 'load'})
    const state = editorReducer(loaded, {apply: (p: PolicyFile) => ({...p, channels: []}), type: 'edit'})
    expect(state.policy?.channels).to.deep.equal([])
    expect(state.error).to.equal(null)
  })

  it('Fehlschlag: edit mit OperationError setzt error, policy bleibt', () => {
    const loaded = editorReducer(initialState, {text: TEXT, type: 'load'})
    const state = editorReducer(loaded, {
      apply: () => {
        throw new OperationError('Nicht erlaubt')
      },
      type: 'edit',
    })
    expect(state.policy).to.equal(loaded.policy)
    expect(state.error).to.equal('Nicht erlaubt')
  })

  it('Fehlschlag: edit mit anderem Fehler wird weitergeworfen', () => {
    const loaded = editorReducer(initialState, {text: TEXT, type: 'load'})
    expect(() =>
      editorReducer(loaded, {
        apply: () => {
          throw new TypeError('Programmierfehler')
        },
        type: 'edit',
      }),
    ).to.throw(TypeError)
  })

  it('Fehlschlag: edit ohne geladene Policy ist wirkungslos', () => {
    const state = editorReducer(initialState, {apply: (p) => p, type: 'edit'})
    expect(state).to.equal(initialState)
  })

  it('Erfolg: clearError setzt error zurück', () => {
    const failed = editorReducer(initialState, {text: '{kaputt', type: 'load'})
    expect(editorReducer(failed, {type: 'clearError'}).error).to.equal(null)
  })
})
