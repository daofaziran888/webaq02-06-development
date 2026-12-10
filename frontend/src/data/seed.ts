import { MODULE_BY_KEY } from './modules'
import type { EntryRow } from './types'

// 示例数据：首次打开时播种，之后浏览器里的改动优先，重置才会回到这份。
// 表体按「模块字段顺序 + 状态」逐行书写，并复用同一套样例行，减少首载脚本体积。

export const FIELD_SETS: Record<string, string[]> = Object.fromEntries(
  [...MODULE_BY_KEY.values()].map((meta) => [meta.key, meta.fields]),
)

// 样例行只演示界面：草稿 / 待确认(异常) / 已确认各一条。称谓取自模块名 + 「样例」。
const SAMPLE_PREFIX: Record<string, string> = {
  zone: 'ZONE', control: 'CONT', leveling: 'LEVE', traverse: 'TRAV',
  detail: 'DETA', sketch: 'SKET', gnss: 'GNSS', photo: 'PHOT',
  instrument: 'INST', monument: 'MONU', transform: 'TRAN', boundary: 'BOUN',
  review: 'REVI', report: 'REPO', archive: 'ARCH', calc: 'CALC',
  metadata: 'META', handover: 'HAND',
}

const SAMPLE_STATUSES: [status: string, pending: boolean, abnormal: boolean][] = [
  ["草稿", true, false],
  ["待确认", true, true],
  ["已确认", false, false],
]

function sampleValue(field: string, label: string, prefix: string, index: number): string | number {
  if (field === "卫星数量") return 10 * index
  if (field.includes("日期")) return `2026-09-0${index}`
  if (field.includes("编号")) return `${prefix}-000${index}`
  return `${label}${index}`
}

function sampleRows(key: string): EntryRow[] {
  const fields = FIELD_SETS[key]
  const label = `${MODULE_BY_KEY.get(key)?.name ?? key}样例`
  const prefix = SAMPLE_PREFIX[key]
  return SAMPLE_STATUSES.map(([status, pending, abnormal], i) => {
    const row: EntryRow = { id: i + 1, status, pending, abnormal }
    for (const field of fields) row[field] = sampleValue(field, label, prefix, i + 1)
    return row
  })
}

// [id, status, pending, abnormal, ...字段值] — 图420 共有边的真实演示记录。
type SeedRow = [number, string, boolean, boolean, ...(string | number)[]]

const CASE_ROWS: Record<string, SeedRow[]> = {
  zone: [
    [11, "已确认", false, false, "图420 北坡测区", "J420 北坡", "2026-10-08", "ZONE-0420", "北坡组·陈立", "V1", "北坡宗地与南坡宗地共用 J420 界址"],
    [12, "已确认", false, false, "图420 南坡测区", "J420 南坡", "2026-10-08", "ZONE-0421", "南坡组·周岚", "V1", "南坡宗地与北坡宗地共用 J420 界址"],
  ],
  control: [
    [11, "已确认", false, false, "J420-1", "421000.000", "315000.000", "CONT-0420", "北坡组·陈立", "V1", "J420 北端点"],
    [12, "已确认", false, false, "J420-2", "421017.000", "315000.000", "CONT-0421", "南坡组·周岚", "V1", "J420 南端点"],
  ],
  sketch: [
    [11, "已确认", false, false, "图420", "图420 共有界址草图", "绘图员·林川", "SKET-0420", "绘图组·林川", "V1", "J420 共有边两侧实测标注"],
  ],
  boundary: [
    // 原套：北坡 17.0 与南坡 17.5，两侧均已签认
    [11, "已确认", false, false, "图420", "南坡宗地", 17.0, "BOUN-4201", "北坡组·陈立", "原套-17.0", "共边J420|原套|北坡侧|北坡首测 17.0，与南坡相差 0.5"],
    [12, "已确认", false, false, "图420", "北坡宗地", 17.5, "BOUN-4202", "南坡组·周岚", "原套-17.5", "共边J420|原套|南坡侧|南坡首测 17.5"],
    // 新套：南坡复测仍为 17.5，北坡补正后 17.2，两侧分别认可
    [13, "已确认", false, false, "图420", "北坡宗地", 17.5, "BOUN-4203", "南坡组·周岚", "新套-17.5", "共边J420|新套|南坡侧|南坡复测确认仍为 17.5"],
    [14, "已确认", false, false, "图420", "南坡宗地", 17.2, "BOUN-4204", "北坡组·陈立", "新套-17.2", "共边J420|新套|北坡侧|北坡补正后 17.2，两侧认可"],
  ],
  review: [
    [11, "已确认", false, false, "图420", "共边核对单（一）：北坡 17.0 / 南坡 17.5，待补正", "审查员·苏敏", "REVI-4201", "审查组·苏敏", "共同用地复核", "共同用地复核未完成（2026-11-20 至 2026-12-20），原申请，受理中"],
    [12, "已确认", false, false, "图420", "共边核对单（二）：北坡 17.2 / 南坡 17.5，待办结", "审查员·苏敏", "REVI-4202", "审查组·苏敏", "共同用地复核", "共同用地复核未完成（2026-11-20 至 2026-12-20），由原申请 REVI-4201 转入的再核对，受理中"],
  ],
  report: [
    [11, "草稿", true, false, "图420 北坡通行确认报告", "2026-12-01", "北坡组·陈立", "REPO-0421", "报告组·顾宁", "待定", "事由：J420 共边核对后办理 17.1 米通行确认；原审查 REVI-4202"],
    [12, "已确认", false, false, "图420 共用边测绘成果报告", "2026-11-16", "北坡组·陈立", "REPO-0420", "报告组·顾宁", "原套-17.0/17.5", "按原套出具；原审查 REVI-4201"],
  ],
  handover: [
    [11, "已确认", false, false, "北坡组·陈立", "绘图员·林川", "图420 北坡", "HAND-0420", "北坡组·陈立", "V1", "J420 共边补正材料交绘图员处理"],
  ],
}

export const SEED_ROWS: Record<string, EntryRow[]> = (() => {
  const out: Record<string, EntryRow[]> = {}
  for (const key of Object.keys(FIELD_SETS)) {
    const fields = FIELD_SETS[key]
    const rows = sampleRows(key)
    for (const [id, status, pending, abnormal, ...values] of CASE_ROWS[key] ?? []) {
      const row: EntryRow = { id, status, pending, abnormal }
      fields.forEach((field, index) => { row[field] = values[index] ?? '' })
      rows.push(row)
    }
    out[key] = rows
  }
  return out
})()
