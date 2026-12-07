import {expect} from 'chai'
import {readFileSync} from 'node:fs'
import {detectLineEnding, toLf, withLineEnding} from '../../../src/model/lineEndings.ts'
import {parsePolicy} from '../../../src/model/parse.ts'
import {serializePolicy} from '../../../src/model/serialize.ts'

describe('lineEndings', () => {
  it('Erfolg: erkennt CRLF am ersten Umbruch', () => {
    expect(detectLineEnding({text: '{\r\n}\r\n'})).to.equal('\r\n')
  })

  it('Erfolg: erkennt LF', () => {
    expect(detectLineEnding({text: '{\n}\n'})).to.equal('\n')
  })

  it('Fehlschlag: ohne Umbruch oder mit Umbruch am Anfang gilt LF', () => {
    expect(detectLineEnding({text: '{}'})).to.equal('\n')
    expect(detectLineEnding({text: '\n{}'})).to.equal('\n')
  })

  it('Erfolg: toLf wandelt nur CRLF um', () => {
    expect(toLf({text: 'a\r\nb\nc\r\n'})).to.equal('a\nb\nc\n')
  })

  it('Erfolg: withLineEnding schreibt CRLF, LF bleibt unverändert', () => {
    expect(withLineEnding({lineEnding: '\r\n', text: 'a\nb\n'})).to.equal('a\r\nb\r\n')
    expect(withLineEnding({lineEnding: '\n', text: 'a\nb\n'})).to.equal('a\nb\n')
  })

  it('Erfolg: eine CRLF-Datei kommt ohne Änderung byte-identisch zurück', () => {
    const crlf = readFileSync('test/fixtures/policy-prod.json', 'utf8').replaceAll('\n', '\r\n')
    const result = parsePolicy({text: crlf})
    if (!result.ok) throw new Error(result.error)
    const lineEnding = detectLineEnding({text: crlf})
    expect(withLineEnding({lineEnding, text: serializePolicy({policy: result.policy})})).to.equal(crlf)
  })
})
