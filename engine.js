// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const good = p => p && p.v >= (p.cpu ? 0.35 : 0.6)
export const avg = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null)
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
export const note =
  '모든 측정값은 단일 카메라 영상 기반의 2D 추정치입니다. 촬영 방향, 원근, 신체 가림에 따라 실제 움직임과 차이가 있을 수 있습니다.'
export function angle(a, b, c) {
  if (![a, b, c].every(good)) return null
  const len = distance(a, b) * distance(c, b)
  if (len < 0.01) return null
  return (
    (Math.acos(clamp(((a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y)) / len, -1, 1)) * 180) / Math.PI
  )
}
export function nearest(list, t, key = x => x.t) {
  let i = 0,
    j = list.length
  while (i < j) {
    const m = (i + j) >> 1
    if (key(list[m]) < t) i = m + 1
    else j = m
  }
  if (!i) return 0
  return i === list.length || key(list[i]) - t > t - key(list[i - 1]) ? i - 1 : i
}
export function pick(groups, target) {
  const candidates = []
  for (const p of groups) {
    const torso = [11, 12, 23, 24].map(k => p[k]).filter(good)
    if (![11, 12].some(k => good(p[k])) || ![23, 24].some(k => good(p[k]))) continue
    const center = { x: avg(torso.map(q => q.x)), y: avg(torso.map(q => q.y)) }
    const r = Math.max(1, ...torso.map(q => distance(q, center)))
    const d = target ? distance(center, target) : 0
    if (target?.r ? d > target.r * 1.25 || r / target.r < 0.56 || r / target.r > 1.65 : d > r * 1.8) continue
    candidates.push({ ...center, r, p, cost: target ? d + Math.abs(r - (target.r || r)) : -r })
  }
  candidates.sort((a, b) => a.cost - b.cost)
  if (candidates.length > 1 && (!target || candidates[1].cost - candidates[0].cost < candidates[0].r * 0.12))
    return null
  return candidates[0] || null
}
export function sideOf(frames) {
  const score = s =>
    frames.reduce(
      (n, { p }) =>
        n +
        ([23, 25, 27].every(k => good(p[k + s])) ? 5 : 0) +
        [11, 23, 25, 27].reduce((v, k) => v + (p[k + s]?.v || 0), 0),
      0
    )
  return score(1) > score(0) ? 1 : 0
}
export function measure({ p, t }, s) {
  const [sh, h, k, a, f] = [11, 23, 25, 27, 31].map(i => p[i + s])
  const knee = angle(h, k, a),
    other = angle(p[24 - s], p[26 - s], p[28 - s])
  return {
    t,
    knee,
    hip: angle(sh, h, k),
    ankle: angle(k, a, f),
    trunk:
      good(h) && good(sh) && distance(h, sh) > 0.01
        ? (Math.atan2(Math.abs(h.x - sh.x), h.y - sh.y) * 180) / Math.PI
        : null,
    y: good(h) ? h.y : null,
    depth: good(h) && good(k) ? h.y - k.y : null,
    leg: knee == null ? null : distance(h, k) + distance(k, a),
    diff: knee != null && other != null ? Math.abs(knee - other) : null,
    bar: good(p[33]) ? p[33].y : null
  }
}
export function validRep(r, lo, hi) {
  return (
    r &&
    ['a', 'b', 'c', 'd', 'e'].every(k => Number.isFinite(r[k])) &&
    lo <= r.a &&
    r.a < r.b &&
    r.b <= r.c &&
    r.c <= r.d &&
    r.d < r.e &&
    r.e <= hi
  )
}
export function restore(r, id) {
  const bad = () => {
    throw Error('기록 형식이나 좌표, 시간 순서를 확인하세요.')
  }
  if (
    !r ||
    !['form-lab/0.4', 'form-lab/0.6', 'form-lab/0.7', 'form-lab/0.8'].includes(r.version) ||
    !r.id ||
    !['width', 'height', 'size', 'digest'].every(k => r.id[k] === id[k]) ||
    // 브라우저마다 같은 영상의 길이를 조금 다르게 읽으므로 0.1초까지는 같은 영상으로 본다.
    !Number.isFinite(r.id.duration) ||
    Math.abs(r.id.duration - id.duration) > 0.100001
  )
    throw Error('같은 원본 영상의 FORM LAB 기록을 선택하세요.')
  const { frames, reps, lo, hi, side } = r
  if (
    !Array.isArray(frames) ||
    !frames.length ||
    frames.length > 3000 ||
    !Array.isArray(reps) ||
    reps.length > 400 ||
    ![0, 1].includes(side) ||
    !Number.isFinite(lo) ||
    !Number.isFinite(hi) ||
    lo < 0 ||
    lo >= hi ||
    hi > id.duration + 0.1 ||
    hi - lo > 180.001
  )
    bad()
  let prev = -1
  for (const f of frames) {
    if (
      !f ||
      !Number.isFinite(f.t) ||
      f.t < lo ||
      f.t > hi ||
      f.t <= prev ||
      !f.p ||
      typeof f.p !== 'object' ||
      Array.isArray(f.p)
    )
      bad()
    prev = f.t
    for (const [key, q] of Object.entries(f.p)) {
      if (
        !/^(?:[0-9]|[12][0-9]|3[0-3])$/.test(key) ||
        !q ||
        ![q.x, q.y, q.v].every(Number.isFinite) ||
        q.x < 0 ||
        q.x > id.width ||
        q.y < 0 ||
        q.y > id.height ||
        q.v < 0 ||
        q.v > 1
      )
        bad()
    }
  }
  prev = lo
  for (const rep of reps) {
    if (!validRep(rep, prev, hi)) bad()
    prev = rep.e
  }
  const config =
    r.version === 'form-lab/0.4'
      ? { exercise: 'squat', signal: 'knee', direction: -1, autoSide: false, customName: '' }
      : r
  const { exercise, signal, direction, autoSide, customName } = config
  const current = r.version === 'form-lab/0.8'
  const pattern = current ? config.pattern : 'auto',
    focus = current ? config.focus : 'auto'
  if (
    typeof pattern !== 'string' ||
    typeof focus !== 'string' ||
    !allowedFocus(signal, focus) ||
    (pattern !== 'auto' && (!Object.hasOwn(patterns, pattern) || patterns[pattern].signal !== signal)) ||
    (exercise !== 'custom' && (pattern !== 'auto' || focus !== 'auto'))
  )
    bad()
  if (
    typeof exercise !== 'string' ||
    !Object.hasOwn(profiles, exercise) ||
    typeof signal !== 'string' ||
    !(exercise === 'highrow' ? signal === 'pull' : Object.hasOwn(signals, signal)) ||
    (['squat', 'frontSquat'].includes(exercise) && signal !== profiles[exercise][1]) ||
    ![-1, 0, 1].includes(direction) ||
    typeof autoSide !== 'boolean' ||
    typeof customName !== 'string' ||
    customName.length > 40
  )
    bad()
  return {
    exercise,
    camera: cameraOf(config),
    pattern,
    focus,
    signal,
    direction,
    autoSide,
    customName,
    frames,
    reps,
    lo,
    hi,
    side,
    method: r.method === 'MoveNet CPU' ? 'MoveNet CPU' : 'MediaPipe'
  }
}

import { patterns, allowedFocus } from './patterns.js'
import { profiles, signals, cameraOf } from './profiles.js'
