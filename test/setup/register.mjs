import {fileURLToPath} from 'node:url'
import {register} from 'tsx/esm/api'

/*
 * Registriert tsx mit der Test-tsconfig, damit JSX automatisch (react-jsx) transformiert wird.
 * fileURLToPath statt URL.pathname: Unter Windows ergäbe pathname "/C:/…" und damit einen ungültigen Pfad.
 */
register({tsconfig: fileURLToPath(new URL('../../tsconfig.test.json', import.meta.url))})
