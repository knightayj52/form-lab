// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { angle, good, measure, avg, distance } from './engine.js'

import { choicesFor, patterns } from './patterns.js'
import { profiles, signals } from './profiles.js'
export const unit = k =>
  ['pull', 'wristX', 'wristY', 'y', 'footY', 'footX', 'chest', 'handGap', 'legGap', 'cross'].includes(k)
    ? 'px'
    : '°'
const q = (arr, f) => [...arr].sort((a, b) => a - b)[Math.round((arr.length - 1) * f)]
const coord = (p, k = 'y') => (good(p) ? p[k] : null)
export function motionRow(f, s) {
  const p = f.p,
    w = p[15 + s],
    other = p[16 - s],
    el = p[13 + s],
    sh = p[11 + s]
  const torso = good(sh) && good(p[23 + s]) ? distance(sh, p[23 + s]) : 0
  const overlap = !!(good(w) && good(other) && distance(w, other) < 0.22 * torso)
  const hidden =
    overlap ||
    !!(good(el) && good(sh) && good(w) && Math.min(distance(w, el), distance(sh, el)) < 0.27 * torso)
  const both = i => good(p[i]) && good(p[i + 1])
  return {
    ...measure(f, s),
    handGap: both(15) ? Math.abs(p[15].x - p[16].x) : null,
    legGap: both(25) ? Math.abs(p[25].x - p[26].x) : null,
    cross: both(15) && both(23) ? (p[15].x + p[16].x - p[23].x - p[24].x) / 2 : null,
    hidden,
    elbow: hidden ? null : angle(sh, el, w),
    shoulder: angle(p[23 + s], sh, el),
    wristY: coord(w),
    wristX: coord(w, 'x'),
    footY: coord(p[27 + s]),
    footX: coord(p[27 + s], 'x'),
    chest: coord(sh),
    overlap
  }
}
export function describe(state) {
  const { frames, exercise, side } = state
  const high = exercise === 'highrow'
  const both = frames.map(f => [motionRow(f, 0), motionRow(f, 1)])
  const signal = state.signal || profiles[exercise][1]
  const choose = (k, s) => {
    const a = both.map(r => r[s][k]).filter(Number.isFinite)
    if (a.length < 5) return 0
    const amplitude = q(a, 0.91) - q(a, 0.09)
    const noise = q(
      a.slice(1).map((v, i) => Math.abs(v - a[i])),
      0.5
    )
    if (amplitude <= 0) return 0
    // 큰 화면 이동 하나보다 여러 번 출발점으로 복귀하는 신호를 우선한다.
    const repeated =
      signal === 'auto'
        ? cycles(
            both.map(pair => pair[s]),
            k,
            0,
            state.id.height
          ).reps.length
        : 0
    const weight = repeated >= 2 ? 1 : repeated ? 0.6 : 0.12
    const scale = unit(k) === '°' ? 100 : state.id.height * 0.28
    return weight * (amplitude / (scale + noise * 5)) * (a.length / frames.length)
  }
  let key = signal
  let base = side
  if (signal === 'auto' || state.autoSide) {
    const candidates =
      signal === 'auto'
        ? Object.keys(signals).filter(k => !['manual', 'auto', 'handGap', 'legGap', 'cross'].includes(k))
        : [signal]
    let best = -1
    for (const k of candidates)
      for (const s of state.autoSide ? [0, 1] : [side]) {
        const score = choose(k, s)
        if (score > best) {
          base = s
          key = k
          best = score
        }
      }
  }
  if (signal === 'auto' && frames.length >= 5) {
    const sideRows = both.map(pair => pair[base])
    const matches = choicesFor(key, sideRows, torsoScale(frames))
    const preferred = patterns[matches[0]]?.signal
    // 예: 몸을 숙이면서 손이 크게 움직여도 고관절로 같은 반복을 찾으면 고관절을 쓴다.
    if (preferred && preferred !== key) {
      const n = cycles(sideRows, key, 0, state.id.height).reps.length
      const alt = cycles(sideRows, preferred, 0, state.id.height, matches[0]).reps.length
      if (alt >= 2 && (!n || alt === n)) key = preferred
    }
  }
  if (high) {
    key = 'pull'
    base = side
  }
  const rows = both.map((pair, i) => {
    const left = pair[0].wristY,
      right = pair[1].wristY
    const pull = left == null ? right : right == null ? left : Math.min(left, right)
    const row = { ...pair[base], left, right, pull, pair }
    if (exercise === 'frontSquat') {
      row.y = pair.every(m => Number.isFinite(m.y)) ? avg(pair.map(m => m.y)) : null
      row.spacing = kneeSpacing(frames[i].p)
    }
    return row
  })
  // 쉬는 팔이 위에서 멈추는 경우에는 위쪽 손목만으로 교대 당김을 놓친다.
  // 두 손목이 충분히 보이고 아래쪽 신호로만 추가 복귀를 확인한 경우를 구분한다.
  if (
    high &&
    rows.length >= 8 &&
    rows.filter(r => r.left != null && r.right != null).length >= rows.length * 0.85
  ) {
    const lower = rows.map(r => ({
      ...r,
      pull: r.left != null && r.right != null ? Math.max(r.left, r.right) : null
    }))
    const low = cycles(lower, 'pull', 1, state.id.height).reps
    if (low.length && low.length > cycles(rows, 'pull', 1, state.id.height).reps.length) {
      const single = ['left', 'right'].flatMap(k => cycles(rows, k, 1, state.id.height).reps)
      if (low.every(r => single.some(x => Math.abs(x.c - r.c) < 0.28))) return { rows: lower, base, key }
    }
  }
  return { rows, base, key }
}
export function cycles(rows, key, direction, height, pattern = '') {
  const reps = [],
    issues = []
  if (key === 'manual' || !rows.length) return { reps, issues }
  const high = key === 'pull'
  const valid = rows.filter(r => Number.isFinite(r[key]))
  // 한 표본에서만 튀고 바로 돌아오는 관절 오인식은 경계 검출에서만 제거한다.
  const values = valid.map((r, i) => {
    const left = valid[i - 1],
      right = valid[i + 1],
      value = r[key]
    if (!left || !right || right.t - left.t > 0.4) return value
    const a = left[key],
      b = right[key]
    const jump = Math.min(Math.abs(value - a), Math.abs(value - b))
    if (
      (value - a) * (value - b) > 0 &&
      jump > Math.max(4 * Math.abs(a - b), unit(key) === '°' ? 20 : height * 0.065)
    )
      return (a + b) / 2
    return value
  })
  let low = q(values, 0.07),
    top = q(values, 0.93)
  const minimum = unit(key) === '°' ? 14 : height * (pattern === 'calf' || key === 'footY' ? 0.018 : 0.055)
  // 긴 준비 시간 뒤 짧은 한 회. 연속해서 관찰한 끝점만 사용한다.
  if (values.length >= 30 && top - low < minimum) {
    const sustained = []
    for (let i = 1; i + 1 < values.length; i++) {
      if (valid[i + 1].t - valid[i - 1].t <= 0.4) sustained.push(q(values.slice(i - 1, i + 2), 0.5))
    }
    if (sustained.length) {
      low = Math.min(low, ...sustained)
      top = Math.max(top, ...sustained)
    }
  }
  const width = top - low
  if (values.length < 5 || width < minimum)
    return {
      reps,
      issues: [
        { t: rows[0].t, msg: '움직임이나 유효 표본이 부족합니다. 분석 기준을 바꾸거나 구간을 추가하세요.' }
      ]
    }
  const sign = high ? 1 : direction || ((q(values.slice(0, 3), 0.5) - low) / width < 0.5 ? 1 : -1)
  const data = valid.map((r, i) => {
    const around = [i - 1, i, i + 1].filter(j => valid[j] && Math.abs(valid[j].t - r.t) < 0.2)
    const v = avg(around.map(j => values[j]))
    return { ...r, z: sign > 0 ? (v - low) / width : (top - v) / width }
  })
  let foot = null,
    peak = null,
    last = null,
    missing = false
  for (const r of data) {
    if (last && r.t - last.t > 0.55) {
      issues.push({ t: last.t, msg: '관절 추적 누락 · 구간 경계 확인' })
      foot = peak = null
    }
    last = r
    if (!peak) {
      if (r.z < 0.27 && (!foot || r.z <= foot.z || (r.t - foot.t > 0.8 && (!pattern || r.z < 0.07)))) foot = r
      if (r.z > 0.62) {
        if (foot) peak = r
        else if (!missing) {
          issues.push({ t: r.t, msg: '시작 자세 미확인' })
          missing = true
        }
      }
      if (r.z < 0.27) missing = false
    } else {
      if (r.z > peak.z) peak = r
      if (r.z > 0.24) continue
      const a = foot.t,
        c = peak.t
      if (c - a >= 0.15 && r.t - c >= 0.15 && r.t - a > 0.45) {
        reps.push({ a, b: c, c, d: c, e: r.t })
      } else issues.push({ t: c, msg: '짧은 움직임 · 확인 필요' })
      peak = null
      foot = r
    }
  }
  if (peak) issues.push({ t: peak.t, msg: '복귀 시점 미확인' })
  // Refine return boundaries near the resting pose, without crossing the next start.
  let index = 0
  for (const [i, r] of reps.entries()) {
    const limit = reps[i + 1]?.a ?? data.at(-1).t
    while (data[index].t < r.e) index++
    let end = data[index]
    while (index + 1 < data.length && data[index + 1].t <= limit && data[index + 1].t <= r.e + 0.65) {
      const point = data[++index]
      if (point.t - data[index - 1].t > 0.55) break
      if (point.z < end.z) end = point
    }
    r.e = end.t
  }
  return { reps, issues, sign, coverage: valid.length / rows.length }
}
export function armOf(rows, r) {
  const range = rows.filter(x => x.t >= r.a && x.t <= r.e)
  const amp = k => {
    const a = range.map(x => x[k]).filter(Number.isFinite)
    return a.length >= 3 ? q(a, 0.9) - q(a, 0.1) : 0
  }
  const l = amp('left'),
    d = amp('right')
  return Math.max(l, d) === 0
    ? '미확인'
    : Math.min(l, d) > Math.max(l, d) * 0.64
      ? '양팔'
      : l > d
        ? '왼팔'
        : '오른팔'
}
export function summarize(rows, r, key) {
  const range = rows.filter(x => x.t >= r.a && x.t <= r.e)
  const arm = key === 'pull' ? armOf(rows, r) : ''
  const values = range.map(x => x[key]).filter(Number.isFinite)
  const valid = values.length >= 3 && values.length >= range.length * 0.75
  const rom = valid ? Math.max(...values) - Math.min(...values) : null
  const angles = range
    .map(x => (arm === '오른팔' ? x.pair[1].trunk : arm === '왼팔' ? x.pair[0].trunk : x.trunk))
    .filter(Number.isFinite)
  const sway =
    angles.length >= 3 && angles.length >= range.length * 0.75 ? q(angles, 0.9) - q(angles, 0.1) : null
  return { ...r, arm, rom, sway, down: r.b - r.a, hold: r.d - r.b, up: r.e - r.d, total: r.e - r.a }
}

// 세트 중 신뢰 가능한 같은 쪽 어깨와 고관절의 거리를 구한다.
// 한 프레임에서 양쪽이 보이면 평균, 세트 전체에서는 중앙값을 사용한다.
export function torsoScale(frames) {
  const lengths = []
  for (const { p } of frames) {
    const size = avg(
      [0, 1].flatMap(s => {
        const a = p[11 + s],
          b = p[23 + s]
        if (!good(a) || !good(b)) return []
        const d = distance(a, b)
        return d > 1 ? [d] : []
      })
    )
    if (Number.isFinite(size)) lengths.push(size)
  }
  if (lengths.length < 3 || lengths.length < frames.length * 0.6) return null
  lengths.sort((a, b) => a - b)
  return (lengths[Math.floor(lengths.length / 2)] + lengths[Math.floor((lengths.length - 1) / 2)]) / 2
}
export function relativeWidth(value, scale) {
  return Number.isFinite(value) && Number.isFinite(scale) && scale > 0 ? (value * 100) / scale : null
}

// 정면 안에서 보이는 가로 간격. 발목이 겹치거나 양쪽 관절 순서가 바뀐 프레임은 비운다.
export function kneeSpacing(p) {
  if (![23, 24, 25, 26, 27, 28].every(i => good(p[i]))) return null
  const feet = p[28].x - p[27].x,
    knees = p[26].x - p[25].x,
    hips = p[24].x - p[23].x
  const leg = avg([0, 1].map(s => distance(p[23 + s], p[25 + s]) + distance(p[25 + s], p[27 + s])))
  if (
    leg < 2 ||
    Math.abs(feet) < leg * 0.2 ||
    Math.abs(hips) < leg * 0.1 ||
    feet * hips <= 0 ||
    feet * knees < 0
  )
    return null
  return (knees / feet) * 100
}
