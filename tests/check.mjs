// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import assert from 'node:assert/strict'
import test from 'node:test'
import { measure, angle, restore, pick, good, validRep, nearest, sideOf } from '../engine.js'
import { demoFrame } from '../draw.js'
import { metrics, detect } from '../squat.js'
const frames = Array.from({ length: 175 }, (_, i) => demoFrame(i / 12)),
  rows = frames.map(f => measure(f, 1))
const point = (x, y, v = 1) => ({ x, y, v })
const id = { duration: 14.5, width: 960, height: 540, size: 0, digest: 'demo' }
const { reps } = detect(rows)
const record = { id, version: 'form-lab/0.4', lo: 0, hi: 14.5, side: 1, frames, reps }
test('90°, 180°, zero length, occlusion', () => {
  const a = point(0, 0),
    b = point(0, 4)
  assert.equal(angle(a, b, point(4, 4)), 90)
  assert.equal(angle(a, b, point(0, 9)), 180)
  assert.equal(angle(a, a, b), null)
  assert.equal(angle(a, b, point(4, 4, 0.2)), null)
})
test('4 cycles with varying depth and pace', () => {
  assert.equal(reps.length, 4)
  const m = reps.map(r => metrics(rows, r))
  assert.ok(m[3].min > m[0].min && m[3].up > m[0].up)
  assert.ok(m.every(x => Math.abs(x.down + x.hold + x.up - x.total) < 1e-6))
})
test('paused bottom counts once', () => {
  const r = Array.from({ length: 90 }, (_, i) =>
    measure({ ...demoFrame(i < 23 ? i / 12 : i < 70 ? 1.92 : (i - 47) / 12), t: i / 12 }, 1)
  )
  const out = detect(r).reps
  assert.equal(out.length, 1)
  assert.ok(out[0].d - out[0].b > 3.5)
})
test('start and end cropped', () => {
  const result = detect(rows.slice(21, 145))
  assert.equal(result.reps.length, 2)
  assert.ok(result.issues.length >= 2)
})
test('occluded landmark excludes the interrupted rep', () => {
  const r = structuredClone(rows)
  r[22].knee = null
  assert.equal(detect(r).reps.length, 3)
  assert.equal(metrics(r, reps[0]).min, null)
})
test('partial movement', () => {
  const r = structuredClone(rows)
  for (const x of r.slice(0, 43)) {
    x.y = 235 + (x.y - 235) * 0.29
    x.knee = 172 + (x.knee - 172) * 0.29
  }
  assert.equal(detect(r).reps.length, 3)
  assert.equal(detect(r).issues.length, 1)
})
test('jitter and irregular samples', () => {
  assert.equal(
    detect(rows.map((f, i) => ({ ...f, t: f.t + Math.sin(i) * 0.015, knee: f.knee + Math.sin(i) * 1.7 })))
      .reps.length,
    4
  )
  assert.equal(
    detect(Array.from({ length: 60 }, (_, i) => ({ ...rows[0], t: i / 10, y: 235 + Math.sin(i) }))).reps
      .length,
    0
  )
  assert.equal(
    nearest([0, 0.04, 0.095], 0.075, x => x),
    2
  )
})
test('pick by torso, reject ambiguous or missing subjects', () => {
  const p = frames[0].p,
    q = structuredClone(p)
  for (const v of Object.values(q)) v.x += 230
  const a = pick([p])
  assert.ok(a)
  assert.equal(pick([p, q]), null)
  assert.equal(pick([q, p], a).p, p)
  assert.equal(pick([q], a), null)
  assert.equal(pick([p, p], a), null)
})
test('recovery and rejection of unsafe or mismatched records', () => {
  const copy = JSON.parse(JSON.stringify(record))
  assert.deepEqual(restore(copy, id).reps, reps)
  assert.throws(() => restore(record, { ...id, digest: 'other' }))
  copy.frames[0].p[0].x = 1e9
  assert.throws(() => restore(copy, id))
  assert.throws(() => restore({ ...record, reps: [reps[0], reps[0]] }, id))
  assert.ok(!validRep({ ...reps[0], a: 4 }, 0, 10))
})
test('changes propagate to angles, range and duration', () => {
  const r = structuredClone(rows)
  const before = metrics(r, reps[0])
  r[22].knee = 32
  const after = metrics(r, { ...reps[0], e: 3.5 })
  assert.ok(after.rom > before.rom && after.up > before.up)
})
test('prefer complete knee measurements even if the other shoulder has higher confidence', () => {
  const f = demoFrame(0)
  f.p[27].v = 0.59
  f.p[12].v = 0.4
  assert.equal(sideOf([f]), 1)
})
test('MoveNet and MediaPipe use distinct confidence limits', () => {
  assert.equal(good({ v: 0.5, cpu: true }), true)
  assert.equal(good({ v: 0.5 }), false)
})
import { describe, cycles, summarize, motionRow } from '../motion.js'
import { profiles } from '../profiles.js'
function machine(arms) {
  return Array.from({ length: arms.length * 30 + 1 }, (_, i) => {
    const arm = arms[Math.floor(i / 30)],
      d = 135 * (1 - Math.cos((i * Math.PI) / 15))
    return {
      t: i / 10,
      p: {
        15: point(180, arm === 0 || arm === 2 ? 100 + d : 370),
        16: point(310, arm === 1 || arm === 2 ? 100 + d : 370)
      }
    }
  })
}
test('alternating and bilateral high rows with idle hand', () => {
  const { rows, key } = describe({ frames: machine([0, 0, 1, 1, 2]), exercise: 'highrow', side: 0, id })
  const { reps } = cycles(rows, key, 1, 720)
  assert.deepEqual(
    reps.map(r => summarize(rows, r, key).arm),
    ['왼팔', '왼팔', '오른팔', '오른팔', '양팔']
  )
  assert.ok(reps.every((r, i) => validRep(r, reps[i - 1]?.e || 0, 15)))
})
test('wrist overlap and severely foreshortened arm suppress elbow estimates', () => {
  const p = {
    11: point(100, 110),
    13: point(110, 165),
    15: point(160, 170),
    16: point(160, 169),
    23: point(100, 230)
  }
  assert.equal(motionRow({ p, t: 0 }, 0).elbow, null)
  p[16] = point(250, 169)
  assert.ok(motionRow({ p, t: 0 }, 0).elbow)
  p[15] = point(115, 165)
  assert.equal(motionRow({ p, t: 0 }, 0).elbow, null)
})
test('hold mode, jitter, missing return and long occlusion', () => {
  const { rows } = describe({ frames: machine([1, 1]), exercise: 'highrow', side: 1, id })
  assert.equal(cycles(rows, 'manual', 0, 720).reps.length, 0)
  assert.equal(cycles(rows.slice(0, 18), 'pull', 1, 720).reps.length, 0)
  assert.equal(
    cycles(
      rows.filter(r => r.t < 1 || r.t > 2),
      'pull',
      1,
      720
    ).reps.length,
    1
  )
  assert.equal(
    cycles(
      rows.map(r => ({ ...r, pull: 300 + Math.sin(r.t) })),
      'pull',
      1,
      720
    ).reps.length,
    0
  )
})
test('all shared presets accept frames and custom signals count both directions', () => {
  for (const [exercise, [, signal, direction]] of Object.entries(profiles)) {
    const { rows, key } = describe({ frames, exercise, signal, autoSide: true, side: 0, id })
    assert.ok(
      cycles(rows, key, direction, id.height).reps.every((r, i, arr) =>
        validRep(r, arr[i - 1]?.e || 0, id.duration)
      )
    )
  }
  for (const d of [-1, 1]) {
    const { rows } = describe({
      frames: machine([0, 0, 0]),
      exercise: 'custom',
      side: 0,
      signal: 'wristY',
      id
    })
    assert.equal(
      cycles(
        rows.map(r => ({ ...r, wristY: d * r.wristY })),
        'wristY',
        d,
        540
      ).reps.length,
      3
    )
  }
})
test('custom records retain settings, reject unknown modes, recover v0.4', () => {
  const custom = {
    ...record,
    version: 'form-lab/0.6',
    exercise: 'custom',
    signal: 'elbow',
    direction: -1,
    autoSide: true,
    customName: '케이블 컬'
  }
  assert.equal(restore(custom, id).customName, '케이블 컬')
  assert.throws(() => restore({ ...custom, exercise: 'constructor' }, id))
  assert.throws(() => restore({ ...custom, signal: 'invalid' }, id))
  assert.equal(restore(record, id).exercise, 'squat')
})

// ───────────── v0.7 · 자세 피드백과 기록 ─────────────
import { coach, guides } from '../coach.js'
import { historyHtml, trendText, esc } from '../views.js'
const byTitle = (report, title) => report.findings.find(f => f.title === title)
// 옆에서 본 덤벨컬: 팔꿈치 흔들림(drift), 상체 반동(lean), 굽히고 펴는 각도를 정해 만든다.
function curlSet({ drift = 0, lean = 0, top = 45, bottom = 165 } = {}) {
  return Array.from({ length: 121 }, (_, i) => {
    const t = i / 10,
      phase = (1 - Math.cos((2 * Math.PI * t) / 3)) / 2,
      tilt = (lean * phase * Math.PI) / 180,
      swing = (drift * phase * Math.PI) / 180
    const shoulder = point(300 + 200 * Math.sin(tilt), 420 - 200 * Math.cos(tilt))
    const elbow = point(shoulder.x + 110 * Math.sin(swing), shoulder.y + 110 * Math.cos(swing))
    const inner = ((bottom + (top - bottom) * phase) * Math.PI) / 180
    const ux = (shoulder.x - elbow.x) / 110,
      uy = (shoulder.y - elbow.y) / 110
    const wrist = point(
      elbow.x + 100 * (ux * Math.cos(inner) - uy * Math.sin(inner)),
      elbow.y + 100 * (ux * Math.sin(inner) + uy * Math.cos(inner))
    )
    return { t, p: { 11: shoulder, 13: elbow, 15: wrist, 23: point(300, 420) } }
  })
}
function review(frames, exercise, signal, direction) {
  const state = { frames, exercise, signal, direction, autoSide: false, side: 0, id: { ...id, height: 900 } }
  const { rows, key, base } = describe(state)
  const found = cycles(rows, key, direction, 900).reps
  return coach({ ...state, reps: found, stats: found.map(r => summarize(rows, r, key)), base })
}
test('squat feedback: shallow last rep is reported, sound points are praised', () => {
  const report = coach({
    exercise: 'squat',
    signal: 'knee',
    direction: -1,
    frames,
    reps,
    stats: reps.map(r => metrics(rows, r)),
    base: 1
  })
  assert.deepEqual(byTitle(report, '앉는 깊이').reps, [3])
  assert.equal(byTitle(report, '가동범위 유지').level, 'warn')
  for (const title of ['상체 각도', '일어나는 순서', '뒤꿈치'])
    assert.equal(byTitle(report, title).level, 'good')
  assert.equal(report.counts.good + report.counts.warn + report.counts.info, report.findings.length)
})
test('curl feedback separates clean reps from swinging, short-range reps', () => {
  const clean = review(curlSet(), 'curl', 'elbow', -1)
  assert.ok(clean.findings.length >= 5 && clean.findings.every(f => f.level === 'good'))
  const sloppy = review(curlSet({ drift: 45, lean: 18, top: 80, bottom: 140 }), 'curl', 'elbow', -1)
  for (const title of ['팔꿈치 고정', '올리는 범위', '내리는 범위', '상체 고정'])
    assert.equal(byTitle(sloppy, title).level, 'warn')
  assert.equal(sloppy.findings[0].level, 'warn')
})
test('push-up body line: sagging and piking hips are told apart', () => {
  const set = offset =>
    Array.from({ length: 61 }, (_, i) => {
      const bend = (1 - Math.cos((2 * Math.PI * i) / 30)) / 2
      const shoulder = point(200, 300 + 60 * bend),
        ankle = point(700, 420)
      const elbow = point(200 + 70 * bend, 360 + 30 * bend),
        wrist = point(200, 420)
      const hip = point(450, (shoulder.y + ankle.y) / 2 + offset * bend)
      return { t: i / 10, p: { 11: shoulder, 13: elbow, 15: wrist, 23: hip, 25: point(580, 400), 27: ankle } }
    })
  const line = offset => byTitle(review(set(offset), 'pushup', 'chest', 1), '몸 일직선')
  assert.equal(line(0).level, 'good')
  assert.match(line(70).text, /처집니다/)
  assert.match(line(-80).text, /들립니다/)
})
test('every exercise has a guide and coach never throws on unrelated footage', () => {
  for (const exercise of Object.keys(profiles)) {
    assert.ok(guides[exercise].points.length >= 3 && guides[exercise].view)
    const [, signal, direction] = profiles[exercise]
    assert.ok(Array.isArray(review(frames, exercise, signal, direction).findings))
    assert.ok(Array.isArray(review(curlSet(), exercise, signal, direction).findings))
  }
  assert.deepEqual(coach({ exercise: 'squat', frames: [], reps: [], stats: [], base: 0 }).findings, [])
})
test('records: 0.7 accepted, duration tolerance, history markup escapes names', () => {
  const saved = {
    ...record,
    version: 'form-lab/0.7',
    exercise: 'squat',
    signal: 'knee',
    direction: -1,
    autoSide: false,
    customName: ''
  }
  assert.equal(restore(saved, { ...id, duration: id.duration + 0.05 }).reps.length, 4)
  assert.throws(() => restore(saved, { ...id, duration: id.duration + 0.5 }))
  const counts = { good: 1, warn: 2, info: 0 }
  const item = {
    key: 'k',
    when: 0,
    saved: '',
    name: '<img src=x>',
    title: '스쿼트',
    exercise: 'squat',
    signal: 'knee',
    unit: '°',
    reps: 5,
    avgRom: 90,
    counts,
    findings: [{ level: 'warn', title: '깊이', text: '<b>' }]
  }
  const markup = historyHtml([item])
  assert.ok(!markup.includes('<img') && markup.includes('&lt;img') && markup.includes('고칠 점 2'))
  assert.equal(esc('"\'&'), '&quot;&#39;&amp;')
  assert.match(
    trendText(item, { ...item, reps: 8, counts: { ...counts, warn: 1 }, avgRom: 101 }),
    /반복 5 → 8회, 고칠 점 2 → 1개, 평균 가동범위 90° → 101°/
  )
  assert.equal(trendText(undefined, item), '')
})

// v0.7.1 · 가림, 촬영 배율, 기록 추이와 정면 보기
import { torsoScale, relativeWidth, kneeSpacing } from '../motion.js'
import { groupKey, historyPanel, seriesFor, trendHtml } from '../views.js'
import { comparisonFrame } from '../compare.js'
test('high row excludes a hidden pull even with visible earlier angles', () => {
  const f = curlSet()
  const r = { a: 0, b: 1.5, c: 1.5, d: 1.5, e: 3 }
  const input = { exercise: 'highrow', frames: f, reps: [r], stats: [{ arm: '왼팔' }], base: 0 }
  assert.ok(byTitle(coach(input), '당기는 범위'))
  for (const v of f) if (Math.abs(v.t - 1.5) < 0.3) v.p[15].v = 0
  const out = coach(input)
  assert.equal(byTitle(out, '당기는 범위'), undefined)
  assert.equal(byTitle(out, '팔꿈치 확인 보류').t, 1.5)
  assert.equal(byTitle(out, '돌려보내기').level, 'good')
  assert.equal(out.counts.warn, 0)
})
test('high row judges the actual return, not setup or the opposite arm', () => {
  const f = curlSet()
  const r = { a: 0, b: 1.5, c: 1.5, d: 1.5, e: 3 }
  for (const v of f) if (v.t > 2.6) v.p[15].v = 0
  const input = { exercise: 'highrow', frames: f, reps: [r], stats: [{ arm: '왼팔' }], base: 0 }
  assert.equal(byTitle(coach(input), '돌려보내기'), undefined)
  assert.equal(byTitle(coach(input), '팔꿈치 확인 보류').t, 3)
  input.stats[0].arm = '양팔'
  assert.equal(byTitle(coach(input), '당기는 범위'), undefined)
})
test('high row keeps ranges per arm and maps warnings to video indices', () => {
  const stats = [100, 60, 100, 60, 100, 40].map((rom, i) => ({ rom, arm: i % 2 ? '오른팔' : '왼팔' }))
  const reps = stats.map((_, i) => ({ a: i * 2, c: i * 2 + 1, e: i * 2 + 2 }))
  const out = coach({ exercise: 'highrow', frames: curlSet(), reps, stats, base: 0 })
  assert.equal(byTitle(out, '왼팔 이동 폭 유지').level, 'good')
  assert.equal(byTitle(out, '왼팔 이동 폭 유지').target, 4)
  assert.deepEqual(byTitle(out, '오른팔 이동 폭 유지').reps, [5])
  assert.equal(byTitle(out, '오른팔 이동 폭 유지').t, 11)
})
test('the warning threshold includes exactly one third', () => {
  const stats = [16, 5, 5].map(sway => ({ sway, arm: '왼팔' }))
  const reps = stats.map((_, i) => ({ a: i * 3, c: i * 3 + 1.5, e: i * 3 + 3 }))
  assert.equal(
    byTitle(coach({ exercise: 'highrow', frames: curlSet(), reps, stats, base: 0 }), '상체 고정').level,
    'warn'
  )
})
test('relative width is invariant to camera scale and refuses weak or zero torsos', () => {
  const f = curlSet()
  const larger = structuredClone(f)
  for (const v of larger)
    for (const p of Object.values(v.p)) {
      p.x *= 2
      p.y *= 2
    }
  assert.equal(relativeWidth(100, torsoScale(f)), 50)
  assert.equal(relativeWidth(200, torsoScale(larger)), 50)
  for (const v of f.slice(0, 65)) v.p[11].v = 0.1
  assert.equal(torsoScale(f), null)
  assert.equal(relativeWidth(10, null), null)
  assert.equal(relativeWidth(null, 20), null)
  assert.equal(relativeWidth(20, 0), null)
})
function frontSet(shrink = 0) {
  return Array.from({ length: 91 }, (_, i) => {
    const t = i / 10,
      x = (1 - Math.cos((t * 2 * Math.PI) / 3)) / 2,
      p = {}
    for (const s of [0, 1]) {
      const sign = s ? 1 : -1
      p[11 + s] = point(300 + sign * 65, 110 + 120 * x)
      p[23 + s] = point(300 + sign * 45, 300 + 120 * x)
      p[25 + s] = point(300 + sign * (80 - shrink * x), 470)
      p[27 + s] = point(300 + sign * 80, 650)
    }
    return { t, p }
  })
}
test('frontal squat detects three hip cycles and compares knee spacing to setup', () => {
  const f = frontSet(25)
  assert.equal(kneeSpacing(f[0].p), 100)
  assert.equal(
    cycles(describe({ exercise: 'frontSquat', frames: f, side: 0, signal: 'y' }).rows, 'y', 1, 900).reps
      .length,
    3
  )
  const alert = byTitle(review(f, 'frontSquat', 'y', 1), '무릎 간격')
  assert.equal(alert.level, 'info')
  assert.deepEqual(alert.reps, [0, 1, 2])
  assert.ok(Math.abs(alert.t - 1.5) < 0.2)
  assert.equal(byTitle(review(frontSet(), 'frontSquat', 'y', 1), '무릎 간격').level, 'good')
})
test('front view ignores occluded ankles and overlapping side views', () => {
  const f = frontSet(30)
  for (const v of f) v.p[28].x = v.p[27].x
  assert.equal(kneeSpacing(f[0].p), null)
  assert.ok(byTitle(review(f, 'frontSquat', 'y', 1), '정면 촬영 확인'))
  const p = frontSet()[0].p
  p[27].v = 0.1
  assert.equal(kneeSpacing(p), null)
})
const session = (when, unit = '%', title = '로우') => ({
  when,
  saved: '',
  exercise: 'custom',
  title,
  signal: 'wristY',
  unit,
  avgRom: 100 + when,
  reps: 5,
  counts: { warn: 1, good: 1, info: 0 },
  findings: [],
  key: 'item' + when
})
test('graphs sort by date, separate names and signals, and leave legacy pixels blank', () => {
  const current = session(3)
  const data = [
    current,
    session(4, '%', '다른 운동'),
    session(1),
    session(2, 'px'),
    { ...session(0), signal: 'wristX' }
  ]
  const { series, list } = seriesFor(data, current)
  assert.deepEqual(
    list.map(s => s.when),
    [1, 2, 3]
  )
  assert.deepEqual(series[1][2], [101, null, 103])
  assert.equal(series.length, 3)
  assert.equal(trendText(data[1], current), '')
  assert.doesNotMatch(trendText(data[3], current), /이동 폭/)
  assert.match(trendText(data[2], current), /101% → 103%/)
  assert.equal(
    seriesFor(
      Array.from({ length: 15 }, (_, i) => session(i)),
      current
    ).list.length,
    10
  )
})
test('history filters escape user names, mark unassessed warnings and handle one record', () => {
  const a = session(1, '%', '<img src=x>'),
    b = { ...a, when: 2, counts: { good: 0, warn: 0, info: 1 } }
  assert.match(trendHtml([a], a), /2개/)
  assert.deepEqual(seriesFor([a, b], a).series[2][2], [1, null])
  const html = historyPanel([a, b], groupKey(a))
  assert.ok(!html.includes('<img') && html.includes('&lt;img') && html.includes('<svg'))
})
test('compare cannot paint a distant landmark frame over a video gap', () => {
  assert.equal(comparisonFrame([], 1), null)
  assert.equal(comparisonFrame(frames, 1.02), frames[12])
  assert.equal(comparisonFrame(frames.slice(0, 2), 1), null)
})

test('positive feedback opens the measured arm even when a different arm finishes the set', () => {
  const reps = [0, 3].map(a => ({ a, b: a + 1.5, c: a + 1.5, d: a + 1.5, e: a + 3 }))
  const out = coach({
    exercise: 'highrow',
    frames: curlSet(),
    reps,
    stats: [{ arm: '왼팔' }, { arm: '오른팔' }],
    base: 0
  })
  for (const [title, time] of [
    ['당기는 범위', 1.5],
    ['돌려보내기', 3]
  ]) {
    const finding = byTitle(out, title)
    assert.equal(finding.target, 0)
    assert.equal(finding.t, time)
    assert.deepEqual(finding.reps, [])
  }
})
