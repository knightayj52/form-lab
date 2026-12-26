// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { avg, clamp } from './engine.js'
const quantile = (a, x) => [...a].sort((u, v) => u - v)[Math.round((a.length - 1) * x)]
// x축은 영상 시각. 관절 누락을 보간하지 않고 연속한 구간만 판정한다.
export function detect(rows) {
  const reps = [],
    issues = [],
    valid = rows.filter(v => v.knee != null && v.leg > 1)
  if (valid.length < 6) return { reps, issues: [{ t: rows[0]?.t || 0, msg: '관절 인식 부족' }] }
  const leg = quantile(
    valid.map(f => f.leg),
    0.5
  )
  const straight = quantile(
    valid.map(f => f.knee),
    0.92
  )
  const setup = valid.filter(f => f.knee >= straight - 6)
  const y0 = quantile(
    setup.map(f => f.y),
    0.5
  )
  const flex =
    straight -
    quantile(
      valid.map(f => f.knee),
      0.05
    )
  const drop =
    (quantile(
      valid.map(f => f.y),
      0.95
    ) -
      y0) /
    leg
  const threshold = clamp(flex * 0.22, 10, 22),
    depth = clamp(drop * 0.22, 0.05, 0.1)
  let run = [],
    missing = false
  function process() {
    let top = -1,
      start = -1,
      peak = -1,
      returnAt = -1,
      high = -1
    const data = run.map((f, i) => {
      const nearby = run.slice(Math.max(0, i - 1), i + 2).filter(v => Math.abs(v.t - f.t) < 0.16)
      const dy = (avg(nearby.map(v => v.y)) - y0) / leg,
        dk = straight - avg(nearby.map(v => v.knee))
      return { t: f.t, dy, dk, x: dy + dk / 240 }
    })
    for (let i = 0; i < data.length; i++) {
      const { dy, dk, x, t } = data[i]
      const up = dy < depth * 0.53 && dk < threshold * 0.55
      if (start < 0) {
        if (up) {
          top = i
          continue
        }
        if (dy < depth || dk < threshold) continue
        start = top >= 0 ? top : 0
        peak = i
        high = x
        returnAt = -1
      }
      if (x > high) {
        high = x
        peak = i
      }
      if (!up) {
        returnAt = -1
        continue
      }
      if (returnAt < 0) returnAt = i
      if (t - data[returnAt].t < 0.075 && i !== data.length - 1) continue
      const a = data[start].t,
        e = data[returnAt].t,
        c = data[peak].t
      if (top < 0) issues.push({ t: a, msg: '시작 자세가 잘렸거나 가려짐' })
      else if (
        data[peak].dy < Math.max(0.095, drop * 0.42) ||
        data[peak].dk < Math.max(18, flex * 0.4) ||
        c - a < 0.16 ||
        e - c < 0.16
      )
        issues.push({ t: c, msg: '부분 반복 또는 짧은 움직임' })
      else {
        let l = peak,
          r = peak
        const tol = Math.max(0.012, high * 0.027)
        while (l > start + 1 && data[l - 1].x >= high - tol) l--
        while (r < returnAt - 1 && data[r + 1].x >= high - tol) r++
        if (data[r].t - data[l].t < 0.29) l = r = peak
        reps.push({ a, b: data[l].t, c, d: data[r].t, e })
      }
      top = i
      start = -1
    }
    if (start >= 0) issues.push({ t: data[start].t, msg: '기립 복귀 미확인' })
    run = []
  }
  for (const f of rows) {
    if (f.knee == null || !f.leg) {
      if (!missing) {
        process()
        issues.push({ t: f.t, msg: '관절 가림 또는 대상 놓침' })
      }
      missing = true
      continue
    }
    if (run.length && f.t - run.at(-1).t > 0.32) {
      process()
      issues.push({ t: f.t, msg: '표본 간격이 큼' })
    }
    missing = false
    run.push(f)
  }
  process()
  return { reps, issues, straight, y0 }
}
export function metrics(rows, r) {
  const segment = rows.filter(v => v.t >= r.a && v.t <= r.e)
  const knees = segment.map(v => v.knee).filter(Number.isFinite)
  const ok = knees.length >= 2 && knees.length === segment.length
  const min = ok ? Math.min(...knees) : null
  const bottom = segment.filter(v => v.y != null).map(v => v.y)
  const peak = ok ? Math.max(...bottom) : null,
    dy = ok ? peak - segment[0].y : null
  return {
    ...r,
    min,
    rom: ok ? Math.max(...knees) - min : null,
    down: r.b - r.a,
    hold: r.d - r.b,
    up: r.e - r.d,
    total: r.e - r.a,
    dy,
    peak,
    velocity: ok ? (peak - segment.at(-1).y) / (r.e - r.d) : null
  }
}
