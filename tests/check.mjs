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
