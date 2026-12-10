import type { EdgeLedger } from '@/domain/common-edge'

// 共边补正台账：与模块记录分开存放，办结结果只追加、不覆盖历史。
// 只有打开「共有边核对」视图时才加载这份数据。
export const SEED_EDGE_LEDGER: EdgeLedger = {
  corrections: [
    {
      id: 1,
      edge: "J420",
      originReviewCode: "REVI-4201",
      recheckReviewCode: "REVI-4202",
      operator: "北坡组·陈立",
      side: "北坡",
      targetCode: "BOUN-4201",
      counterpartCode: "BOUN-4203",
      requestedValue: 17.2,
      note: "北坡原测 17.0 与对侧南坡 17.5 相差 0.5 米；北坡复测补正为 17.2，对侧复测 BOUN-4203 确认仍为 17.5",
      status: "待办结",
      createdAt: "2026-11-21",
      closedAt: "",
    },
  ],
  closures: [],
}
