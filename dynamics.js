// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { good, avg, distance } from './engine.js'
import { motionRow, cycles, unit } from './motion.js'
import { signals } from './profiles.js'
import { patterns } from './patterns.js'
import { esc } from './views.js'
import { conditionLabel } from './journal.js'

const num = Number.isFinite
const quant = (a, f) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * f)]
const spread = a => quant(a, 0.9) - quant(a, 0.1)
const mean = a => (a.length ? avg(a) : null)
const keys = ['elbow', 'knee', 'hip', 'shoulder', 'trunk']
const clean = (a, k) => a.map(r => r[k]).filter(num)
const ok = a => a.length >= 5 && !a.some((v, i) => i && v.t - a[i - 1].t > 0.55)
const reliable = (a, k) => {
  const v = a.filter(r => num(r[k]))
  return ok(v) && v.length >= a.length * 0.8
}
// 정적 구간은 같은 쪽의 몸통과 팔·다리가 모두 보이고 기준점에서 이동이 작을 때만 기록한다.
export function steady(frames, side, scale, min = 2) {
  if (!(scale > 0)) return []
  const ids = [11, 13, 15, 23, 25, 27].map(i => i + side)
  const out = []
  let first,
    last,
    n = 0
  function close() {
    if (first && last.t - first.t >= min && n >= 8) {
      const c = (first.t + last.t) / 2
      out.push({ a: first.t, b: c, c, d: c, e: last.t })
    }
    first = last = null
    n = 0
  }
  for (const f of frames) {
    if (!ids.every(i => good(f.p[i]))) {
      close()
      continue
    }
    if (
      first &&
      (f.t - last.t > 0.35 ||
        ids.some(i =>
          [i, i + 1 - 2 * side].some(
            j => good(f.p[j]) && good(first.p[j]) && distance(f.p[j], first.p[j]) > scale * 0.09
          )
        ))
    )
      close()
    first ??= f
    last = f
    n++
  }
  close()
  return out
}
export function sidesOf(pair, k, height, direction = 0, pattern = '') {
  if (
    !['elbow', 'shoulder', 'wristY', 'wristX', 'knee', 'hip', 'footX', 'footY'].includes(k) ||
    !pair.every(a => reliable(a, k))
  )
    return null
  const sets = pair.map(a => cycles(a, k, direction, height, pattern).reps)
  const strong = sets.map(x => x.length)
  const full = pair.map(a => spread(clean(a, k)))
  const events = sets.flatMap((v, side) => v.map(r => ({ ...r, side }))).sort((a, b) => a.c - b.c)
  if (!events.length) return null
  let label = '좌우 혼합',
    delta = null
  const limb = ['knee', 'hip', 'footX', 'footY'].includes(k) ? '다리' : '팔'
  const aligned =
    strong[0] === strong[1] &&
    sets[0].every((x, i) => Math.abs(x.c - sets[1][i].c) <= Math.max(0.2, (x.e - x.a) * 0.16))
  if (aligned) {
    label = '양쪽 동시'
    if (Math.max(...full) > 0) delta = Math.round((100 * Math.abs(full[1] - full[0])) / Math.max(...full))
  } else if (Math.min(...strong) === 0 && Math.min(...full) < 0.22 * Math.max(...full))
    label = (strong[0] ? '왼' : '오른') + limb + ' 중심'
  else if (
    events.length >= 3 &&
    events.every(
      (e, i) =>
        !i || (events[i - 1].side !== e.side && e.c - events[i - 1].c > 0.38 && e.c > events[i - 1].e - 0.18)
    )
  )
    label = '좌우 교대'
  return { label, strong, delta, events }
}
export function formNumbers(stats) {
  const rows = stats.filter(r => r.rom > 0 && r.total > 0 && r.arm !== '미확인')
  if (rows.length < 3 || new Set(rows.map(x => x.arm)).size > 1) return null
  const rom = avg(rows.map(x => x.rom)),
    time = avg(rows.map(x => x.total))
  return {
    variation: Math.round((100 * Math.sqrt(avg(rows.map(x => (x.rom - rom) ** 2)))) / rom),
    time: +time.toFixed(2)
  }
}
export function phases(stats, rows, k) {
  const notes = [],
    segments = []
  if (k === 'manual' || !stats.length) return { notes, segments }
  const rowsByRep = stats.map((r, i) => {
    const a = rows.filter(x => x.t >= r.a && x.t <= r.e)
    if (!(r.rom > 0 && r.total > 0) || r.arm === '미확인' || !reliable(a, k)) return null
    const first = a.find(x => num(x[k]))
    const mid = a.filter(x => num(x[k]) && Math.abs(x.t - r.c) < 0.15)
    if (!mid.length || first.t - r.a > 0.15 || r.e - a.filter(x => num(x[k])).at(-1).t > 0.15) return null
    const change = avg(clean(mid, k)) - first[k]
    if (Math.abs(change) < r.rom * 0.25) return null
    const turn = a.filter(x => Math.abs(x.t - r.c) <= 0.18 && num(x[k]))
    const snap =
      turn.length >= 3 &&
      Math.abs(turn[0][k] - avg(clean(mid, k))) > 0.18 * r.rom &&
      Math.abs(turn.at(-1)[k] - avg(clean(mid, k))) > 0.18 * r.rom
    return { ...r, i, snap, group: (r.arm || '') + Math.sign(change) }
  })
  for (const group of new Set(rowsByRep.filter(Boolean).map(r => r.group))) {
    const a = rowsByRep.filter(r => r?.group === group)
    if (a.length < 3) continue
    const base = a.slice(0, 2),
      time = avg(base.map(r => r.total)),
      range = avg(base.map(r => r.rom)),
      arm = a[0].arm || ''
    for (let j = 0; j < 3; j++) {
      const part = a.slice(Math.floor((a.length * j) / 3), Math.floor((a.length * (j + 1)) / 3))
      segments.push({
        phase: arm + ' ' + ['초반', '중반', '후반'][j],
        n: part.length,
        i: part[0].i,
        time: avg(part.map(r => r.total)),
        ratio: Math.round((100 * avg(part.map(r => r.rom))) / range)
      })
    }
    for (const r of a.slice(2)) {
      const add = (title, detail, tip, rank) =>
        notes.push({ i: r.i, t: r.c, rank, title, detail, tip, joint: k })
      if (r.rom < range * 0.82)
        add(
          '이동 폭 감소',
          '첫 두 반복 평균의 ' + Math.round((100 * r.rom) / range) + '%입니다.',
          '시작 위치와 전환 위치를 첫 반복과 비교하세요.',
          0
        )
      if (r.total < time * 0.7 && time - r.total > 0.2)
        add(
          r.snap ? '빠른 반전 · 반동 확인' : '빠른 반복',
          time.toFixed(1) + '초에서 ' + r.total.toFixed(1) + '초로 짧아졌습니다.',
          r.snap
            ? '반동 여부는 단정할 수 없습니다. 전환 전후를 천천히 다시 보세요.'
            : '두 구간의 속도가 일정한지 확인하세요.',
          1
        )
      if (r.total > time * 1.35)
        add(
          '느린 반복',
          time.toFixed(1) + '초에서 ' + r.total.toFixed(1) + '초로 길어졌습니다.',
          '멈춤이 계획한 템포였는지 확인하세요.',
          2
        )
    }
  }
  return { notes: notes.sort((a, b) => a.rank - b.rank || a.t - b.t), segments }
}
export function analyzeMotion({ state, stats, key, base, rows, scale }) {
  const pair = [0, 1].map(s => state.frames.map((f, i) => rows[i]?.pair?.[s] || motionRow(f, s)))
  const k = key === 'pull' ? 'wristY' : key
  const sides = sidesOf(pair, k, state.id.height, state.direction, state.pattern)
  const holds = steady(state.frames, base, scale)
  const primary = pair[base]
  const jointChanges = keys
    .map(id => {
      const ranges = stats.flatMap(r => {
        const a = primary.filter(x => x.t >= r.a && x.t <= r.e)
        return reliable(a, id) ? [spread(clean(a, id))] : []
      })
      return { id, range: mean(ranges), n: ranges.length }
    })
    .filter(x => x.range >= 15 && x.n >= stats.length * 0.6)
    .sort((a, b) => b.range - a.range)
  const coverage = rows.length ? Math.floor((100 * clean(rows, key).length) / rows.length) : 0
  const confidence =
    key === 'manual'
      ? '직접 지정'
      : coverage >= 90 && stats.length >= 3 && reliable(rows, key)
        ? '높음'
        : coverage >= 70 && stats.length
          ? '보통'
          : '낮음'
  return { sides, holds, jointChanges, coverage, confidence, ...phases(stats, rows, key) }
}
export function previousIssues(current, before) {
  if (
    !before ||
    conditionLabel(current.log) !== conditionLabel(before.log) ||
    current.measuredSide !== before.measuredSide
  )
    return []
  if (
    current.exercise === 'highrow' &&
    (!current.arms ||
      !before.arms ||
      Object.keys(current.arms).sort().join() !== Object.keys(before.arms).sort().join())
  )
    return []
  const items = before.findings.filter(x => x.level === 'warn' || x.practice)
  return items.map(x => {
    const a = current.findings.filter(f => f.title === x.title)
    return (
      x.title +
      ' · ' +
      (a.some(f => f.level === 'warn' || f.practice)
        ? '다시 관찰'
        : a.some(f => f.level === 'good')
          ? '개선 확인'
          : '확인 보류')
    )
  })
}
export function motionHtml(d, state, key, stats, before, current) {
  const { sides: s, holds, jointChanges, segments, notes } = d
  const button = (t, x) => '<button data-moment="' + t + '">' + esc(x) + '</button>'
  const guide = patterns[state.pattern]
  const improvements = previousIssues(current, before)
  return (
    '<div class="between"><b>움직임 분석</b><small>측정 신뢰도 · ' +
    d.confidence +
    '</small></div>' +
    (key === 'manual'
      ? '<small>관절이 2초 이상 거의 움직이지 않은 구간을 찾습니다.</small>'
      : '<p>' +
        esc(guide?.label || signals[key] || '손목 높이') +
        ' · 유효 표본 ' +
        d.coverage +
        '%</p><small>신뢰도는 측정 가능 비율과 반복 수 기준입니다. 운동 이름의 정확도와는 다릅니다.</small>') +
    (s
      ? '<h3>' +
        s.label +
        ' · 왼쪽 ' +
        s.strong[0] +
        '회 / 오른쪽 ' +
        s.strong[1] +
        '회</h3>' +
        (s.label === '좌우 교대'
          ? '<small>교대 합계 ' +
            s.events.length +
            '회 · ' +
            (key === 'pull' ? '양쪽 손목을 각각 분석한 값입니다.' : '아래 반복 표는 측정한 쪽 기준입니다.') +
            '</small><div class="rail30">' +
            s.events.map((r, i) => button(r.c, i + 1 + ' · ' + (r.side ? '오른쪽' : '왼쪽'))).join('') +
            '</div>'
          : '') +
        (s.delta != null && ['front', 'back'].includes(state.camera)
          ? '<p>좌우 이동 폭 차이 ' +
            s.delta +
            '% · 큰 쪽 대비 화면상 차이입니다.' +
            (s.delta >= 20 ? ' 카메라 중심과 양쪽 전환 위치를 확인하세요.' : '') +
            '</p>'
          : '')
      : '') +
    (jointChanges.length
      ? '<small>함께 움직인 관절 · 반복 내 각도 변화 폭</small><div class="rail30">' +
        jointChanges
          .slice(0, 4)
          .map(x => '<span>' + esc(signals[x.id]) + ' ' + Math.round(x.range) + '°</span>')
          .join('') +
        '</div>'
      : '') +
    (holds.length
      ? '<details ' +
        (key === 'manual' || !stats.length ? 'open' : '') +
        '><summary>정지 구간 ' +
        holds.length +
        '개</summary><div class="rail30">' +
        holds
          .map(r => button(r.a, r.a.toFixed(1) + '초부터 ' + (r.e - r.a).toFixed(1) + '초 유지'))
          .join('') +
        '</div><small>준비·휴식도 포함할 수 있습니다. 시작 위치를 확인하세요.</small>' +
        (key === 'manual' ? '<button id="applyHolds">이 구간으로 표시하기</button>' : '') +
        '</details>'
      : '') +
    (segments.length
      ? '<small>같은 방향과 팔의 첫 두 반복을 100%로 비교</small><div class="stages30">' +
        segments
          .map(
            x =>
              '<button data-moment="' +
              stats[x.i].c +
              '"><small>' +
              esc(x.phase) +
              '</small><b>' +
              x.ratio +
              '%</b>' +
              x.time.toFixed(1) +
              '초</button>'
          )
          .join('') +
        '</div>'
      : '') +
    (notes.length
      ? '<div class="between"><b>먼저 확인할 장면</b><button id="level30">상세 분석</button></div>' +
        notes
          .map(
            n =>
              '<button class="note30" data-moment="' +
              n.t +
              '"><b>' +
              (n.i + 1) +
              '회 · ' +
              esc(n.title) +
              '</b><span>' +
              esc(n.tip) +
              '</span><small hidden>' +
              esc(n.detail) +
              ' 전환 ' +
              n.t.toFixed(2) +
              '초</small></button>'
          )
          .join('')
      : '') +
    (improvements.length ? '<b>지난 교정 항목</b><p>' + improvements.map(esc).join('<br>') + '</p>' : '') +
    (stats.length && key !== 'manual'
      ? '<details><summary>반복별 템포</summary>' +
        stats
          .map((r, i) =>
            button(
              r.c,
              i + 1 + '회 · 진행 ' + (r.c - r.a).toFixed(1) + '초 / 복귀 ' + (r.e - r.c).toFixed(1) + '초'
            )
          )
          .join('') +
        '</details>'
      : '')
  )
}
