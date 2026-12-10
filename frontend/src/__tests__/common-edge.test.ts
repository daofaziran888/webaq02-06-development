// @ts-nocheck
/**
 * 共有边核对（图420 J420）业务断言：
 * 两侧实测分列、补正说明、办结两套读数、报告采用与历史不改写。
 */
import { beforeEach, describe, expect, it } from 'vitest'

import { SEED_ROWS } from '../data/seed'
import { allRows, saveRows } from '../data/local-store'
import {
  adoptForReport,
  closeCorrection,
  edgeDifferences,
  edgeSets,
  effectiveClosure,
  issueCorrection,
  ledger,
  openReviewSheet,
  pendingCorrection,
  reportAdoptable,
  reportApplicable,
  resetLedger,
  resumeCorrection,
} from '../domain/common-edge'
import { executeAllFlows } from '../domain/cross-module'

function resetAll() {
  const rows = allRows()
  for (const key of Object.keys(SEED_ROWS)) saveRows(key, JSON.parse(JSON.stringify(SEED_ROWS[key])))
  resetLedger()
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem('survey-field-desk:report-adoptions')
  }
  void rows
}

beforeEach(resetAll)

describe('共有边对照视图', () => {
  it('原套与新套分别列出北坡、南坡实测', () => {
    const sets = edgeSets('J420')
    expect(sets.map((set) => set.label)).toEqual(['原套', '新套'])
    const original = sets[0]
    expect(original.north.side).toBe('北坡')
    expect(original.north.value).toBe(17.0)
    expect(original.north.code).toBe('BOUN-4201')
    expect(original.south.side).toBe('南坡')
    expect(original.south.value).toBe(17.5)
    expect(original.south.code).toBe('BOUN-4202')
    expect(original.supportsPassage).toBe(false)

    const retest = sets[1]
    expect(retest.north.value).toBe(17.2)
    expect(retest.north.code).toBe('BOUN-4204')
    expect(retest.south.value).toBe(17.5)
    expect(retest.south.code).toBe('BOUN-4203')
    expect(retest.supportsPassage).toBe(true)
  })

  it('跨模块分析对图420 核对单列出四条共有边读数', () => {
    const flow = executeAllFlows().find((item) => item.id === 'boundary_review_check')!
    const review4201 = flow.outputs.find((o) => o.targetId === 11)!
    expect(review4201).toBeTruthy()
    expect(review4201.summary).toContain('核对界址 4 条')
    expect(review4201.summary).toContain('17.0')
    expect(review4201.summary).toContain('17.5')
    expect(review4201.summary).toContain('17.2')
  })

  it('两个核对单都在本次共同用地复核有效范围内，可再次打开', () => {
    for (const code of ['REVI-4201', 'REVI-4202']) {
      const opened = openReviewSheet(code)
      expect(opened.ok).toBe(true)
    }
    const recheck = openReviewSheet('REVI-4202')
    expect(recheck.sheet.openedFrom).toBe('REVI-4201')
    expect(recheck.sheet.effective).toBeNull()
  })

  it('未办结时不能误标为已通过', () => {
    const opened = openReviewSheet('REVI-4202')
    expect(opened.sheet.effective).toBeNull()
    expect(opened.sheet.pendingCorrection).toBeTruthy()
  })
})

describe('从对照视图发起补正', () => {
  it('补正说明更正哪条记录、对侧依据是什么', () => {
    // 从没有预置补正的台账发起，验证补正本身的说明要素
    resetLedger({ corrections: [], closures: [] })
    const result = issueCorrection({
      reviewCode: 'REVI-4202',
      edge: 'J420',
      targetCode: 'BOUN-4201',
      counterpartCode: 'BOUN-4203',
      requestedValue: 17.2,
      operator: '北坡组·陈立',
      side: '北坡',
      note: '',
    })
    expect(result.ok).toBe(true)
    expect(result.correction.targetCode).toBe('BOUN-4201')
    expect(result.correction.counterpartCode).toBe('BOUN-4203')
    expect(result.correction.side).toBe('北坡')
    expect(result.message).toContain('BOUN-4201')
    expect(result.correction.note).toContain('BOUN-4203')
  })

  it('对侧依据必须来自另一侧且已签认', () => {
    const wrongSide = issueCorrection({
      reviewCode: 'REVI-4202',
      edge: 'J420',
      targetCode: 'BOUN-4201',
      counterpartCode: 'BOUN-4204',
      requestedValue: 17.2,
      operator: '北坡组·陈立',
      side: '北坡',
      note: '',
    })
    expect(wrongSide.ok).toBe(false)
    expect(wrongSide.message).toContain('同一侧')
  })

  it('绘图员只提交共边编号，不预选材料版本', () => {
    const resumed = resumeCorrection('J420', 'REVI-4202')
    expect(resumed.ok).toBe(true)
    // 回到已有待办结补正，没有替报告选任何一轮
    expect(resumed.message).toContain('BOUN-4201')
    expect(ledger().closures.length).toBe(0)
  })
})

describe('办结两套读数', () => {
  it('采用原套 17.0 时报告只能继续受理旧界线复核', () => {
    const close = closeCorrection({ correctionId: 1, northCode: 'BOUN-4201', southCode: 'BOUN-4202' })
    expect(close.ok).toBe(true)
    expect(close.closure.northValue).toBe(17.0)
    expect(close.closure.southValue).toBe(17.5)
    expect(close.closure.passageWidth).toBe(17.0)
    expect(close.closure.outcome).toContain('旧界线')
    expect(close.nextStep).toContain('旧界线')
    const applicable = reportApplicable('J420')
    expect(applicable.ready).toBe(true)
    expect(applicable.closure.northValue).toBe(17.0)
  })

  it('采用新套 17.2 时 17.1 米通行确认可办结', () => {
    const close = closeCorrection({ correctionId: 1, northCode: 'BOUN-4204', southCode: 'BOUN-4203' })
    expect(close.ok).toBe(true)
    expect(close.closure.northValue).toBe(17.2)
    expect(close.closure.southValue).toBe(17.5)
    expect(close.closure.passageWidth).toBe(17.2)
    expect(close.nextStep).toContain('17.1 米通行确认')
  })

  it('报告提交时真正采用已齐结果并查到两侧读数', () => {
    closeCorrection({ correctionId: 1, northCode: 'BOUN-4204', southCode: 'BOUN-4203' })
    const adoptable = reportAdoptable('J420')
    expect(adoptable.ready).toBe(true)
    const adopted = adoptForReport('REPO-0421', 'J420')
    expect(adopted.ok).toBe(true)
    expect(adopted.adoption.northValue).toBe(17.2)
    expect(adopted.adoption.southValue).toBe(17.5)
    expect(adopted.adoption.northCode).toBe('BOUN-4204')
    expect(adopted.adoption.southCode).toBe('BOUN-4203')
    expect(adopted.adoption.purpose).toContain('17.1 米通行确认')
  })

  it('未形成可办结结果时报告拒绝采用', () => {
    const adopted = adoptForReport('REPO-0421', 'J420')
    expect(adopted.ok).toBe(false)
  })
})

describe('历史与误标', () => {
  it('已办结补正不再改写', () => {
    const close = closeCorrection({ correctionId: 1, northCode: 'BOUN-4204', southCode: 'BOUN-4203' })
    expect(close.ok).toBe(true)
    const again = closeCorrection({ correctionId: 1, northCode: 'BOUN-4201', southCode: 'BOUN-4202' })
    expect(again.ok).toBe(false)
    expect(again.message).toContain('历史不再改写')
    expect(effectiveClosure('J420').northValue).toBe(17.2)
  })

  it('未办结的补正不会被当作已通过', () => {
    expect(pendingCorrection('J420')).toBeTruthy()
    expect(effectiveClosure('J420')).toBeNull()
    const applicable = reportApplicable('J420')
    expect(applicable.ready).toBe(false)
    expect(applicable.closure).toBeNull()
  })

  it('本轮未形成可办结核到时，从原单找到当前差异继续办理', () => {
    const diff = edgeDifferences('J420')
    expect(diff.length).toBe(1)
    expect(diff[0].side).toBe('北坡')
    expect(diff[0].current).toBe(17.2)
    expect(diff[0].other).toBe(17.5)
  })
})
