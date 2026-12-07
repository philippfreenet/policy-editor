import {lazy, Suspense, useCallback, useState} from 'react'
import {withLineEnding} from './model/lineEndings.ts'
import {serializePolicy} from './model/serialize.ts'
import {useEditor} from './state/useEditor.ts'
import {ChannelsView} from './ui/channels/ChannelsView.tsx'
import {downloadText} from './ui/download.ts'
import {ConfirmDialog} from './ui/kit/ConfirmDialog.tsx'
import {Toast} from './ui/kit/Toast.tsx'
import {changedRights} from './ui/logic/changedRights.ts'
import {viewTarget} from './ui/logic/viewTarget.ts'
import type {View} from './ui/logic/viewTarget.ts'
import {loadSucceeds} from './ui/loadSucceeds.ts'
import {ProvidersView} from './ui/providers/ProvidersView.tsx'
import {RightsView} from './ui/rights/RightsView.tsx'
import {AppShell} from './ui/shell/AppShell.tsx'
import {FindingsDrawer} from './ui/shell/FindingsDrawer.tsx'
import {Sidebar} from './ui/shell/Sidebar.tsx'
import {StartScreen} from './ui/shell/StartScreen.tsx'
import {flattenPolicy} from './model/flatten.ts'
import {TopBar} from './ui/shell/TopBar.tsx'
import {useChangedLines} from './ui/useChangedLines.ts'
import type {EntryStore} from './ui/useEntrySelection.ts'
import {useShortcuts} from './ui/useShortcuts.ts'

/* Selten genutzte Teile werden erst bei Bedarf geladen und liegen damit nicht im Start-Bundle */
const DiffDialog = lazy(async () => ({default: (await import('./ui/shell/DiffDialog.tsx')).DiffDialog}))
const AccessView = lazy(async () => ({default: (await import('./ui/access/AccessView.tsx')).AccessView}))
const RawView = lazy(async () => ({default: (await import('./ui/raw/RawView.tsx')).RawView}))
const OverviewView = lazy(async () => ({default: (await import('./ui/overview/OverviewView.tsx')).OverviewView}))

const DISCARD_TEXT = 'Ungespeicherte Änderungen gehen verloren. Trotzdem fortfahren?'
const CONFIRM_TEXT = 'Die Datei enthält Fehler, die den Start des policy-service verhindern. Trotzdem herunterladen?'

/** Ausgewählter Eintrag (und ggf. Feld) innerhalb der aktuellen Ansicht. */
interface EntrySelection {
  field: string | null
  index: number | null
}

/** Wurzel der Anwendung: Startbildschirm oder Editor mit Seitenleiste, Kopfleiste und Prüf-Panel. */
export function App(): React.JSX.Element {
  const {dispatch, state} = useEditor()
  const [reloading, setReloading] = useState(false)
  const [diffOpen, setDiffOpen] = useState(false)
  const [findingsOpen, setFindingsOpen] = useState(false)
  const [view, setView] = useState<View>('rights')
  const [selection, setSelection] = useState<EntrySelection | null>(null)
  /* Auswahl, Suche und Filter je Ansicht; eine neue Datei beginnt mit leerer Ablage */
  const [entryStore, setEntryStore] = useState<EntryStore>(() => new Map())
  const [pendingDiscard, setPendingDiscard] = useState<(() => void) | null>(null)
  const [confirmDownload, setConfirmDownload] = useState(false)
  const [loadedName, setLoadedName] = useState<string | null>(null)
  const [toast, setToast] = useState<{id: number; message: string} | null>(null)

  const clearError = (): void => dispatch({type: 'clearError'})
  const editing = state.policy !== null && !reloading
  const dialogOpen = diffOpen || findingsOpen || confirmDownload || pendingDiscard !== null

  /** Fokussiert das Suchfeld der aktuellen Ansicht (Channels und Übersicht haben keines). */
  const focusSearch = useCallback((): void => {
    const label = view === 'rights' ? 'Rechte suchen' : view === 'providers' ? 'Provider suchen' : null
    if (label !== null) {
      document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)?.focus()
    }
  }, [view])

  /* Die Ansichten halten ihre Auswahl selbst: das Kürzel klickt den Nachbar-Eintrag der sichtbaren (gefilterten) Liste */
  const moveSelection = useCallback((delta: -1 | 1): void => {
    const list = document.activeElement?.closest('#rights-list, #providers-list')
    if (list === null || list === undefined) {
      return
    }
    const items = [...list.querySelectorAll<HTMLButtonElement>('li > button')]
    const current = items.findIndex((item) => item.contains(document.activeElement))
    const next = current === -1 ? (delta === 1 ? 0 : items.length - 1) : current + delta
    const target = items[next]
    if (target !== undefined) {
      target.focus()
      target.click()
    }
  }, [])

  useShortcuts({dispatch, enabled: editing && !dialogOpen, onFocusSearch: focusSearch, onMoveSelection: moveSelection})

  /** Führt die Aktion aus; weicht die Policy von der geladenen Datei ab, erst nach Bestätigung im Dialog. */
  function runUnlessDiscarding(action: () => void): void {
    if (state.policy === null || serializePolicy({policy: state.policy}) === (state.original ?? '')) {
      action()
      return
    }
    setPendingDiscard(() => action)
  }

  /** Lädt Text als neue Policy und kehrt bei Erfolg in den Editor zurück. */
  function load(args: {name: string | null; text: string}): void {
    const {name, text} = args
    runUnlessDiscarding(() => {
      dispatch({text, type: 'load'})
      if (loadSucceeds({text})) {
        setLoadedName(name ?? 'Eingefügter Text')
        setReloading(false)
        setSelection(null)
        setEntryStore(new Map())
        setView('rights')
      }
    })
  }

  const discardDialog = (
    <ConfirmDialog
      confirmLabel="Verwerfen"
      danger
      onCancel={() => setPendingDiscard(null)}
      onConfirm={() => {
        const action = pendingDiscard
        setPendingDiscard(null)
        action?.()
      }}
      open={pendingDiscard !== null}
      title="Änderungen verwerfen?"
    >
      {DISCARD_TEXT}
    </ConfirmDialog>
  )

  /* Hook vor dem frühen Return: zählt die geänderten Zeilen nachgeladen */
  const changedLines = useChangedLines({
    current: state.policy === null ? '' : serializePolicy({policy: state.policy}),
    original: state.original,
  })

  if (state.policy === null || reloading) {
    return (
      <>
        <StartScreen
          error={state.error}
          hasAutosave={state.policy !== null}
          onCancel={null}
          onClearError={clearError}
          onLoad={(text, name) => load({name: name ?? null, text})}
          onNew={() =>
            runUnlessDiscarding(() => {
              dispatch({type: 'new'})
              setLoadedName(null)
              setReloading(false)
              setSelection(null)
              setEntryStore(new Map())
              setView('rights')
            })
          }
          onResume={state.policy === null ? null : () => setReloading(false)}
        />
        {discardDialog}
      </>
    )
  }

  const policy = state.policy
  const findings = state.findings
  const errorCount = findings.filter((f) => f.severity === 'error').length
  const warningCount = findings.length - errorCount
  const changed = changedRights({original: state.original, policy})
  const serialized = serializePolicy({policy})
  const showUnknownFieldHint = state.parseFindings.some((f) => f.message.startsWith('Unbekanntes Feld'))

  /** Lädt die aktuelle Policy herunter und zeigt die Bestätigungsmeldung. */
  function doDownload(): void {
    /* Zeilenende der geladenen Datei beibehalten, damit eine CRLF-Datei ohne Änderung byte-gleich zurückkommt */
    downloadText({
      filename: 'policy.json',
      text: withLineEnding({lineEnding: state.lineEnding, text: serializePolicy({policy})}),
    })
    setToast((previous) => ({id: (previous?.id ?? 0) + 1, message: 'policy.json heruntergeladen'}))
  }

  /** Lädt herunter; bei Fehlern in der Prüfung erst nach Rückfrage. */
  function download(): void {
    if (errorCount > 0) {
      setConfirmDownload(true)
      return
    }
    doDownload()
  }

  /** Öffnet ein Recht im Inspektor der Rechte-Ansicht (jedes Mal mit frischem Auswahl-Objekt). */
  function openRight(index: number): void {
    setView('rights')
    setSelection({field: null, index})
  }

  /** Springt zur Ansicht und zum Eintrag eines Befunds. */
  function select(path: string): void {
    const target = viewTarget({path})
    if (target !== null) {
      setView(target.view)
      setSelection({field: target.field, index: target.index})
      setFindingsOpen(false)
    }
  }

  return (
    <>
      <AppShell
        drawer={
          <FindingsDrawer
            findings={findings}
            loadNotes={state.parseFindings}
            onClose={() => setFindingsOpen(false)}
            onSelect={select}
            open={findingsOpen}
            policy={policy}
            showUnknownFieldHint={showUnknownFieldHint}
          />
        }
        error={state.error}
        onClearError={clearError}
        sidebar={
          <Sidebar
            changedCount={changedLines}
            counts={{
              channels: policy.channels.length,
              providers: policy.providers.length,
              rights: policy.rights.length,
            }}
            errorCount={errorCount}
            onOpenChanges={() => setDiffOpen(true)}
            onOpenFindings={() => setFindingsOpen(true)}
            onSelect={(next) => {
              setView(next)
              setSelection(null)
            }}
            view={view}
            warningCount={warningCount}
          />
        }
        topBar={
          <TopBar
            canFlatten={state.policy !== null && flattenPolicy({policy: state.policy}) !== state.policy}
            canRedo={state.future.length > 0}
            canUndo={state.past.length > 0}
            fileLabel={state.original === null ? 'Neue Konfiguration' : (loadedName ?? 'policy.json')}
            onDownload={download}
            onFlatten={() => dispatch({apply: (policy) => flattenPolicy({policy}), type: 'edit'})}
            onRedo={() => dispatch({type: 'redo'})}
            onReload={() => setReloading(true)}
            onUndo={() => dispatch({type: 'undo'})}
          />
        }
      >
        {view === 'channels' && (
          <ChannelsView
            dispatch={dispatch}
            findings={findings}
            onOpenRight={openRight}
            policy={policy}
            selection={selection}
          />
        )}
        {view === 'providers' && (
          <ProvidersView
            dispatch={dispatch}
            findings={findings}
            onOpenRight={openRight}
            policy={policy}
            selection={selection}
            store={entryStore}
          />
        )}
        {view === 'rights' && (
          <RightsView
            changed={changed}
            dispatch={dispatch}
            findings={findings}
            policy={policy}
            selection={selection}
            store={entryStore}
          />
        )}
        {view === 'overview' && (
          <Suspense fallback={<p className="text-muted">Übersicht wird geladen …</p>}>
            <OverviewView onOpenRight={openRight} policy={policy} />
          </Suspense>
        )}
        {view === 'access' && (
          <Suspense fallback={<p className="text-muted">Prüfung wird geladen …</p>}>
            <AccessView onOpenRight={openRight} policy={policy} />
          </Suspense>
        )}
        {view === 'raw' && (
          <Suspense fallback={<p className="text-muted">Rohansicht wird geladen …</p>}>
            <RawView changedCount={changedLines} onOpenChanges={() => setDiffOpen(true)} text={serialized} />
          </Suspense>
        )}
      </AppShell>
      {diffOpen && (
        <Suspense fallback={null}>
          <DiffDialog current={serialized} onClose={() => setDiffOpen(false)} open original={state.original} />
        </Suspense>
      )}
      <ConfirmDialog
        confirmLabel="Herunterladen"
        onCancel={() => setConfirmDownload(false)}
        onConfirm={() => {
          setConfirmDownload(false)
          doDownload()
        }}
        open={confirmDownload}
        title="Datei enthält Fehler"
      >
        {CONFIRM_TEXT}
      </ConfirmDialog>
      {discardDialog}
      <Toast message={toast?.message ?? null} onDone={() => setToast(null)} showId={toast?.id} />
    </>
  )
}
