// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { localDay, allSets, performance, volumeText } from './journal.js'
import { validPlan } from './planner.js'
import { esc } from './views.js'
import { reportKey, chronological } from './growth.js'
import { conditionLabel } from './journal.js'

export const regions = ['가슴', '등', '어깨', '팔', '하체', '코어', '기타']
export function regionFor(title) {
  const s = title.replace(/\s/g, '').toLowerCase()
  return (
    [
      /벤치|체스트|푸시업|펙덱|가슴|chest|pushup|팔모으기/,
      /리버스플라이|리어델트|어깨|레터럴|숄더|오버헤드|shoulder|팔옆으로들기/,
      /로우|풀다운|풀업|턱걸이|랫풀|데드리프트|row|pullup/,
      /스쿼트|런지|레그|카프|힙|브리지|어덕션|어브덕션|squat|leg/,
      /삼두|이두|컬|익스텐션|푸시다운|tricep|curl/,
      /플랭크|크런치|토르소|복근|사이드벤드|plank/
    ]
      .map((re, i) => (re.test(s) ? ['가슴', '어깨', '등', '하체', '팔', '코어'][i] : null))
      .find(Boolean) || '기타'
  )
}
const shift = (date, n) => {
  const d = new Date(date + 'T12:00')
  d.setDate(d.getDate() + n)
  return localDay(d)
}
export function weekStart(date) {
  return shift(date, -((new Date(date + 'T12:00').getDay() + 6) % 7))
}
export function overview(sets, workouts, today = localDay(), period = 'week') {
  const start = weekStart(today),
    valid = sets.filter(x => x.date <= today && x.reps > 0),
    week = valid.filter(x => x.date >= start)
  const body = Object.fromEntries(regions.map(k => [k, 0]))
  week.forEach(x => body[regions.includes(x.region) ? x.region : regionFor(x.title)]++)
  const monthly = period === 'month'
  const points = Array.from({ length: 6 }, (_, i) => {
    const date = new Date(today + 'T12:00')
    date.setDate(1)
    date.setMonth(date.getMonth() + i - 5)
    const d = monthly ? localDay(date).slice(0, 7) : shift(start, (i - 5) * 7)
    const rows = valid.filter(x => (monthly ? x.date.startsWith(d) : weekStart(x.date) === d))
    return { label: monthly ? Number(d.slice(5)) + '월' : d.slice(5).replace('-', '/'), ...performance(rows) }
  })
  const best = new Map()
  for (const x of valid) {
    const label = [x.title, x.equipment, x.arm].filter(Boolean).join(' · ')
    if (!best.has(label)) best.set(label, [])
    best.get(label).push(x)
  }
  const records = [...best].map(([name, rows]) => ({ name, ...performance(rows) }))
  const seconds = workouts
    .filter(w => w.end && w.date <= today && w.date >= start)
    .reduce((n, w) => n + w.seconds, 0)
  return {
    summary: performance(week),
    seconds,
    days: new Set(week.map(x => x.date)).size,
    body,
    points,
    records
  }
}
export function trends30(records) {
  const groups = new Map()
  for (const x of records
    .filter(x => x.reps && x.signal !== 'manual' && x.unit !== 'px')
    .sort(chronological)) {
    const key = JSON.stringify([
      reportKey(x),
      conditionLabel(x.log),
      x.measuredSide,
      Object.keys(x.arms || {}).sort()
    ])
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(x)
  }
  const output = []
  for (const list of groups.values()) {
    const a = list.at(-2),
      b = list.at(-1)
    if (!a || (b.exercise === 'highrow' && !Object.keys(b.arms || {}).length)) continue
    const changes = []
    const line = (label, x, y, suffix) => {
      if ([x, y].every(Number.isFinite))
        changes.push(label + ' ' + +x.toFixed(1) + suffix + ' → ' + +y.toFixed(1) + suffix)
    }
    line('평균 이동 폭', a.avgRom, b.avgRom, b.unit || '°')
    line('반복 시간', a.avgTotal, b.avgTotal, '초')
    line('범위 변동계수', a.form?.variation, b.form?.variation, '%')
    line('좌우 폭 차이', a.form?.delta, b.form?.delta, '%')
    const warn = f => (f.level === 'warn' || f.practice) && !/보류|가림|촬영/.test(f.title)
    for (const f of a.findings.filter(warn)) {
      const matches = b.findings.filter(x => x.title === f.title)
      if (matches.some(warn)) changes.push('반복 관찰 · ' + f.title)
      else if (matches.some(x => x.level === 'good')) changes.push('개선 확인 · ' + f.title)
    }
    if (changes.length) output.push({ title: b.title, changes, when: b.when })
  }
  return output.sort((a, b) => b.when - a.when)
}
const shapes = [
  ['가슴', 'M39 42 Q51 36 62 42 L62 60 Q48 64 40 56Z'],
  ['어깨', 'M24 54 Q22 33 41 37 L38 51Z'],
  ['팔', 'M25 56 L37 53 32 79 22 106 14 104 20 77Z'],
  ['코어', 'M41 62 L62 65 62 100 43 94Z'],
  ['하체', 'M41 97 L62 104 59 134 54 177 43 177 40 141 36 112Z']
]
function figure(body, back) {
  const areas = shapes
    .map(([key, path], i) => {
      if (back && i === 0) {
        key = '등'
        path = 'M39 40 L62 36 62 89 44 77Z'
      }
      if (back && i === 3) path = 'M44 80 L62 92 62 100 43 94Z'
      const n = body[key]
      return (
        '<path d="' +
        path +
        '" fill="' +
        (n ? '#bcff36' : '#46515d') +
        '" opacity="' +
        (n ? Math.min(1, 0.35 + n * 0.07) : 1) +
        '"/>'
      )
    })
    .join('')
  return (
    '<svg viewBox="0 0 128 192" role="img" aria-label="' +
    (back ? '후면' : '전면') +
    ' 부위별 세트"><ellipse fill="#5a6470" cx="64" cy="19" rx="13" ry="15"/><path fill="#38424a" d="M55 29H73L77 44H51ZM41 179H54V185H35ZM74 179H87L93 185H74Z"/>' +
    areas +
    '<g transform="translate(128,0) scale(-1,1)">' +
    areas +
    '</g></svg>'
  )
}
export function dashboard30(root, journal, records, start) {
  const data = journal.data()
  const sets = allSets(journal.manual(), records)
  const goal = data.goal || 3
  let period = root.dataset.period || 'week'
  const {
    summary: s,
    seconds,
    days,
    body,
    points,
    records: prs
  } = overview(sets, data.workouts || [], localDay(), period)
  const scale = Math.max(...points.map(x => x.count), 1)
  const trends = trends30(records)
  const gap = regions.slice(0, 6).filter(x => !body[x])
  const plan = journal.plan()
  root.innerHTML =
    '<div class="between"><h2>이번 주 훈련</h2><label>목표 <select aria-label="주간 목표" id="goal30">' +
    Array.from(
      { length: 7 },
      (_, i) =>
        '<option value="' +
        (i + 1) +
        '" ' +
        (i + 1 === goal ? 'selected' : '') +
        '>' +
        (i + 1) +
        '일</option>'
    ).join('') +
    '</select></label></div>' +
    '<strong>' +
    days +
    ' / ' +
    goal +
    '일 · ' +
    Math.round((100 * days) / goal) +
    '%</strong><progress value="' +
    days +
    '" max="' +
    goal +
    '"></progress>' +
    '<div class="summary30"><span>완료 세션<b>' +
    Math.floor(seconds / 60) +
    '분 ' +
    (seconds % 60) +
    '초</b></span><span>전체 세트<b>' +
    s.count +
    '세트</b></span><span>중량 × 횟수<b>' +
    volumeText(s.volume) +
    '</b></span></div>' +
    '<div class="body30"><div>' +
    figure(body, false) +
    figure(body, true) +
    '</div><div>' +
    Object.entries(body)
      .map(([k, n]) => '<div class="between"><small>' + k + '</small><b>' + n + ' 세트</b></div>')
      .join('') +
    '</div></div><small>월요일부터 오늘까지 · 운동별 대표 부위 한 곳을 집계합니다. 밝을수록 세트가 많습니다. 근육 활성도 측정값은 아닙니다.</small>' +
    '<div class="between"><b>세트 추이</b><button id="period30">' +
    (period === 'week' ? '월별 보기' : '주별 보기') +
    '</button></div><div class="bars30">' +
    points
      .map(
        x =>
          '<div><b>' +
          x.count +
          '</b><i style="height:' +
          Math.max(2, Math.round((84 * x.count) / scale)) +
          'px"></i><small>' +
          x.label +
          '</small></div>'
      )
      .join('') +
    '</div>' +
    '<details><summary>개인 최고 기록 · 전체 기간</summary>' +
    (prs
      .map(
        x => '<p>' + esc(x.name) + '<br>최고 중량 ' + volumeText(x.peak) + ' · 최다 ' + x.bestReps + '회</p>'
      )
      .join('') || '<p>운동 일지에 첫 세트를 기록하세요.</p>') +
    '</details>' +
    '<details><summary>자세 변화 · 같은 조건의 최근 두 기록</summary>' +
    (trends
      .map(x => '<p><b>' + esc(x.title) + '</b><br>' + x.changes.map(esc).join('<br>') + '</p>')
      .join('') || '<p>같은 운동과 촬영 조건의 분석 기록이 두 개 이상 필요합니다.</p>') +
    '<small>범위 변동계수가 작을수록 반복 간 차이가 작습니다. 가려진 관절이나 다른 조건은 비교에서 제외합니다.</small></details>' +
    '<div class="nextCue"><b>다음 운동 고르기</b><span>' +
    (gap.length ? '이번 주 기록이 없는 부위 · ' + gap.join(', ') : '모든 주요 부위에 기록이 있습니다.') +
    '</span><small>' +
    (validPlan(plan) ? '저장한 계획이나 ' : '') +
    '사용할 수 있는 기구와 시간에 맞춰 추천받으세요.</small></div><button id="recommend30">오늘 운동 구성하기</button>'
  root.querySelector('#period30').onclick = () => {
    root.dataset.period = period === 'week' ? 'month' : 'week'
    dashboard30(root, journal, records, start)
  }
  root.querySelector('#goal30').onchange = e => {
    if (!journal.patch({ goal: +e.target.value })) e.target.value = goal
  }
  root.querySelector('#recommend30').onclick = start
}
