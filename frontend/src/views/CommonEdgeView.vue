<template>
  <section class="page common-edge" data-testid="common-edge-view">
    <header class="page-head">
      <div>
        <h2>共有边核对（对照视图）</h2>
        <p class="page-desc">
          同一条共享界址由两侧经办人分别上报实测。补正必须说明更正哪条记录、对侧依据是什么；办结后才落成一套双方签认的读数。
        </p>
      </div>
      <div class="page-actions">
        <button class="btn" type="button" data-testid="edge-back" @click="emit('back')">返回内业审查</button>
        <button class="btn ghost" type="button" data-testid="edge-refresh" @click="reload">刷新台账</button>
      </div>
    </header>

    <p class="status-legend">
      <span class="legend-item" data-testid="edge-scope">共同用地复核：{{ scopeNote }}</span>
      <span class="legend-item">要求通行宽度：{{ requiredPassage.toFixed(1) }} 米</span>
      <span class="legend-item" data-testid="edge-opened-from">从原申请 {{ openedFrom }} 打开</span>
    </p>

    <section class="edge-sheet">
      <h3 class="edge-title">核对单 <code>{{ reviewCode }}</code> · 共边 <code>{{ edge }}</code></h3>
      <p class="edge-note">{{ sheetNote }}</p>

      <div class="edge-sets" data-testid="edge-sets">
        <article
          v-for="set in sets"
          :key="set.id"
          class="edge-set"
          :class="{ effective: effectiveSet?.id === set.id }"
          :data-testid="`edge-set-${set.id}`"
        >
          <header class="edge-set-head">
            <strong>{{ set.label }}</strong>
            <span class="flow-badge" :class="set.supportsPassage ? 'all-linked' : 'partial-linked'">
              {{ set.supportsPassage ? '可办结 17.1 米通行' : '只能受理旧界线复核' }}
            </span>
          </header>
          <dl class="edge-reading">
            <dt>北坡实测</dt>
            <dd data-testid="edge-north-value">
              {{ set.north.value.toFixed(1) }} 米
              <span class="output-meta">{{ set.north.code }} · {{ set.north.operator }} · {{ set.north.signed ? '已签认' : '未签认' }}</span>
            </dd>
            <dt>南坡实测</dt>
            <dd data-testid="edge-south-value">
              {{ set.south.value.toFixed(1) }} 米
              <span class="output-meta">{{ set.south.code }} · {{ set.south.operator }} · {{ set.south.signed ? '已签认' : '未签认' }}</span>
            </dd>
          </dl>
          <p class="flow-desc">{{ set.north.note }}；{{ set.south.note }}</p>
        </article>
      </div>

      <p v-if="differences.length" class="edge-diff" data-testid="edge-diff">
        当前差异：{{ differences.map((item) => `${item.side} ${item.current.toFixed(1)} 米、对侧 ${item.other.toFixed(1)} 米（${item.code}）`).join('；') }}
      </p>

      <div v-if="effective" class="edge-closure" data-testid="edge-effective">
        本核对单已办结：采用北坡 {{ effective.northValue.toFixed(1) }} 米（{{ effective.northCode }}）、南坡
        {{ effective.southValue.toFixed(1) }} 米（{{ effective.southCode }}）；{{ effective.outcome }}。
      </div>
      <div v-else class="edge-pending" data-testid="edge-not-passed">
        本核对单尚未办结，不能标记为已通过。
      </div>
    </section>

    <section class="edge-form" data-testid="edge-continue">
      <h3 class="edge-title">绘图员继续办理</h3>
      <p class="edge-note">
        绘图员发出的是这个共边编号的再核对；此处只提交共边编号，不预先选报告采用哪一轮材料。
      </p>
      <form class="analysis-form" @submit.prevent="continueCorrection">
        <label>
          共边编号
          <input v-model="continueEdge" data-testid="edge-input-code" />
        </label>
        <button class="btn primary" type="submit" data-testid="edge-submit-continue" :disabled="busy">
          继续补正
        </button>
      </form>
      <p v-if="message" class="edge-message" :class="{ error: failed }" data-testid="edge-message">{{ message }}</p>
    </section>

    <section v-if="resumed" class="edge-form" data-testid="edge-close-form">
      <h3 class="edge-title">待办结补正 <code>{{ pendingEdge }}</code></h3>
      <p class="edge-note" data-testid="edge-correction-detail">
        {{ pendingCorrectionInfo }}
      </p>
      <form class="analysis-form" @submit.prevent="submitClose">
        <label>
          采用北坡读数
          <select v-model="closeNorth" data-testid="edge-close-north">
            <option value="">按实际采用选择…</option>
            <option v-for="side in northSideOptions" :key="side.code" :value="side.code">
              {{ side.code }} · {{ side.value.toFixed(1) }} 米
            </option>
          </select>
        </label>
        <label>
          采用南坡读数
          <select v-model="closeSouth" data-testid="edge-close-south">
            <option value="">按实际采用选择…</option>
            <option v-for="side in southSideOptions" :key="side.code" :value="side.code">
              {{ side.code }} · {{ side.value.toFixed(1) }} 米
            </option>
          </select>
        </label>
        <button class="btn primary" type="submit" data-testid="edge-submit-close" :disabled="busy">
          办结本次补正
        </button>
      </form>
      <p class="edge-note">
        两个版本都符合本次共同用地复核的受理资格；办结时按实际采用的一套读数落定，已办结历史不改写。
      </p>
    </section>

    <section class="edge-report" data-testid="edge-report">
      <h3 class="edge-title">测绘报告采用情况</h3>
      <p v-if="applicable.closure" class="edge-note" data-testid="edge-report-usage">
        {{ applicable.message }}。{{ usageNote }}
      </p>
      <p v-else class="edge-note error" data-testid="edge-report-blocked">{{ applicable.message }}</p>
      <p class="edge-note" data-testid="edge-report-link">
        对应报告 REVI-4202 的办结结果可被提交时真正采用；历史办结记录 {{ closureCount }} 条只追加、不改写。
      </p>
      <div class="analysis-form">
        <label>
          报告编号
          <input v-model="reportCode" data-testid="edge-report-code" />
        </label>
        <button class="btn primary" type="button" data-testid="edge-adopt-report" :disabled="busy" @click="adoptReport">
          报告提交时采用
        </button>
      </div>
      <ul class="edge-audit" data-testid="edge-audit">
        <li v-for="item in adoptions" :key="item.id">
          报告 {{ item.reportCode }} 采用 {{ item.reviewCode }}：北坡 {{ item.northValue.toFixed(1) }} 米（{{ item.northCode }}）、南坡
          {{ item.southValue.toFixed(1) }} 米（{{ item.southCode }}），用途：{{ item.purpose }}。
        </li>
        <li v-if="!adoptions.length" class="edge-note">尚无报告采用记录。</li>
      </ul>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'
import {
  closeCorrection,
  edgeDifferences,
  edgeSets,
  effectiveClosure,
  ledger,
  openReviewSheet,
  pendingCorrection,
  reportApplicable,
  REQUIRED_PASSAGE,
  resumeCorrection,
  adoptForReport,
  edgeAudit,
} from '@/domain/common-edge'
import type { Correction, EdgeSet } from '@/domain/common-edge'

const props = defineProps<{ reviewCode: string }>()
const emit = defineEmits<{ back: [] }>()

const requiredPassage = REQUIRED_PASSAGE
const reviewCode = computed(() => props.reviewCode || 'REVI-4202')
const edge = 'J420'
const sheet = ref<ReturnType<typeof openReviewSheet> | null>(null)
// 台账不是响应式对象；每次读写后递增，让派生的对照信息重新计算。
const version = ref(0)
const message = ref('')
const failed = ref(false)
const busy = ref(false)
const resumed = ref(false)
const continueEdge = ref(edge)
const closeNorth = ref('')
const closeSouth = ref('')
const reportCode = ref('REPO-0421')
const adoptionMessage = ref('')

const openedFrom = computed(() => (sheet.value?.ok ? sheet.value.sheet.openedFrom : 'REVI-4201'))
const sets = computed<EdgeSet[]>(() => (sheet.value?.ok ? sheet.value.sheet.sets : edgeSets(edge)))
const differences = computed(() => edgeDifferences(edge))
const pending = computed<Correction | null>(() => {
  version.value
  return sheet.value?.ok ? sheet.value.sheet.pendingCorrection : pendingCorrection(edge)
})
const pendingEdge = computed(() => pending.value?.edge ?? edge)
const effective = computed(() => {
  version.value
  return sheet.value?.ok ? sheet.value.sheet.effective : effectiveClosure(edge)
})
const applicable = computed(() => {
  version.value
  return reportApplicable(edge)
})
const closureCount = computed(() => {
  version.value
  return ledger().closures.length
})
const adoptions = computed(() => {
  version.value
  return edgeAudit(edge).adoptions
})
const effectiveSet = computed(() => {
  const closure = effective.value
  if (!closure) return null
  return (
    sets.value.find(
      (set) => set.north.value === closure.northValue && set.south.value === closure.southValue,
    ) ?? null
  )
})

const pendingCorrectionInfo = computed(() => {
  const item = pending.value
  if (!item) return '本轮还没有可办结的共边核对，请从原单找到当前差异继续办理。'
  return (
    `${item.side}经办人 ${item.operator} 更正记录 ${item.targetCode} 为 ${item.requestedValue.toFixed(1)} 米；` +
    `对侧已确认的依据是 ${item.counterpartCode}。`
  )
})

function sideOptions(side: '北坡' | '南坡'): { code: string; value: number }[] {
  const rows: EntryRow[] = listRows('boundary').filter((row) => row.status === '已确认')
  return rows
    .filter((row) => (String(row['相邻宗地']).includes('北坡') ? '南坡' : '北坡') === side)
    .filter((row) => String(row['附注']).startsWith('共边'))
    .map((row) => ({ code: String(row['登记编号']), value: parseFloat(String(row['边长距离'])) }))
    .sort((a, b) => a.code.localeCompare(b.code))
}
const northSideOptions = computed(() => sideOptions('北坡'))
const southSideOptions = computed(() => sideOptions('南坡'))

const scopeNote = computed(() => {
  const review = listRows('review').find((row) => String(row['登记编号']) === reviewCode.value)
  return review ? String(review['附注']) : '未找到核对单'
})

const sheetNote = computed(() => {
  if (!sheet.value) return '正在读取核对单…'
  if (!sheet.value.ok) return sheet.value.message
  return `由 ${sheet.value.sheet.openedFrom} 原申请转入；本核对单对照 ${sets.value.length} 套已签认读数。`
})

const usageNote = computed(() => {
  const closure = applicable.value.closure
  if (!closure) return ''
  return closure.passageWidth >= REQUIRED_PASSAGE
    ? '采用新套，当前需要 17.1 米通行的确认可以在报告中办结。'
    : '采用原套，测绘报告只能继续受理旧界线复核，17.1 米通行确认办结不了。'
})

function reload() {
  sheet.value = openReviewSheet(reviewCode.value)
  version.value += 1
}

function continueCorrection() {
  busy.value = true
  message.value = ''
  failed.value = false
  try {
    const result = resumeCorrection(continueEdge.value, reviewCode.value)
    failed.value = !result.ok
    message.value = result.message
    if (result.ok) {
      resumed.value = true
      closeNorth.value = ''
      closeSouth.value = ''
      reload()
    }
  } catch (error) {
    message.value = error instanceof Error ? error.message : '继续补正失败'
    failed.value = true
  } finally {
    busy.value = false
  }
}

function submitClose() {
  busy.value = true
  message.value = ''
  failed.value = false
  try {
    const latest = pending.value
    if (!latest) throw new Error('本轮还没有可办结的共边核对，请从原单找到当前差异继续办理')
    if (!closeNorth.value || !closeSouth.value) {
      throw new Error('办结时才按实际采用的一套读数选择北坡与南坡记录')
    }
    const result = closeCorrection({
      correctionId: latest.id,
      northCode: closeNorth.value,
      southCode: closeSouth.value,
    })
    failed.value = !result.ok
    message.value = result.ok ? `${result.message}。${result.nextStep ?? ''}` : result.message
    if (result.ok) {
      resumed.value = false
      closeNorth.value = ''
      closeSouth.value = ''
      reload()
    }
  } catch (error) {
    message.value = error instanceof Error ? error.message : '办结失败'
    failed.value = true
  } finally {
    busy.value = false
  }
}

function adoptReport() {
  busy.value = true
  message.value = ''
  failed.value = false
  try {
    const result = adoptForReport(reportCode.value, edge)
    failed.value = !result.ok
    adoptionMessage.value = result.message
    message.value = result.message
    version.value += 1
  } catch (error) {
    message.value = error instanceof Error ? error.message : '报告采用失败'
    failed.value = true
  } finally {
    busy.value = false
  }
}

onMounted(reload)
</script>
