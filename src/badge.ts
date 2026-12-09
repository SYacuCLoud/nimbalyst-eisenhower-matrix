import { isMatrixType, listTasks, loadSchemas, watchTrackerChanges, type TrackerSchemaInfo } from './bridge/trackerBridge'
import { computeBlockedIds, taskAvailability, urgencyLevel } from './model/attention'
import { classify, importantIdsForThreshold } from './model/classify'
import { todayString } from './model/dates'
import type { MatrixTask } from './model/types'
import { matchesFilter } from './model/view'
import { SETTINGS_KEY, hydrateSettings, type EisenSettings } from './settings'

const EXT_ID = 'com.syacucloud.eisenhower-matrix'
/** 패널이 마지막으로 쓴 설정을 렌더러 시작 때 읽으려고 복사해 둔 자리. */
const MIRROR_KEY = `${EXT_ID}:badge-settings`

/** 패널의 "즉시 실행" 분면 카드 수와 기한 초과 여부. 패널과 같은 규칙(타입 제외, 필터, 분리 목록)이에요. */
export function doBadge(tasks: MatrixTask[], schema: TrackerSchemaInfo, settings: EisenSettings, today: string) {
  const base = {
    today,
    urgencyWindowDays: settings.urgencyWindowDays,
    importantIds: importantIdsForThreshold(schema.priorities, settings.importantThresholdId),
    statuses: schema.statuses,
    priorities: schema.priorities
  }
  const ctx = { ...base, blockedIds: computeBlockedIds(tasks, base) }
  const allowed = new Set(schema.types.filter(isMatrixType).filter((t) => !settings.excludedTypes.includes(t.type)).map((t) => t.type))
  const cards = tasks
    .filter((t) => schema.types.length === 0 || allowed.has(t.type))
    .filter((t) => matchesFilter(t, settings.filter, ctx))
    .filter((t) => !(settings.separateUnavailableTasks && !taskAvailability(t, ctx).available))
    .filter((t) => classify(t, ctx) === 'do')
  return { count: cards.length, overdue: cards.some((t) => urgencyLevel(t, ctx) === 'overdue') }
}

const workspace = () => (window as unknown as { workspacePath?: string }).workspacePath ?? ''

/** 배지는 패널을 열지 않아도 달려야 해서 백엔드 모듈(backend/badge.js)에 맡겨요. */
export function pushBadge(count: number, overdue: boolean): Promise<unknown> {
  const api = (window as unknown as { electronAPI?: { invoke(c: string, ...a: unknown[]): Promise<unknown> } }).electronAPI
  return Promise.resolve(
    api?.invoke('extensions:ai-call-backend-tool', {
      toolName: 'eisenhower-matrix.set_badge',
      args: { value: count, overdue },
      workspacePath: workspace(),
      callerExtensionId: EXT_ID
    })
  ).catch((e) => console.warn('[Eisenhower] 배지 실패', e?.message))
}

export function mirrorSettings(settings: EisenSettings) {
  try {
    localStorage.setItem(MIRROR_KEY, JSON.stringify({ [SETTINGS_KEY]: settings }))
  } catch {}
}

function mirroredSettings(): EisenSettings {
  try {
    return hydrateSettings(JSON.parse(localStorage.getItem(MIRROR_KEY) ?? 'null')?.[SETTINGS_KEY])
  } catch {
    return hydrateSettings(null)
  }
}

/** 님블을 켤 때부터 트래커 변화를 따라 배지를 갱신한다. 반환값은 정리 함수. */
export function startBadgeWatcher(): () => void {
  let timer: number | undefined
  const refresh = async () => {
    try {
      const schema = await loadSchemas()
      const tasks = await listTasks({ workspacePath: workspace() } as never, schema)
      const { count, overdue } = doBadge(tasks, schema, mirroredSettings(), todayString())
      await pushBadge(count, overdue)
    } catch (e) {
      console.warn('[Eisenhower] 배지 계산 실패', e)
    }
  }
  const schedule = (ms = 500) => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => void refresh(), ms)
  }
  schedule(3000)
  const off = watchTrackerChanges(() => schedule())
  const tick = window.setInterval(() => schedule(0), 5 * 60_000) // 자정을 넘기면 기한이 바뀌어요
  return () => {
    off()
    window.clearTimeout(timer)
    window.clearInterval(tick)
  }
}
