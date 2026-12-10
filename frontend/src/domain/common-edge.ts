/**
 * 共有界址边核对 — 图420 J420 共有边的补正与办结台账。
 *
 * 同一条共享界址的两侧由不同经办人独立上报；补正时须说明
 * 「更正哪条记录」与「对侧已确认的依据」，办结时才落成一套双方签认的读数。
 * 台账写进本地存储，和模块记录一样刷新后仍在。
 */
import { listRows } from '@/data/local-store'
import type { EntryRow } from '@/data/types'
import { SEED_EDGE_LEDGER } from '@/data/edge-seed'

const STORAGE_KEY = 'survey-field-desk:edge-ledger'

export type CorrectionStatus = '待办结' | '已办结' | '已撤销'

export type Correction = {
  id: number
  edge: string
  /** 发起补正时所依据的原审查核对单 */
  originReviewCode: string
  /** 绘图员签发复核任务时确定的再核对单编号 */
  recheckReviewCode: string
  operator: string
  side: '北坡' | '南坡' | string
  /** 本次更正针对的界址记录编号（经办人自己一侧） */
  targetCode: string
  /** 对侧已确认的依据：对侧复测记录编号 */
  counterpartCode: string
  requestedValue: number
  note: string
  status: CorrectionStatus
  createdAt: string
  closedAt: string
}

export type Closure = {
  id: number
  correctionId: number
  edge: string
  reviewCode: string
  /** 本次办结采用的一套读数 */
  northValue: number
  southValue: number
  northCode: string
  southCode: string
  /** 使用的通行宽度 */
  passageWidth: number
  /** 办结结论 */
  outcome: string
  closedAt: string
}

export type EdgeLedger = {
  corrections: Correction[]
  closures: Closure[]
}

/** 一套双方签认的共边读数。 */
export type EdgeSet = {
  id: string
  label: string
  north: EdgeSide
  south: EdgeSide
  /** 采用该套读数是否还能办结 17.1 米通行确认 */
  supportsPassage: boolean
}

export type EdgeSide = {
  side: '北坡' | '南坡'
  value: number
  code: string
  operator: string
  signed: boolean
  note: string
}

export type EdgePair = {
  edge: string
  reviewCode: string
  sets: EdgeSet[]
  differences: {
    side: '北坡' | '南坡'
    current: number
    other: number
    code: string
  }[]
}

export type ReviewSheet = {
  reviewCode: string
  reviewId: number
  edge: string
  sets: EdgeSet[]
  openedFrom: string
  pendingCorrection: Correction | null
  effective: Closure | null
}

/** 当前需要办结的通行宽度（米）。 */
export const REQUIRED_PASSAGE = 17.1

let cache: EdgeLedger | null = null

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function readLedger(): EdgeLedger {
  const fallback = clone(SEED_EDGE_LEDGER)
  if (typeof window === 'undefined' || !window.localStorage) return fallback
  const raw = window.localStorage.getItem(STORAGE_KEY)
  if (!raw) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
  try {
    const parsed = JSON.parse(raw) as EdgeLedger
    return { corrections: parsed.corrections ?? [], closures: parsed.closures ?? [] }
  } catch {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
}

export function ledger(): EdgeLedger {
  if (cache === null) cache = readLedger()
  return cache
}

function save(next: EdgeLedger): void {
  cache = next
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  }
}

export function resetLedger(initial?: EdgeLedger): void {
  cache = initial ? clone(initial) : clone(SEED_EDGE_LEDGER)
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cache))
  }
}

/** 解析界址记录附注：共边J420|原套|北坡侧|说明 */
function parseAnnotation(row: EntryRow): { edge: string; setName: string; side: string; note: string } | null {
  const text = String(row['附注'] ?? '')
  const match = text.match(/^共边([^|]+)\|([^|]+)\|([^|]+)\|(.+)$/)
  if (!match) return null
  return { edge: match[1], setName: match[2], side: match[3], note: match[4] }
}

function sideOfRow(row: EntryRow): '北坡' | '南坡' {
  const parsed = parseAnnotation(row)
  if (parsed) return parsed.side.startsWith('北') ? '北坡' : '南坡'
  // 没有附注时按「相邻宗地」推断：记录北坡宗地的一方来自南坡侧测量。
  return String(row['相邻宗地']).includes('北坡') ? '南坡' : '北坡'
}

/** 列出某条共有边的所有签认读数，按原套 / 新套分组。 */
export function edgeSets(edge = 'J420'): EdgeSet[] {
  const rows = listRows('boundary').filter((row) => parseAnnotation(row)?.edge === edge && row.status === '已确认')
  const groups = new Map<string, EntryRow[]>()
  for (const row of rows) {
    const setName = parseAnnotation(row)?.setName ?? ''
    if (!groups.has(setName)) groups.set(setName, [])
    groups.get(setName)!.push(row)
  }
  const sets: EdgeSet[] = []
  for (const [setName, members] of groups) {
    const north = members.find((row) => sideOfRow(row) === '北坡')
    const south = members.find((row) => sideOfRow(row) === '南坡')
    if (!north || !south) continue
    const northValue = parseFloat(String(north['边长距离']))
    const southValue = parseFloat(String(south['边长距离']))
    sets.push({
      id: setName,
      label: setName,
      north: { side: '北坡', value: northValue, code: String(north['登记编号']), operator: String(north['负责人']), signed: true, note: parseAnnotation(north)?.note ?? '' },
      south: { side: '南坡', value: southValue, code: String(south['登记编号']), operator: String(south['负责人']), signed: true, note: parseAnnotation(south)?.note ?? '' },
      supportsPassage: Math.min(northValue, southValue) >= REQUIRED_PASSAGE,
    })
  }
  return sets
}

/** 当前两侧实测差异：找出两侧读数不一致的记录，供绘图员从原单继续办理。 */
export function edgeDifferences(edge = 'J420'): EdgePair['differences'] {
  const sets = edgeSets(edge)
  if (sets.length === 0) return []
  const latest = sets[sets.length - 1]
  const diffs: EdgePair['differences'] = []
  if (latest.north.value !== latest.south.value) {
    const smaller = latest.north.value < latest.south.value ? latest.north : latest.south
    const larger = latest.north.value < latest.south.value ? latest.south : latest.north
    diffs.push({ side: smaller.side, current: smaller.value, other: larger.value, code: smaller.code })
  }
  return diffs
}

/** 该共边编号已办结的最近一次结果。 */
export function effectiveClosure(edge = 'J420', reviewCode?: string): Closure | null {
  const closures = ledger().closures.filter(
    (item) => item.edge === edge && (!reviewCode || item.reviewCode === reviewCode),
  )
  return closures.length ? closures[closures.length - 1] : null
}

/** 尚未办结的补正（用于「不能误标为已通过」）。 */
export function pendingCorrection(edge = 'J420'): Correction | null {
  const items = ledger().corrections.filter((item) => item.edge === edge && item.status === '待办结')
  return items.length ? items[items.length - 1] : null
}

/** 单条核对单的对照视图：原套与当前套分别列出北坡、南坡实测。 */
export function reviewSheet(reviewCode: string): ReviewSheet | null {
  const review = listRows('review').find((row) => String(row['登记编号']) === reviewCode)
  if (!review) return null
  const correction = ledger().corrections.find((item) => item.recheckReviewCode === reviewCode) ?? null
  return {
    reviewCode,
    reviewId: Number(review.id),
    edge: 'J420',
    sets: edgeSets('J420'),
    openedFrom: correction ? correction.originReviewCode : reviewCode,
    pendingCorrection: correction && correction.status === '待办结' ? correction : pendingCorrection('J420'),
    effective: effectiveClosure('J420', reviewCode),
  }
}

export type LoadSheetResult =
  | { ok: true; sheet: ReviewSheet }
  | { ok: false; message: string }

/** 从原申请再次打开核对单，要求复核仍在受理有效期内。 */
export function openReviewSheet(reviewCode: string): LoadSheetResult {
  const review = listRows('review').find((row) => String(row['登记编号']) === reviewCode)
  if (!review) return { ok: false, message: `没有找到编号为 ${reviewCode} 的内业审查记录` }
  const inScope = String(review['生效版本']).includes('复核') && String(review['附注']).includes('未完成')
  if (!inScope) {
    return { ok: false, message: `审查 ${reviewCode} 不在本次未完成的共同用地复核有效范围内` }
  }
  const sheet = reviewSheet(reviewCode)
  if (!sheet) return { ok: false, message: '无法读取该核对单的共边读数' }
  return { ok: true, sheet }
}

export type IssueCorrectionInput = {
  reviewCode: string
  /** 绘图员仅提交共边编号，材料版本在此之后选择 */
  edge: string
  targetCode: string
  counterpartCode: string
  requestedValue: number
  operator: string
  side: string
  note: string
}

/** 发出补正：说明更正哪条记录、对侧依据是什么。 */
export function issueCorrection(input: IssueCorrectionInput): { ok: boolean; message: string; correction?: Correction } {
  if (input.edge !== 'J420') {
    return { ok: false, message: `共边编号 ${input.edge} 没有可办理的对照视图` }
  }
  const opened = openReviewSheet(input.reviewCode)
  if (!opened.ok) return { ok: false, message: opened.message }
  const rows = listRows('boundary')
  const target = rows.find((row) => String(row['登记编号']) === input.targetCode)
  const counterpart = rows.find((row) => String(row['登记编号']) === input.counterpartCode)
  if (!target) return { ok: false, message: `要更正的界址记录 ${input.targetCode} 不存在` }
  if (!counterpart) return { ok: false, message: `对侧依据记录 ${input.counterpartCode} 不存在` }
  if (target.status !== '已确认' || counterpart.status !== '已确认') {
    return { ok: false, message: '要更正的记录与对侧依据都必须已经两侧签认' }
  }
  if (sideOfRow(target) !== input.side) {
    return { ok: false, message: `记录 ${input.targetCode} 不属于 ${input.side}，不能由该侧经办人更正` }
  }
  if (sideOfRow(counterpart) === input.side) {
    return { ok: false, message: `对侧依据 ${input.counterpartCode} 与更正记录属于同一侧，不能作为对侧依据` }
  }
  if (!(input.requestedValue > 0)) {
    return { ok: false, message: '补正后的边长必须是大于 0 的读数' }
  }
  const existing = pendingCorrection(input.edge)
  if (existing && existing.targetCode === input.targetCode) {
    return { ok: false, message: `共边 ${input.edge} 的 ${input.targetCode} 已有尚未办结的补正，请从原单继续办理` }
  }
  const correction: Correction = {
    id: Math.max(0, ...ledger().corrections.map((item) => item.id)) + 1,
    edge: input.edge,
    originReviewCode: opened.sheet.openedFrom,
    recheckReviewCode: input.reviewCode,
    operator: input.operator || String(target['负责人']),
    side: input.side,
    targetCode: input.targetCode,
    counterpartCode: input.counterpartCode,
    requestedValue: input.requestedValue,
    note: input.note ||
      `${input.side}将 ${target['边长距离']} 米补正为 ${input.requestedValue} 米；对侧 ${input.counterpartCode} 复测仍为 ${counterpart['边长距离']} 米`,
    status: '待办结',
    createdAt: new Date().toISOString().slice(0, 10),
    closedAt: '',
  }
  const next = { ...ledger(), corrections: [...ledger().corrections, correction] }
  save(next)
  return { ok: true, message: `已发出 ${input.edge} 共边补正：更正 ${input.targetCode}，对侧依据 ${input.counterpartCode}`, correction }
}

/**
 * 绘图员「继续补正」：只提交共边编号。
 * 若这一共边已有待办结补正，则直接回到该补正；否则按两侧当前已签认读数
 * 找到差异，重新发一条补正，不预选材料版本。
 */
export function resumeCorrection(edge: string, reviewCode: string): { ok: boolean; message: string; resumed?: boolean } {
  if (edge !== 'J420') {
    return { ok: false, message: `共边编号 ${edge} 没有可办理的对照视图` }
  }
  const opened = openReviewSheet(reviewCode)
  if (!opened.ok) return { ok: false, message: opened.message }
  const pending = pendingCorrection(edge)
  if (!pending && effectiveClosure(edge, reviewCode)) {
    return { ok: false, message: `共边 ${edge} 本轮已办结，无需继续补正；已办结结果不改写` }
  }
  if (pending) {
    if (pending.recheckReviewCode !== reviewCode) {
      return { ok: false, message: `共边 ${edge} 的待办结补正属于核对单 ${pending.recheckReviewCode}，请从原单继续办理` }
    }
    return { ok: true, resumed: true, message: `已回到 ${edge} 当前待办结补正：更正 ${pending.targetCode}，对侧依据 ${pending.counterpartCode}` }
  }
  const diff = edgeDifferences(edge)[0]
  if (!diff) {
    return { ok: false, message: `共边 ${edge} 两侧读数已一致，无需继续补正` }
  }
  const rows = listRows('boundary')
  const target = rows.find((row) => String(row['登记编号']) === diff.code)
  const counterpart = rows.find(
    (row) =>
      String(row['附注']).startsWith('共边') &&
      parseAnnotation(row)?.edge === edge &&
      sideOfRow(row) !== diff.side &&
      parseAnnotation(row)?.setName === parseAnnotation(target ?? ({} as EntryRow))?.setName,
  )
  if (!target || !counterpart) {
    return { ok: false, message: `共边 ${edge} 的差异记录找不到对应的对侧依据` }
  }
  if (correctionFor(edge, String(target['登记编号']))) {
    return { ok: true, resumed: true, message: `共边 ${edge} 已在办理中，请直接办结当前补正` }
  }
  const issuedAgain = issueCorrection({
    reviewCode,
    edge,
    targetCode: String(target['登记编号']),
    counterpartCode: String(counterpart['登记编号']),
    requestedValue: parseFloat(String(target['边长距离'])),
    operator: String(target['负责人']),
    side: diff.side,
    note: '',
  })
  return { ok: issuedAgain.ok, resumed: issuedAgain.ok, message: issuedAgain.ok ? `已从原单继续办理 ${edge} 差异：${diff.side} ${diff.current.toFixed(1)} 米` : issuedAgain.message }
}

function correctionFor(edge: string, targetCode: string): Correction | null {
  const item = ledger().corrections.find(
    (correction) => correction.edge === edge && correction.targetCode === targetCode && correction.status === '待办结',
  )
  return item ?? null
}

export type CloseCorrectionInput = {
  correctionId: number
  /** 绘图员不预选材料版本；办结时按实际采用的一套读数落定 */
  northCode: string
  southCode: string
}

export type CloseCorrectionResult = {
  ok: boolean
  message: string
  closure?: Closure
  /** 若采用旧套，报告只能继续受理旧界线复核 */
  nextStep?: string
}

/** 办结补正：把两侧读数落成一套，并写明测绘报告实际用途。 */
export function closeCorrection(input: CloseCorrectionInput): CloseCorrectionResult {
  const correction = ledger().corrections.find((item) => item.id === input.correctionId)
  if (!correction) return { ok: false, message: `没有找到补正 ${input.correctionId}` }
  if (correction.status === '已办结') {
    return { ok: false, message: `补正 ${input.correctionId} 已于 ${correction.closedAt} 办结，历史不再改写` }
  }
  const rows = listRows('boundary')
  const north = rows.find((row) => String(row['登记编号']) === input.northCode)
  const south = rows.find((row) => String(row['登记编号']) === input.southCode)
  if (!north || !south) return { ok: false, message: '办结所选的两侧读数记录不存在' }
  if (sideOfRow(north) !== '北坡' || sideOfRow(south) !== '南坡') {
    return { ok: false, message: '办结必须同时取北坡与南坡两侧已签认的读数' }
  }
  const northValue = parseFloat(String(north['边长距离']))
  const southValue = parseFloat(String(south['边长距离']))
  if (northValue !== correction.requestedValue && northValue !== parseFloat(String(rows.find((r) => String(r['登记编号']) === correction.targetCode)?.['边长距离']))) {
    return { ok: false, message: `所选北坡读数 ${northValue} 既不是补正值 ${correction.requestedValue}，也不是原记录读数` }
  }
  const passage = Math.min(northValue, southValue) >= REQUIRED_PASSAGE
  const nextStep = passage ? '办结后测绘报告可按新套继续受理 17.1 米通行确认' : '采用原套时测绘报告只能继续受理旧界线复核，17.1 米通行确认办结不了'
  const closure: Closure = {
    id: Math.max(0, ...ledger().closures.map((item) => item.id)) + 1,
    correctionId: correction.id,
    edge: correction.edge,
    reviewCode: correction.recheckReviewCode,
    northValue,
    southValue,
    northCode: String(north['登记编号']),
    southCode: String(south['登记编号']),
    passageWidth: Math.min(northValue, southValue),
    outcome: passage ? '共边核对已齐，报告采用新套读数' : '共边核对已齐，但采用原套，报告沿用旧界线',
    closedAt: new Date().toISOString().slice(0, 10),
  }
  const corrections = ledger().corrections.map((item) =>
    item.id === correction.id ? { ...item, status: '已办结' as CorrectionStatus, closedAt: closure.closedAt } : item,
  )
  save({ ...ledger(), corrections, closures: [...ledger().closures, closure] })
  return { ok: true, message: `共边 ${correction.edge} 补正已办结：北坡 ${northValue.toFixed(1)} 米，南坡 ${southValue.toFixed(1)} 米`, closure, nextStep }
}

/** 该报告是否以共边核对为办结前提（附注含「共边」或 J420）。 */
export function reportNeedsEdge(reportCode: string): boolean {
  const row = listRows('report').find((item) => String(item['登记编号']) === reportCode)
  if (!row) return false
  return /共边|J420/.test(String(row['附注']))
}

/** 报告提交时能否采用共边办结结果（reportApplicable 的同义入口）。 */
export function reportAdoptable(edge = 'J420') {
  return reportApplicable(edge)
}

/** 测绘报告提交时可采用的办结结果。 */
export function reportApplicable(edge = 'J420'): { closure: Closure | null; ready: boolean; message: string } {
  const closure = effectiveClosure(edge)
  if (!closure) return { closure: null, ready: false, message: '本轮还没有可办结的共边核对，报告不能采用' }
  const pending = pendingCorrection(edge)
  if (pending) return { closure: null, ready: false, message: '本轮仍有未办结的共边补正，报告不能采用' }
  return {
    closure,
    ready: true,
    message: `报告采用 ${closure.reviewCode} 办结的一套读数：北坡 ${closure.northValue.toFixed(1)} 米（${closure.northCode}），南坡 ${closure.southValue.toFixed(1)} 米（${closure.southCode}）`,
  }
}

/** 报告实际采用办结结果的记录：提交时写入，之后只追加。 */
export type ReportAdoption = {
  id: number
  reportCode: string
  closureId: number
  edge: string
  reviewCode: string
  northValue: number
  southValue: number
  northCode: string
  southCode: string
  purpose: string
  adoptedAt: string
}

const REPORT_STORAGE_KEY = 'survey-field-desk:report-adoptions'

let reportCache: ReportAdoption[] | null = null

function readAdoptions(): ReportAdoption[] {
  if (typeof window === 'undefined' || !window.localStorage) return []
  const raw = window.localStorage.getItem(REPORT_STORAGE_KEY)
  if (!raw) return []
  try {
    return JSON.parse(raw) as ReportAdoption[]
  } catch {
    return []
  }
}

export function reportAdoptions(): ReportAdoption[] {
  if (reportCache === null) reportCache = readAdoptions()
  return reportCache
}

function saveAdoptions(next: ReportAdoption[]): void {
  reportCache = next
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(REPORT_STORAGE_KEY, JSON.stringify(next))
  }
}

/**
 * 测绘报告提交时采用已齐的共边结果，并记录两侧所用读数。
 * 未形成可办结的共边核对时拒绝采用。
 */
export function adoptForReport(reportCode: string, edge = 'J420'): { ok: boolean; message: string; adoption?: ReportAdoption } {
  const applicable = reportApplicable(edge)
  if (!applicable.ready || !applicable.closure) {
    return { ok: false, message: applicable.message }
  }
  const closure = applicable.closure
  const existing = reportAdoptions().find((item) => item.reportCode === reportCode && item.closureId === closure.id)
  if (existing) {
    return { ok: true, message: `报告 ${reportCode} 已采用 ${closure.reviewCode} 的办结结果`, adoption: existing }
  }
  const adoption: ReportAdoption = {
    id: Math.max(0, ...reportAdoptions().map((item) => item.id)) + 1,
    reportCode,
    closureId: closure.id,
    edge,
    reviewCode: closure.reviewCode,
    northValue: closure.northValue,
    southValue: closure.southValue,
    northCode: closure.northCode,
    southCode: closure.southCode,
    purpose:
      closure.passageWidth >= REQUIRED_PASSAGE
        ? '17.1 米通行确认按新套办结'
        : '沿用旧界线，只能继续受理旧界线复核',
    adoptedAt: new Date().toISOString().slice(0, 10),
  }
  saveAdoptions([...reportAdoptions(), adoption])
  return { ok: true, message: `报告 ${reportCode} 已采用 ${closure.reviewCode} 办结结果`, adoption }
}

/** 审核人查账：哪套读数已生效、报告实际用在什么用途。 */
export function edgeAudit(edge = 'J420') {
  const corrections = ledger().corrections.filter((item) => item.edge === edge)
  const closures = ledger().closures.filter((item) => item.edge === edge)
  const adoptions = reportAdoptions().filter((item) => item.edge === edge)
  return { corrections, closures, adoptions }
}
