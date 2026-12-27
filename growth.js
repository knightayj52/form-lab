// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { conditionLabel, performance as totalsFor, volumeText } from './journal.js'
import { mission } from './personal.js'
import { esc, groupKey, trendHtml } from './views.js'
import { checks, focusOf, patternOf, patternConfig } from './patterns.js'
import { signals, cameraOf, views } from './profiles.js'
import { avg } from './engine.js'
import { exampleFrame } from './examples.js'
import { describe, cycles, summarize } from './motion.js'
import { coach } from './coach.js'
import { keyOf } from './store.js'

export const reportKey = s => JSON.stringify([groupKey(s), s.unit || ''])
export const reportGroups = list => [...new Map(list.map(s => [reportKey(s), s])).values()]
export const chronological = (a, b) =>
  a.when - b.when ||
  String(a.saved).localeCompare(String(b.saved)) ||
  String(a.key).localeCompare(String(b.key))
export const dayLabel = t =>
  new Date(t).toLocaleDateString('ko-KR', { year: 'numeric', month: 'numeric', day: 'numeric' })
export const groupLabel = s =>
  [
    s.title,
    s.exercise === 'custom' && (patternOf(s)?.label || '자유 분석'),
    s.signal === 'pull' ? '손목 세로' : signals[s.signal],
    s.exercise === 'custom' && checks[focusOf(s)],
    views[cameraOf(s)],
    s.unit === '%' ? '몸통 대비 %' : s.unit === 'px' ? '픽셀' : ''
  ]
    .filter(Boolean)
    .join(' · ')
export function compatible(list, selected) {
  return list.filter(s => s.reps > 0 && reportKey(s) === reportKey(selected)).sort(chronological)
}
const dayOffset = (now, offset) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset).getTime()
const totals = list => ({
  days: new Set(list.map(s => dayOffset(new Date(s.when), 0))).size,
  sets: list.length,
  reps: list.reduce((v, s) => v + s.reps, 0)
})
const number = (x, d) => String(+x.toFixed(d))
export function change(a, b, unit, d = 1) {
  if (![a, b].every(Number.isFinite)) return '측정 보류'
  const delta = +(+number(b, d) - Number(number(a, d))).toFixed(d)
  return (
    number(a, d) +
    unit +
    ' → ' +
    number(b, d) +
    unit +
    ' (' +
    (delta === 0 ? '같음' : (delta > 0 ? '+' : '') + delta + (unit === '%' ? '%p' : unit)) +
    ')'
  )
}
const judged = s => s.counts.good + s.counts.warn > 0
export function observations(list) {
  const latest = list.at(-1)
  if (!latest) return []
  const titles = (s, level) => new Set(s.findings.filter(f => f.level === level).map(f => f.title))
  const warnings = latest.findings.filter(f => f.level === 'warn')
  const tip = warnings[0] || latest.findings.find(f => f.level === 'info') || latest.findings[0]
  const notes = []
  if (list.length > 1) {
    const previous = list[0]
    if (latest.exercise === 'highrow')
      notes.push('세트 평균은 모든 팔을 포함합니다. 반복 비교에서는 같은 팔을 선택하세요.')
    notes.push(
      judged(previous) && judged(latest)
        ? '고칠 점 ' + change(previous.counts.warn, latest.counts.warn, '개', 0)
        : '판정 자료가 부족해 고칠 점 개수 비교를 보류합니다.'
    )
    const initial = titles(previous, 'warn')
    const current = titles(latest, 'warn')
    const improved = [...titles(latest, 'good')].filter(title => initial.has(title) && !current.has(title))
    const changed = [...titles(previous, 'good')].filter(title => current.has(title))
    if (improved.length) notes.push('고칠 점에서 좋아요로 바뀐 항목 · ' + improved.join(', '))
    if (changed.length) notes.push('좋아요에서 고칠 점으로 바뀐 항목 · ' + changed.join(', '))
    for (const title of current) {
      const n = list.filter(s =>
        s.findings.some(item => item.level === 'warn' && item.title === title)
      ).length
      if (n > 1) notes.push('반복된 피드백 · ' + title + ' (' + list.length + '세트 중 ' + n + '세트)')
    }
  }
  if (tip)
    notes.push(
      (tip.level === 'good' ? '유지할 점' : tip.level === 'warn' ? '다음 세트에서 확인할 점' : '측정 참고') +
        ' · ' +
        tip.title +
        ' — ' +
        tip.text
    )
  else notes.push('다음 촬영에서도 시작과 복귀가 모두 보이게 해 주세요.')
  return notes
}
export function growthReport(records, selected, days = 0, now = new Date()) {
  const matches = compatible(records, selected)
  const start = dayOffset(now, 1 - days),
    end = dayOffset(now, 1)
  const list = days ? matches.filter(s => s.when >= start && s.when < end) : matches
  const prior = days
    ? totals(matches.filter(s => s.when >= dayOffset(now, 1 - 2 * days) && s.when < start))
    : null
  const activity = totals(list),
    first = list[0],
    last = list.at(-1)
  const period = days ? dayLabel(start) + ' ~ ' + dayLabel(now) : '전체 기간'
  const changes = [],
    notes = observations(list)
  const chart = list.map(s =>
    s.measuredSide != null && last.measuredSide != null && s.measuredSide !== last.measuredSide
      ? { ...s, avgRom: null }
      : s
  )
  if (list.length > 1) {
    changes.push(
      '반복 수 ' + change(first.reps, last.reps, '회', 0),
      '평균 반복 시간 ' + change(first.avgTotal, last.avgTotal, '초', 2)
    )
    if (['°', '%'].includes(last.unit) && last.signal !== 'manual') {
      const mismatch =
        first.measuredSide != null && last.measuredSide != null && first.measuredSide !== last.measuredSide
      changes.push(
        (last.unit === '%' ? '평균 이동 폭 ' : '평균 가동범위 ') +
          (mismatch ? '측정한 쪽이 달라 비교 보류' : change(first.avgRom, last.avgRom, last.unit))
      )
    }
  }
  const logs = list.filter(x => x.log).map(x => x.log)
  if (logs.length) {
    const total = totalsFor(logs)
    notes.push(
      '세트 연결 ' +
        logs.length +
        '건 · 중량 입력 ' +
        total.weighted +
        '건 · 운동량 ' +
        volumeText(total.volume)
    )
    const weighted = list.filter(s => s.log?.kg != null)
    const a = weighted[0],
      b = weighted.at(-1)
    if (weighted.length > 1) {
      notes.push('입력 중량 ' + change(a.log.kg, b.log.kg, 'kg', 2))
      if (conditionLabel(a.log) !== conditionLabel(b.log))
        notes.push('기구 또는 수행 조건이 달라 중량별 범위 비교를 보류합니다.')
      else if (
        a.log.kg !== b.log.kg &&
        a.avgRom > 0 &&
        Number.isFinite(b.avgRom) &&
        a.measuredSide === b.measuredSide &&
        ['°', '%'].includes(b.unit)
      )
        notes.push(
          '중량 기록 두 건의 평균 범위 변화 ' +
            number(100 * (b.avgRom / a.avgRom - 1), 1) +
            '% · 중량이 원인인지는 판단할 수 없습니다.'
        )
    }
  }
  if (list.length > 1) {
    const prior = list
      .slice(0, -1)
      .reverse()
      .find(s => conditionLabel(s.log) === conditionLabel(last.log) && s.measuredSide === last.measuredSide)
    notes.push(...mission(prior, last).filter(t => t.startsWith('지난 미션')))
    if (conditionLabel(first.log) !== conditionLabel(last.log))
      notes.unshift('첫 세트와 최근 세트의 기구·자세·지지 조건이 다릅니다. 변화 해석에 주의하세요.')
  }
  for (const name of ['왼팔', '오른팔', '양팔']) {
    const arm = list.map(s => s.arms?.[name]).filter(Boolean)
    if (arm.length > 1)
      notes.push(
        name +
          ' · 평균 이동 폭 ' +
          change(arm[0].rom, arm.at(-1).rom, '%') +
          ' · 시간 ' +
          change(arm[0].total, arm.at(-1).total, '초', 2)
      )
  }
  const caution = [
    cameraOf(selected) === 'unknown' ? '촬영 방향이 미지정입니다. 같은 각도인지 확인하세요.' : '',
    selected.unit === '%' ? '이동 폭은 몸통 길이가 100%입니다.' : '',
    '일지 운동일 또는 파일 날짜 기준이며 반복을 표시한 기록만 포함합니다. 좌우·중량·촬영 거리를 맞춰 보세요. 수치 변화만으로 자세 향상을 판단할 수 없습니다.'
  ]
    .filter(Boolean)
    .join(' ')
  const dates =
    list.length > 1
      ? '첫 기록 ' + dayLabel(first.when) + ' → 최근 ' + dayLabel(last.when)
      : list.length
        ? '첫 기록 ' + dayLabel(first.when) + ' · 한 세트를 더 분석하면 비교할 수 있어요.'
        : '해당 기간에 반복이 있는 기록이 없습니다.'
  const previous = prior
    ? '직전 ' + days + '일 · ' + prior.days + '일 운동 · ' + prior.sets + '세트 · ' + prior.reps + '회'
    : ''
  const text = [
    'FORM LAB · 운동 성장 리포트',
    groupLabel(selected),
    period,
    activity.days + '일 운동 · ' + activity.sets + '세트 · ' + activity.reps + '회',
    previous,
    dates,
    ...changes,
    ...notes,
    caution,
    '',
    '세트별 기록',
    ...list.map(s =>
      [
        dayLabel(s.when),
        ...(s.log
          ? [
              conditionLabel(s.log),
              volumeText(s.log.kg),
              'RPE ' + (s.log.rpe ?? '—'),
              'RIR ' + (s.log.rir ?? '—')
            ]
          : []),
        s.reps + '회',
        Number.isFinite(s.avgTotal) ? number(s.avgTotal, 2) + '초' : '시간 미측정',
        Number.isFinite(s.avgRom) && ['°', '%'].includes(s.unit)
          ? number(s.avgRom, 1) + s.unit
          : '범위 미측정'
      ].join(' · ')
    )
  ].join('\n')
  return { list, chart, activity, prior, changes, notes, period, previous, dates, caution, text }
}
export function trends(records, selected = records[0], days = 0, report) {
  const groups = reportGroups(records)
  if (!groups.length)
    return '<p>영상 분석을 마치면 같은 운동을 한 날과 반복 수, 자세 변화를 확인할 수 있어요.</p><button class="wide" id="growthStart">첫 분석 시작</button>'
  const r = report || growthReport(records, selected, days)
  const pick =
    '<select id="growthFilter" aria-label="운동과 측정 기준">' +
    groups
      .map(
        (s, i) =>
          '<option value="' +
          i +
          '" ' +
          (reportKey(s) === reportKey(selected) ? 'selected' : '') +
          '>' +
          esc(groupLabel(s)) +
          '</option>'
      )
      .join('') +
    '</select>'
  const tabs =
    '<div class="reportTabs">' +
    [7, 30, 90, 0]
      .map(
        n =>
          '<button data-days="' +
          n +
          '" aria-pressed="' +
          (days === n) +
          '">' +
          (n ? n + '일' : '전체') +
          '</button>'
      )
      .join('') +
    '</div>'
  const header = pick + tabs + '<small>' + esc(r.period) + '</small>'
  if (!r.list.length) return header + '<p>' + esc(r.dates) + ' 기간을 바꾸거나 반복 구간을 확인해 주세요.</p>'
  const stats =
    '<div class="reportStats">' +
    [
      ['운동일', r.activity.days + '일'],
      ['분석 세트', r.activity.sets + '개'],
      ['총 반복', r.activity.reps + '회']
    ]
      .map(([k, v]) => '<div><small>' + k + '</small><strong>' + v + '</strong></div>')
      .join('') +
    '</div>'
  const lines = a => a.map(v => '<p>' + esc(v) + '</p>').join('')
  return (
    header +
    stats +
    '<small>' +
    esc(r.previous) +
    '</small><div class="reportChange"><small>' +
    esc(r.dates) +
    '</small>' +
    lines(r.changes) +
    '</div>' +
    (r.list.length > 1
      ? '<button class="cta wide" id="growthCompare">이전·현재 영상 비교</button>' +
        trendHtml(r.chart, selected)
      : '') +
    '<div class="reportNotes"><h3>최근 세트 피드백</h3>' +
    lines(r.notes) +
    '</div><small>' +
    esc(r.caution) +
    '</small><div class="logActions"><button id="reportPdf">PDF 저장</button><button id="reportSave">텍스트 저장</button></div>'
  )
}

// 예시는 실제 검출과 피드백 경로를 거치며 저장소로 보내지 않는다.
export function exampleSets(now = new Date()) {
  return [12, 5, 0]
    .map((offset, i) => {
      const speed = [1.15, 1.08, 1][i]
      const frames = Array.from({ length: 175 }, (_, j) => {
        const t = j / 12,
          u = t * speed
        return { t, p: exampleFrame(i === 2 && u >= 9.5 && u < 12.5 ? u - 3 : u, 'row').p }
      })
      const id = { duration: 14.5, width: 960, height: 540, size: 0, digest: 'progress-example-' + i }
      const record = {
        version: 'form-lab/0.8',
        id,
        exercise: 'custom',
        customName: '당기기 예시',
        camera: 'side',
        ...patternConfig('row'),
        lo: 0,
        hi: 14.5,
        side: 0,
        frames
      }
      const { rows, key, base } = describe(record)
      record.reps = cycles(rows, key, record.direction, id.height, 'row').reps
      const stats = record.reps.map(r => summarize(rows, r, key))
      const { counts, findings } = coach({ ...record, stats, base, resolved: key })
      const when = dayOffset(now, -offset)
      const summary = {
        key: keyOf(id),
        when,
        saved: new Date(when).toISOString(),
        title: record.customName,
        log: {
          kg: 30 + 5 * i,
          reps: stats.length,
          rpe: 6 + i,
          rir: 4 - i,
          equipment: '머신',
          posture: '앉아서',
          support: '가슴 지지',
          date: new Date(when).toDateString()
        },
        name: '모의 관절 예시',
        exercise: 'custom',
        pattern: 'row',
        focus: 'auto',
        camera: 'side',
        signal: key,
        unit: '°',
        measuredSide: base,
        reps: stats.length,
        avgTotal: avg(stats.map(s => s.total)),
        avgRom: avg(stats.map(s => s.rom).filter(Number.isFinite)),
        counts,
        findings
      }
      return { summary, record }
    })
    .reverse()
}
