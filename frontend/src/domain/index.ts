import { MODULE_BY_KEY } from '@/data/modules'
import type { EntryRow } from '@/data/types'

/**
 * 模块的登记校验与动作流转直接取自模块元数据，避免 18 份完全相同的领域文件
 * 都被打进首载脚本。各模块的统计函数仍在 src/domain/<模块>.ts 单独维护。
 */
export function domainFor(key: string) {
  const meta = MODULE_BY_KEY.get(key)
  if (!meta) throw new Error(`没有登记名为 ${key} 的本地领域模块`)
  return {
    validate: (values: Record<string, string>) =>
      meta.fields.slice(0, 3).filter((field) => !values[field]?.trim()),
    actionTarget: (action: string) => meta.actionTargets[action],
    domainSnapshot: (rows: EntryRow[]) => ({
      module: key,
      entity: meta.entity,
      artifact: `${meta.entity}状态记录`,
      count: rows.length,
      abnormal: rows.filter((row) => row.abnormal).length,
      byStatus: Object.fromEntries(
        meta.statuses.map((status) => [status, rows.filter((row) => row.status === status).length]),
      ),
    }),
  }
}