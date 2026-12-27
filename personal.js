// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { avg, good, nearest } from './engine.js'
import { relativeWidth, unit } from './motion.js'
import { patterns } from './patterns.js'
import { esc } from './views.js'
import { conditionLabel } from './journal.js'

const num = Number.isFinite
const median = values => {
  const a = values.filter(num).sort((x, y) => x - y)
  return a.length ? (a[Math.floor(a.length / 2)] + a[Math.floor((a.length - 1) / 2)]) / 2 : null
}
const fmt = (n, u) => (num(n) ? +n.toFixed(1) + u : '측정 보류')
const spread = a => {
  const m = median(a)
  return a.length >= 2 && m > 0 ? ((Math.max(...a) - Math.min(...a)) * 100) / m : null
}
export function quality(stats, rows, key, scale, findings = []) {
  const range = r => (unit(key) === 'px' ? relativeWidth(r.rom, scale) : r.rom)
  const arms = {}
  for (const name of ['왼팔', '오른팔', '양팔']) {
    const a = stats.filter(r => r.arm === name)
    if (a.length)
      arms[name] = { count: a.length, rom: avg(a.map(range).filter(num)), total: avg(a.map(x => x.total)) }
  }
  const flagged = new Set(
    findings
      .filter(x => x.level === 'warn' || (x.level === 'info' && !/가림|보류|촬영/.test(x.title)))
      .flatMap(x => x.reps || [])
  )
  const valid = stats.flatMap((r, i) => {
    if (key === 'manual' || r.arm === '미확인' || !num(range(r)) || range(r) <= 0) return []
    const segment = rows.filter(x => x.t >= r.a && x.t <= r.e)
    const values = segment.filter(x => num(x[key]))
    const point = t => (values.length ? values[nearest(values, t)] : null)
    const a = point(r.a),
      c = point(r.c),
      e = point(r.e)
    if (
      values.length < 3 ||
      values.length < segment.length * 0.75 ||
      Math.abs(a.t - r.a) > 0.15 ||
      Math.abs(c.t - r.c) > 0.15 ||
      Math.abs(e.t - r.e) > 0.15 ||
      Math.abs(c[key] - a[key]) < 0.15 * r.rom
    )
      return []
    return [
      {
        i,
        range: range(r),
        total: r.total,
        arm: r.arm,
        sign: Math.sign(c[key] - a[key]),
        flag: flagged.has(i)
      }
    ]
  })
  let pick = null
  const groups = []
  for (const id of new Set(valid.map(r => JSON.stringify([r.arm, r.sign])))) {
    const a = valid.filter(r => JSON.stringify([r.arm, r.sign]) === id)
    const widths = a.map(x => x.range),
      times = a.map(x => x.total)
    const w = median(widths),
      t = median(times)
    if (a.length < 2) continue
    const score = r => Math.abs(r.range / w - 1) + Math.abs(r.total / t - 1) + (r.flag ? 2 : 0)
    const sorted = a.slice().sort((x, y) => Number(x.flag) - Number(y.flag) || score(x) - score(y))
    const ref = sorted[0],
      target = sorted.at(-1)
    if (!ref.flag && (!pick || score(target) > pick.score))
      pick = { ref: ref.i, target: target.i, score: score(target) }
    const n = Math.floor(a.length / 2)
    groups.push({
      arm: a[0].arm,
      width: spread(widths),
      tempo: spread(times),
      late: 100 * (avg(widths.slice(-n)) / avg(widths.slice(0, n)) - 1)
    })
  }
  const sway = stats
    .map(r => {
      if (num(r.sway)) return r.sway
      if (key !== 'knee') return null
      const a = rows.filter(x => x.t >= r.a && x.t <= r.e)
      const v = a.map(x => x.trunk).filter(num)
      return v.length >= 3 && v.length >= a.length * 0.75 ? Math.max(...v) - Math.min(...v) : null
    })
    .filter(num)
  return { arms, pick, groups, valid: valid.length, total: stats.length, sway: median(sway) }
}
export function qualityLines(q) {
  const lines = [
    '범위 비교 가능 · ' + q.valid + ' / ' + q.total + '회',
    '몸통 각도 변화 중앙값 · ' + fmt(q.sway, '°')
  ]
  for (const g of q.groups)
    lines.push(
      (g.arm ? g.arm + ' · ' : '') +
        '범위 편차 ' +
        fmt(g.width, '%') +
        ' · 시간 편차 ' +
        fmt(g.tempo, '%') +
        ' · 전반 대비 후반 범위 ' +
        (g.late > 0 ? '+' : '') +
        fmt(g.late, '%')
    )
  if (!q.groups.length) lines.push('같은 방향의 유효 반복이 2회 미만이라 일관성과 후반 변화는 보류합니다.')
  for (const [name, x] of Object.entries(q.arms))
    lines.push(
      name + ' ' + x.count + '회 · 평균 이동 폭 ' + fmt(x.rom, '%') + ' · 평균 시간 ' + fmt(x.total, '초')
    )
  const l = q.arms.왼팔,
    r = q.arms.오른팔
  if (l && r && num(l.rom) && num(r.rom))
    lines.push('좌우 평균 이동 폭 차이 ' + fmt(Math.abs(l.rom - r.rom), '%p'))
  return lines
}
export function mission(previous, current) {
  const task = s => s.findings.find(f => f.level === 'warn') || s.findings.find(f => f.practice)
  const next = task(current)
  const result = []
  if (
    previous &&
    previous.measuredSide === current.measuredSide &&
    conditionLabel(previous.log) === conditionLabel(current.log)
  ) {
    const before = task(previous)
    if (before) {
      const relevant = current.findings.filter(f => f.title === before.title)
      const verdict = relevant.some(f => f.level === 'warn' || f.practice)
        ? '다시 연습'
        : relevant.some(f => f.level === 'good')
          ? '이번에는 좋아요'
          : '판정 보류'
      result.push('지난 미션 · ' + before.title + ' — ' + verdict)
    }
  }
  if (next) result.push('다음 미션 · ' + next.title + ' — ' + next.text)
  else if (current.findings.some(f => f.level === 'good'))
    result.push(
      '다음 미션 · ' +
        current.findings.find(f => f.level === 'good').title +
        ' 항목을 다음 세트에서도 유지해 보세요.'
    )
  else result.push('다음 미션 · 시작부터 복귀까지 관절이 가려지지 않게 촬영하세요.')
  return result
}
export function cues(current, q) {
  const { equipment, posture, support } = current.log || {}
  const pull =
    ['row', 'pulldown', 'curl'].includes(current.pattern) ||
    ['row', 'highrow', 'lat', 'pullup', 'curl'].includes(current.exercise)
  const upper = ['elbow', 'shoulder', 'wristX', 'wristY', 'pull', 'handGap'].includes(current.signal)
  const out = []
  const joint = pull ? '팔꿈치가 이동하는 동안' : upper ? '손이 움직이는 동안' : '무릎과 골반이 움직이는 동안'
  if (support === '가슴 지지' || support === '등 지지')
    out.push(
      joint +
        ' ' +
        (support === '가슴 지지' ? '가슴' : '등') +
        '과 패드 사이의 간격을 직접 확인하세요. 영상에서는 몸통 각도 변화만 측정합니다.'
    )
  if (support === '한 손 지지')
    out.push('지지한 손을 기준으로 양어깨가 돌아가는지 같은 쪽 반복끼리 살펴보세요.')
  if (support === '지지 없음') out.push(joint + ' 발과 몸통의 시작 위치가 매번 달라지지 않는지 비교하세요.')
  if (posture === '몸통 숙여')
    out.push(
      '숙인 시작 각도를 기준으로 ' +
        (pull ? '당길 때 몸통이 먼저 일어나는지' : '복귀 때 등과 골반의 선이 달라지는지') +
        ' 살펴보세요.'
    )
  if (posture === '앉아서')
    out.push('좌석 높이를 같게 두고 ' + joint + ' 골반이 좌석에서 움직이는지 확인하세요.')
  if (['누워서', '엎드려'].includes(posture))
    out.push('몸이 받침을 따라 미끄러지는지 시작 장면과 비교하세요.')
  if (posture === '서서')
    out.push('발을 같은 위치에 두고 ' + joint + ' 몸 전체가 앞뒤로 움직이는지 확인하세요.')
  const cue = {
    머신: '같은 좌석·손잡이 설정에서 첫 반복과 끝 반복을 비교하세요.',
    케이블: '도르래 높이를 기록할 때마다 맞추고 복귀 경로를 비교하세요.',
    덤벨: '좌우 덤벨의 끝 위치를 같은 시점에서 확인하세요.',
    바벨: '바벨의 한쪽 끝을 직접 표시하고 몸과의 거리를 비교하세요.',
    맨몸: '손과 발의 간격을 일정하게 두고 첫 반복을 기준으로 보세요.',
    밴드: '밴드 고정점과 시작 길이를 같게 맞춰 비교하세요.'
  }
  if (cue[equipment]) out.push(cue[equipment])
  if (pull && num(q.sway) && (support === '가슴 지지' || posture === '몸통 숙여'))
    out.push(
      '반복별 몸통 각도 변화의 중앙값은 ' +
        fmt(q.sway, '°') +
        '입니다. 당김이 끝날 때 팔꿈치와 몸통 움직임을 함께 보세요.'
    )
  if (q.groups.some(g => g.late < -18))
    out.push('후반 움직임 폭이 작아졌습니다. 의도한 변화인지 확인하고 첫 반복의 끝 위치와 나란히 보세요.')
  if (!out.length && patterns[current.pattern]) out.push(patterns[current.pattern].fix)
  return out
}
export function personalPanel(current, previous, q, demo) {
  const lines = qualityLines(q),
    advice = [...mission(previous, current), ...cues(current, q)]
  const pick = q.pick
  const paragraphs = list => list.map(x => '<p>' + esc(x) + '</p>').join('')
  return (
    '<div class="between"><h3>내 자세 코칭</h3><button id="attachSet">' +
    (demo ? '조건 체험' : current.log ? '세트 수정' : '중량 · 조건') +
    '</button></div><small>' +
    esc(conditionLabel(current.log)) +
    (current.log?.kg != null ? ' · ' + current.log.kg + ' kg' : '') +
    '</small><div class="reportNotes">' +
    paragraphs(advice) +
    '</div>' +
    (pick
      ? '<p>내 기준 ' +
        (pick.ref + 1) +
        '회 · 확인할 동작 ' +
        (pick.target + 1) +
        '회</p><div class="logActions"><button id="ghostPlay" class="cta">겹쳐 보기 · 0.5×</button><button id="bestCompare">나란히 보기</button></div><small>하늘색은 내 기준 반복, 주황 화살표는 기준 관절 쪽 차이입니다. 고칠 점이 없는 반복 중 범위와 시간이 중앙값에 가까운 동작을 골랐습니다.</small>'
      : '') +
    '<button class="wide" id="slowScene" hidden>코칭 장면 느리게 보기</button><details><summary>일관성 · 좌우 · 측정 가능 범위</summary>' +
    paragraphs(lines) +
    '<small>편차는 최대·최소 차이를 중앙값으로 나눈 값입니다. 이동 폭은 몸통 길이 기준입니다. 가림과 서로 다른 팔은 구분합니다. 각도 변화만으로 자세를 평가하지 않습니다.</small></details><button class="wide" id="postureCard">자세 리포트 이미지 저장</button>'
  )
}
// 기준 반복과 대상 반복의 시작·전환·끝을 각각 대응시킨다.
export function referencePoint(frames, ref, target, t) {
  if (t < target.a || t > target.e) return null
  const f =
    t <= target.c
      ? ref.a + ((t - target.a) / (target.c - target.a)) * (ref.c - ref.a)
      : ref.c + ((t - target.c) / (target.e - target.c)) * (ref.e - ref.c)
  const frame = frames[nearest(frames, f)]
  return frame && Math.abs(frame.t - f) < 0.135 ? frame : null
}
export function drawReference(g, frames, frame, opt, edges, u) {
  const { ref, target } = opt.reference
  const other = referencePoint(frames, ref, target, frame.t)
  if (!other) return
  const side = opt.side
  const index =
    {
      knee: 25,
      hip: 23,
      trunk: 11,
      elbow: 15,
      shoulder: 13,
      footX: 27,
      footY: 27,
      y: 23,
      chest: 11,
      legGap: 25
    }[opt.key] ?? 15
  const id = index + side
  g.save()
  g.lineWidth = 2 * u
  g.strokeStyle = '#60ddff'
  const segment = (a, b) => {
    g.beginPath()
    g.moveTo(a.x, a.y)
    g.lineTo(b.x, b.y)
    g.stroke()
  }
  g.globalAlpha = 0.78
  for (const [a, b] of edges) if (good(other.p[a]) && good(other.p[b])) segment(other.p[a], other.p[b])
  for (const [r, stop, color] of [
    [target, frame.t, '#c3ff32'],
    [ref, other.t, '#60ddff']
  ]) {
    g.strokeStyle = color
    let prev = null
    for (let i = nearest(frames, r.a); i < frames.length && frames[i].t <= stop; i++) {
      const f = frames[i]
      if (f.t < r.a || !good(f.p[id])) {
        prev = null
        continue
      }
      if (prev && f.t - prev.t < 0.26) segment(prev.p[id], f.p[id])
      prev = f
    }
  }
  const a = frame.p[id],
    b = other.p[id]
  if (good(a) && good(b) && Math.hypot(b.x - a.x, b.y - a.y) > 8 * u) {
    g.globalAlpha = 1
    g.strokeStyle = '#ffab49'
    g.lineWidth = 3 * u
    segment(a, b)
    const angle = Math.atan2(b.y - a.y, b.x - a.x)
    for (const s of [-0.55, 0.55])
      segment(b, { x: b.x - 9 * u * Math.cos(angle + s), y: b.y - 9 * u * Math.sin(angle + s) })
  }
  g.restore()
}
