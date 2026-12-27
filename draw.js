// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { drawReference } from './personal.js'
import { frontFacing, exampleFrame } from './examples.js'
import { traceIds } from './scenes.js'
import { motionRow } from './motion.js'
import { clamp, good, nearest, measure } from './engine.js'
export const icons = {
  home: 'M3 10L12 3L21 10V21H15V14H9V21H3Z',
  person: 'M16 7A4 4 0 1 1 8 7A4 4 0 1 1 16 7M4 21V19A8 6 0 0 1 20 19V21',
  trend: 'M3 18L10 11L14 15L21 6M14 6H21V13',
  calendar: 'M3 5H21V21H3ZM3 10H21M8 3V7M16 3V7M8 14H10M14 14H16M8 17H10',
  camera: 'M3 6H15V18H3ZM15 10L22 6V18L15 14',
  gallery: 'M3 4H21V20H3ZM3 17L9 11L14 16L17 13L21 17M18 9A1.5 1.5 0 1 1 15 9A1.5 1.5 0 1 1 18 9',
  arrow: 'M9 5L16 12L9 19',
  tune: 'M3 7H8M12 7H21M3 17H12M16 17H21M12 7A2 2 0 1 1 8 7A2 2 0 1 1 12 7M16 17A2 2 0 1 1 12 17A2 2 0 1 1 16 17',
  cloud: 'M6 18A5 5 0 0 1 6 8A6.5 6.5 0 0 1 18.5 9A4.5 4.5 0 0 1 18 18M12 21V11M8 15L12 11L16 15',
  bar: 'M3 8V16 M6 5V19 M18 5V19 M21 8V16 M6 12H18 M1 12H3 M21 12H23',
  settings:
    'M9 3L10 1.8H14L15 4L17 5L20 4.8L22 8L20 10V14L22 16L20 19.2L17 19L15 20L14 22H10L9 20L7 19L4 19.2L2 16L4 14V10L2 8L4 4.8L7 5L9 3 M15.5 12A3.5 3.5 0 1 0 8.5 12A3.5 3.5 0 1 0 15.5 12',
  demo: 'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12 M10 8L16 12L10 16Z',
  upload: 'M12 16V3M6 9L12 3L18 9M3 15V20H21V15',
  lock: 'M5 10H19V21H5ZM8 10V7A4 4 0 0 1 16 7V10M12 15V17',
  info: 'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M12 11V16 M12 7V7.3',
  side: 'M17 4A2 2 0 1 1 13 4A2 2 0 1 1 17 4 M12 8L7 14L16 14L12 21H16 M11 9L16 11L22 10 M3 21H7',
  frame:
    'M2 8V3H7 M17 3H22V8 M22 16V21H17 M7 21H2V16 M14 6A2 2 0 1 1 10 6A2 2 0 1 1 14 6 M7 10H17 M12 10V14L9 20 M12 14L15 20',
  tripod: 'M5 2H19V10H5Z M12 10V22 M12 11L4 22 M12 11L20 22 M8 5H9',
  save: 'M5 3H17L21 7V21H3V3ZM7 3V9H16V3 M7 21V14H17V21',
  zoom: 'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L22 22M7 10H13M10 7V13',
  scan: 'M3 8V3H8M16 3H21V8M21 16V21H16M8 21H3V16M2 12H22',
  prev: 'M5 5V19M19 5L8 12L19 19Z',
  next: 'M19 5V19M5 5L16 12L5 19Z',
  play: 'M7 4L20 12L7 20Z',
  pause: 'M8 5V19M16 5V19',
  loop: 'M19 9L22 6L19 3M22 6H7A4 4 0 0 0 3 10 M5 15L2 18L5 21M2 18H17A4 4 0 0 0 21 14',
  full: 'M3 9V3H9M15 3H21V9M3 15V21H9M15 21H21V15',
  close: 'M5 5L19 19 M5 19L19 5',
  compare: 'M2 4H9V20H2Z M15 4H22V20H15Z'
}
export const icon = k =>
  '<svg viewBox="0 0 24 24" fill="' +
  (k === 'play' ? 'currentColor' : 'none') +
  '" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
  icons[k] +
  '"/></svg>'
const lime = '#beff32',
  blue = '#71d9ff'
export const fmt = (n, d = 0, u = '°') => (Number.isFinite(n) ? n.toFixed(d) + u : '—')
// 고정된 예시는 관절점만 만들고 반복 검출과 피드백은 실제 영상과 같은 경로를 탄다.
function frontExample(t, exercise) {
  const p = {},
    add = (i, x, y) => (p[i] = { x, y, v: 0.99 })
  const row = exercise === 'highrow',
    time = Math.max(0, Math.min(t - 0.4, 12)),
    rep = Math.floor(time / 3)
  const u = 0.5 - 0.5 * Math.cos((2 * Math.PI * time) / 3)
  const hip = row ? 344 : 238 + 112 * u,
    shoulder = hip - 137
  add(0, 480, shoulder - 45)
  for (const s of [0, 1]) {
    const sign = s ? -1 : 1
    const set = (joint, dx, y) => add(joint + s, 480 + sign * dx, y)
    set(7, 14, shoulder - 48)
    set(11, 53, shoulder)
    set(23, 36, hip)
    set(25, row ? 76 : 78 - (rep === 2 ? 21 : 3) * u, row ? 352 : 348 + 18 * u)
    set(27, 78, 462)
    set(29, 65, 478)
    set(31, 111, 478)
    if (row) {
      const pull = u * (rep === 3 ? 0.79 : 1)
      const a = -1.06 + 2.17 * pull,
        b = a - (0.19 + 1.65 * pull)
      const x = 53 + 90 * Math.cos(a),
        y = shoulder + 90 * Math.sin(a)
      set(13, x, y)
      set(15, x + 84 * Math.cos(b), y + 84 * Math.sin(b))
    } else {
      set(13, 86, shoulder + 60 - 41 * u)
      set(15, 24, shoulder + 18 - 32 * u)
    }
  }
  return { p, t }
}
export function demoFrame(t, exercise = 'squat') {
  if (exercise === 'alternate') {
    const f = frontExample(t, 'highrow'),
      rest = frontExample(0, 'highrow')
    const side = Math.floor(Math.max(0, t - 0.4) / 3) % 2
    for (const k of [13, 15]) f.p[k + 1 - side] = rest.p[k + 1 - side]
    return f
  }
  if (exercise === 'hold') {
    const f = exampleFrame(t < 2 ? t : t < 10 ? 2 : Math.min(3.5, t - 8), 'bridge')
    return { ...f, t }
  }
  if (exercise === 'frontSquat' || exercise === 'highrow') return frontExample(t, exercise)
  const p = {},
    q = (i, x, y) => (p[i] = { x, y, v: 0.99 })
  let z = 0
  for (const [a, b, c, amount] of [
    [0.6, 1.9, 3.1, 1],
    [3.6, 5.1, 6.4, 0.96],
    [7, 8.3, 9.9, 0.93],
    [10.5, 11.8, 13.7, 0.82]
  ]) {
    if (t >= a && t <= c)
      z = amount * (0.5 - 0.5 * Math.cos(Math.PI * (t < b ? (t - a) / (b - a) : (c - t) / (c - b))))
  }
  // 2-link leg with constant projected segment lengths.
  for (let s of [0, 1]) {
    const x = 465 + (s ? 0 : 21),
      y = 462 - (s ? 0 : 6),
      shin = 0.06 + z * 0.52,
      thigh = 0.08 + z * 1.53
    const k = x + 111 * Math.sin(shin),
      l = y - 111 * Math.cos(shin),
      h = k - 116 * Math.sin(thigh),
      j = l - 116 * Math.cos(thigh)
    const u = h + 141 * Math.sin(0.06 + z * 0.53),
      v = j - 141 * Math.cos(0.06 + z * 0.53)
    q(27 + s, x, y)
    q(29 + s, x - 16, y + 17)
    q(31 + s, x + 59, y + 16)
    q(25 + s, k, l)
    q(23 + s, h, j)
    q(11 + s, u, v)
    q(13 + s, u + 64, v + 25)
    q(15 + s, u + 122, v - 7)
    q(7 + s, u + 9, v - 45)
    q(0, u + 40, v - 42)
  }
  return { p, t }
}
const edges = [
  [7, 0],
  [8, 0],
  [7, 11],
  [8, 12],
  [11, 12],
  [23, 24],
  ...[0, 1].flatMap(s =>
    [
      [11, 13],
      [13, 15],
      [11, 23],
      [23, 25],
      [25, 27],
      [27, 29],
      [29, 31],
      [27, 31]
    ].map(a => a.map(x => x + s))
  )
]
function line(g, a, b, c, w, d = false) {
  if (!a || !b) return
  g.beginPath()
  g.moveTo(a.x, a.y)
  g.lineTo(b.x, b.y)
  g.lineWidth = w
  g.strokeStyle = c
  g.setLineDash(d ? [w * 2, w * 2] : [])
  g.stroke()
  g.setLineDash([])
}
function circle(g, a, r, c) {
  g.beginPath()
  g.arc(a.x, a.y, r, 0, Math.PI * 2)
  g.fillStyle = c
  g.fill()
}
function mannequin(g, p, exercise) {
  g.fillStyle = '#181e22'
  g.fillRect(0, 0, 960, 540)
  for (let x = 0; x < 960; x += 48) line(g, { x, y: 0 }, { x, y: 540 }, '#242b30', 1)
  for (let y = 0; y < 540; y += 48) line(g, { x: 0, y }, { x: 960, y }, '#242b30', 1)
  line(g, { x: 0, y: 489 }, { x: 960, y: 489 }, '#65717c', 2)
  const front = exercise === 'frontSquat' || exercise === 'highrow' || frontFacing(exercise)
  if (front) {
    if (exercise === 'highrow') {
      line(g, { x: 480, y: 375 }, { x: 480, y: 480 }, '#465359', 25)
      line(g, { x: 386, y: 370 }, { x: 574, y: 370 }, '#5d6c73', 20)
      for (const i of [15, 16]) {
        const sign = i === 15 ? 1 : -1
        line(g, { x: 480 + sign * 238, y: 0 }, p[i], '#617079', 7)
        line(g, { x: p[i].x - 15, y: p[i].y }, { x: p[i].x + 15, y: p[i].y }, '#8f9ea6', 12)
      }
    }
    const mid = (p[11].x + p[12].x) / 2
    line(g, p[0], { x: mid, y: p[11].y }, '#94a2ac', 26)
    circle(g, p[0], 33, '#b3bcc4')
    line(g, { x: mid, y: p[11].y + 24 }, { x: 480, y: p[23].y - 10 }, '#435363', 102)
    line(g, p[11], p[12], '#435363', 47)
    line(g, p[23], p[24], '#344553', 52)
  }
  for (const s of [0, 1]) {
    const c = s ? '#98a3aa' : '#4f5965',
      d = s ? '#414e5b' : '#2f353d'
    for (const [a, b, w, color] of [
      [27, 25, 29, c],
      [29, 31, 19, '#d6dadc'],
      [23, 25, 44, d],
      [23, 11, 62, d],
      [11, 7, 29, c],
      [11, 13, 24, c],
      [13, 15, 20, c]
    ])
      if (!front || a !== 11 || b !== 7) line(g, p[a + s], p[b + s], color, w)
    if (!front) circle(g, p[7 + s], 29, c)
    circle(g, p[15 + s], 13, c)
  }
}
// 궤적은 현재 반복 안에서만 연결한다. 가림 이후에는 새 선을 시작한다.
export function coachingMarks(g, frames, frame, opt, u, m) {
  const scene = opt.scene
  if (scene?.held) return
  const key = scene?.joint || (opt.exercise === 'frontSquat' ? 'legGap' : opt.key)
  const side = scene?.side ?? opt.side
  const ids = traceIds(key, side)
  const start = Math.max(opt.rep?.a ?? 0, frame.t - 1.8)
  const p = frame.p,
    color = scene?.reference ? lime : scene ? '#ffb25c' : blue
  const trails = key === 'elbow' ? [...ids, 15 + side] : ids
  for (const id of trails) {
    const valid = f => good(f.p[id]) && !(key === 'elbow' && motionRow(f, side).hidden)
    if (!valid(frame)) continue
    let prev
    for (let i = nearest(frames, start); i < frames.length; i++) {
      const f = frames[i]
      if (f.t > frame.t) break
      if (f.t < start || !valid(f)) {
        prev = null
        continue
      }
      if (prev && f.t - prev.t <= 0.26) {
        g.globalAlpha = clamp(1 - (frame.t - f.t) / 2, 0.12, 1)
        line(g, prev.p[id], f.p[id], blue, 3 * u)
      }
      prev = f
    }
    g.globalAlpha = 1
    if (!ids.includes(id)) continue
    const pt = p[id]
    g.beginPath()
    g.arc(pt.x, pt.y, (scene ? 10 : 7) * u, 0, 2 * Math.PI)
    g.lineWidth = 2 * u
    g.strokeStyle = color
    g.stroke()
  }
  if (ids.length === 2 && ids.every(id => good(p[id]))) line(g, p[ids[0]], p[ids[1]], color, 2 * u, true)
  const triple = {
    elbow: [11, 13, 15],
    shoulder: [23, 11, 13],
    knee: [23, 25, 27],
    hip: [11, 23, 25],
    ankle: [25, 27, 31]
  }[key]
  if (!triple || !Number.isFinite(m[key])) return
  const [a, b, c] = triple.map(i => p[i + side])
  if (![a, b, c].every(good)) return
  const angle = q => Math.atan2(q.y - b.y, q.x - b.x)
  const from = angle(a),
    delta = angle(c) - from
  g.beginPath()
  g.arc(
    b.x,
    b.y,
    Math.min(23 * u, Math.hypot(a.x - b.x, a.y - b.y) * 0.6, Math.hypot(c.x - b.x, c.y - b.y) * 0.6),
    from,
    angle(c),
    Math.sin(delta) < 0
  )
  g.strokeStyle = color
  g.lineWidth = 3 * u
  g.stroke()
}
export function render(canvas, source, frame, frames, opt) {
  const rect = opt.rect || canvas.getBoundingClientRect(),
    W = Math.round(rect.width * 2),
    H = Math.round(rect.height * 2)
  if (!W || !H) return
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  const g = canvas.getContext('2d'),
    w = source?.videoWidth || opt.dimensions?.width || 960,
    h = source?.videoHeight || opt.dimensions?.height || 540,
    p = frame?.p || {},
    s = opt.side
  const fit = Math.min(W / w, H / h),
    z = opt.crop ? Math.min(3 * fit, W / opt.crop.width, H / opt.crop.height) : fit * (opt.zoom ? 1.85 : 1),
    focus = opt.crop || p[23 + s] || opt.anchor || { x: w / 2, y: h / 2 }
  const offset = (a, b, x) => (a >= b * z ? (a - b * z) / 2 : clamp(a / 2 - x * z, a - b * z, 0))
  const dx = offset(W, w, focus.x),
    dy = offset(H, h, focus.y)
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.fillStyle = '#060708'
  g.fillRect(0, 0, W, H)
  g.save()
  g.setTransform(z, 0, 0, z, dx, dy)
  g.lineCap = 'round'
  g.beginPath()
  g.rect(0, 0, w, h)
  g.clip()
  if (source) {
    if (source.readyState >= 2) g.drawImage(source, 0, 0, w, h)
  } else if (['alternate', 'hold'].includes(opt.example))
    mannequin(g, demoFrame(frame?.t || 0, opt.example).p, opt.exercise)
  else if (opt.example) mannequin(g, exampleFrame(frame?.t || 0, opt.example).p, opt.example)
  else if (!opt.pointsOnly) mannequin(g, demoFrame(frame?.t || 0, opt.exercise).p, opt.exercise)
  const u = (opt.scale || 2) / z,
    front = opt.exercise === 'frontSquat',
    upper =
      opt.exercise === 'highrow' ||
      ['elbow', 'shoulder', 'wristX', 'wristY', 'chest', 'handGap', 'cross', 'manual'].includes(opt.key)
  if (opt.overlay && frame) {
    if (opt.lines && ['handGap', 'legGap', 'cross'].includes(opt.key)) {
      const j = opt.key === 'legGap' ? 25 : 15
      if (good(p[j]) && good(p[j + 1])) line(g, p[j], p[j + 1], blue, 3 * u)
      if (opt.key === 'cross' && good(p[23]) && good(p[24])) {
        const x = (p[23].x + p[24].x) / 2
        line(g, { x, y: 0 }, { x, y: h }, blue, u, true)
      }
    } else if (opt.lines && front) {
      if (good(p[25]) && good(p[26])) line(g, p[25], p[26], lime, 2 * u)
      if (good(p[27]) && good(p[28])) line(g, p[27], p[28], blue, 2 * u)
    } else if (opt.lines) {
      const k = p[(upper ? 11 : 25) + s],
        hip = p[23 + s]
      if (good(k)) line(g, { x: 0, y: k.y }, { x: w, y: k.y }, '#ffffff9a', u, true)
      if (good(hip)) line(g, { x: hip.x, y: 0 }, { x: hip.x, y: h }, '#ffffff9a', u, true)
    }
    for (const [a, b] of edges) {
      const weak =
        !good(p[a]) ||
        !good(p[b]) ||
        (upper && [13, 14, 15, 16].includes(b) && motionRow(frame, b % 2 ? 0 : 1).hidden)
      line(g, p[a], p[b], weak ? '#ffcc75' : a % 2 === 1 - s ? lime : '#c6d6de99', 2.5 * u, weak)
    }
    for (const k of new Set([...edges.flat(), 33])) {
      if (!p[k]) continue
      circle(g, p[k], 4.7 * u, '#0e1417')
      circle(g, p[k], 3.3 * u, p[k].manual ? blue : good(p[k]) ? lime : '#ffbb60')
    }
    for (const key of [opt.trace ? opt.joint : null, opt.center ? -1 : null]) {
      if (key == null) continue
      let last
      for (const f of frames) {
        if (f.t > frame.t) break
        if (key !== 33 && f.t < frame.t - 1.7) continue
        let q = f.p[key]
        if (key === -1 && good(f.p[23]) && good(f.p[24]))
          q = { x: (f.p[23].x + f.p[24].x) / 2, y: (f.p[23].y + f.p[24].y) / 2, v: 1 }
        if (good(q)) {
          line(g, last, q, key === -1 ? '#ffb752' : blue, 2 * u, key === 33)
          last = q
        } else if (key !== 33) last = null
      }
    }
    const m = motionRow(frame, s)
    if (opt.coaching) coachingMarks(g, frames, frame, opt, u, m)
    const highlighted = opt.scene?.joint || opt.key
    const showJoint =
      opt.coaching && ['knee', 'hip', 'shoulder', 'elbow', 'ankle', 'trunk'].includes(highlighted)
    for (const [pt, n, dir] of showJoint
      ? [
          [
            p[{ knee: 25, hip: 23, shoulder: 11, elbow: 13, ankle: 27, trunk: 23 }[highlighted] + s],
            m[highlighted],
            1
          ]
        ]
      : front
        ? []
        : upper
          ? [
              [p[13 + s], m.elbow, 1],
              [p[23 + s], m.trunk, -1]
            ]
          : [
              [p[25 + s], m.knee, 1],
              [p[23 + s], m.hip, -1]
            ]) {
      if (n == null) continue
      const x = clamp(pt.x + (dir === 1 ? 10 : -69) * u, -dx / z, (W - dx) / z - 58 * u),
        y = clamp(pt.y, 14 * u - dy / z, (H - dy) / z - 14 * u)
      g.fillStyle = '#0a1012e8'
      g.fillRect(x, y - 12 * u, 57 * u, 24 * u)
      g.fillStyle = lime
      g.font = 'bold ' + 15 * u + 'px sans-serif'
      g.fillText(fmt(n), x + 8 * u, y + 5 * u)
    }
  }
  if (opt.reference && frame && opt.overlay) drawReference(g, frames, frame, opt, edges, u)
  if (opt.anchor) {
    circle(g, opt.anchor, 10 * u, blue)
    circle(g, opt.anchor, 5 * u, '#122232')
  }
  g.restore()
  return (x, y) => ({ x: (x * 2 - dx) / z, y: (y * 2 - dy) / z })
}
export function chart(c, rows, key, t, lo, hi, reps, scenes = []) {
  const W = Math.max(280, c.clientWidth),
    H = 158
  c.width = W * 2
  c.height = H * 2
  c.style.height = H + 'px'
  const g = c.getContext('2d')
  g.scale(2, 2)
  const values = rows.map(f => f[key]).filter(Number.isFinite)
  const low = Math.floor(Math.min(...values)),
    high = Math.ceil(Math.max(...values))
  const X = t => 42 + ((W - 58) * (t - lo)) / (hi - lo),
    Y = y => 125 - (110 * (y - low)) / (high - low || 1)
  g.font = '12px sans-serif'
  if (!values.length) {
    g.fillStyle = '#bfc5ca'
    g.fillText('측정 가능한 점이 없습니다.', 42, 80)
    return
  }
  for (const r of reps) {
    g.fillStyle = '#baff3010'
    g.fillRect(X(r.a), 8, X(r.e) - X(r.a), 122)
  }
  for (let i = 0; i < 3; i++) {
    const y = 125 - i * 55
    line(g, { x: 42, y }, { x: W - 16, y }, '#424647', 1)
    g.fillStyle = '#c2c8cd'
    g.fillText(Math.round(low + ((high - low) * i) / 2), 0, y + 4)
    const u = lo + ((hi - lo) * i) / 2
    g.fillText(fmt(u, 1, 's'), clamp(X(u) - 12, 0, W - 46), 150)
  }
  let prev
  for (const f of rows) {
    if (f[key] == null) {
      prev = null
      continue
    }
    const pt = { x: X(f.t), y: Y(f[key]) }
    line(g, prev, pt, lime, 2)
    circle(g, pt, 1.4, lime)
    prev = pt
  }
  for (const scene of scenes)
    circle(g, { x: X(scene.t), y: 10 }, 4, scene.held ? blue : scene.reference ? lime : '#ffb25c')
  if (t >= lo && t <= hi) line(g, { x: X(t), y: 6 }, { x: X(t), y: 130 }, '#fff', 1.5)
}
