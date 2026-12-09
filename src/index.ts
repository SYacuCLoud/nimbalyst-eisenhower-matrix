import type { PanelExport } from '@nimbalyst/extension-sdk'
import { MatrixPanel } from './ui/MatrixPanel'
import { startBadgeWatcher } from './badge'
import './styles.css'

export const panels: Record<string, PanelExport> = {
  matrix: { component: MatrixPanel }
}

let stopBadge: (() => void) | undefined

export function activate() {
  stopBadge = startBadgeWatcher()
}

export function deactivate() {
  stopBadge?.()
}
