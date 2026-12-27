// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { good } from './engine.js'
import { unit } from './motion.js'
import { signals } from './profiles.js'
import { checks, patternOf, focusOf } from './patterns.js'

const median = a => {
  const s = a.slice().sort((a, b) => a - b)
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2
}
const round = Math.round
// 측정값이 드문 구간은 보간해 점수를 만들지 않는다.
function windowValue(rows, t, key, r) {
  const part = rows.filter(x => Math.abs(x.t - t) <= Math.min(0.28, (r.e - r.a) * 0.22))
  const valid = part.filter(x => Number.isFinite(x.m[key]))
  if (valid.length < 2 || valid.length < part.length * 0.6 || !valid.some(x => Math.abs(x.t - t) <= 0.14))
    return null
  return median(valid.map(x => x.m[key]))
}
function take(rows, read) {
  const finite = rows.map(x => ({ t: x.t, v: read(x) })).filter(x => Number.isFinite(x.v))
  if (finite.length < 4 || finite.length < rows.length * 0.7) return null
  return finite.map(({ t }, i) => ({ t, v: median(finite.slice(Math.max(0, i - 1), i + 2).map(x => x.v)) }))
}
const jointChecks = {
  torso: ['trunk', 12, '처음 몸통 각도를 기준으로 어깨와 골반의 선이 얼마나 기울어지는지 확인하세요.'],
  upperArm: [
    'shoulder',
    15,
    '위팔이 몸통과 이루는 각도를 유지하고 팔꿈치가 앞뒤로 따라가지 않는지 확인하세요.'
  ],
  bend: ['elbow', 18, '팔꿈치를 처음 굽힌 정도로 유지하며 손의 경로를 다시 확인하세요.'],
  knee: ['knee', 18, '무릎을 더 굽혔다 펴는 동작이 섞이는지 확인하고 처음 각도를 유지해 보세요.'],
  hip: ['hip', 15, '허벅지와 몸통이 이루는 각도를 유지하고 골반이 따라 움직이는지 확인하세요.']
}
function observation(ctx, focus, i) {
  const rows = ctx.segment(i),
    r = ctx.reps[i],
    definition = jointChecks[focus]
  let limit,
    tip,
    read,
    unitText = '°',
    label = '변화 폭'
  const both = (p, k) => good(p[k]) && good(p[k + 1])
  if (definition) {
    const [key, bound, advice] = definition
    limit = bound
    tip = advice
    read = x => x.m[key]
  } else if (focus === 'shin') {
    limit = 12
    tip = '발 위치를 고정하고 무릎과 발목을 잇는 선이 앞뒤로 움직이는지 확인하세요.'
    read = ({ p }) => {
      const k = p[25 + ctx.base],
        a = p[27 + ctx.base]
      return good(k) && good(a) && a.y > k.y ? (Math.atan((a.x - k.x) / (a.y - k.y)) * 180) / Math.PI : null
    }
  } else if (focus === 'rise') {
    const bottom = windowValue(rows, r.c, 'trunk', r)
    if (bottom == null) return null
    const early = rows.filter(x => x.t >= r.c && x.t <= r.c + 0.55 * (r.e - r.c))
    const points = take(early, x => x.m.trunk)
    if (!points) return null
    const peak = points.reduce((a, b) => (a.v > b.v ? a : b))
    return {
      value: Math.max(0, peak.v - bottom),
      t: peak.t,
      limit: 10,
      label: '최저점 이후 기울기 증가',
      unitText,
      tip: '일어날 때 골반만 먼저 올라가는지 확인하고 어깨와 골반이 함께 올라오게 연습하세요.'
    }
  } else if (focus === 'shoulderLine') {
    limit = 9
    tip = '한쪽 어깨만 먼저 올라오는지 확인하고 두 어깨의 출발 높이를 맞춰 보세요.'
    read = ({ p }) =>
      both(p, 11) && Math.abs(p[12].x - p[11].x) > ctx.torso * 0.35
        ? (Math.atan((p[12].y - p[11].y) / (p[12].x - p[11].x)) * 180) / Math.PI
        : null
  } else if (focus === 'pelvis' || focus === 'level') {
    if (!ctx.torso) return null
    const hands = focus === 'level'
    limit = hands ? 18 : 15
    label = hands ? '양손 높이 차이' : '골반 좌우 이동 폭'
    unitText = '%'
    tip = hands
      ? '양팔을 함께 움직이는 세트라면 두 손이 나란히 도착하는지 확인하세요.'
      : '골반 중심이 한쪽으로 밀리는지 확인하고 출발 위치를 유지해 보세요.'
    read = ({ p }) =>
      hands
        ? both(p, 15)
          ? (100 * Math.abs(p[15].y - p[16].y)) / ctx.torso
          : null
        : both(p, 23)
          ? (50 * (p[23].x + p[24].x)) / ctx.torso
          : null
  } else return null
  const points = take(rows, read)
  if (!points) return null
  const low = points.reduce((a, b) => (a.v < b.v ? a : b)),
    high = points.reduce((a, b) => (a.v > b.v ? a : b))
  const peak =
    focus === 'level' || Math.abs(high.v - points[0].v) >= Math.abs(low.v - points[0].v) ? high : low
  return { value: focus === 'level' ? high.v : high.v - low.v, t: peak.t, limit, label, unitText, tip }
}

// 각 카드의 근거가 되는 반복과 시각을 함께 보관해 바로 이동한다.
function finding(title, items, test, format, advice, comparable = true) {
  if (!items.length) return null
  const bad = items.filter(test),
    sample = bad[0] || items.at(-1)
  const reps = bad.map(x => x.i)
  const lead =
    bad.length > 1
      ? '확인할 반복 ' +
        reps
          .slice(0, 4)
          .map(i => i + 1 + '회차')
          .join('·') +
        (reps.length > 4 ? ' 외 ' + (reps.length - 4) + '회' : '') +
        '. '
      : ''
  return {
    title,
    level: !comparable ? 'info' : !bad.length ? 'good' : bad.length * 3 >= items.length ? 'warn' : 'info',
    reps,
    scenes: bad.map(item => ({
      i: item.i,
      t: item.t,
      detail: format(item, items.length),
      tip: advice(item)
    })),
    target: sample.i,
    t: sample.t,
    text: lead + format(sample, items.length) + (bad.length ? ' ' + advice(sample) : '')
  }
}
function held(title, ids, ctx, text, t) {
  if (!ids.length) return null
  return {
    title,
    level: 'info',
    reps: ids,
    scenes: ids.map(i => ({ i, t: t?.get(i) ?? ctx.reps[i].c, detail: '이 반복은 ' + text })),
    t: t?.get(ids[0]) ?? ctx.reps[ids[0]].c,
    target: ids[0],
    text: ids.length + '회는 ' + text
  }
}
export function patternFeedback(ctx, state) {
  const p = patternOf(state),
    key = p?.signal || state.resolved || state.signal
  const focus = focusOf(state, key)
  const missingTime = new Map()
  const list = [],
    valid = [],
    missing = [],
    secondary = [],
    skipped = []
  const distanceBased = unit(key) === 'px'
  const metric = signals[key]
  const camera = state.camera
  const faceOnly = ['handGap', 'legGap', 'cross'].includes(key) || state.pattern === 'sidebend'
  const unsuitable = faceOnly
    ? camera === 'side'
    : ['elbow', 'hip', 'knee'].includes(key) && ['front', 'back'].includes(camera)
  const needFace = ['pelvis', 'level', 'shoulderLine'].includes(focus)
  const wrongView = needFace
    ? camera === 'side'
    : ['rise', 'hip', 'knee', 'bend', 'shin'].includes(focus) && ['front', 'back'].includes(camera)
  if (!metric || key === 'manual' || key === 'auto') return list
  const ids = ctx.reps.map((_, i) => i)
  if (!ids.length) return []
  if (unsuitable)
    return [
      held(
        '촬영 방향 확인',
        ids,
        ctx,
        faceOnly
          ? '가로 이동이 보이지 않을 수 있어 평가를 보류했습니다. 정면 또는 후면에서 촬영하세요.'
          : '관절이 접히는 방향을 보기 어려워 평가를 보류했습니다. 측면에서 촬영하세요.'
      )
    ]
  for (const [i, r] of ctx.reps.entries()) {
    const rows = ctx.segment(i)
    const [a, c, e] = [r.a, r.c, r.e].map(t => windowValue(rows, t, key, r))
    const size = Math.abs(c - a)
    if ([a, c, e].some(v => v == null) || !take(rows, x => x.m[key]) || size < (distanceBased ? 2 : 5)) {
      missingTime.set(i, a == null ? r.a : c == null ? r.c : e == null ? r.e : r.c)
      missing.push(i)
      continue
    }
    const sign = Math.sign(c - a)
    valid.push({
      i,
      t: r.c,
      size,
      sign,
      returnError: Math.abs(e - a) / size,
      finish: r.e,
      returnTime: r.e - r.d,
      returnMid: (r.e + r.d) / 2,
      duration: r.e - r.a
    })
    if (focus !== 'none') {
      const obs = wrongView || (focus === 'rise' && sign > 0) ? null : observation(ctx, focus, i)
      if (obs) secondary.push({ i, ...obs })
      else skipped.push(i)
    }
  }
  const fmt = v =>
    !distanceBased ? round(v) + '°' : ctx.torso ? round((100 * v) / ctx.torso) + '%' : '측정 보류'
  if (valid.length) {
    const baseline = median(valid.slice(0, 2).map(x => x.size))
    const comparable = valid.length >= 3
    const ref = comparable ? '첫 두 유효 반복 평균 ' : ''
    const name = p?.label || metric
    if (!distanceBased || ctx.torso)
      list.push(
        finding(
          name + ' · 움직임 범위',
          valid,
          x => comparable && x.i > valid[1].i && x.size < baseline * 0.82,
          (x, n) =>
            comparable
              ? metric +
                ' 변화 폭은 ' +
                ref +
                fmt(baseline) +
                ', ' +
                (x.i + 1) +
                '회 ' +
                fmt(x.size) +
                '입니다.' +
                (distanceBased ? ' 몸통 길이 기준입니다.' : '')
              : x.i +
                1 +
                '회 ' +
                metric +
                ' 변화 폭은 ' +
                fmt(x.size) +
                '입니다. 3회부터 앞뒤 범위를 비교합니다.',
          () => p?.fix || '같은 출발점에서 시작해 처음과 마지막 반복의 끝 위치를 비교하세요.',
          comparable
        )
      )
    else
      list.push(
        held(
          '이동 폭 보류',
          valid.map(x => x.i),
          ctx,
          '몸통 길이를 알 수 없습니다. 어깨와 골반을 함께 담아 주세요.'
        )
      )
    list.push(
      finding(
        '시작 위치로 복귀',
        valid.map(x => ({ ...x, t: x.finish })),
        x => x.returnError > 0.22,
        (x, n) =>
          x.i +
          1 +
          '회 종료 시 ' +
          metric +
          '의 시작·종료 차이는 전체 변화 폭의 ' +
          round(x.returnError * 100) +
          '%입니다.',
        x =>
          p && state.pattern !== 'turn'
            ? x.sign === p.sign
              ? '다음 반복 전에 ' + p.action + ' 전의 위치로 돌아왔는지 확인하세요.'
              : '처음과 같은 위치까지 ' + p.action + ' 동작을 마쳤는지 확인하세요.'
            : '다음 반복 전에 시작 위치에서 잠깐 멈춰 보세요.'
      )
    )
    if (comparable) {
      // 전체 시간이 비슷해도 돌아오는 쪽만 급해질 수 있다. 같은 진행 방향끼리만 비교한다.
      const same = valid.filter(x => x.sign === valid[0].sign && x.returnTime >= 0.2)
      if (same.length >= 3) {
        const ref = median(same.slice(0, 2).map(x => x.returnTime))
        const action = p && p.sign !== same[0].sign && state.pattern !== 'turn' ? p.action : '복귀'
        const changes = same.filter(
          x => x.i > same[1].i && x.returnTime < ref * 0.7 && ref - x.returnTime >= 0.2
        )
        if (changes.length)
          list.push(
            finding(
              action + ' 구간 단축',
              same.map(x => ({ ...x, t: x.returnMid })),
              x => changes.some(y => y.i === x.i),
              x =>
                x.i +
                1 +
                '회 ' +
                action +
                ' ' +
                x.returnTime.toFixed(2) +
                '초 · 처음 두 회 평균 ' +
                ref.toFixed(2) +
                '초',
              () => (p?.label || metric) + ' 동작에서 ' + action + ' 구간을 첫 두 회의 리듬에 맞춰 보세요.'
            )
          )
      }
      const seconds = median(valid.slice(0, 2).map(x => x.duration))
      list.push(
        finding(
          '반복 속도',
          valid,
          x => x.i > valid[1].i && x.duration < seconds * 0.7,
          x =>
            '첫 두 유효 반복 평균 ' +
            seconds.toFixed(2) +
            '초, ' +
            (x.i + 1) +
            '회 ' +
            x.duration.toFixed(2) +
            '초입니다.',
          () => '일정한 속도가 목표라면 처음 두 회의 리듬에 맞춰 전환 구간을 천천히 지나세요.'
        )
      )
    }
  }
  if (secondary.length)
    list.push(
      finding(
        checks[focus],
        secondary,
        x => x.value > x.limit,
        (x, n) =>
          x.i +
          1 +
          '회 ' +
          x.label +
          ' ' +
          round(x.value) +
          x.unitText +
          '입니다. ' +
          (x.unitText === '%' ? '몸통 길이 대비 ' : '') +
          '참고 기준 ' +
          x.limit +
          x.unitText +
          ' · ' +
          n +
          '회 측정.',
        x => x.tip + (p && focus === p.focus && focus === 'torso' ? ' ' + p.fix : '')
      )
    )
  list.push(
    held(
      '동작 측정 보류',
      missing,
      ctx,
      '주요 장면에서 ‘' + metric + '’ 측정이 어렵습니다. 가림과 구간 경계를 확인하세요.',
      missingTime
    )
  )
  list.push(
    held(
      '보조 측정 보류',
      skipped,
      ctx,
      checks[focus] +
        ' 항목을 확인하기 어렵습니다. ' +
        (wrongView
          ? needFace
            ? '정면에서 촬영하세요.'
            : '측면에서 촬영하세요.'
          : focus === 'rise'
            ? '서 있는 자세에서 시작하고 골반과 어깨까지 담아 주세요.'
            : '보조 기준에 필요한 관절이 보이는지 확인하세요.')
    )
  )
  return list.filter(Boolean)
}
