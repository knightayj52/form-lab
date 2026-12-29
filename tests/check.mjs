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

import { createPlayback } from '../playback.js'
function playerTest(video = null) {
  const callbacks = new Map(),
    notices = []
  let next = 0
  const player = createPlayback({
    media: () => video,
    duration: () => 5,
    rate: () => 1,
    bounds: () => [1, 3],
    draw() {},
    change() {},
    clearMode() {},
    notify: msg => notices.push(msg),
    now: () => 0,
    schedule: fn => {
      callbacks.set(++next, fn)
      return next
    },
    cancel: id => callbacks.delete(id)
  })
  return {
    ...player,
    notices,
    callbacks,
    tick: t => {
      const [k, fn] = callbacks.entries().next().value
      callbacks.delete(k)
      fn(t)
    }
  }
}
test('playback clamps seeks, steps variable frame times and stops at the segment end', async () => {
  const p = playerTest()
  p.jump(-2)
  assert.equal(p.clock.time, 0)
  p.step(1, [0, 0.024, 0.088], 25)
  assert.ok(Math.abs(p.clock.time - 0.024) < 0.001)
  p.clock.segment = [2, 3]
  await p.play()
  p.tick(500)
  assert.equal(p.clock.time, 2.5)
  p.tick(1010)
  assert.equal(p.clock.time, 3)
  assert.equal(p.clock.playing, false)
  p.jump(8)
  assert.equal(p.clock.time, 5)
  assert.equal(p.clock.segment, null)
})
test('loop restarts inside the chosen segment and pause cancels pending frames', async () => {
  const p = playerTest()
  p.clock.segment = [1, 2]
  p.clock.loop = true
  await p.play()
  p.tick(1200)
  assert.equal(p.clock.time, 1)
  p.pause()
  assert.equal(p.callbacks.size, 0)
})
test('late playback rejection cannot stop a new playback request', async () => {
  const gate = Promise.withResolvers()
  const v = { pause() {}, duration: 5, play: () => gate.promise }
  const p = playerTest(v)
  const old = p.play()
  p.pause()
  v.play = async () => {}
  await p.play()
  gate.reject(Error())
  await old
  assert.equal(p.clock.playing, true)
  assert.equal(p.callbacks.size, 1)
  assert.deepEqual(p.notices, [])
})
import { revise, makeSpan, checkpointOf } from '../editor.js'
test('split, merge, remove and add validate a copy and preserve exact boundaries', () => {
  const span = (a, e) => makeSpan(a, e, [], 'manual', 0)
  const s = { lo: 0, hi: 5, reps: [span(0, 3), span(3, 5)] }
  const split = revise(s, 0, 1, [span(0, 1.6), span(1.6, 3)])
  assert.equal(split.reps.length, 3)
  assert.deepEqual(revise({ ...s, ...split }, 0, 2, [span(0, 3)]).reps, s.reps)
  const removed = revise(s, 1, 1, [])
  assert.equal(removed.index, 0)
  assert.deepEqual(revise({ ...s, ...removed }, 1, 0, [span(3, 5)]).reps, s.reps)
  for (const r of [span(0, 3.01), span(-1, 1), span(1, 1), span(NaN, 2)])
    assert.equal(revise(s, 0, 1, [r]), null)
  assert.equal(s.reps.length, 2)
})
test('automatic edit targets either motion direction and avoids missing points', () => {
  const rows = [2, null, 8, 4, 2].map((v, t) => ({ v, t }))
  assert.equal(makeSpan(0, 4, rows, 'v', 0).c, 2)
  assert.equal(makeSpan(0, 4, rows, 'v', -1).c, 3)
  assert.equal(makeSpan(0, 4, rows, 'v', 1).c, 2)
  assert.equal(makeSpan(0, 2, rows, 'v', 0).c, 1)
})
test('undo snapshots preserve selection and coordinates with at most 15 entries', () => {
  const history = [],
    s = structuredClone(record)
  for (let i = 0; i < 17; i++) checkpointOf(history, s, i % 4)
  s.frames[0].p = {}
  assert.equal(history.length, 15)
  const prior = JSON.parse(history.pop())
  assert.equal(prior.selected, 0)
  assert.deepEqual(prior.frames[0], frames[0])
})
import { createSaver, canStore, KEEP, storageMessage } from '../store.js'
test('running save flushes the newest edit before the user changes videos', async () => {
  const writes = [],
    wait = Promise.withResolvers()
  const saver = createSaver(
    async job => {
      writes.push(job)
      await wait.promise
    },
    () => {}
  )
  saver.queue(1)
  const first = saver.flush()
  saver.queue(2)
  saver.queue(3)
  const next = saver.flush()
  wait.resolve()
  assert.ok((await first) && (await next))
  assert.deepEqual(writes, [1, 3])
})
test('quota error stays visible without a retry storm and deletion prevents resurrection', async () => {
  const writes = [],
    s = createSaver(
      async v => {
        writes.push(v)
        if (v === 1) throw new DOMException('Full', 'QuotaExceededError')
      },
      () => {}
    )
  s.queue(1)
  assert.equal(await s.flush(), false)
  assert.match(s.failure, /공간/)
  s.queue(2)
  assert.equal(await s.flush(), false)
  s.reset()
  s.queue(2)
  assert.equal(await s.flush(), true)
  s.reset(true)
  s.queue(3)
  await s.flush()
  assert.deepEqual(writes, [1, 2])
  assert.equal(s.removed, true)
  assert.match(storageMessage(Error()), /권한/)
})
test('full library retains previous records while allowing an existing video to update', () => {
  const keys = Array.from({ length: KEEP }, (_, i) => String(i))
  assert.equal(canStore(keys, 'new'), false)
  assert.equal(canStore(keys, '0'), true)
  assert.match(storageMessage({ name: 'RecordLimitError' }), /120/)
})
test('camera angle groups prevent misleading comparisons and retain older records', () => {
  const a = session(3),
    b = { ...a, camera: 'side' },
    c = { ...a, camera: 'front' }
  assert.equal(trendText(b, c), '')
  assert.equal(trendText(a, b), '')
  assert.deepEqual(seriesFor([a, b, c], b).list, [b])
  assert.match(historyPanel([a, b, c], groupKey(b)), /측면/)
  assert.equal(restore(record, id).camera, 'side')
  const v6 = {
    ...record,
    version: 'form-lab/0.6',
    exercise: 'highrow',
    signal: 'pull',
    autoSide: false,
    direction: 1,
    customName: ''
  }
  assert.equal(restore(v6, id).camera, 'unknown')
  assert.equal(restore({ ...v6, version: 'form-lab/0.7', camera: 'diagonal' }, id).camera, 'diagonal')
  assert.equal(restore({ ...v6, camera: '__proto__' }, id).camera, 'unknown')
  assert.throws(() => restore({ ...v6, id: { ...id, duration: String(id.duration) } }, id))
  assert.throws(() => restore({ ...v6, exercise: 'frontSquat', signal: 'manual' }, id))
})

import { seekVideo } from '../media.js'
test('seek can be cancelled immediately and subsequent seeks can still succeed', async () => {
  const v = Object.assign(new EventTarget(), { currentTime: 0, readyState: 2 })
  const ctl = new AbortController()
  const pending = seekVideo(v, 1, ctl.signal)
  ctl.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  const next = seekVideo(v, 2)
  v.dispatchEvent(new Event('seeked'))
  await next
  assert.equal(v.currentTime, 2)
  const bad = seekVideo(v, 3)
  v.dispatchEvent(new Event('error'))
  await assert.rejects(bad, /탐색/)
})
for (const exercise of ['highrow', 'frontSquat']) {
  test(exercise + ' built-in example is detected, reviewed and restorable', () => {
    const [, signal, direction] = profiles[exercise]
    const data = {
      ...record,
      version: 'form-lab/0.7',
      exercise,
      signal,
      direction,
      autoSide: false,
      customName: '',
      frames: frames.map(f => demoFrame(f.t, exercise))
    }
    const { rows, key, base } = describe(data)
    data.reps = cycles(rows, key, direction, id.height).reps
    assert.equal(restore(data, id).reps.length, 4)
    const stats = data.reps.map(r => summarize(rows, r, key)),
      result = coach({ ...data, stats, base })
    if (exercise === 'highrow') {
      assert.ok(stats.every(s => s.arm === '양팔'))
      assert.deepEqual(byTitle(result, '양팔 이동 폭 유지').reps, [3])
    } else assert.deepEqual(byTitle(result, '무릎 간격').reps, [2])
  })
}
// 각 프리셋의 기본 측정 관절만 3회 움직인 합성 표본. 영상에서 관절을 찾는 정확도를 나타내지 않는다.
function fixture(signal, direction) {
  return Array.from({ length: 91 }, (_, i) => {
    const z = (1 - Math.cos((2 * Math.PI * i) / 30)) / 2,
      theta = ((60 + 100 * (direction === 1 ? z : 1 - z)) * Math.PI) / 180
    const p = {
      11: point(300, 210),
      13: point(300, 300),
      15: point(380, 300),
      23: point(300, 400),
      25: point(300, 515),
      27: point(300, 640)
    }
    const around = (x, y) => point(x + 95 * Math.sin(theta), y - 95 * Math.cos(theta))
    if (signal === 'knee') p[27] = around(300, 515)
    if (signal === 'elbow') p[15] = around(300, 300)
    if (signal === 'hip') p[25] = around(300, 400)
    if (signal === 'wristY') p[15] = point(420, 270 + 140 * direction * z)
    if (signal === 'shoulder') p[13] = point(300 + 95 * Math.sin(theta), 210 + 95 * Math.cos(theta))
    return { t: i / 10, p }
  })
}
for (const exercise of [
  'deadlift',
  'bench',
  'overhead',
  'row',
  'pullup',
  'pushup',
  'lunge',
  'curl',
  'lateral',
  'legpress',
  'lat'
]) {
  test(exercise + ' default signal detects three complete cycles at two image scales', () => {
    const [, signal, direction] = profiles[exercise]
    const widths = []
    for (const scale of [0.6, 1.2]) {
      const f = fixture(signal, direction)
      for (const frame of f)
        for (const point of Object.values(frame.p)) {
          point.x *= scale
          point.y *= scale
        }
      const input = {
        frames: f,
        exercise,
        signal,
        side: 1,
        autoSide: true,
        id: { height: 900 * scale },
        direction
      }
      const { rows, key, base } = describe(input)
      assert.equal(base, 0)
      const reps = cycles(rows, key, direction, input.id.height).reps
      assert.equal(reps.length, 3)
      const stats = reps.map(r => summarize(rows, r, key))
      assert.ok(stats.every(s => s.rom > 0))
      assert.ok(coach({ ...input, reps, stats, base }).findings.length > 0)
      widths.push(key === 'wristY' ? relativeWidth(stats[0].rom, torsoScale(f)) : stats[0].rom)
      for (const frame of f) frame.p = {}
      assert.equal(cycles(describe(input).rows, key, direction, input.id.height).reps.length, 0)
    }
    assert.ok(Math.abs(widths[0] - widths[1]) < 1e-7)
  })
}
test('front gap is stable under mirroring and zoom, flags hidden and crossed legs', () => {
  const f = frontSet(25)
  for (const { p } of f)
    for (const q of Object.values(p)) {
      q.x = 950 - q.x * 1.6
      q.y *= 1.6
    }
  assert.deepEqual(byTitle(review(f, 'frontSquat', 'y', 1), '무릎 간격').reps, [0, 1, 2])
  for (const { p, t } of f) if (Math.abs(t - 1.5) < 0.4) p[28].v = 0
  const report = byTitle(review(f, 'frontSquat', 'y', 1), '무릎 간격')
  assert.deepEqual(report.reps, [1, 2])
  assert.match(report.text, /1회는 간격 측정을 보류/)
  const p = f[0].p
  ;[p[25], p[26]] = [p[26], p[25]]
  assert.equal(kneeSpacing(p), null)
})
test('alternating left and right pulls followed by simultaneous reps stay in order', () => {
  const { rows } = describe({ frames: machine([0, 1, 0, 1, 2, 2]), exercise: 'highrow', side: 1, id })
  const { reps } = cycles(rows, 'pull', 1, 720)
  assert.deepEqual(
    reps.map(r => summarize(rows, r, 'pull').arm),
    ['왼팔', '오른팔', '왼팔', '오른팔', '양팔', '양팔']
  )
})

import { readFileSync, readdirSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
test('service worker precaches every module, expires only previous app caches and ignores personal data', async () => {
  const root = new URL('../', import.meta.url)
  const scope = 'https://example.test/form-lab/',
    handlers = {},
    deleted = []
  let urls = [],
    handled
  const cache = {
    addAll: requests => {
      urls = requests.map(r => r.url)
      assert.ok(requests.every(r => r.cache === 'reload'))
    },
    match: async () => 'offline'
  }
  const caches = {
    open: async () => cache,
    keys: async () => [
      'form-lab-shell-071a',
      'form-lab-shell-072a',
      'form-lab-shell-080a',
      'form-lab-shell-0100a',
      'form-lab-shell-0140a',
      'form-lab-shell-0160a',
      'form-lab-shell-0180a',
      'form-lab-shell-0200a',
      'form-lab-shell-0250a',
      'form-lab-shell-0300a',
      'form-lab-shell-0310a',
      'form-lab-shell-0320a',
      'other-app'
    ],
    delete: k => deleted.push(k)
  }
  const self = {
    registration: { scope },
    addEventListener: (k, fn) => (handlers[k] = fn),
    skipWaiting() {},
    clients: { claim() {} }
  }
  runInNewContext(readFileSync(new URL('sw.js', root), 'utf8'), { self, caches, URL, Request })
  for (const k of ['install', 'activate']) {
    handlers[k]({ waitUntil: p => (handled = p) })
    await handled
  }
  const sources = readdirSync(root).filter(x => x.endsWith('.js') && x !== 'sw.js')
  assert.deepEqual(
    sources.filter(x => !urls.includes(scope + x)),
    []
  )
  assert.deepEqual(deleted, [
    'form-lab-shell-071a',
    'form-lab-shell-072a',
    'form-lab-shell-080a',
    'form-lab-shell-0100a',
    'form-lab-shell-0140a',
    'form-lab-shell-0160a',
    'form-lab-shell-0180a',
    'form-lab-shell-0200a',
    'form-lab-shell-0250a',
    'form-lab-shell-0300a',
    'form-lab-shell-0310a'
  ])
  assert.ok(!urls.some(x => /\.mp4|\.json/.test(x)))
  for (const request of [
    new Request(scope + 'private.mp4'),
    new Request(scope + 'app.js', { method: 'POST' }),
    new Request(scope + 'app.js', { headers: { Authorization: 'test' } })
  ]) {
    handlers.fetch({ request, respondWith: () => assert.fail('unexpected interception') })
  }
  handlers.fetch({ request: new Request(scope + 'app.js'), respondWith: p => (handled = p) })
  assert.equal(await handled, 'offline')
})
test('history offers per-record backup and escapes the key on both actions', () => {
  const markup = historyHtml([{ ...session(1), key: 'a" onclick="bad' }])
  assert.match(markup, /data-backup="a&quot; onclick=&quot;bad"/)
  assert.match(markup, /data-del="a&quot; onclick=&quot;bad"/)
  assert.ok(!markup.includes(' onclick="bad'))
})

import { patterns, patternConfig, checks, focusOf, allowedFocus, choicesFor } from '../patterns.js'
import { exampleFrame } from '../examples.js'
import { guideHtml, findingsHtml } from '../views.js'
function movement(pattern) {
  const input = {
    ...patternConfig(pattern),
    version: 'form-lab/0.8',
    id,
    lo: 0,
    hi: 14.5,
    exercise: 'custom',
    camera: 'unknown',
    side: 1,
    customName: '새 운동',
    frames: Array.from({ length: 175 }, (_, i) => exampleFrame(i / 12, pattern))
  }
  const { rows, key } = describe(input)
  return { ...input, reps: cycles(rows, key, 0, 540, pattern).reps }
}
function inspectMotion(input) {
  const { rows, key, base } = describe(input)
  return coach({ ...input, resolved: key, base, stats: input.reps.map(r => summarize(rows, r, key)) })
    .findings
}
const rangeOf = list => list.find(x => x.title.includes('움직임 범위'))
for (const [pattern, p] of Object.entries(patterns)) {
  test(
    'movement ' + pattern + ' detects four cycles and the reduced final range, including after restore',
    () => {
      const input = movement(pattern),
        result = inspectMotion({ ...restore(input, id), id })
      assert.equal(input.reps.length, 4)
      const range = rangeOf(result)
      assert.deepEqual(range.reps, [3])
      assert.equal(range.target, 3)
      assert.equal(range.t, input.reps[3].c)
      assert.ok(range.text.includes(p.fix))
      assert.ok(guideHtml('custom', pattern).includes(p.cue))
      assert.ok(result.some(x => x.title === checks[focusOf(input)]))
      assert.ok(result.every(x => !x.title.includes('보류') && !/NaN|undefined|Infinity/.test(x.text)))
    }
  )
}
test('coaching follows movement intent and optional check, independently of exercise name', () => {
  const input = movement('row')
  const a = inspectMotion(input),
    b = inspectMotion({ ...input, pattern: 'curl' })
  assert.deepEqual(inspectMotion({ ...input, customName: '다른 이름' }), a)
  assert.deepEqual(a.find(x => x.title === checks.torso).reps, [2])
  assert.ok(rangeOf(b).text.includes(patterns.curl.fix))
  assert.ok(!b.some(x => x.title === checks.torso))
  assert.equal(inspectMotion({ ...input, focus: 'none' }).length, a.length - 1)
  assert.ok(inspectMotion({ ...input, focus: 'hip' }).some(x => x.title === checks.hip))
  assert.ok(choicesFor('elbow').includes('row') && choicesFor('elbow').includes('press'))
  assert.ok(rangeOf(inspectMotion({ ...input, pattern: 'auto', signal: 'elbow' })).title.includes('팔꿈치'))
})
test('movement holds evaluation for hidden endpoint, unsuitable view or missing secondary signal', () => {
  const input = movement('press')
  assert.equal(inspectMotion({ ...input, camera: 'front' })[0].title, '촬영 방향 확인')
  for (const { t, p } of input.frames) if (Math.abs(t - input.reps[3].c) < 0.4) p[15].v = p[16].v = 0.1
  const result = inspectMotion(input)
  assert.deepEqual(result.find(x => x.title === '동작 측정 보류').reps, [3])
  assert.deepEqual(rangeOf(result).reps, [])
  const extra = movement('curl')
  for (const { p } of extra.frames) p[23].v = p[24].v = 0.15
  assert.equal(inspectMotion(extra).find(x => x.title === '보조 측정 보류').reps.length, 4)
  assert.deepEqual(rangeOf(inspectMotion(extra)).reps, [3])
  assert.equal(inspectMotion({ ...extra, reps: [] }).length, 0)
})
test('reference needs three valid repetitions and return error targets the end', () => {
  const input = movement('press')
  input.reps = input.reps.slice(0, 1)
  assert.equal(rangeOf(inspectMotion(input)).level, 'info')
  input.reps[0].e = input.reps[0].c + 0.4
  const ret = inspectMotion(input).find(x => x.title === '시작 위치로 복귀')
  assert.equal(ret.level, 'warn')
  assert.equal(ret.t, input.reps[0].e)
})
test('speed compares valid timestamps to the first two repetitions', () => {
  const input = movement('row')
  const warp = t => (t <= 6.5 ? t : 6.5 + (t - 6.5) * 0.55)
  for (const r of input.reps) for (const k of Object.keys(r)) r[k] = warp(r[k])
  for (const f of input.frames) f.t = warp(f.t)
  assert.deepEqual(inspectMotion(input).find(x => x.title === '반복 속도').reps, [2, 3])
})
test('movement restore rejects unknown patterns, incompatible measurements, and contradictory checks', () => {
  const input = movement('row')
  for (const change of [
    { pattern: '__proto__' },
    { pattern: 'hinge' },
    { exercise: 'row' },
    { focus: 'constructor' },
    { focus: 'bend' }
  ])
    assert.throws(() => restore({ ...input, ...change }, id))
  assert.equal(allowedFocus('hip', 'hip'), false)
  assert.equal(focusOf({ ...input, focus: 'bend' }), 'none')
  assert.equal(restore({ ...input, version: 'form-lab/0.7' }, id).pattern, 'auto')
  assert.equal(restore(record, id).focus, 'auto')
  const history = []
  checkpointOf(history, { ...input, focus: 'knee' }, 1)
  assert.equal(JSON.parse(history[0]).focus, 'knee')
  assert.equal(JSON.parse(history[0]).pattern, 'row')
  assert.notEqual(groupKey(input), groupKey({ ...input, pattern: 'press' }))
  assert.notEqual(groupKey(input), groupKey({ ...input, focus: 'none' }))
  assert.equal(groupKey(input), groupKey({ ...input, focus: 'torso' }))
  assert.ok(
    !findingsHtml({ counts: {}, findings: [{ title: '<img>', text: '<script>', level: 'info' }] }).includes(
      '<img>'
    )
  )
})
test('paired signals handle mirroring and relative turn path cancels lateral camera translation', () => {
  for (const pattern of ['turn', 'fly', 'outward']) {
    const input = movement(pattern),
      original = rangeOf(inspectMotion(input))
    for (const f of input.frames) for (const point of Object.values(f.p)) point.x = 960 - point.x + f.t * 2
    assert.deepEqual(rangeOf(inspectMotion(input)), original)
    const frame = input.frames[0]
    frame.p[pattern === 'outward' ? 25 : 15].v = 0.1
    assert.equal(motionRow(frame, 0)[input.signal], null)
  }
})
test('multi-joint suggestions include the matching movement for all example sets without reading their name', () => {
  for (const pattern of Object.keys(patterns)) {
    const input = movement(pattern)
    const { key, rows } = describe({ ...input, ...patternConfig('auto'), customName: '' })
    const result = choicesFor(key, rows, torsoScale(input.frames))
    assert.ok(result.includes(pattern), pattern)
    assert.ok(result.length <= 4)
  }
  assert.deepEqual(choicesFor('elbow', Array(20).fill({ elbow: null })), [])
})
test('hidden start takes the reviewer to the start and never infers the missing angle', () => {
  const input = movement('press')
  for (const { t, p } of input.frames) if (t < input.reps[0].a + 0.4) p[15].v = p[16].v = 0.1
  assert.equal(inspectMotion(input).find(x => x.title === '동작 측정 보류').t, input.reps[0].a)
})
test('different directions on identical joints retain boundaries and start orientation', () => {
  const input = movement('press')
  const { rows, key } = describe(input)
  const result = cycles(rows, key, 0, 540, 'row')
  assert.equal(result.sign, 1)
  assert.deepEqual(result.reps, input.reps)
  const alt = movement('row')
  assert.equal(cycles(describe(alt).rows, key, 0, 540, 'press').sign, -1)
})

import { drive, access, validClient, DATA, VIDEO, unpack } from '../drive.js'
import { keyOf, accountName } from '../store.js'
import { summaryCards, weekData, trends, samples } from '../dashboard.js'
import { GOOGLE_CLIENT_ID } from '../google-config.js'
const owner10 = '123456'
function envelope10() {
  const r = movement('row')
  r.id = { ...id, size: 200, digest: 'a'.repeat(64) }
  const summary = {
    key: keyOf(r.id),
    saved: '2026-12-27T03:04:05.000Z',
    when: Date.now(),
    name: '테스트.mp4',
    title: '<동작>',
    exercise: r.exercise,
    signal: r.signal,
    reps: 4,
    unit: '°',
    avgTotal: 3,
    avgRom: 88,
    counts: { good: 2, warn: 0, info: 2 },
    findings: inspectMotion(r)
  }
  return { format: 'form-lab-drive/1', owner: owner10, summary, record: r }
}
const token10 = (permissions = [DATA]) => ({
  sub: owner10,
  token: 'mock',
  permissions,
  until: Date.now() + 60000
})
test('guest database remains accessible and two Google subjects use separate stores', () => {
  assert.equal(accountName(''), 'form-lab')
  assert.notEqual(accountName(''), accountName(owner10))
  assert.notEqual(accountName('123'), accountName('234'))
})
test('client setting accepts only public web client IDs', () => {
  assert.ok(!GOOGLE_CLIENT_ID || validClient(GOOGLE_CLIENT_ID))
  for (const value of [
    'abc',
    '',
    null,
    '123-abc.apps.googleusercontent.com.example.com',
    'https://example.com'
  ])
    assert.ok(!validClient(value))
  assert.ok(validClient('123-abc.apps.googleusercontent.com'))
})
const id10 = '123-test.apps.googleusercontent.com'
const oauth10 = (grant, verify = () => {}) => ({
  initTokenClient(config) {
    verify(config)
    return {
      requestAccessToken() {
        config.callback({ access_token: 'mock', expires_in: 3000, scope: grant })
      }
    }
  }
})
const identity10 = async (url, options) => {
  assert.equal(url, 'https://openidconnect.googleapis.com/v1/userinfo')
  assert.equal(options.headers.Authorization, 'Bearer mock')
  return Response.json({ sub: owner10, email: 'tester@example.test', name: 'Test' })
}
test('initial Google login asks for no Drive scopes and binds verified profile to memory', async () => {
  const user = await access(
    id10,
    [],
    undefined,
    oauth10('openid', cfg => {
      assert.equal(cfg.scope, 'openid email profile')
      assert.equal(cfg.include_granted_scopes, false)
    }),
    identity10
  )
  assert.equal(user.sub, owner10)
  assert.deepEqual(user.permissions, [])
  assert.ok(user.until > Date.now())
})
test('Drive permission extension refuses different account, partial denial and closed popup', async () => {
  await assert.rejects(access(id10, [DATA], '123', oauth10(DATA), identity10), /처음 로그인/)
  await assert.rejects(access(id10, [DATA, VIDEO], owner10, oauth10(DATA), identity10), /권한/)
  await assert.rejects(
    access(id10, [], null, { initTokenClient: c => ({ requestAccessToken: c.error_callback }) }, identity10),
    /팝업/
  )
})
test('access expiration and missing permissions stop before network requests', async () => {
  const forbidden = () => assert.fail('network call')
  await assert.rejects(drive({ ...token10(), until: 0 }, forbidden).latest(), /만료/)
  await assert.rejects(drive(token10([]), forbidden).latest(), /먼저/)
  await assert.rejects(
    drive(token10(), forbidden).video(new Blob(['test'], { type: 'video/webm' }), 'a'),
    /먼저/
  )
})
test('Drive backups restore with the same identity, feedback, pattern and coordinates', () => {
  const data = envelope10()
  const out = unpack(data, owner10)
  assert.deepEqual(out.record.reps, data.record.reps)
  assert.equal(out.summary.pattern, 'row')
  assert.equal(out.record.frames.length, 175)
  assert.equal(out.summary.key, keyOf(out.record.id))
  assert.match(historyHtml([out.summary]), /&lt;동작&gt;/)
})
test('foreign or corrupt Drive metadata, markup in counts, invalid coordinates and stale keys are refused', () => {
  const data = envelope10()
  assert.throws(() => unpack(data, 'different'))
  for (const change of [
    x => (x.summary.reps = '<b>'),
    x => (x.summary.counts.info = '3'),
    x => (x.summary.key = 'bad'),
    x => (x.summary.saved = 'bad'),
    x => (x.record.frames[0].p[11].x = -1),
    x => (x.record.id.height = undefined),
    x => (x.summary.findings = [null])
  ]) {
    const x = structuredClone(data)
    change(x)
    assert.throws(() => unpack(x, owner10))
  }
})
test('Drive listing follows pages and retains the most recent copy of each video', async () => {
  const { key, saved } = envelope10().summary
  let page = 0
  const list = await drive(token10(), async (url, opt) => {
    const q = new URL(url).searchParams
    assert.equal(q.get('spaces'), 'appDataFolder')
    assert.equal(q.get('pageToken'), page ? 'next' : null)
    assert.equal(opt.cache, 'no-store')
    page++
    return Response.json({
      nextPageToken: page === 1 ? 'next' : null,
      files: [
        {
          id: 'file' + page,
          size: '123',
          appProperties: { key, saved: page === 1 ? saved : '2026-12-28T03:04:05.000Z' }
        }
      ]
    })
  }).latest()
  assert.equal(page, 2)
  assert.equal(list.size, 1)
  assert.equal(list.get(key).id, 'file2')
})
const sessionUrl10 = 'https://www.googleapis.com/upload/drive/v3/files?upload_id=test'
const start10 = () => new Response(null, { headers: { location: sessionUrl10 } })
test('JSON backup is private, does not contain a token and can be downloaded after a restore on another device', async () => {
  const { summary, record } = envelope10()
  const index = new Map(),
    methods = []
  let blob
  const remote = drive(token10(), async (url, opt) => {
    assert.equal(opt.headers.Authorization, 'Bearer mock')
    methods.push(opt.method || 'GET')
    if (opt.method === 'POST' || opt.method === 'PATCH') {
      const meta = JSON.parse(opt.body)
      assert.deepEqual(meta.parents, opt.method === 'POST' ? ['appDataFolder'] : undefined)
      assert.equal(meta.appProperties.key, summary.key)
      return start10()
    }
    if (opt.method === 'PUT') {
      assert.equal(url, sessionUrl10)
      blob = opt.body
      assert.equal(blob.type, 'application/json')
      assert.ok(!(await blob.text()).includes('"token"'))
      return Response.json({ id: 'one' })
    }
    assert.match(url, /one\?alt=media/)
    return new Response(blob)
  })
  assert.equal(await remote.backup(summary, record, index), true)
  assert.equal(await remote.backup(summary, record, index), false)
  const imported = await remote.download(index.get(summary.key))
  assert.equal(imported.summary.reps, 4)
  assert.equal(imported.record.frames.length, 175)
  assert.equal(await remote.backup({ ...summary, saved: '2026-12-28T00:00:00.000Z' }, record, index), true)
  assert.equal(await remote.backup(summary, record, index), false)
  assert.deepEqual(methods, ['POST', 'PUT', 'GET', 'PATCH', 'PUT'])
})
test('video permission saves only the explicit blob in My Drive with no analysis or appData metadata', async () => {
  const file = new Blob(['synthetic'], { type: 'video/mp4' })
  const remote = drive(token10([VIDEO]), async (url, opt) => {
    if (opt.method === 'POST') {
      assert.deepEqual(JSON.parse(opt.body), { name: 'FORM LAB · sample.mp4', mimeType: 'video/mp4' })
      return start10()
    }
    assert.equal(opt.body, file)
    return Response.json({ id: 'video1' })
  })
  assert.equal(await remote.video(file, 'sample.mp4'), 'video1')
})
test('failed transmission never advances the backup index and does not follow untrusted endpoints', async () => {
  const data = envelope10(),
    index = new Map()
  for (const status of [401, 403, 500]) {
    const client = drive(token10(), async () => new Response(null, { status }))
    await assert.rejects(client.backup(data.summary, data.record, index), status === 401 ? /만료/ : /Drive/)
  }
  let calls = 0
  const remote = drive(token10(), async () => {
    calls++
    return new Response(null, { headers: { Location: 'https://example.test/upload' } })
  })
  await assert.rejects(remote.backup(data.summary, data.record, index))
  assert.equal(calls, 1)
  assert.equal(index.size, 0)
  await assert.rejects(remote.download({ id: 'big', size: 16000001 }))
  assert.equal(calls, 1)
})
test('home and rolling weeks count local calendar days, not UTC dates or duplicate days', () => {
  const now = new Date(2026, 11, 28, 0, 5)
  const s = envelope10().summary
  const entries = [
    { ...s, when: now.getTime() },
    { ...s, when: now.getTime() },
    { ...s, when: now.getTime() - 600000 }
  ]
  const w = weekData(entries, now)
  assert.equal(w.length, 7)
  assert.equal(w[0].count, 2)
  assert.equal(w[0].today, true)
  const d = weekData(entries, now, true)
  assert.equal(d[5].count, 1)
  assert.equal(d[6].reps, 8)
  const html = summaryCards(entries, now)
  assert.match(html.recentList, /&lt;동작&gt;/)
  assert.match(html.totals, /12<em>회/)
  assert.match(trends(entries), /&lt;동작&gt;/)
  assert.match(trends([]), /첫 분석 시작/)
  assert.equal((samples().match(/data-sample=/g) || []).length, 6)
})
test('app shell has unique controls, camera capture, standalone icons, and no automatic Google requests', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])
  assert.equal(ids.length, new Set(ids).size)
  assert.match(html, /capture="environment"/)
  assert.match(html, /apple-touch-icon/)
  assert.ok(!html.includes('accounts.google.com/gsi/client'))
  const manifest = JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'))
  assert.equal(manifest.display, 'standalone')
  for (const icon of manifest.icons)
    assert.ok(readFileSync(new URL('../' + icon.src, import.meta.url)).length)
})

import { makeScenes, highlights, cueAt, traceIds, recap } from '../scenes.js'
import { moviePlan, wrapText, recordVideo } from '../movie.js'
import { coachingMarks } from '../draw.js'

test('auto ranks a matching signal on all movement examples, independent of the name', () => {
  for (const [pattern, p] of Object.entries(patterns)) {
    const input = { ...movement(pattern), ...patternConfig('auto'), customName: '다른 이름' }
    const { rows, key } = describe(input)
    assert.equal(key, p.signal, pattern)
    assert.equal(choicesFor(key, rows, torsoScale(input.frames))[0], pattern)
    assert.equal(cycles(rows, key, 0, 540).reps.length, 4)
  }
})
test('a single reversed landmark at peak cannot split a rep or mutate the recorded values', () => {
  const rows = Array.from({ length: 51 }, (_, i) => ({
    t: i / 10,
    knee: i === 25 ? 700 : 90 + 60 * Math.cos((i * Math.PI) / 25)
  }))
  const reps = cycles(rows, 'knee', -1, 540).reps
  assert.equal(reps.length, 1)
  assert.ok(Math.abs(reps[0].c - 2.5) < 0.12)
  assert.equal(rows[25].knee, 700)
})
test('after a long setup one continuous rep counts but one isolated jump does not', () => {
  const idle = Array.from({ length: 450 }, (_, i) => ({ t: i / 10, wristY: 100 }))
  idle[110].wristY = 290
  assert.equal(cycles(idle, 'wristY', 1, 540).reps.length, 0)
  for (let i = 400; i <= 420; i++) idle[i].wristY = 100 + 50 * (1 - Math.cos(((i - 400) * Math.PI) / 10))
  assert.equal(cycles(idle, 'wristY', 1, 540).reps.length, 1)
})
test('auto resists long unidirectional drift on unrelated joints', () => {
  const input = movement('curl')
  for (const f of input.frames) for (const p of Object.values(f.p)) p.x += f.t * 25
  assert.equal(describe({ ...input, ...patternConfig('auto') }).key, 'elbow')
})
test('a faster return is timed in that phase even if total duration is similar', () => {
  const m = movement('press')
  const warp = t => (t <= 8 ? t : t <= 9.5 ? 8 + (t - 8) * 0.51 : t - 0.735)
  for (const f of m.frames) f.t = warp(f.t)
  for (const r of m.reps) for (const k in r) r[k] = warp(r[k])
  const findings = inspectMotion(m)
  const x = findings.find(x => x.title === '복귀 구간 단축')
  assert.deepEqual(x.reps, [2])
  assert.equal(x.t, (m.reps[2].d + m.reps[2].e) / 2)
  assert.match(x.scenes[0].tip, /앞으로 밀기/)
  assert.deepEqual(findings.find(x => x.title === '반복 속도').reps, [])
})
test('high row return tempo compares only the same arm and opens the corresponding rep', () => {
  const input = { exercise: 'highrow', frames: machine([0, 1, 0, 1, 0, 1]), side: 0, id }
  const { rows, key, base } = describe(input)
  const reps = cycles(rows, key, 1, 720).reps
  const stats = reps.map(r => summarize(rows, r, key))
  for (const s of stats) if (s.arm === '오른팔') s.up = 0.6
  stats[4].up = 0.45
  const findings = coach({ ...input, reps, stats, base }).findings
  assert.deepEqual(findings.find(x => x.title === '왼팔 복귀 시간').reps, [4])
  assert.ok(!findings.some(x => x.title === '오른팔 복귀 시간'))
  const scenes = makeScenes({ ...input, reps }, { findings }, key)
  assert.equal(scenes[0].i, 4)
  assert.equal(scenes[0].joint, 'pull')
  assert.ok(scenes.some(x => x.reference))
  assert.ok(scenes.filter(x => x.held).every(x => x.joint === null))
})
test('a separate reason and time is kept for each missing endpoint', () => {
  const m = movement('row')
  for (const f of m.frames)
    if (Math.abs(f.t - m.reps[0].a) < 0.4 || Math.abs(f.t - m.reps[2].e) < 0.4) f.p[15].v = f.p[16].v = 0
  const scenes = makeScenes(m, { findings: inspectMotion(m) }, 'elbow')
  const missing = scenes.filter(x => x.title === '동작 측정 보류')
  assert.equal(missing.find(x => x.i === 0).t, m.reps[0].a)
  assert.equal(missing.find(x => x.i === 2).t, m.reps[2].e)
  assert.ok(missing.every(x => x.held && !x.joint))
})
test('each movement links the changed fourth rep to an exercise-specific correction', () => {
  for (const [id, p] of Object.entries(patterns)) {
    const m = movement(id)
    const scenes = makeScenes(m, { findings: inspectMotion(m) }, m.signal)
    const x = scenes.find(x => x.title.includes('움직임 범위'))
    assert.equal(x.tip, p.fix)
    assert.equal(x.i, 3)
    assert.equal(x.t, m.reps[3].c)
    assert.equal(cueAt(scenes, x.t, x), x)
    assert.ok(traceIds(x.joint, 1).length)
    assert.ok(recap(m, scenes).text)
  }
})
test('automatic film prioritizes findings then orders distinct, separated stops in time', () => {
  const scenes = [8, 4, 6, 6.1, 1, 10, 14].map((t, i) => ({
    t,
    index: i === 6 ? 0 : i,
    detail: '측정',
    tip: '조언'
  }))
  const chosen = highlights(scenes)
  assert.deepEqual(
    chosen.map(x => x.t),
    [1, 4, 6, 8]
  )
  assert.equal(cueAt(scenes, 2), undefined)
  assert.equal(cueAt(scenes, 6.04, scenes[3]), scenes[3])
  assert.deepEqual(moviePlan({ coaching: false, scenes: chosen }, 3, 9), { stops: [], duration: 6 })
  const plan = moviePlan({ coaching: true, scenes: chosen }, 3, 9)
  assert.equal(plan.stops.length, 3)
  assert.ok(Math.abs(plan.duration - 16.2) < 0.001)
})
test('short clips without reps request boundary review, not fabricated correction', () => {
  const result = recap({ exercise: 'custom', reps: [] }, [])
  assert.match(result.text, /구간/)
  assert.equal(moviePlan({ coaching: true, scenes: [] }, 1, 2).duration, 4)
})
test('Korean subtitle wrapping handles long tokens without losing words', () => {
  const text = '복귀 시각 1.35초입니다. 손목과팔꿈치가겹치는지확인하세요.'
  const lines = wrapText(text, 8, s => s.length)
  assert.equal(lines.join('').replaceAll(' ', ''), text.replaceAll(' ', ''))
  assert.ok(lines.every(x => x.length <= 8))
})
test('coaching traces do not bridge a missing joint, a time gap or a rep boundary', () => {
  const segments = []
  const g = {
    beginPath() {},
    arc() {},
    stroke() {},
    setLineDash() {},
    moveTo(x) {
      this.from = x
    },
    lineTo(x) {
      segments.push([this.from, x])
    }
  }
  const frames = [0, 0.1, 0.2, 0.3, 0.4, 1, 1.1].map((t, i) => ({
    t,
    p: { 15: point(i, 1, i === 2 ? 0 : 1) }
  }))
  const opt = { side: 0, rep: { a: 0.1 }, key: 'wristY' }
  coachingMarks(g, frames, frames.at(-1), opt, 1, {})
  assert.deepEqual(segments, [
    [3, 4],
    [5, 6]
  ])
  coachingMarks(g, frames, frames.at(-1), { ...opt, scene: { held: true } }, 1, {})
  assert.equal(segments.length, 2)
})
test('recorder closes the stream and animation on cancellation during a coaching stop', async () => {
  const abort = new AbortController()
  let stopped = 0,
    cleared = 0
  const labels = []
  const g = new Proxy(
    { measureText: t => ({ width: t.length * 15 }), fillText: t => labels.push(t) },
    { get: (obj, k) => obj[k] ?? (() => {}) }
  )
  const canvas = () => ({
    getContext: () => g,
    captureStream: () => ({ getTracks: () => [{ stop: () => stopped++ }] })
  })
  class Recorder {
    static isTypeSupported() {
      return true
    }
    start() {
      this.state = 'recording'
    }
    stop() {
      this.state = 'inactive'
      this.onstop()
    }
  }
  const doc = new EventTarget()
  doc.createElement = canvas
  const saved = []
  const install = (k, value) => {
    saved.push([k, globalThis[k]])
    globalThis[k] = value
  }
  install('document', doc)
  install('window', { MediaRecorder: Recorder })
  install('MediaRecorder', Recorder)
  install('requestAnimationFrame', fn => {
    queueMicrotask(() => fn(performance.now() + 50))
    return 1
  })
  install('cancelAnimationFrame', () => cleared++)
  try {
    const m = movement('row')
    const x = { ...makeScenes(m, { findings: inspectMotion(m) }, m.signal)[0], t: 0 }
    await assert.rejects(
      recordVideo(
        null,
        m,
        { key: m.signal, example: 'row', exercise: 'custom', coaching: true, scenes: [x], title: '예시' },
        () => ({ phase: '', side: 0 }),
        abort.signal,
        () => abort.abort()
      ),
      { name: 'AbortError' }
    )
    assert.ok(labels.some(x => x.includes('다시 보기')))
    assert.equal(stopped, 1)
    assert.equal(cleared, 1)
  } finally {
    for (const [k, v] of saved)
      if (v === undefined) delete globalThis[k]
      else globalThis[k] = v
  }
})

import { phaseTime, prepareSet, repChanges, movementBox } from '../sessionCompare.js'
import { exampleSets, growthReport, change, observations, compatible, reportGroups } from '../growth.js'
const date16 = new Date(2026, 11, 27, 0, 5)
const demo16 = exampleSets(date16)
const sets16 = demo16.map(s => s.summary)
test('two unequal reps align at start, transition and return even with asymmetric timing', () => {
  const a = { a: 1, c: 2, e: 5 },
    b = { a: 10, c: 14, e: 16 }
  assert.deepEqual(
    [-1, 25, 50, 75, 105].map(t => phaseTime(a, t)),
    [1, 1.5, 2, 3.5, 5]
  )
  assert.deepEqual(
    [0, 25, 50, 75, 100].map(t => phaseTime(b, t)),
    [10, 12, 14, 15, 16]
  )
})
test('old squat and all 19 patterns reopen as comparable sets with valid rep durations', () => {
  for (const r of [record, ...Object.keys(patterns).map(movement)]) {
    const s = {
      key: keyOf(r.id),
      exercise: r.exercise || 'squat',
      signal: r.signal || 'knee',
      camera: r.camera,
      reps: r.reps.length,
      pattern: r.pattern,
      focus: r.focus
    }
    const set = prepareSet({ record: r, summary: s }, s)
    assert.equal(set.stats.length, 4)
    assert.ok(
      set.stats.every(m => m.total > 0 && m.range > 0),
      r.pattern
    )
  }
})
test('restored set must match expected file, timestamp, count and camera', () => {
  const item = demo16[0],
    s = item.summary
  for (const change of [
    { key: 'unknown' },
    { saved: 'old' },
    { reps: 2 },
    { camera: 'back' },
    { signal: 'knee' }
  ]) {
    const summary = { ...s, ...change }
    assert.throws(() => prepareSet({ ...item, summary }, change.saved ? s : summary))
  }
})
test('high row arm mismatch, unknown arm, opposite direction and missing scale withhold comparisons', () => {
  const a = { arm: '왼팔', total: 3, down: 1, up: 2, sign: 1, range: 50 }
  for (const arm of ['오른팔', '양팔', '미확인'])
    assert.match(repChanges(a, { ...a, arm }, 'pull')[0], /같은 팔/)
  assert.match(repChanges(a, { ...a, sign: -1 }, 'pull')[0], /방향/)
  assert.match(repChanges(a, { ...a, range: null }, 'pull').at(-1), /보류/)
  assert.match(repChanges(a, { ...a, range: 62 }, 'pull').at(-1), /\+12%p/)
  assert.equal(repChanges(a, a, 'manual').length, 1)
})
test('automatic framing considers the entire set and ignores invisible outliers', () => {
  const crop = movementBox(
    [{ p: { 11: point(30, 25), 12: point(959, 530, 0) } }, { p: { 11: point(90, 105) } }],
    id
  )
  assert.equal(crop.x, 60)
  assert.ok(crop.width > 60 && crop.width < 100)
  assert.equal(movementBox([{ p: {} }], id), null)
})
test('growth examples are three separate synthetic records computed with real analysis', () => {
  assert.equal(new Set(sets16.map(s => s.key)).size, 3)
  assert.ok(
    demo16.every(item => item.record.id.size === 0 && prepareSet(item, item.summary).stats.length === 4)
  )
  assert.ok(sets16[0].avgRom > sets16[2].avgRom)
  assert.equal(reportGroups(sets16).length, 1)
})
test('rolling report counts local calendar days once and compares the preceding window across a year', () => {
  const now = new Date(2027, 0, 2, 0, 2)
  const entries = [-14, -13, -7, -6, -1, 0, 0, 1].map((n, i) => ({
    ...sets16[0],
    when: new Date(2027, 0, 2 + n, 0, 0).getTime(),
    key: String(i)
  }))
  const r = growthReport(entries, entries[0], 7, now)
  assert.deepEqual(r.activity, { days: 3, sets: 4, reps: 16 })
  assert.deepEqual(r.prior, { days: 2, sets: 2, reps: 8 })
  assert.equal(growthReport(entries, entries[0], 30, now).list.length, 7)
  assert.equal(growthReport(entries, entries[0], 90, now).prior.sets, 0)
})
test('only same exercise, signal, view, unit, pattern and focus participate, ordered by file date', () => {
  const s = sets16[0]
  const extra = [
    { title: '새 운동' },
    { exercise: 'row' },
    { signal: 'knee' },
    { camera: 'front' },
    { unit: '%' },
    { pattern: 'press' },
    { focus: 'none' },
    { reps: 0 }
  ].map(x => ({ ...s, ...x }))
  assert.deepEqual(compatible([...sets16, ...extra], s), sets16.slice().reverse())
  const first = { ...s, saved: '2025-01-01' }
  assert.equal(compatible([s, first], s)[0], first)
})
test('no fictitious improvement or comparison controls with zero or one usable set', () => {
  const s = sets16[0]
  assert.equal(growthReport([s], s).changes.length, 0)
  assert.doesNotMatch(trends([s]), /growthCompare/)
  assert.doesNotMatch(trends([{ ...s, reps: 0 }]), /reportSave|growthCompare/)
  assert.match(trends(sets16), /growthCompare/)
})
test('displayed endpoints, rounded change, missing data and mismatched measured sides agree', () => {
  assert.equal(change(104.805, 104.851, '°'), '104.8° → 104.9° (+0.1°)')
  assert.equal(change(null, 0, '°'), '측정 보류')
  const report = growthReport([{ ...sets16[2], measuredSide: 1 }, sets16[0]], sets16[0])
  assert.match(report.changes.at(-1), /보류/)
  assert.equal(report.chart[0].avgRom, null)
  assert.match(repChanges({ base: 1 }, { base: 0 }, 'elbow').at(-1), /보류/)
})
test('counts repeated warnings once per set, does not infer success from unavailable findings', () => {
  const warning = { title: '몸통', text: '확인', level: 'warn' }
  const s = { ...sets16[0], findings: [warning, warning] }
  assert.match(observations([s, s]).join(' '), /2세트 중 2세트/)
  assert.match(
    observations([s, { ...s, findings: [], counts: { good: 0, warn: 0, info: 1 } }]).join(' '),
    /보류/
  )
})
test('text report omits source filename and coordinates and markup escapes the title and feedback', () => {
  const s = {
    ...sets16[0],
    title: '<script>',
    name: 'private.mp4',
    findings: [{ level: 'warn', title: '<i>', text: '<b>' }]
  }
  const html = trends([s])
  assert.match(html, /&lt;script&gt;/)
  assert.match(html, /&lt;i&gt;.*&lt;b&gt;/)
  assert.doesNotMatch(growthReport([s], s).text, /private.mp4|frames|progress-example/)
})
test('Drive keeps measured side when available and accepts older summaries without it', () => {
  const data = envelope10()
  assert.equal(unpack(data, owner10).summary.measuredSide, undefined)
  data.summary.measuredSide = 0
  assert.equal(unpack(data, owner10).summary.measuredSide, 0)
  data.summary.measuredSide = 5
  assert.equal(unpack(data, owner10).summary.measuredSide, undefined)
})
test('feedback transitions require the same title and an actual positive or warning judgement', () => {
  const s = level => ({ ...sets16[0], findings: [{ title: '복귀', level, text: '연습' }] })
  assert.match(observations([s('warn'), s('good')]).join(' '), /좋아요로 바뀐 항목 · 복귀/)
  assert.match(observations([s('good'), s('warn')]).join(' '), /고칠 점으로 바뀐 항목 · 복귀/)
  assert.doesNotMatch(observations([s('warn'), s('info')]).join(' '), /바뀐 항목/)
})

import {
  normalizeSet,
  performance as performance18,
  validDate,
  monthGrid,
  remaining,
  routineNames,
  linked,
  allSets,
  localDay,
  conditionLabel,
  volumeText,
  selectConditions
} from '../journal.js'
import {
  quality,
  qualityLines,
  referencePoint,
  mission,
  cues,
  personalPanel,
  drawReference
} from '../personal.js'
import { pdfBytes, pairFilm } from '../share.js'
import { storageFor } from '../store.js'
const base18 = {
  title: '하이로우',
  date: '2026-12-27',
  kg: '50',
  reps: '12',
  rpe: '8',
  rir: '2',
  rest: '60',
  support: '가슴 지지',
  posture: '앉아서',
  equipment: '머신'
}
test('workout form preserves decimal weights, effort, zero reserve and blank optional fields', () => {
  const a = normalizeSet({ ...base18, kg: '12.25', rpe: '7.5', rir: '0', rest: '', arm: '왼팔' })
  assert.equal(a.kg, 12.25)
  assert.equal(a.rpe, 7.5)
  assert.equal(a.rir, 0)
  assert.equal(a.rest, null)
  assert.equal(a.arm, '왼팔')
  assert.equal(conditionLabel(a), '머신 · 앉아서 · 가슴 지지')
})
test('workout form rejects nonfinite, fractional repetitions, malformed dates and invalid limits', () => {
  for (const change of [
    { date: '2026-02-29' },
    { kg: -1 },
    { kg: 'NaN' },
    { kg: Infinity },
    { reps: 0 },
    { reps: 1.5 },
    { title: ' ' },
    { rpe: 11 },
    { rpe: 1.25 },
    { rir: -1 },
    { rest: 3601 }
  ]) {
    assert.throws(() => normalizeSet({ ...base18, ...change }))
  }
  assert.equal(normalizeSet({ ...base18, equipment: '<img>' }).equipment, '미지정')
})
test('volume and personal bests distinguish daily total, heaviest load, and highest reps', () => {
  const sets = [
    [40, 12],
    [50, 12],
    [60, 10],
    [60, 8]
  ].map(([kg, reps]) => normalizeSet({ ...base18, kg, reps }))
  sets.push(normalizeSet({ ...base18, date: '2026-12-26', kg: 80, reps: 1 }))
  assert.deepEqual(performance18(sets), {
    count: 5,
    reps: 43,
    weighted: 5,
    volume: 2240,
    peak: 80,
    bestReps: 12,
    bestDay: 2160
  })
})
test('unweighted sets do not invent tonnage or suppress the repetition count', () => {
  const a = normalizeSet({ ...base18, kg: '' })
  assert.equal(performance18([a]).volume, null)
  assert.equal(performance18([a]).reps, 12)
  assert.equal(volumeText(null), '—')
  assert.equal(performance18([a, { ...a, kg: 0 }]).volume, 0)
})
test('month grid respects leap years and local dates across year boundaries', () => {
  assert.equal(monthGrid('2024-02-14').length, 29)
  assert.equal(monthGrid('2026-02-27').length, 28)
  assert.equal(monthGrid('2026-12-31')[0], '2026-12-01')
  assert.ok(!validDate('2026-01-32'))
  assert.ok(validDate('2024-02-29'))
})
test('linked analysis replaces date and uses current repetitions without double counting', () => {
  const s = { ...sets16[0], title: '하이로우', reps: 2 }
  const fill = { ...normalizeSet({ ...base18, date: '2026-12-11', kg: 35 }), video: s.key }
  const item = linked(s, [fill])
  assert.equal(localDay(new Date(item.when)), fill.date)
  const all = allSets([fill], [item])
  assert.equal(all.length, 1)
  assert.equal(performance18(all).volume, 70)
  assert.equal(linked({ ...s, title: '다른 동작', log: null }, [fill]).log, null)
  assert.equal(allSets([fill], []).length, 0)
})
test('routine order and duplicates survive validation, empty and oversized routines rejected', () => {
  assert.deepEqual(routineNames('스쿼트, 벤치\n스쿼트'), ['스쿼트', '벤치', '스쿼트'])
  assert.throws(() => routineNames(' , '))
  assert.throws(() => routineNames('x,'.repeat(41)))
})
test('rest countdown uses absolute time and clamps at zero after background delay', () => {
  assert.equal(remaining(20000, 10001), 10)
  assert.equal(remaining(20000, 19999), 1)
  assert.equal(remaining(20000, 30000), 0)
})
test('journal storage scope separates guest and different accounts', () => {
  const keys = ['', '123', '456'].map(sub => storageFor(sub).scope)
  assert.equal(new Set(keys).size, 3)
  assert.equal(keys[0], 'form-lab')
})
function inspect18(name, findings = []) {
  const data = movement(name),
    { rows, key } = describe(data)
  const stats = data.reps.map(r => summarize(rows, r, key))
  return { data, stats, rows, key, q: quality(stats, rows, key, torsoScale(data.frames), findings) }
}
test('personal reference and late range change are computed for all 19 synthetic patterns', () => {
  for (const name of Object.keys(patterns)) {
    const { q } = inspect18(name)
    assert.equal(q.valid, 4, name)
    assert.equal(q.pick.target, 3, name)
    assert.ok(q.pick.ref < 3, name)
    assert.ok(q.groups[0].late < 0, name)
  }
})
test('flagged repetitions cannot become the personal reference', () => {
  const { q } = inspect18('row', [{ level: 'warn', reps: [0, 1, 2, 3] }])
  assert.equal(q.pick, null)
  const { q: partial } = inspect18('row', [{ level: 'warn', reps: [0, 1, 3] }])
  assert.equal(partial.pick.ref, 2)
})
test('no ghost for hidden transition, unscaled displacement or manual segments', () => {
  const { stats, rows, key } = inspect18('row')
  const masked = rows.map(r => ({ ...r, [key]: stats.some(x => Math.abs(x.c - r.t) < 0.3) ? null : r[key] }))
  assert.equal(quality(stats, masked, key, 200).pick, null)
  assert.equal(quality(stats, rows, 'manual', 200).valid, 0)
  const d = inspect18('overhead')
  assert.equal(quality(d.stats, d.rows, d.key, null).pick, null)
})
test('high row counts each arm separately and does not pair opposite arms', () => {
  const { rows, key } = describe({ frames: machine([0, 1, 0, 1, 2]), exercise: 'highrow', side: 0, id })
  const stats = cycles(rows, key, 1, 720).reps.map(r => summarize(rows, r, key))
  const q = quality(stats, rows, key, 100)
  assert.equal(q.arms.왼팔.count, 2)
  assert.equal(q.arms.오른팔.count, 2)
  assert.equal(q.arms.양팔.count, 1)
  assert.equal(stats[q.pick.ref].arm, stats[q.pick.target].arm)
  assert.match(qualityLines(q).join(' '), /좌우 평균/)
})
test('personal overlay anchors unequal reps at the same phase and does not fill timing gaps', () => {
  const ref = { a: 0, c: 1, e: 3 },
    target = { a: 4, c: 7, e: 8 },
    frames = [0, 1, 3].map(t => ({ t, p: {} }))
  assert.equal(referencePoint(frames, ref, target, 7).t, 1)
  assert.equal(referencePoint(frames, ref, target, 8).t, 3)
  assert.equal(referencePoint(frames, ref, target, 5.5), null)
  assert.equal(referencePoint(frames, ref, target, 9), null)
})
test('arrows require visible endpoints, and point toward the reference joint', () => {
  const moves = [],
    g = {
      save() {},
      restore() {},
      beginPath() {},
      stroke() {},
      moveTo() {},
      lineTo(x, y) {
        moves.push([x, y])
      }
    }
  const frames = [0, 1, 2, 3, 4, 5].map(t => ({ t, p: { 15: point(t < 3 ? 55 : 20, 50) } }))
  const options = {
    side: 0,
    key: 'elbow',
    reference: { ref: { a: 0, c: 1, e: 2 }, target: { a: 3, c: 4, e: 5 } }
  }
  drawReference(g, frames, frames[4], options, [], 1)
  assert.deepEqual(moves[0], [55, 50])
  moves.length = 0
  frames[1].p[15].v = 0.1
  drawReference(g, frames, frames[4], options, [], 1)
  assert.equal(moves.length, 0)
})
test('mission improvement requires an observed result on the same setup and measured side', () => {
  const entry = level => ({ ...sets16[0], findings: [{ level, title: '속도', text: '확인' }] })
  assert.match(mission(entry('warn'), entry('good'))[0], /이번에는 좋아요/)
  assert.match(mission(entry('warn'), entry('info'))[0], /판정 보류/)
  assert.match(mission(entry('warn'), entry('warn'))[0], /다시 연습/)
  assert.doesNotMatch(
    mission(entry('warn'), { ...entry('good'), measuredSide: 1 }).join(' '),
    /이번에는 좋아요/
  )
  assert.doesNotMatch(mission(entry('warn'), { ...entry('good'), log: null }).join(' '), /이번에는 좋아요/)
})
test('cue is chosen by movement, support and equipment, escapes feedback text in markup', () => {
  const { q } = inspect18('row')
  const s = {
    ...sets16[0],
    log: base18,
    findings: [{ level: 'info', practice: true, title: '<svg>', text: '<img>' }]
  }
  assert.match(cues(s, q).join(' '), /패드/)
  assert.match(cues({ ...s, log: { equipment: '케이블', posture: '몸통 숙여' } }, q).join(' '), /도르래/)
  assert.match(personalPanel(s, null, q, false), /&lt;svg&gt;.*&lt;img&gt;/)
  assert.doesNotMatch(selectConditions({ support: '<img>' }), /<img>/)
})
test('growth reports include load data and withhold load comparisons after equipment change', () => {
  const changed = { ...sets16[0], log: { ...sets16[0].log, equipment: '덤벨' } }
  assert.match(growthReport(sets16, sets16[0]).text, /중량 기록 두 건/)
  assert.match(growthReport([sets16[2], changed], changed).text, /중량별 범위 비교를 보류/)
})
test('growth includes measured left and right arm trends independently', () => {
  const entries = sets16.map((s, i) => ({
    ...s,
    arms: { 왼팔: { rom: 120 - i, total: 3 }, 오른팔: { rom: 100 + i, total: 2 } }
  }))
  const r = growthReport(entries, entries[0])
  assert.match(r.text, /왼팔 · 평균 이동 폭 118% → 120%/)
  assert.match(r.text, /오른팔 · 평균 이동 폭 102% → 100%/)
})
test('PDF byte offsets reference each object and every page has one image', async () => {
  const bytes = new Uint8Array([255, 216, 0, 255, 217])
  const doc = pdfBytes([bytes, bytes])
  const source = Buffer.from(await doc.arrayBuffer()).toString('latin1')
  const start = Number(source.match(/startxref\n(\d+)/)[1])
  assert.equal(source.slice(start, start + 4), 'xref')
  const entries = source.slice(start).split('\n').slice(3, 11)
  entries.forEach((line, i) => assert.ok(source.slice(parseInt(line, 10)).startsWith(i + 1 + ' 0 obj')))
  assert.equal((source.match(/\/Subtype \/Image/g) || []).length, 2)
  assert.equal(doc.type, 'application/pdf')
})
test('cancelling a comparison export releases the capture stream and rejects partial frames', async () => {
  const abort = new AbortController()
  let closed = 0
  class Recorder {
    static isTypeSupported() {
      return true
    }
  }
  const doc = globalThis.document,
    win = globalThis.window,
    media = globalThis.MediaRecorder
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({}),
      captureStream: () => ({
        getTracks: () => [
          {
            stop() {
              closed++
            }
          }
        ]
      })
    })
  }
  globalThis.MediaRecorder = Recorder
  globalThis.window = { MediaRecorder: Recorder }
  try {
    await assert.rejects(pairFilm({ signal: abort.signal, frame: async () => abort.abort() }), {
      name: 'AbortError'
    })
    assert.equal(closed, 1)
  } finally {
    for (const [k, v] of Object.entries({ document: doc, window: win, MediaRecorder: media }))
      if (v === undefined) delete globalThis[k]
      else globalThis[k] = v
  }
})

import {
  liveModes,
  liveConfig,
  liveTracker,
  demoAt,
  feedbackFor,
  deviceVoice,
  speechGuide
} from '../realtime.js'
import { landmarkGroups } from '../media.js'
import { liveNote } from '../journal.js'
import { recommend, validPlan, modeOf, progressOf } from '../planner.js'

function stream20(mode, seconds = 14.5, fps = 12, source = t => [demoAt(mode, t).p]) {
  const tracker = liveTracker(mode, 960, 540, 'side')
  for (let i = 0; i <= seconds * fps; i++) tracker.read(source(i / fps), i / fps)
  return tracker.summary()
}
test('자동·움직임 19개·전용 3개에서 첫 복귀부터 네 번을 한 번씩만 확인', () => {
  assert.equal(Object.keys(liveModes).length, 23)
  for (const mode of Object.keys(liveModes)) {
    const { events } = stream20(mode)
    assert.deepEqual(
      events.map(e => e.count),
      [1, 2, 3, 4],
      mode
    )
    assert.ok(
      events.every(e => e.seconds > 0 && e.range > 0 && ['%', '°'].includes(e.unit)),
      mode
    )
  }
})
test('실시간 전용 스쿼트 촬영 방향과 프리셋 매핑', () => {
  assert.equal(liveConfig('sport-frontSquat', 'side').camera, 'front')
  assert.equal(liveConfig('sport-squat', 'front').camera, 'side')
  assert.equal(modeOf({ exercise: 'highrow' }), 'sport-highrow')
  assert.equal(modeOf({ exercise: 'custom', pattern: 'hinge' }), 'hinge')
  assert.equal(modeOf({ exercise: 'deadlift' }), 'hinge')
  assert.equal(modeOf({ exercise: 'unknown' }), 'auto')
  assert.throws(() => liveConfig('__proto__'))
})
test('저속 표본과 장시간 구간 교체에서 중복 계수 방지', () => {
  assert.equal(stream20('row', 14.5, 8).count, 4)
  assert.equal(stream20('auto', 63, 12, t => [demoAt('auto', t % 3.5).p]).count, 18)
})
test('부분 동작, 멈춰 있는 관절은 실시간 횟수에 더하지 않는다', () => {
  assert.equal(stream20('row', 2.3).count, 0)
  assert.equal(stream20('row', 6, 10, () => [demoAt('row', 2).p]).count, 0)
})
test('실시간 여러 사람, 시각 역행, 사람 없음과 관절 가림을 구분한다', () => {
  const r = liveTracker('row', 960, 540)
  const p = demoAt('row', 0).p
  assert.match(r.read([p, p], 0).warning, /한 사람/)
  assert.equal(r.read([p], 0), null)
  assert.equal(r.read([p], -1), null)
  assert.match(r.read([], 1).warning, /어깨/)
  delete p[15]
  delete p[16]
  assert.match(r.read([p], 2).warning, /가려/)
  assert.equal(r.summary().count, 0)
})
test('중간에 인물이 사라지거나 둘이 된 경우 앞뒤 반쪽 동작은 연결하지 않는다', () => {
  for (const both of [true, false]) {
    const result = stream20('row', 3.5, 12, t => {
      const p = demoAt('row', t).p
      return t > 1.3 && t < 2.4 ? (both ? [p, p] : []) : [p]
    })
    assert.equal(result.count, 0)
  }
})
test('반복별 실제 교정 문구와 측정 보류를 분리한다', () => {
  assert.ok(stream20('row').events.at(-1).cue.tip.includes('팔꿈치'))
  assert.equal(feedbackFor([{ title: '측정 보류', level: 'warn', reps: [0] }], 0, 'row'), null)
  assert.equal(feedbackFor([{ title: '기준', level: 'good', reps: [0] }], 0, 'row'), null)
  assert.equal(feedbackFor([{ title: '교정', level: 'warn', reps: [1], text: '범위 확인.' }], 0, 'row'), null)
})
test('카메라 좌표 배율과 간편 모델 가시성을 변환하고 화면 밖 점은 제외', () => {
  const pts = landmarkGroups(
    {
      landmarks: [
        [
          { x: 0.25, y: 0.6, visibility: 0.9 },
          { x: -0.2, y: 0.1 }
        ]
      ]
    },
    480,
    720,
    true
  )
  assert.deepEqual(pts, [{ 0: { x: 120, y: 432, v: 0.9, cpu: true } }])
})
test('음성은 기기 내 한국어만 선택하고 없으면 자막을 유지한다', () => {
  const remote = { lang: 'ko-KR', localService: false }
  assert.equal(deviceVoice([remote, { lang: 'en-US', localService: true }]), undefined)
  let notice = ''
  const guide = speechGuide({ speechSynthesis: { getVoices: () => [remote] } }, m => (notice = m))
  assert.equal(guide.say('1회', 0), false)
  assert.match(notice, /자막/)
})
test('같은 음성 경고를 제한하고 종료 때 음성 대기를 해제한다', () => {
  const spoken = [],
    voice = { lang: 'ko_KR', localService: true }
  let stopped = 0
  const guide = speechGuide(
    {
      speechSynthesis: { getVoices: () => [voice], speak: u => spoken.push(u), cancel: () => stopped++ },
      SpeechSynthesisUtterance: class {
        constructor(t) {
          this.text = t
        }
      }
    },
    () => {}
  )
  assert.ok(guide.say('화면 확인', 0))
  assert.equal(guide.say('화면 확인', 3), false)
  assert.equal(guide.say('목표 달성', 3, true), true)
  guide.stop()
  assert.equal(spoken.length, 2)
  assert.equal(spoken[0].voice, voice)
  assert.equal(stopped, 2)
})
const date20 = '2026-12-29'
const plan20 = (settings = {}, sets = [], records = []) => recommend(settings, sets, records, date20)
test('기록이 없는 새 게스트도 연도 경계에 맞춰 7일 계획을 만든다', () => {
  const p = plan20()
  assert.ok(validPlan(p))
  assert.equal(p.sample, 0)
  assert.deepEqual(
    p.schedule.map(d => d.date),
    ['2026-12-29', '2026-12-31', '2027-01-02']
  )
  assert.equal(progressOf(p.schedule, [], date20).done, 0)
})
test('집중 부위와 주당 횟수, 회당 시간, 기구를 반영하고 같은 날 운동명 중복을 피한다', () => {
  const p = plan20({ focus: 'lower', tool: '맨몸', days: 5, minutes: 45 })
  assert.equal(p.schedule.length, 5)
  assert.equal(p.schedule[0].items[0].mode, 'sport-squat')
  assert.ok(
    p.schedule.every(
      d => d.items.every(x => x.equipment === '맨몸') && new Set(d.items.map(x => x.title)).size === 5
    )
  )
  const q = plan20({ focus: 'upper', tool: '머신', minutes: 10 })
  assert.equal(q.schedule[0].items[0].mode, 'sport-highrow')
  assert.equal(q.schedule[0].items.length, 2)
})
test('선호 운동이 기구 조건과 맞지 않으면 제외 이유를 표시한다', () => {
  const p = plan20({ preferred: '덤벨 로우, 하이로우 머신', tool: '머신' })
  assert.deepEqual(p.excluded, ['덤벨 로우'])
  assert.ok(!p.choices.some(x => x.equipment === '덤벨'))
})
test('최근 28일만 사용하고 높은 체감 강도·남은 횟수에 따라 분량을 조절한다', () => {
  for (const effort of [{ rpe: 9 }, { rir: 0 }]) {
    const prev = { title: '나의 운동', date: '2026-12-02', reps: 6, kg: 35, ...effort }
    const p = plan20({ minutes: 30, aim: 'balance' }, [
      prev,
      { ...prev, date: '2026-12-01' },
      { ...prev, date: '2026-12-30' }
    ])
    assert.equal(p.sample, 1)
    const x = p.schedule[0].items.find(x => x.title === prev.title)
    assert.equal(x.sets, 1)
    assert.equal(x.rest, 90)
    assert.equal(x.reps, 6)
    assert.match(x.reason, /35kg/)
    assert.equal(x.kg, undefined)
  }
})
test('영상은 연결 일지와 중복하지 않고 교정 근거와 분석 모드를 전달한다', () => {
  const video = {
    key: 'k',
    title: '당기기',
    when: +new Date(date20 + 'T12:00'),
    reps: 9,
    exercise: 'custom',
    pattern: 'row',
    findings: [
      { level: 'warn', title: '확인 보류' },
      { level: 'info', practice: true, title: '빠른 복귀', text: '복귀를 비교하세요.' }
    ]
  }
  const p = plan20({ aim: 'form' }, [{ video: 'k', reps: 9, date: date20, title: video.title }], [video])
  assert.equal(p.sample, 1)
  const x = p.schedule[0].items[0]
  assert.equal(x.mode, 'row')
  assert.match(x.reason, /빠른 복귀/)
  assert.equal(x.sets, 1)
})
test('직접 저장한 실시간 코치의 마지막 조언과 유형만 다음 추천에 사용한다', () => {
  const note = liveNote({ mode: 'curl', tip: '위팔 확인', frames: [{}] })
  assert.equal(note.live.frames, undefined)
  const p = plan20({ aim: 'form' }, [{ date: date20, title: '팔 운동', reps: 8, ...note }])
  assert.equal(p.schedule[0].items[0].mode, 'curl')
  assert.match(p.schedule[0].items[0].reason, /위팔 확인/)
  assert.deepEqual(liveNote(null), {})
})
test('계획 진도는 예정일과 기구를 맞추고 초과 세트와 미래 날짜를 제외한다', () => {
  const p = plan20({ preferred: '하이로우 머신' })
  const set = { title: '하이로우 머신', equipment: '머신', reps: 4, date: date20 }
  const result = progressOf(
    p.schedule,
    [set, set, { ...set, equipment: '밴드' }, { ...set, date: p.schedule[1].date }],
    date20
  )
  assert.equal(result.done, 1)
  assert.equal(result.counts[0][0], 2)
})
test('조건 범위를 벗어나거나 깨진 저장 계획은 적용하지 않는다', () => {
  for (const input of [
    { days: 7 },
    { minutes: 0 },
    { start: '2026-02-29' },
    { preferred: '가'.repeat(81) },
    { aim: 'constructor' }
  ])
    assert.throws(() => plan20(input))
  const p = plan20()
  assert.equal(validPlan(null), false)
  p.schedule[0].items[0].sets = '<img>'
  assert.equal(validPlan(p), false)
})
test('측면 스쿼트에서 양쪽 무릎 추정이 크게 다르면 각도와 계수를 보류한다', () => {
  const p = demoAt('sport-squat', 0).p
  const q = demoAt('sport-squat', 1.8).p
  for (const k of [24, 26, 28]) p[k] = q[k]
  const r = liveTracker('sport-squat', 960, 540).read([p], 0)
  assert.equal(r.measured, false)
  assert.match(r.warning, /무릎/)
  assert.equal(r.count, 0)
})
test('반복 재계산 사이에도 최신 관절과 같은 쪽을 표시한다', () => {
  const tracker = liveTracker('sport-squat', 960, 540)
  for (let i = 0; i < 30; i++) {
    const frame = demoAt('sport-squat', i / 12)
    for (const j of [23, 25, 27]) delete frame.p[j]
    const r = tracker.read([frame.p], i / 12)
    assert.equal(r.side, 1)
    assert.equal(r.value, measure(frame, 1).knee)
  }
})

import { standout, insight, neighbors, orderIssues } from '../insight.js'
import { guidePhase, guideValue, directionOf, viewHint } from '../guidePair.js'
import { matchLabel, edgeFeatures, visualChoice } from '../equipment.js'
import { adaptWeek, todayPlan } from '../planner.js'

const current21 = {
  key: 'x',
  title: '로우',
  exercise: 'custom',
  pattern: 'row',
  signal: 'elbow',
  camera: 'side',
  unit: '°',
  when: 100,
  measuredSide: 1,
  reps: 8,
  avgRom: 90,
  avgTotal: 3,
  findings: []
}
const past21 = {
  ...current21,
  key: 'before',
  when: 90,
  findings: [{ level: 'info', practice: true, title: '범위' }]
}
test('비슷한 이전 세트는 조건이 같은 최근 과거 중 거리순으로 중복 없이 최대 3개', () => {
  const history = [
    past21,
    past21,
    ...[1, 2, 3, 4].reverse().map(i => ({ ...past21, key: String(i), avgRom: 90 + i }))
  ]
  assert.deepEqual(
    neighbors(current21, history).map(x => x.s.key),
    ['before', '1', '2']
  )
})
test('현재·미래·다른 팔·다른 기구·다른 이름·가림·촬영 각도·단위와 먼 기록을 제외', () => {
  for (const extra of [
    { key: 'x' },
    { when: 101 },
    { measuredSide: 0 },
    { log: { equipment: '머신' } },
    { title: '덤벨 로우' },
    { avgRom: null },
    { avgTotal: 20 },
    { camera: 'front' },
    { unit: 'px' },
    { pattern: 'curl' }
  ])
    assert.equal(neighbors(current21, [{ ...past21, ...extra }]).length, 0)
})
test('하이로우는 교대와 양팔을 분리하며 과거의 팔 정보가 없으면 보류', () => {
  const set = { ...current21, exercise: 'highrow', arms: { 양팔: { count: 3 } } }
  for (const arms of [undefined, {}, { 왼팔: { count: 1 }, 오른팔: { count: 2 } }])
    assert.equal(neighbors(set, [{ ...past21, exercise: 'highrow', arms }]).length, 0)
})
test('현재 확인된 장면만 재정렬하고 보류 및 좋은 예시는 교정 후보에서 제외', () => {
  const scenes = [
    { title: '속도', rank: 0 },
    { title: '범위', rank: 1 },
    { title: '가림' },
    { title: 'A', held: true },
    { title: 'B', reference: true }
  ]
  assert.deepEqual(
    orderIssues(current21, [past21], scenes).map(x => x.title),
    ['범위', '속도']
  )
  assert.equal(orderIssues(current21, [past21], scenes.slice(0, 1))[0].matches, 0)
})
const stats21 = [80, 82, 50].map((rom, i) => ({ rom, a: i * 2, c: i * 2 + 1, e: i * 2 + 2, total: 2 }))
const rows21 = Array.from({ length: 61 }, (_, i) => ({
  t: i / 10,
  elbow: 160 - stats21[Math.min(2, Math.floor(i / 20))].rom * (1 - Math.abs(10 - (i % 20)) / 10)
}))
test('반복 안에서 차이가 큰 구간과 비교한 두 반복의 평균을 재현', () => {
  const peak = standout(stats21, rows21, 'elbow')
  assert.equal(peak.i, 2)
  assert.equal(peak.avgRange, 81)
  assert.equal(
    standout(
      stats21.map(r => ({ ...r, rom: 80 })),
      rows21,
      'elbow'
    ),
    null
  )
})
test('두 번뿐이거나 팔이 다르거나 관절이 사라지면 큰 차이를 단정하지 않는다', () => {
  assert.equal(standout(stats21.slice(0, 2), rows21, 'elbow'), null)
  assert.equal(
    standout(
      stats21.map((r, i) => ({ ...r, arm: i ? '왼팔' : '오른팔' })),
      rows21,
      'elbow'
    ),
    null
  )
  assert.equal(
    standout(
      stats21,
      rows21.filter(x => Math.abs(x.t - 3) > 0.4),
      'elbow'
    ),
    null
  )
  assert.equal(standout(stats21, rows21, 'manual'), null)
})
test('코치 입력 글자 이스케이프와 보류 안내', () => {
  const base = { current: current21, history: [], stats: [], rows: [], key: 'manual' }
  const held = insight({ ...base, scenes: [{ held: true, detail: '<img>' }] })
  assert.match(held.html, /다시 촬영/)
  assert.doesNotMatch(held.html, /<img>/)
  assert.doesNotMatch(
    insight({ ...base, scenes: [{ title: '<b id=x>', tip: '<script>', i: 0 }] }).html,
    /<b id=x>|<script>/
  )
})
test('기구 표지판 한글·영문·모델 번호와 중복 후보 처리', () => {
  for (const label of ['PANATTA HIGH ROW', '하이 로우 머신', '1HP503', 'ｈｉｇｈ-ＲＯＷ'])
    assert.deepEqual(
      matchLabel(label).map(c => c.mode),
      ['sport-highrow']
    )
  assert.deepEqual(
    matchLabel('레그 컬 / LEG EXTENSION')
      .map(c => c.mode)
      .sort(),
    ['kneeExt', 'legCurl']
  )
  assert.deepEqual(matchLabel('PANATTA'), [])
})
test('기구 이름별로 실제 선택 가능한 모드를 반환', () => {
  for (const label of '하이로우 머신,시티드 로우,랫풀다운,체스트 프레스,숄더 프레스,레그프레스,핵 스쿼트,레그 익스텐션,레그 컬,힙 쓰러스트,힙 어브덕션,힙 어덕션,카프 레이즈,펙 덱 플라이,리버스 플라이,레터럴 레이즈,암 컬,트라이셉스 익스텐션,백 익스텐션,로터리 토르소,사이드 벤드'.split(
    ','
  )) {
    const list = matchLabel(label)
    assert.equal(list.length, 1, label)
    assert.ok(Object.hasOwn(liveModes, list[0].mode), label)
  }
})
const stripes22 = Array.from({ length: 4096 }, (_, i) => (i % 16 < 8 ? 190 : 0))
test('기구 윤곽은 밝기 변화에도 매칭하고 원본 픽셀 없이 256개 특징만 사용', () => {
  const vector = edgeFeatures(stripes22),
    item = { title: '내 기구', mode: 'row' }
  assert.equal(vector.length, 256)
  assert.deepEqual(visualChoice(edgeFeatures(stripes22.map(x => x + 25)), [{ ...item, vector }]), item)
})
test('단색과 손상된 특징 또는 서로 비슷한 다른 기구는 자동 적용하지 않는다', () => {
  const vector = edgeFeatures(stripes22),
    item = { title: 'A', mode: 'row', vector }
  assert.equal(edgeFeatures(Array(4096).fill(30)), null)
  assert.equal(visualChoice(vector, [item, { ...item, title: 'B' }]), null)
  assert.equal(
    visualChoice(vector, [
      { ...item, mode: '__proto__' },
      { ...item, vector: [1] }
    ]),
    null
  )
})
test('시범 22종 모두 시작에서 전환까지 움직이고 복귀하며 역방향도 맞는다', () => {
  for (const m of Object.keys(liveModes).filter(k => k !== 'auto')) {
    const k = liveConfig(m).signal,
      a = guidePhase(m, 0),
      b = guidePhase(m, 50),
      e = guidePhase(m, 100)
    const d = directionOf(a, b, k, 0)
    assert.ok(d, m)
    assert.equal(directionOf(b, e, k, 0), -d, m)
    assert.equal(guideValue(guidePhase(m, 0, true), k, 0), guideValue(b, k, 0), m)
    assert.equal(directionOf(a, null, k, 0), 0)
  }
})
test('시범 비교는 관절이 없는 시점의 각도나 손목을 만들지 않는다', () => {
  assert.equal(guideValue(null, 'elbow', 0), null)
  assert.equal(guideValue({ p: [] }, 'pull', 0), null)
  assert.equal(directionOf(null, null, 'y', 0), 0)
})
const p24 = plan20({ aim: 'repeat', preferred: '하이로우 머신' })
const x24 = p24.schedule[0].items[0]
const set24 = { title: x24.title, equipment: x24.equipment, reps: x24.reps, date: date20 }
const next24 = (entries = [], records = [], p = p24, date = date20) =>
  adaptWeek(p, entries, records, date).schedule[0].items[0]
test('원본을 변경하지 않고 연말을 넘어 같은 요일에 다음 주를 만든다', () => {
  const before = structuredClone(p24)
  const n = adaptWeek(p24, [], [], date20)
  assert.ok(validPlan(n))
  assert.equal(n.settings.start, '2027-01-05')
  assert.deepEqual(before, p24)
  assert.equal(adaptWeek(p24, [], [], '2027-02-01').settings.start, '2027-02-02')
})
test('높은 체감 강도·적은 남은 횟수·실시간 조언 시 분량과 휴식을 조정', () => {
  for (const info of [{ rpe: 9 }, { rir: 1 }, { live: { tip: '확인' } }]) {
    const x = next24([{ ...set24, ...info }])
    assert.equal(x.sets, x24.sets - 1)
    assert.ok(x.rest >= 90)
  }
})
test('영상 교정과 촬영 보류를 구분', () => {
  const s = { ...set24, when: +new Date(date20 + 'T12:00'), key: 'movie', log: { equipment: x24.equipment } }
  const read = title => next24([], [{ ...s, findings: [{ level: 'warn', title }] }])
  assert.equal(read('몸통 움직임').sets, x24.sets - 1)
  assert.equal(read('측정 보류').sets, x24.sets)
})
test('전 세트 목표 달성과 여유가 함께 기록된 반복 연습만 1회 증가', () => {
  const easy = Array(x24.sets).fill({ ...set24, rpe: 7, rir: 3 })
  assert.equal(next24(easy).reps, x24.reps + 1)
  for (const a of [easy.slice(1), [set24, ...easy], easy.map(x => ({ ...x, rir: 2 }))])
    assert.equal(next24(a).reps, x24.reps)
  const other = structuredClone(p24)
  other.settings.aim = 'form'
  assert.equal(next24(easy, [], other).reps, x24.reps)
})
test('반복 미달이 누적되면 1회만 낮추고 최소 한 세트는 유지', () => {
  const short = { ...set24, reps: 1 }
  assert.equal(next24([short, short]).reps, x24.reps - 1)
  const single = structuredClone(p24)
  single.schedule[0].items[0].sets = 1
  const n = next24([{ ...short, rir: 0 }], [], single)
  assert.equal(n.sets, 1)
  assert.equal(n.reps, x24.reps - 1)
})
test('다른 기구와 날짜, 미래와 28일 밖 기록은 감량 근거에서 제외', () => {
  for (const extra of [{ equipment: '바벨' }, { date: '2026-12-28' }])
    assert.equal(next24([{ ...set24, rpe: 10, ...extra }]).sets, x24.sets)
  for (const d of ['2026-12-28', '2027-01-26'])
    assert.equal(next24([{ ...set24, rpe: 10 }], [], p24, d).sets, x24.sets)
})
test('홈 계획 카드는 진행률, 다음 운동, 완료와 계획 종료를 구분', () => {
  assert.equal(todayPlan(null, [], date20), null)
  assert.equal(todayPlan(p24, [set24], date20).done, 1)
  const all = p24.schedule[0].items.flatMap(x =>
    Array(x.sets).fill({ ...set24, title: x.title, equipment: x.equipment })
  )
  assert.equal(todayPlan(p24, all, date20).next, undefined)
  assert.match(todayPlan(p24, all, date20).title, /마쳤/)
  assert.match(todayPlan(p24, all, '2027-02-01').title, /다음 주/)
})
test('잘못된 계획 날짜와 표현할 수 없는 다음 주를 거부', () => {
  assert.throws(() => adaptWeek(p24, [], [], '2026-02-29'))
  assert.throws(() => adaptWeek(p24, [], [], '9999-12-31'))
  assert.throws(() => plan20({ start: '9999-12-31' }))
})
test('시범의 촬영 방향과 분석 방향이 다를 때만 차이를 알린다', () => {
  assert.match(viewHint('sport-highrow', current21), /정면.*측면/)
  assert.equal(viewHint('row', current21), '')
  assert.equal(viewHint('open', { exercise: 'custom', camera: 'unknown' }), '')
  assert.match(viewHint('legCurl', { exercise: 'frontSquat' }), /측면.*정면/)
})

import {
  steady,
  sidesOf,
  analyzeMotion,
  phases,
  formNumbers,
  previousIssues,
  motionHtml
} from '../dynamics.js'
import { clipSchedule } from '../movie.js'
import { elapsed, finishSet, nextSlot, suggestToday, remainingToday } from '../workout.js'
import { overview, weekStart, regionFor, trends30 } from '../training.js'
import { templateOf, csvOf, mergeBundle, verifyBundle } from '../vault.js'
const frames26 = mode => Array.from({ length: 175 }, (_, i) => demoFrame(i / 12, mode))
const analyze26 = state => {
  const { rows, base, key } = describe(state)
  const stats = cycles(rows, key, state.direction, 540, state.pattern).reps.map(r => summarize(rows, r, key))
  return { stats, result: analyzeMotion({ state, stats, rows, base, key, scale: torsoScale(state.frames) }) }
}
test('양팔을 위에서 번갈아 당겨도 정지한 팔에 가려지지 않는다', () => {
  const { stats, result } = analyze26({
    frames: frames26('alternate'),
    exercise: 'highrow',
    side: 1,
    id,
    direction: 1
  })
  assert.deepEqual(
    stats.map(x => x.arm),
    ['왼팔', '오른팔', '왼팔', '오른팔']
  )
  assert.equal(result.sides.label, '좌우 교대')
  assert.deepEqual(result.sides.strong, [2, 2])
  assert.ok(result.holds.every(x => x.a > 12))
})
test('양팔 동시 운동과 다관절 변화, 유효 표본을 구분한다', () => {
  const { result: d } = analyze26(movement('row'))
  assert.equal(d.sides.label, '양쪽 동시')
  assert.equal(d.confidence, '높음')
  assert.ok(d.jointChanges.some(x => x.id === 'elbow') && d.jointChanges.some(x => x.id === 'shoulder'))
  assert.equal(d.segments.length, 3)
})
test('한쪽만 움직이는 경우와 반대쪽을 볼 수 없는 경우는 다르게 처리', () => {
  const a = rows21,
    b = a.map(x => ({ ...x, elbow: 100 }))
  assert.equal(sidesOf([a, b], 'elbow', 540).label, '왼팔 중심')
  assert.equal(sidesOf([a, b.map(x => ({ ...x, elbow: null }))], 'elbow', 540), null)
  assert.equal(sidesOf([a, b], 'handGap', 540), null)
})
test('정지 구간은 2초 이상만, 표시 구간 규칙을 지키고 가림을 잇지 않는다', () => {
  const f = frames26('hold')
  const result = steady(f, 0, 135)
  assert.ok(result[0].e - result[0].a >= 8)
  assert.ok(result.every(r => validRep(r, 0, 14.5)))
  f[60].p[15].v = 0
  assert.ok(steady(f, 0, 135).every(r => r.a > 5 || r.e < 5))
  assert.deepEqual(steady(f.slice(0, 12), 0, 135), [])
  assert.deepEqual(steady(f, 0, null), [])
})
test('좌우 폭 차이는 정면과 후면만 수치로 제시', () => {
  const state = movement('row'),
    { result, stats } = analyze26(state)
  result.sides.delta = 25
  const html = camera => motionHtml(result, { ...state, camera }, 'elbow', stats, null, current21)
  assert.match(html('front'), /좌우 이동 폭 차이 25%/)
  assert.doesNotMatch(html('side'), /좌우 이동 폭 차이/)
})
test('빠르고 느린 템포와 범위 감소를 구분하고 전환 시각으로 연결', () => {
  const { notes, segments } = phases(stats21, rows21, 'elbow')
  assert.equal(notes[0].title, '이동 폭 감소')
  assert.equal(notes[0].t, 5)
  assert.equal(segments[2].ratio, 62)
  for (const [time, label] of [
    [1.2, /빠른/],
    [3.4, /느린/]
  ]) {
    const stats = structuredClone(stats21)
    stats[2].total = time
    assert.ok(phases(stats, rows21, 'elbow').notes.some(x => label.test(x.title)))
  }
})
test('전환 직전과 직후에 변화가 급한 빠른 반복은 반동 확인만 제안', () => {
  const stats = structuredClone(stats21)
  stats[2].total = 1
  const data = rows21.map(x => (x.t >= 4 ? { ...x, elbow: x.t === 5 ? 100 : 160 } : x))
  const result = phases(stats, data, 'elbow')
  assert.ok(result.notes.some(x => x.title.includes('반동') && x.tip.includes('단정할 수 없습니다')))
})
test('가림이나 팔 조합이 다르면 구간별 추이를 합산하지 않는다', () => {
  assert.equal(
    phases(
      stats21,
      rows21.filter(r => r.t < 4 || r.t > 5),
      'elbow'
    ).segments.length,
    0
  )
  const mixed = stats21.map((r, i) => ({ ...r, arm: i ? '왼팔' : '오른팔' }))
  assert.equal(phases(mixed, rows21, 'elbow').segments.length, 0)
  assert.equal(formNumbers(mixed), null)
  assert.equal(formNumbers(stats21.map(x => ({ ...x, rom: 90 }))).variation, 0)
})
test('교정이 사라진 것만으로 개선으로 판단하지 않는다', () => {
  assert.match(previousIssues(current21, past21)[0], /확인 보류/)
  assert.match(
    previousIssues({ ...current21, findings: [{ title: '범위', level: 'good' }] }, past21)[0],
    /개선 확인/
  )
  assert.deepEqual(previousIssues({ ...current21, log: { equipment: '바벨' } }, past21), [])
})
test('사용자 기준은 운동 설정만 저장하고 맞지 않는 측정값을 거절', () => {
  const t = { ...movement('row'), name: '나의 로우' }
  const saved = templateOf(t)
  assert.equal(saved.customName, t.name)
  assert.equal(saved.signal, 'elbow')
  assert.ok(!('frames' in saved))
  for (const x of [{ signal: 'knee' }, { side: -1 }, { name: ' ' }, { camera: 'toString' }, { direction: 3 }])
    assert.throws(() => templateOf({ ...t, ...x }))
})
test('PT 영상의 감속과 기본 속도를 연결하고 겹치는 구간은 합친다', () => {
  const clips = clipSchedule([{ t: 1 }, { t: 1.2 }, { t: 4 }], 0, 5, 'pt')
  assert.deepEqual(
    clips.map(x => x.rate),
    [1, 0.5, 1, 0.5, 1]
  )
  assert.equal(clips[0].a, 0)
  assert.equal(clips.at(-1).e, 5)
  assert.ok(clips.every((x, i) => x.a < x.e && (!i || clips[i - 1].e === x.a)))
})
test('하이라이트는 장면 사이를 제외하며 분석 시작과 끝을 넘지 않는다', () => {
  const clips = clipSchedule([{ t: 2 }, { t: 9 }], 2, 9, 'highlight')
  assert.deepEqual(clips, [
    { a: 2, e: 2.65, rate: 0.5 },
    { a: 8.15, e: 9, rate: 0.5 }
  ])
  assert.deepEqual(clipSchedule([], 2, 9, 'pt'), [{ a: 2, e: 9, rate: 1 }])
})
const now29 = +new Date(date20 + 'T12:00:00')
const slot29 = {
  id: 'a',
  title: '하이로우 머신',
  mode: 'sport-highrow',
  equipment: '머신',
  sets: 2,
  reps: 10,
  rest: 60,
  region: '등'
}
const w29 = {
  id: 'work',
  current: 'a',
  running: now29,
  seconds: 0,
  date: date20,
  items: [slot29, { ...slot29, id: 'b', title: '덤벨컬', mode: 'curl', region: '팔' }]
}
const raw29 = { kg: 35, reps: 10, kind: '일반', region: '등', rest: 60 }
const log29 = { sets: [], routines: [] }
const step29 = (extra = {}, w = w29, data = log29) =>
  finishSet(w, data, { ...raw29, ...extra }, now29 + 10000)
test('일반 세트 저장 후 휴식, 다음 운동 자동 이동과 중복 방지', () => {
  const first = step29()
  assert.equal(first.until, now29 + 70000)
  assert.equal(first.active.current, 'a')
  const second = step29({}, first.active, first)
  assert.equal(second.active.current, 'b')
  assert.notEqual(second.sets[0].id, second.sets[1].id)
  assert.equal(log29.sets.length, 0)
})
test('슈퍼세트는 다음 동작으로 바로 이동하고 드롭세트는 실제 입력 중량을 보존', () => {
  const first = step29({ kind: '슈퍼세트' })
  assert.equal(first.active.current, 'b')
  assert.equal(first.until, 0)
  const second = step29({ kind: '드롭세트', kg: 12.5 }, first.active, first)
  assert.equal(second.sets[0].kind, '드롭세트')
  assert.equal(second.sets[0].kg, 12.5)
  assert.equal(second.sets[0].workout, 'work')
  assert.equal(nextSlot(w29, [{ slot: 'a' }, { slot: 'a' }, { slot: 'b' }, { slot: 'b' }], false), undefined)
})
test('세션 시간에서 일시 정지를 제외하고 잘못된 입력은 일지를 변경하지 않는다', () => {
  assert.equal(elapsed(w29, now29 + 2500), 2)
  assert.equal(elapsed({ ...w29, seconds: 70, running: 0 }, now29), 70)
  assert.throws(() => step29({}, { ...w29, running: 0 }))
  for (const x of [{ reps: 0 }, { kg: -1 }, { rest: 50000 }, { kind: '<img>' }, { region: '?' }])
    assert.throws(() => step29(x))
})
test('시간과 기구에 맞게 운동을 추천하고 주간 공백을 설명', () => {
  const q = m => suggestToday({ minutes: m, tool: '덤벨' }, [], [], date20)
  assert.equal(q(10).length, 2)
  assert.equal(q(45).length, 5)
  assert.ok(q(30).every(x => ['맨몸', '덤벨'].includes(x.equipment)))
  assert.ok(q(10).some(x => x.reason.includes('기록 없음')))
})
test('주간 집계는 월요일 경계, 미래 기록, 월별 추이를 구분', () => {
  assert.equal(weekStart('2027-01-03'), '2026-12-28')
  const x = step29().sets[0]
  const data = overview(
    [x, { ...x, date: '2026-12-27' }, { ...x, date: '2026-12-30' }],
    [{ date: date20, end: now29, seconds: 60 }],
    date20,
    'month'
  )
  assert.equal(data.days, 1)
  assert.equal(data.body.등, 1)
  assert.equal(data.summary.volume, 350)
  assert.equal(data.points.at(-1).count, 2)
  assert.equal(data.seconds, 60)
  assert.equal(data.records[0].peak, 35)
})
test('명칭별 주요 부위와 직접 지정한 부위 우선', () => {
  assert.equal(regionFor('레그 컬'), '하체')
  assert.equal(regionFor('하이로우 머신'), '등')
  assert.equal(regionFor('알 수 없음'), '기타')
  assert.equal(overview([{ ...set24, region: '팔' }], [], date20).body.팔, 1)
})
test('자세 추이는 같은 기준끼리만 비교하며 양쪽 측정값이 있어야 차이를 표시', () => {
  const data = [
    { ...past21, form: { delta: 14, variation: 12 } },
    { ...current21, form: { delta: 7, variation: 5 } }
  ]
  const lines = trends30(data)[0].changes.join(' ')
  assert.match(lines, /14% → 7%/)
  assert.match(lines, /12% → 5%/)
  assert.deepEqual(trends30([data[0], { ...data[1], camera: 'front' }]), [])
})
function bundle30() {
  const { summary, record } = envelope10()
  const first = step29()
  return {
    format: 'form-lab-local/1',
    records: [{ summary, record }],
    log: {
      ...first,
      routines: [{ id: 'r1', name: '등', names: ['로우'] }],
      workouts: [],
      goal: 4,
      plan: p24,
      machines: [{ mode: 'row', title: '내 기구', vector: edgeFeatures(stripes22) }],
      templates: [templateOf({ ...movement('row'), name: '내 로우' })]
    }
  }
}
test('기기 이전 시 세션은 일시 정지하고 분석과 기준·기구 설정을 유지', () => {
  const b = bundle30(),
    { records, log } = verifyBundle(b)
  assert.equal(records[0].record.frames.length, 175)
  assert.equal(log.active.running, 0)
  assert.equal(log.templates[0].pattern, 'row')
  assert.equal(log.machines[0].vector.length, 256)
  assert.ok(validPlan(log.plan))
  assert.equal(log.goal, 4)
})
test('같은 파일을 다시 가져와도 운동·분석·루틴을 중복 생성하지 않는다', () => {
  const b = bundle30(),
    first = mergeBundle(log29, [], b)
  const second = mergeBundle(
    { ...first.merged, goal: 7 },
    first.records.map(x => x.summary),
    b
  )
  assert.equal(second.records.length, 0)
  assert.equal(second.added, 0)
  assert.equal(second.merged.goal, 7)
  assert.equal(second.merged.sets.length, 1)
})
test('백업 형식과 잘못된 좌표·기구 벡터·세션 슬롯·음수 중량을 거부', () => {
  const b = bundle30()
  for (const mutate of [
    x => (x.format = '?'),
    x => (x.records[0].record.frames[0].t = -1),
    x => (x.log.machines[0].vector[0] = -1),
    x => (x.log.active.current = 'bad'),
    x => (x.log.sets[0].kg = -1),
    x => x.log.sets.push(x.log.sets[0])
  ]) {
    const x = structuredClone(b)
    mutate(x)
    assert.throws(() => verifyBundle(x))
  }
})
test('분석 파일 없는 연결 세트를 제외하고 한도를 넘는 분석은 병합하지 않는다', () => {
  const b = bundle30()
  b.log.sets[0].video = 'f'.repeat(64) + ':100'
  assert.equal(mergeBundle(log29, [], b).missing, 1)
  assert.throws(() =>
    mergeBundle(
      log29,
      Array.from({ length: 120 }, (_, i) => ({ key: i })),
      b
    )
  )
})
test('일지 CSV에서 쉼표·따옴표·줄바꿈과 수식처럼 보이는 이름을 안전하게 처리', () => {
  const csv = csvOf([{ ...set24, title: '=2+2,"가"\n나' }])
  assert.ok(csv.startsWith('\uFEFF'))
  assert.ok(csv.includes("'=2+2,"))
  assert.ok(csv.includes('""가""'))
})

test('오늘 계획으로 운동을 열 때 이미 기록한 세트는 한 번만 차감한다', () => {
  const remaining = remainingToday(p24, [set24], date20)
  assert.equal(remaining[0].sets, x24.sets - 1)
  assert.ok(!remainingToday(p24, Array(x24.sets).fill(set24), date20).some(x => x.title === set24.title))
  assert.deepEqual(remainingToday(p24, [], '2026-12-28'), [])
})
test('같은 운동명도 사용한 기구와 팔에 따라 개인 최고 기록을 분리한다', () => {
  const sets = [set24, { ...set24, arm: '왼팔' }, { ...set24, equipment: '덤벨' }]
  assert.equal(overview(sets, [], date20).records.length, 3)
})

import { guideSource, introHistory } from '../intro.js'
function introStorage() {
  const values = new Map()
  return {
    getItem: k => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v),
    removeItem: k => values.delete(k)
  }
}
function newVisit(localStorage = introStorage()) {
  return introHistory({ localStorage, sessionStorage: introStorage() })
}
test('홈 첫 방문에만 안내하고 바로가기와 진행 중 운동을 가리지 않는다', () => {
  const h = newVisit()
  assert.ok(h.auto('', null))
  for (const hash of [
    '#coach',
    '#alternate',
    '#hold',
    '#live',
    '#growth',
    '#workout',
    '#backup',
    '#analyze',
    '#journal',
    '#plan',
    '#account',
    '#machine'
  ])
    assert.equal(h.auto(hash, null), false)
  assert.equal(h.auto('', { running: false }), false)
})
test('건너뛰기는 현재 탭에만 적용한다', () => {
  const localStorage = introStorage(),
    host = { localStorage, sessionStorage: introStorage() }
  introHistory(host).skip()
  assert.equal(introHistory(host).auto(''), false)
  assert.ok(newVisit(localStorage).auto(''))
})
test('다시 보지 않기는 새 탭에도 유지하며 해제할 수 있다', () => {
  const local = introStorage()
  assert.ok(newVisit(local).hide(true))
  const h = newVisit(local)
  assert.ok(h.hidden())
  assert.equal(h.auto(''), false)
  h.complete()
  assert.ok(h.hidden())
  assert.ok(h.hide(false))
  assert.ok(newVisit(local).auto(''))
})
test('처음 끝까지 본 뒤에는 새 방문에 자동 재생하지 않는다', () => {
  const local = introStorage()
  newVisit(local).complete()
  const h = newVisit(local)
  assert.equal(h.auto(''), false)
  assert.equal(h.hidden(), false)
})
test('저장 공간 접근이 거절되어도 소개 영상과 건너뛰기를 쓸 수 있다', () => {
  const h = introHistory({
    get localStorage() {
      throw new Error('denied')
    },
    sessionStorage: introStorage()
  })
  assert.ok(h.auto(''))
  assert.equal(h.hide(true), false)
  h.complete()
  assert.equal(h.auto(''), false)
  assert.doesNotThrow(() => introHistory({}).skip())
})
test('두 화면 비율에 맞는 포스터와 웹 재생용 MP4가 있다', () => {
  for (const portrait of [true, false]) {
    const src = guideSource(portrait)
    assert.equal(src, portrait ? './guide/Mobile' : './guide/PC')
    const movie = readFileSync(new URL('../' + src + '.mp4', import.meta.url))
    assert.ok(movie.length > 100000 && movie.length < 5 * 1024 * 1024)
    assert.equal(movie.toString('ascii', 4, 8), 'ftyp')
    assert.ok(movie.indexOf('moov') > 0 && movie.indexOf('moov') < movie.indexOf('mdat'))
    const poster = readFileSync(new URL('../' + src + '.webp', import.meta.url))
    assert.equal(poster.toString('ascii', 8, 12), 'WEBP')
  }
})
