// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
// 960×540, 12 Hz. 합성 좌표는 프레임만 제공하고 실제 분석 코드가 반복·피드백을 계산한다.
export const frontFacing = id =>
  ['fly', 'open', 'outward', 'inward', 'raise', 'sidebend', 'turn', 'overhead', 'pulldown'].includes(id)
export function exampleFrame(t, id) {
  const p = {},
    add = (i, x, y) => (p[i] = { x, y, v: 0.99 })
  const time = Math.min(12, Math.max(0, t - 0.5))
  const rep = Math.floor(time / 3)
  const u = (1 - Math.cos((time * Math.PI * 2) / 3)) / 2
  const z = u * (rep === 3 ? 0.76 : 1)
  const face = frontFacing(id)
  const seats = ['legCurl', 'kneeExt', 'outward', 'inward', 'press', 'row'].includes(id)
  const sideLean = id === 'sidebend' ? z * 0.55 : 0
  for (const s of [0, 1]) {
    const sign = s ? -1 : 1,
      offset = face ? 0 : sign * 19
    let hx = 440 + offset + (face ? 40 + sign * 37 : 0),
      hy = seats ? 344 : 235
    let kx = hx + 7,
      ky = hy + 113,
      ax = hx,
      ay = 462
    let tilt = sideLean
    if (seats) {
      kx = hx + 108
      ky = hy + 4
      ax = kx
      ay = ky + 114
    }
    if (['legCurl', 'kneeExt'].includes(id)) {
      const a = 0.15 + 1.28 * (id === 'legCurl' ? 1 - z : z)
      ax = kx + 113 * Math.sin(a)
      ay = ky + 113 * Math.cos(a)
    }
    if (id === 'outward' || id === 'inward') {
      const dx = 36 + 110 * (id === 'outward' ? z : 1 - z)
      kx = 480 + sign * dx
      ax = kx
    }
    if (id === 'squat') {
      ax = 478 + offset
      kx = ax + 111 * Math.sin(0.06 + 0.49 * z)
      ky = ay - 111 * Math.cos(0.06 + 0.49 * z)
      hx = kx - 116 * Math.sin(0.09 + 1.4 * z)
      hy = ky - 116 * Math.cos(0.09 + 1.4 * z)
      tilt = 0.07 + 0.51 * z
    }
    if (id === 'hinge') {
      kx = hx + 15
      ky = 350
      hx = kx - 116 * Math.sin(0.15 + 0.21 * z)
      hy = ky - 116 * Math.cos(0.15 + 0.21 * z)
      tilt = 0.08 + 1.03 * z
    }
    if (id === 'calf') {
      ay -= 41 * z
      ky -= 41 * z
      hy -= 41 * z
    }
    if (id === 'bridge') {
      ax = 626 + offset
      kx = ax
      ky = 356
      const a = 0.85 - 0.81 * z
      hx = kx - 116 * Math.cos(a)
      hy = ky + 116 * Math.sin(a)
      tilt = -1.55 + a * 0.85
    }
    if (['press', 'row', 'curl', 'extend'].includes(id) && rep === 2) tilt = 0.31 * u
    let sx = hx + 137 * Math.sin(tilt) + (face ? sign * 17 : 0),
      sy = hy - 137 * Math.cos(tilt)
    if (id === 'bridge') {
      sx = hx - 135 * Math.cos(0.82 * (1 - z))
      sy = hy - 135 * Math.sin(0.82 * (1 - z))
    }
    const dir = face ? sign : 1
    let a = 1.38,
      b = 1.13
    if (id === 'press' || id === 'row') {
      const f = id === 'press' ? z : 1 - z
      a = 1.08 - 0.91 * f
      b = -1.03 + 0.92 * f
    } else if (id === 'overhead' || id === 'pulldown') {
      sy += 96
      hy += 96
      ky += 48
      const f = id === 'overhead' ? z : 1 - z
      a = 0.95 - 2.05 * f
      b = -1.34
    } else if (id === 'curl' || id === 'extend') {
      a = 1.44 - tilt - (rep === 2 ? 0.46 * u : 0)
      b = a - 0.19 - 1.96 * (id === 'curl' ? z : 1 - z)
    } else if (id === 'raise') {
      a = 1.4 - 1.46 * z
      b = a - 0.25
    } else if (id === 'squat' || id === 'hinge') {
      a = 0.36 + 0.24 * z
      b = a - 0.39
    }
    let ex = sx + dir * 90 * Math.cos(a),
      ey = sy + 90 * Math.sin(a)
    let wx = ex + dir * 86 * Math.cos(b),
      wy = ey + 86 * Math.sin(b)
    if (id === 'fly' || id === 'open') {
      const spread = id === 'fly' ? 1 - z : z
      ex = sx + sign * (14 + 68 * spread)
      ey = sy + 30
      wx = 480 + sign * (24 + 190 * spread)
      wy = sy + 8
    }
    if (id === 'turn') {
      wx = 480 - 112 + 224 * z + sign * 13
      wy = sy + 48
      ex = (wx + sx) / 2 + sign * 42
      ey = sy + 70
    }
    if (id === 'bridge') {
      ex = sx + 84
      ey = sy + 30
      wx = hx
      wy = hy - 20
    }
    add(11 + s, sx, sy)
    add(13 + s, ex, ey)
    add(15 + s, wx, wy)
    add(23 + s, hx, hy)
    add(25 + s, kx, ky)
    add(27 + s, ax, ay)
    add(29 + s, ax - 14 * dir, ay + 15)
    add(31 + s, ax + 48 * dir, id === 'calf' ? 477 : ay + 15)
    const headX = face ? sx - sign * 44 : id === 'bridge' ? sx - 40 : sx + 42 * Math.sin(tilt)
    const headY = id === 'bridge' ? sy - 13 : sy - 45 * Math.cos(tilt)
    add(7 + s, headX, headY)
    if (s === 1) add(0, face ? headX + 13 : headX + 23, headY + 4)
  }
  return { p, t }
}
