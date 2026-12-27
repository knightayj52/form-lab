// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
// 운동별 "올바른 자세" 안내와, 관절 좌표에서 계산하는 규칙 기반 자세 피드백.
// 모든 판정은 한 대의 카메라로 본 2D 추정이므로 진단이 아니라 연습용 참고 자료다.
import { good, distance, clamp, avg } from './engine.js'
import { patternFeedback } from './patternCoach.js'
import { motionRow, kneeSpacing, torsoScale } from './motion.js'
import { profiles } from './profiles.js'

// ───────────────────────── 운동별 올바른 자세 안내 ─────────────────────────
export const guides = {
  frontSquat: {
    view: '정면 · 무릎과 발목이 모두 보이게',
    points: [
      '카메라를 몸의 정면에 고정하세요.',
      '양발을 편하게 두고 선 자세에서 시작하세요.',
      '앉았다가 일어나며 양쪽 무릎이 발끝 방향으로 움직이는지 확인하세요.'
    ],
    mistakes: ['발목이 화면에서 잘림', '카메라가 한쪽으로 치우침'],
    note: '발목 간격을 100%로 본 무릎 간격입니다. 100%가 목표값은 아닙니다. 깊이와 상체 기울기는 측면 영상에서 확인하세요.'
  },
  squat: {
    view: '옆(측면)',
    points: [
      '발은 어깨너비로 벌리고 발끝은 살짝 바깥을 향합니다.',
      '엉덩이와 무릎을 함께 굽히며 허벅지가 바닥과 수평이 될 때까지 내려갑니다.',
      '가슴을 들고 상체 기울기를 정강이 기울기와 비슷하게 유지합니다.',
      '발바닥 전체로 바닥을 밀며 엉덩이와 가슴이 함께 올라옵니다.'
    ],
    mistakes: ['뒤꿈치가 뜸', '엉덩이만 먼저 올라옴', '깊이가 얕음']
  },
  deadlift: {
    view: '옆(측면)',
    points: [
      '바를 발 중앙 위에 두고 정강이에 가깝게 붙여 시작합니다.',
      '등을 곧게 펴고 가슴을 든 채 엉덩이를 뒤로 뺍니다.',
      '무릎과 엉덩이를 함께 펴며 바를 몸에 붙여 올립니다.',
      '끝에서는 엉덩이를 앞으로 밀어 곧게 서고, 허리를 뒤로 젖히지 않습니다.'
    ],
    mistakes: ['엉덩이가 먼저 들림', '끝까지 서지 않음', '등이 말림'],
    note: '등이 말리는지는 관절 점만으로 판단할 수 없습니다. 영상을 느리게 돌려 직접 확인하세요.'
  },
  bench: {
    view: '옆(측면)',
    points: [
      '어깨뼈를 모아 벤치에 고정하고 발은 바닥을 단단히 딛습니다.',
      '바를 가슴 중앙~아래쪽으로 천천히 내립니다.',
      '팔꿈치는 몸통과 45~70° 정도로 벌립니다.',
      '가슴에서 튕기지 말고 팔이 펴질 때까지 밀어 올립니다.'
    ],
    mistakes: ['가슴까지 내리지 않음', '팔을 끝까지 펴지 않음', '내리는 속도가 빠름'],
    note: '누운 자세는 관절 인식이 불안정할 수 있습니다. 인식률이 낮으면 카메라 높이를 벤치 높이로 맞춰 보세요.'
  },
  overhead: {
    view: '옆(측면)',
    points: [
      '바를 쇄골 높이에서 시작하고 손목 아래에 팔꿈치를 둡니다.',
      '엉덩이와 복부에 힘을 줘 허리가 젖혀지지 않게 합니다.',
      '바를 얼굴 가까이 수직으로 밀어 올립니다.',
      '끝에서는 팔을 완전히 펴고 바가 머리·어깨·골반 위에 오게 합니다.'
    ],
    mistakes: ['허리를 뒤로 젖힘', '팔을 끝까지 펴지 않음', '시작 위치가 높음']
  },
  row: {
    view: '옆(측면)',
    points: [
      '엉덩이를 뒤로 빼 상체를 45° 이상 숙이고 등을 곧게 폅니다.',
      '바를 배꼽~아랫배 쪽으로 당깁니다.',
      '팔꿈치를 몸 뒤로 보내며 어깨뼈를 모읍니다.',
      '당기는 동안 상체 각도를 그대로 유지합니다.'
    ],
    mistakes: ['상체를 세우며 반동 사용', '당기는 범위가 짧음', '등이 말림']
  },
  pullup: {
    view: '옆(측면)',
    points: [
      '팔을 거의 다 편 매달린 자세에서 시작합니다.',
      '어깨를 귀에서 멀어지게 내리며 당기기 시작합니다.',
      '턱이 손(바) 높이를 넘을 때까지 올라갑니다.',
      '반동 없이 천천히 내려옵니다.'
    ],
    mistakes: ['끝까지 내려가지 않음', '턱이 바에 못 미침', '몸을 흔드는 반동']
  },
  pushup: {
    view: '옆(측면)',
    points: [
      '손은 어깨 아래보다 약간 넓게 짚습니다.',
      '머리부터 발뒤꿈치까지 일직선을 유지합니다.',
      '가슴이 바닥에 가까워질 때까지 팔꿈치를 90° 이하로 굽힙니다.',
      '팔이 펴질 때까지 밀어 올립니다.'
    ],
    mistakes: ['엉덩이가 처지거나 들림', '얕게 내려감', '팔을 끝까지 펴지 않음']
  },
  lunge: {
    view: '옆(측면)',
    points: [
      '앞뒤 보폭을 넉넉히 벌리고 상체를 세웁니다.',
      '뒷무릎이 바닥에 가까워질 때까지 수직으로 내려갑니다.',
      '앞무릎이 90° 가까이 굽혀지도록 합니다.',
      '앞발 전체로 바닥을 밀며 일어납니다.'
    ],
    mistakes: ['상체가 앞으로 숙여짐', '얕게 내려감', '앞발 뒤꿈치가 뜸']
  },
  curl: {
    view: '옆(측면)',
    points: [
      '팔꿈치를 옆구리에 고정합니다.',
      '상체를 흔들지 않고 팔꿈치만 굽혀 올립니다.',
      '위에서 잠깐 멈춰 이두근을 수축합니다.',
      '팔이 거의 펴질 때까지 천천히 내립니다.'
    ],
    mistakes: ['상체 반동', '팔꿈치가 앞뒤로 움직임', '끝까지 내리지 않음']
  },
  lateral: {
    view: '앞(정면)',
    points: [
      '팔꿈치를 살짝 굽힌 채 고정합니다.',
      '팔을 옆으로 벌려 어깨 높이까지만 올립니다.',
      '어깨를 으쓱하지 않고 손보다 팔꿈치가 먼저 올라가게 합니다.',
      '반동 없이 천천히 내립니다.'
    ],
    mistakes: ['어깨보다 높이 올림', '상체 반동', '팔꿈치를 많이 굽힘']
  },
  legpress: {
    view: '옆(측면)',
    points: [
      '엉덩이와 허리를 등받이에 붙입니다.',
      '무릎이 90° 가까이 굽혀질 때까지 천천히 내립니다.',
      '발바닥 전체로 밀어 올립니다.',
      '끝에서 무릎을 완전히 잠그지 않고 살짝 여유를 둡니다.'
    ],
    mistakes: ['무릎을 끝까지 잠금', '얕은 범위', '엉덩이가 등받이에서 뜸']
  },
  lat: {
    view: '뒤(후면) 또는 앞(정면)',
    points: [
      '가슴을 들고 상체를 살짝만 뒤로 기울입니다.',
      '어깨를 먼저 내리고 팔꿈치를 옆구리 쪽으로 당깁니다.',
      '바를 턱~쇄골 높이까지 당깁니다.',
      '팔이 거의 펴질 때까지 천천히 올려 보냅니다.'
    ],
    mistakes: ['상체를 뒤로 눕히는 반동', '당기는 범위가 짧음', '팔을 끝까지 펴지 않음']
  },
  highrow: {
    view: '옆(측면)',
    points: [
      '가슴을 패드에 붙이고 상체를 고정합니다.',
      '팔꿈치를 몸 뒤 아래쪽으로 당기며 어깨뼈를 모읍니다.',
      '끝에서 잠깐 멈춥니다.',
      '팔이 거의 펴질 때까지 천천히 돌려보냅니다.'
    ],
    mistakes: ['상체를 젖히는 반동', '돌아갈 때 팔을 덜 폄', '돌려보내는 속도가 빠름']
  },
  custom: {
    view: '움직이는 관절이 가려지지 않는 방향',
    points: [
      '매 반복 같은 범위로 움직입니다.',
      '반동 없이 일정한 속도로 움직입니다.',
      '버티며 돌아오는 구간을 더 천천히 합니다.'
    ],
    mistakes: ['후반에 범위가 줄어듦', '속도가 들쭉날쭉함']
  },
  hold: {
    view: '몸 전체가 보이는 옆(측면)',
    points: [
      '처음 자세를 끝까지 유지합니다.',
      '호흡을 멈추지 않습니다.',
      '자세가 무너지기 시작하면 멈춥니다.'
    ],
    mistakes: ['후반에 엉덩이가 처지거나 들림', '몸통이 흔들림']
  }
}

// ───────────────────────── 계산 도우미 ─────────────────────────
const toDeg = r => (r * 180) / Math.PI
const round = v => Math.round(v)
const median = a => {
  const s = [...a].sort((x, y) => x - y)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}
// 한 표본만 튀는 값을 줄이기 위한 3점 중앙값. 빈 값은 그대로 둔다.
function smooth(values) {
  return values.map((v, i) => {
    if (!Number.isFinite(v)) return null
    return median(values.slice(Math.max(0, i - 1), i + 2).filter(Number.isFinite))
  })
}
// 한 반복 구간에서 값의 최소·최대·범위·중앙값을 구한다. 유효 표본이 부족하면 null.
function stat(segment, get, kind) {
  const values = smooth(segment.map(get))
  const finite = values.filter(Number.isFinite)
  if (finite.length < 3 || finite.length < segment.length * 0.6) return null
  if (kind === 'median') return { value: median(finite) }
  const low = Math.min(...finite)
  const high = Math.max(...finite)
  if (kind === 'range') {
    const far = Math.abs(high - finite[0]) > Math.abs(low - finite[0]) ? high : low
    return { value: high - low, t: segment[values.indexOf(far)].t }
  }
  const value = kind === 'min' ? low : high
  return { value, t: segment[values.indexOf(value)].t }
}
// 허벅지가 수평보다 얼마나 더 내려갔는지(°). 음수면 수평까지 남은 각도.
function thighDrop(p, s) {
  const hip = p[23 + s]
  const knee = p[25 + s]
  if (!good(hip) || !good(knee)) return null
  const length = distance(hip, knee)
  return length < 1 ? null : toDeg(Math.asin(clamp((hip.y - knee.y) / length, -1, 1)))
}
// 정강이가 수직에서 기울어진 각도(°).
function shinLean(p, s) {
  const knee = p[25 + s]
  const ankle = p[27 + s]
  if (!good(knee) || !good(ankle) || distance(knee, ankle) < 1) return null
  return toDeg(Math.atan2(Math.abs(knee.x - ankle.x), ankle.y - knee.y))
}
// 어깨–발목을 잇는 선에서 엉덩이가 벗어난 정도(선 길이 대비). 양수면 아래로 처짐.
function hipOffLine(p, s) {
  const shoulder = p[11 + s]
  const hip = p[23 + s]
  const ankle = p[27 + s]
  if (![shoulder, hip, ankle].every(good)) return null
  const dx = ankle.x - shoulder.x
  const dy = ankle.y - shoulder.y
  if (Math.abs(dx) < Math.abs(dy) * 1.2) return null // 몸이 누운 자세가 아니면 판단하지 않는다.
  const lineY = shoulder.y + (dy * (hip.x - shoulder.x)) / dx
  return (hip.y - lineY) / Math.hypot(dx, dy)
}

// ───────────────────────── 판정 만들기 ─────────────────────────
const repList = ids => ids.map(i => i + 1 + '회').join('·')
/**
 * 반복별 결과({ok,value,t} 또는 null)를 하나의 피드백 문장으로 묶는다.
 * 문제가 된 반복이 1/3 이상이면 '고칠 점', 일부면 '참고', 없으면 '좋아요'.
 */
function verdict(ctx, title, results, goodText, badText, level = 'warn') {
  const measured = results.map((r, i) => r && { ...r, i }).filter(Boolean)
  if (!measured.length) return null
  const flagged = measured.filter(r => !r.ok)
  if (!flagged.length)
    return {
      level: 'good',
      title,
      text: goodText(avg(measured.map(r => r.value))),
      reps: [],
      target: measured.at(-1).i,
      t: measured.at(-1).t
    }
  const frequent = flagged.length * 3 >= measured.length
  const lead =
    measured.length < 2
      ? ''
      : flagged.length === measured.length
        ? measured.length === results.length
          ? '모든 반복에서 '
          : '측정한 반복 모두에서 '
        : measured.length + '회 중 ' + flagged.length + '회(' + repList(flagged.map(r => r.i)) + ')에서 '
  return {
    level: frequent ? level : 'info',
    title,
    text: lead + badText(avg(flagged.map(r => r.value))),
    reps: flagged.map(r => r.i),
    scenes: flagged.map(r => ({
      i: r.i,
      t: r.t ?? ctx.reps[r.i].c,
      detail: badText(r.value).replace('평균 ', ''),
      joint: r.joint,
      side: r.side
    })),
    t: flagged[0].t ?? ctx.reps[flagged[0].i].c
  }
}
// "이 관절 값이 기준을 넘는가"를 반복마다 확인하는 가장 흔한 규칙.
function limit(title, key, kind, test, goodText, badText, level) {
  return ctx =>
    verdict(
      ctx,
      title,
      ctx.reps.map((_, i) => {
        const found = stat(ctx.segment(i), x => x.m[key], kind)
        return found && { ...found, joint: key, ok: test(found.value) }
      }),
      goodText,
      badText,
      level
    )
}
// 몸통 반동: 한 반복 안에서 몸통 기울기가 변한 폭.
function sway(max) {
  return ctx =>
    verdict(
      ctx,
      '상체 고정',
      ctx.stats.map((r, i) => {
        if (!Number.isFinite(r.sway)) return null
        const m = ctx.segment(i).filter(x => Number.isFinite(x.m.trunk))
        const start = m[0]?.m.trunk
        const far = m.reduce(
          (p, x) => (!p || Math.abs(x.m.trunk - start) > Math.abs(p.m.trunk - start) ? x : p),
          null
        )
        return { value: r.sway, ok: r.sway <= max, t: far?.t, joint: 'trunk' }
      }),
      v => '상체 기울기 변화가 평균 ' + round(v) + '°로 안정적입니다.',
      v => '상체가 ' + round(v) + '° 흔들립니다. 무게를 조금 낮추고 반동 없이 움직여 보세요.'
    )
}

// ───────────────────────── 스쿼트 전용 ─────────────────────────
function squatDepth(ctx) {
  return verdict(
    ctx,
    '앉는 깊이',
    ctx.reps.map((_, i) => {
      const found = stat(ctx.segment(i), x => thighDrop(x.p, ctx.side(i)), 'max')
      return found && { ...found, ok: found.value >= -10 }
    }),
    v => '허벅지가 수평 근처까지 내려갑니다' + (v > 0 ? '(수평보다 ' + round(v) + '° 더 깊음).' : '.'),
    v => '허벅지가 수평까지 ' + round(-v) + '° 남습니다. 통증이 없는 범위에서 조금 더 앉아 보세요.'
  )
}
function squatTorso(ctx) {
  return verdict(
    ctx,
    '상체 각도',
    ctx.reps.map((r, i) => {
      const bottom = ctx.segment(i).filter(x => x.t >= r.b - 0.05 && x.t <= r.d + 0.05)
      const gaps = bottom.map(x => {
        const shin = shinLean(x.p, ctx.side(i))
        return x.m.trunk == null || shin == null ? null : x.m.trunk - shin
      })
      const finite = gaps.filter(Number.isFinite)
      return finite.length ? { value: median(finite), ok: median(finite) <= 25, t: r.c } : null
    }),
    () => '최저점에서 상체와 정강이 기울기가 비슷해 균형이 좋습니다.',
    v =>
      '최저점에서 상체가 정강이보다 ' +
      round(v) +
      '° 더 숙여집니다. 가슴을 들고 무릎을 조금 더 앞으로 보내 보세요.'
  )
}
function squatHipsFirst(ctx) {
  return verdict(
    ctx,
    '일어나는 순서',
    ctx.reps.map((r, i) => {
      const segment = ctx.segment(i)
      const bottom = segment.filter(x => x.t >= r.b - 0.05 && x.t <= r.d + 0.05).map(x => x.m.trunk)
      const rising = stat(
        segment.filter(x => x.t > r.d && x.t <= r.d + (r.e - r.d) * 0.5),
        x => x.m.trunk,
        'max'
      )
      const base = bottom.filter(Number.isFinite)
      if (!base.length || !rising) return null
      const value = rising.value - median(base)
      return { value, ok: value <= 10, t: rising.t }
    }),
    () => '엉덩이와 가슴이 함께 올라옵니다.',
    v =>
      '일어날 때 상체가 ' + round(v) + '° 더 숙여집니다. 엉덩이만 먼저 들리지 않게 가슴을 함께 들어 올리세요.'
  )
}
function squatHeel(ctx) {
  const s = ctx.base
  const foot = x => {
    const heel = x.p[29 + s]
    const toe = x.p[31 + s]
    return good(heel) && good(toe) ? toe.y - heel.y : null // 발끝보다 뒤꿈치가 높으면 커진다.
  }
  const knees = ctx.all.map(x => x.m.knee).filter(Number.isFinite)
  const legs = ctx.all.map(x => x.m.leg).filter(Number.isFinite)
  if (knees.length < 6 || !legs.length) return null
  const straight = [...knees].sort((a, b) => a - b)[Math.round((knees.length - 1) * 0.92)]
  const standing = ctx.all
    .filter(x => x.m.knee >= straight - 8)
    .map(foot)
    .filter(Number.isFinite)
  if (standing.length < 3) return null
  const rest = median(standing)
  const leg = median(legs)
  return verdict(
    ctx,
    '뒤꿈치',
    ctx.reps.map((_, i) => {
      const found = stat(ctx.segment(i), foot, 'max')
      if (!found) return null
      const value = ((found.value - rest) / leg) * 100
      return { value, ok: value <= 5, t: found.t }
    }),
    () => '뒤꿈치가 바닥에 잘 붙어 있습니다.',
    () => '뒤꿈치가 뜨는 것으로 보입니다. 발 전체로 바닥을 누르고, 발목이 뻣뻣하면 보폭을 조금 넓혀 보세요.'
  )
}

// ───────────────────────── 그 밖의 전용 규칙 ─────────────────────────
function deadliftHipsFirst(ctx) {
  return verdict(
    ctx,
    '들어 올리는 순서',
    ctx.reps.map((r, i) => {
      const early = ctx.segment(i).filter(x => x.t <= r.a + (r.c - r.a) * 0.4)
      const change = key => {
        const values = smooth(early.map(x => x.m[key])).filter(Number.isFinite)
        return values.length >= 3 ? values.at(-1) - values[0] : null
      }
      const knee = change('knee')
      const hip = change('hip')
      if (knee == null || hip == null) return null
      return { value: knee - hip, ok: !(knee > 15 && knee - hip > 15), t: r.a }
    }),
    () => '무릎과 엉덩이가 함께 펴집니다.',
    () => '초반에 무릎이 먼저 펴지며 엉덩이가 들립니다. 가슴을 들고 다리로 바닥을 미는 느낌으로 시작하세요.'
  )
}
function pushupLine(ctx) {
  return verdict(
    ctx,
    '몸 일직선',
    ctx.reps.map((r, i) => {
      const s = ctx.side(i)
      const low = stat(ctx.segment(i), x => hipOffLine(x.p, s), 'min')
      const high = stat(ctx.segment(i), x => hipOffLine(x.p, s), 'max')
      if (!low || !high) return null
      if (high.value > 0.08) return { value: 1, ok: false, t: high.t }
      if (low.value < -0.1) return { value: -1, ok: false, t: low.t }
      return { value: 0, ok: true }
    }),
    () => '어깨–엉덩이–발목이 일직선을 유지합니다.',
    v =>
      v > 0
        ? '엉덩이가 아래로 처집니다. 배와 엉덩이에 힘을 줘 몸을 널빤지처럼 만드세요.'
        : '엉덩이가 위로 들립니다. 엉덩이를 낮춰 어깨와 발목을 잇는 선에 맞추세요.'
  )
}
function pullupChin(ctx) {
  return verdict(
    ctx,
    '올라가는 높이',
    ctx.reps.map((r, i) => {
      const s = ctx.side(i)
      const top = ctx.segment(i).filter(x => Math.abs(x.t - r.c) < 0.2)
      const gaps = top
        .map(x => (good(x.p[0]) && good(x.p[15 + s]) ? x.p[0].y - x.p[15 + s].y : null))
        .filter(Number.isFinite)
      if (!gaps.length || !ctx.torso) return null
      const value = Math.min(...gaps) / ctx.torso // 코가 손보다 얼마나 아래에 있는지(몸통 길이 대비)
      return { value, ok: value <= 0.12, t: r.c }
    }),
    () => '턱이 손(바) 높이까지 올라갑니다.',
    () => '얼굴이 손(바) 높이에 못 미칩니다. 턱이 바를 넘을 때까지 당기거나, 밴드 보조로 범위를 채워 보세요.'
  )
}
function lateralHeight(ctx) {
  return verdict(
    ctx,
    '올리는 높이',
    ctx.reps.map((_, i) => {
      const found = stat(ctx.segment(i), x => x.m.shoulder, 'max')
      return found && { ...found, ok: found.value >= 70 && found.value <= 105 }
    }),
    v => '팔을 어깨 높이 근처(' + round(v) + '°)까지 올립니다.',
    v =>
      v > 105
        ? '팔을 어깨보다 높이(' + round(v) + '°) 올립니다. 어깨 높이(약 90°)에서 멈추세요.'
        : '팔이 ' + round(v) + '°까지만 올라갑니다. 무게를 낮추고 어깨 높이까지 올려 보세요.'
  )
}
function holdSteady(ctx) {
  return verdict(
    ctx,
    '자세 유지',
    ctx.reps.map((r, i) => {
      const segment = ctx.segment(i)
      const third = (r.e - r.a) / 3
      const part = (from, to) =>
        segment
          .filter(x => x.t >= from && x.t <= to)
          .map(x => x.m.hip)
          .filter(Number.isFinite)
      const first = part(r.a, r.a + third)
      const last = part(r.e - third, r.e)
      if (first.length < 2 || last.length < 2) return null
      const value = Math.abs(median(last) - median(first))
      return { value, ok: value <= 10, t: r.e - third }
    }),
    v => '처음과 끝의 엉덩이 각도 차이가 ' + round(v) + '°로 자세를 잘 유지했습니다.',
    v => '후반에 엉덩이 각도가 ' + round(v) + '° 달라집니다. 자세가 무너지기 전에 멈추는 것이 좋습니다.'
  )
}

// ───────────────────────── 공통 규칙 ─────────────────────────
function romConsistency(ctx) {
  const roms = ctx.stats.map(r => r.rom)
  if (roms.length < 3 || !roms.every(Number.isFinite)) return null
  const first = median(roms.slice(0, 2))
  const last = roms.at(-1)
  if (first <= 0) return null
  const percent = round((last / first) * 100)
  if (percent >= 85)
    return {
      level: 'good',
      title: '가동범위 유지',
      text: '마지막 회까지 움직이는 범위가 유지됩니다(첫 두 회 평균 대비 ' + percent + '%).',
      reps: []
    }
  return {
    level: 'warn',
    title: '가동범위 유지',
    text:
      '마지막 회의 움직임 범위가 첫 두 회 평균의 ' +
      percent +
      '%로 줄었습니다. 범위가 줄기 시작하면 세트를 끝내거나 무게를 낮추세요.',
    reps: [roms.length - 1],
    t: ctx.reps.at(-1).c
  }
}
function tempo(ctx, phase) {
  const times = ctx.stats.map(r => (phase === 'first' ? r.down : r.up)).filter(Number.isFinite)
  if (!times.length) return null
  const mean = avg(times)
  const label = phase === 'first' ? '내려가는(버티는) 구간' : '돌아오는(버티는) 구간'
  if (mean >= 0.8)
    return {
      level: 'good',
      title: '속도 조절',
      text: label + '이 평균 ' + mean.toFixed(1) + '초로 조절되고 있습니다.',
      reps: []
    }
  return {
    level: 'info',
    title: '속도 조절',
    text:
      label +
      '이 평균 ' +
      mean.toFixed(1) +
      '초로 빠릅니다. 1.5~2초에 걸쳐 천천히 버티면 자극과 안정성이 좋아집니다.',
    reps: [],
    t: ctx.reps[0].c
  }
}

const deg = (v, more = '') => round(v) + '°' + more
// 운동별 규칙표. ecc는 버티며 돌아오는 구간이 반복의 앞쪽(first)인지 뒤쪽(second)인지.
// 정면은 각도 대신 각 반복의 시작과 최저점 부근에서 관찰한 간격 변화만 안내한다.
function frontKnees(ctx) {
  const result = ctx.reps.map((r, i) => {
    const segment = ctx.segment(i)
    const around = t => {
      const range = segment.filter(f => Math.abs(f.t - t) <= Math.min(0.3, (r.e - r.a) * 0.22))
      const valid = range.map(f => ({ t: f.t, v: kneeSpacing(f.p) })).filter(x => Number.isFinite(x.v))
      if (valid.length < 2 || valid.length < range.length * 0.6 || !valid.some(x => Math.abs(x.t - t) < 0.15))
        return null
      return median(valid.map(x => x.v))
    }
    const start = around(r.a),
      bottom = around(r.c)
    if (start == null || bottom == null || start < 1) return null
    const value = start - bottom
    return { value, t: r.c, ok: value < 15 || bottom >= 100 }
  })
  const found = verdict(
    ctx,
    '무릎 간격',
    result,
    () => '확인한 반복에서 무릎 간격이 시작보다 크게 좁아지는 모습은 보이지 않았습니다.',
    v =>
      '최저점 부근의 무릎 간격이 시작보다 평균 ' +
      round(v) +
      '%p 좁아졌습니다. 무릎과 발끝의 방향을 함께 확인하세요.',
    'info'
  )
  const missing = result.flatMap((r, i) => (r ? [] : [i]))
  if (!found)
    return {
      level: 'info',
      title: '정면 촬영 확인',
      text: '양쪽 무릎과 발목을 함께 확인하기 어렵습니다. 정면에서 발까지 나오도록 찍어 보세요.',
      reps: missing,
      t: ctx.reps[0].c
    }
  if (missing.length) found.text += ' ' + missing.length + '회는 간격 측정을 보류했습니다.'
  return found
}
const plans = {
  frontSquat: { ecc: 'first', rules: [frontKnees] },
  squat: { ecc: 'first', rules: [squatDepth, squatTorso, squatHipsFirst, squatHeel] },
  deadlift: {
    ecc: 'second',
    rules: [
      limit(
        '끝 자세',
        'hip',
        'max',
        v => v >= 165,
        v => '끝에서 고관절이 ' + deg(v) + '까지 펴져 곧게 섭니다.',
        v => '끝에서 고관절이 ' + deg(v) + '까지만 펴집니다. 엉덩이를 앞으로 밀어 곧게 서세요.'
      ),
      deadliftHipsFirst
    ]
  },
  bench: {
    ecc: 'first',
    rules: [
      limit(
        '내리는 깊이',
        'elbow',
        'min',
        v => v <= 95,
        v => '팔꿈치가 ' + deg(v) + '까지 굽혀져 충분히 내립니다.',
        v => '팔꿈치가 ' + deg(v) + '까지만 굽혀집니다. 바가 가슴 가까이 올 때까지 내려 보세요.'
      ),
      limit(
        '밀어 올리기',
        'elbow',
        'max',
        v => v >= 155,
        v => '팔이 ' + deg(v) + '까지 펴집니다.',
        v => '팔이 ' + deg(v) + '까지만 펴집니다. 끝까지 밀어 올리세요.'
      )
    ]
  },
  overhead: {
    ecc: 'second',
    rules: [
      limit(
        '끝 자세',
        'elbow',
        'max',
        v => v >= 160,
        v => '머리 위에서 팔이 ' + deg(v) + '까지 펴집니다.',
        v => '머리 위에서 팔이 ' + deg(v) + '까지만 펴집니다. 귀 옆까지 완전히 밀어 올리세요.'
      ),
      limit(
        '상체 세우기',
        'trunk',
        'max',
        v => v <= 15,
        v => '상체 기울기가 최대 ' + deg(v) + '로 곧게 서 있습니다.',
        v => '상체가 ' + deg(v) + '까지 기울어집니다. 엉덩이와 배에 힘을 줘 허리가 젖혀지지 않게 하세요.'
      )
    ]
  },
  row: {
    ecc: 'second',
    rules: [
      limit(
        '상체 숙이기',
        'trunk',
        'median',
        v => v >= 30,
        v => '상체를 ' + deg(v) + ' 숙인 자세를 유지합니다.',
        v => '상체가 ' + deg(v) + '만 숙여져 많이 서 있습니다. 엉덩이를 뒤로 빼 45° 이상 숙여 보세요.'
      ),
      limit(
        '당기는 범위',
        'elbow',
        'min',
        v => v <= 100,
        v => '팔꿈치가 ' + deg(v) + '까지 굽혀져 충분히 당깁니다.',
        v => '팔꿈치가 ' + deg(v) + '까지만 굽혀집니다. 바가 배에 닿을 때까지 당겨 보세요.'
      ),
      sway(12)
    ]
  },
  pullup: {
    ecc: 'second',
    rules: [
      limit(
        '내려가는 범위',
        'elbow',
        'max',
        v => v >= 150,
        v => '아래에서 팔이 ' + deg(v) + '까지 펴집니다.',
        v => '아래에서 팔이 ' + deg(v) + '까지만 펴집니다. 팔이 거의 펴질 때까지 내려오세요.'
      ),
      pullupChin
    ]
  },
  pushup: {
    ecc: 'first',
    rules: [
      limit(
        '내려가는 깊이',
        'elbow',
        'min',
        v => v <= 95,
        v => '팔꿈치가 ' + deg(v) + '까지 굽혀져 충분히 내려갑니다.',
        v => '팔꿈치가 ' + deg(v) + '까지만 굽혀집니다. 가슴이 바닥에 가까워질 때까지 내려가 보세요.'
      ),
      limit(
        '밀어 올리기',
        'elbow',
        'max',
        v => v >= 155,
        v => '팔이 ' + deg(v) + '까지 펴집니다.',
        v => '팔이 ' + deg(v) + '까지만 펴집니다. 끝까지 밀어 올리세요.'
      ),
      pushupLine
    ]
  },
  lunge: {
    ecc: 'first',
    rules: [
      limit(
        '내려가는 깊이',
        'knee',
        'min',
        v => v <= 100,
        v => '무릎이 ' + deg(v) + '까지 굽혀져 충분히 내려갑니다.',
        v => '무릎이 ' + deg(v) + '까지만 굽혀집니다. 뒷무릎이 바닥에 가까워질 때까지 내려가 보세요.'
      ),
      limit(
        '상체 세우기',
        'trunk',
        'max',
        v => v <= 25,
        v => '상체 기울기가 최대 ' + deg(v) + '로 잘 세워져 있습니다.',
        v => '상체가 ' + deg(v) + '까지 숙여집니다. 가슴을 들고 수직으로 내려가세요.'
      )
    ]
  },
  curl: {
    ecc: 'second',
    rules: [
      limit(
        '팔꿈치 고정',
        'shoulder',
        'range',
        v => v <= 25,
        v => '팔꿈치가 옆구리에 잘 고정돼 있습니다(움직임 ' + deg(v) + ').',
        v => '팔꿈치가 앞뒤로 ' + deg(v) + ' 움직입니다. 옆구리에 붙이고 팔꿈치만 굽히세요.'
      ),
      limit(
        '올리는 범위',
        'elbow',
        'min',
        v => v <= 60,
        v => '팔꿈치가 ' + deg(v) + '까지 굽혀져 끝까지 올립니다.',
        v => '팔꿈치가 ' + deg(v) + '까지만 굽혀집니다. 끝까지 올려 수축을 느껴 보세요.'
      ),
      limit(
        '내리는 범위',
        'elbow',
        'max',
        v => v >= 150,
        v => '팔이 ' + deg(v) + '까지 펴집니다.',
        v => '팔이 ' + deg(v) + '까지만 펴집니다. 거의 펴질 때까지 내려 주세요.'
      ),
      sway(10)
    ]
  },
  lateral: {
    ecc: 'second',
    rules: [
      lateralHeight,
      limit(
        '팔꿈치 각도',
        'elbow',
        'median',
        v => v >= 130,
        v => '팔꿈치를 ' + deg(v) + '로 살짝만 굽혀 유지합니다.',
        v => '팔꿈치를 ' + deg(v) + '까지 많이 굽힙니다. 살짝만 굽힌 채 고정하세요.',
        'info'
      ),
      sway(10)
    ]
  },
  legpress: {
    ecc: 'first',
    rules: [
      limit(
        '내리는 깊이',
        'knee',
        'min',
        v => v <= 100,
        v => '무릎이 ' + deg(v) + '까지 굽혀져 충분히 내립니다.',
        v => '무릎이 ' + deg(v) + '까지만 굽혀집니다. 엉덩이가 뜨지 않는 범위에서 더 내려 보세요.'
      ),
      limit(
        '무릎 잠금',
        'knee',
        'max',
        v => v <= 172,
        v => '끝에서 무릎에 여유(' + deg(v) + ')를 둡니다.',
        v => '끝에서 무릎이 ' + deg(v) + '까지 완전히 펴집니다. 잠그지 말고 살짝 굽힌 채 멈추세요.'
      )
    ]
  },
  lat: {
    ecc: 'second',
    rules: [
      limit(
        '당기는 범위',
        'elbow',
        'min',
        v => v <= 90,
        v => '팔꿈치가 ' + deg(v) + '까지 굽혀져 충분히 당깁니다.',
        v => '팔꿈치가 ' + deg(v) + '까지만 굽혀집니다. 바를 턱~쇄골 높이까지 당겨 보세요.'
      ),
      limit(
        '올려 보내기',
        'elbow',
        'max',
        v => v >= 150,
        v => '위에서 팔이 ' + deg(v) + '까지 펴집니다.',
        v => '위에서 팔이 ' + deg(v) + '까지만 펴집니다. 팔이 거의 펴질 때까지 올려 보내세요.'
      ),
      sway(20)
    ]
  },
  highrow: { ecc: 'second', rules: [sway(15)] },
  custom: { rules: [] },
  hold: { rules: [holdSteady], steady: true }
}

// 당김 끝이 가려진 경우, 그 앞이나 뒤의 각도로 끝 자세를 대신 판정하지 않는다.
// 복귀도 시작 자세가 아닌 실제 종료 지점만 사용한다.
function highRowAngles(ctx) {
  const findings = []
  const missing = new Map()
  for (const pull of [true, false]) {
    const results = ctx.reps.map((r, i) => {
      const t = pull ? r.c : r.e
      const arm = ctx.stats[i]?.arm
      const sides = arm === '양팔' ? [0, 1] : arm === '왼팔' ? [0] : arm === '오른팔' ? [1] : []
      const section = ctx.segment(i).filter(f => Math.abs(f.t - t) <= Math.min(0.25, (r.e - r.a) * 0.2))
      const measured = []
      for (const side of sides) {
        const values = section
          .map(f => ({ t: f.t, side, angle: (side === ctx.side(i) ? f.m : motionRow(f, side)).elbow }))
          .filter(f => Number.isFinite(f.angle))
        if (
          values.length < 2 ||
          values.length < section.length * 0.5 ||
          !values.some(f => Math.abs(f.t - t) <= 0.14)
        )
          break
        measured.push(values.reduce((a, b) => ((pull ? a.angle < b.angle : a.angle > b.angle) ? a : b)))
      }
      if (!sides.length || measured.length !== sides.length) {
        if (!missing.has(i)) missing.set(i, t)
        return null
      }
      const {
        angle: value,
        t: at,
        side
      } = measured.reduce((a, b) => ((pull ? a.angle > b.angle : a.angle < b.angle) ? a : b))
      return { value, t: at, side, joint: 'elbow', ok: pull ? value <= 95 : value >= 150 }
    })
    const n = results.filter(Boolean).length
    const finding = pull
      ? verdict(
          ctx,
          '당기는 범위',
          results,
          v => '당김 끝에서 팔꿈치가 평균 ' + deg(v) + '까지 굽혀졌습니다.',
          v => '팔꿈치 내각이 평균 ' + deg(v) + '였습니다. 당김 끝에서 팔꿈치 위치를 확인해 보세요.'
        )
      : verdict(
          ctx,
          '돌려보내기',
          results,
          v => '복귀할 때 팔이 평균 ' + deg(v) + '까지 펴졌습니다.',
          v => '복귀할 때 팔이 평균 ' + deg(v) + '까지 펴졌습니다. 시작 자세와 나란히 비교해 보세요.'
        )
    if (finding) {
      if (n < ctx.reps.length) finding.text = '측정 가능한 ' + n + '회 기준입니다. ' + finding.text
      findings.push(finding)
    }
  }
  if (missing.size) {
    const reps = [...missing.keys()].sort((a, b) => a - b)
    findings.push({
      level: 'info',
      title: '팔꿈치 확인 보류',
      reps,
      scenes: reps.map(i => ({
        i,
        t: missing.get(i),
        detail: '팔꿈치 각도 측정을 보류했습니다.',
        tip: '손목과 팔꿈치가 겹치지 않도록 촬영 방향을 조정하세요.'
      })),
      t: missing.get(reps[0]),
      text:
        ctx.reps.length +
        '회 중 ' +
        reps.length +
        '회는 당김 끝이나 복귀 때 팔을 충분히 볼 수 없어 해당 각도 평가에서 제외했습니다. 손목과 팔꿈치가 겹치지 않는 쪽에서 찍어 보세요.'
    })
  }
  return findings
}

// 한쪽 팔의 시작과 반대쪽 팔의 마지막을 비교하지 않는다.
function armConsistency(ctx) {
  const findings = []
  for (const arm of ['왼팔', '오른팔', '양팔']) {
    const ids = ctx.stats.flatMap((s, i) => (s.arm === arm ? [i] : []))
    const result = romConsistency({ stats: ids.map(i => ctx.stats[i]), reps: ids.map(i => ctx.reps[i]) })
    // 교대 세트의 복귀 속도는 같은 팔의 처음 두 유효 반복만 기준으로 삼는다.
    const measured = ids.filter(
      i => Number.isFinite(ctx.stats[i].rom) && ctx.stats[i].rom > 0 && ctx.stats[i].up >= 0.2
    )
    if (measured.length >= 3) {
      const ref = avg(measured.slice(0, 2).map(i => ctx.stats[i].up))
      const fast = measured.slice(2).filter(i => ctx.stats[i].up < ref * 0.7 && ref - ctx.stats[i].up >= 0.2)
      if (fast.length) {
        const scenes = fast.map(i => ({
          i,
          t: (ctx.reps[i].d + ctx.reps[i].e) / 2,
          joint: 'pull',
          detail:
            arm + ' 복귀 ' + ctx.stats[i].up.toFixed(2) + '초 · 처음 두 회 평균 ' + ref.toFixed(2) + '초',
          tip: '손잡이가 올라가는 동안 같은 팔의 첫 두 번과 리듬을 맞춰 보세요.'
        }))
        findings.push({
          title: arm + ' 복귀 시간',
          level: 'info',
          reps: fast,
          scenes,
          t: scenes[0].t,
          text: scenes[0].detail + '. ' + scenes[0].tip
        })
      }
    }
    if (result?.level === 'good') {
      // 마지막 동작을 같은 팔의 첫 두 회와 비교한다. 각도 가림과 손목 측정은 별개이다.
      const last = ids.at(-1)
      const r = ctx.reps[last]
      const time = ctx.stats[last].up
      if (Number.isFinite(time) && ctx.stats[last].rom > 0) {
        result.scenes = [
          {
            i: last,
            t: r.c,
            joint: 'pull',
            detail: arm + ' · ' + result.text,
            tip: '이번 복귀는 ' + time.toFixed(2) + '초입니다. 손잡이가 올라가는 리듬을 확인하세요.'
          }
        ]
      }
    }
    if (result)
      findings.push({
        ...result,
        title: arm + ' 이동 폭 유지',
        target: ids.at(-1),
        reps: result.reps.map(i => ids[i])
      })
  }
  return findings
}

const order = { warn: 0, info: 1, good: 2 }
/**
 * 분석 결과에서 자세 피드백을 만든다.
 * @returns {{findings:Array<{level:'good'|'warn'|'info',title:string,text:string,reps:number[],target?:number,t?:number}>,counts:{good:number,warn:number,info:number},note:string}}
 */
export function coach(input) {
  const { exercise, signal, direction, frames, reps, stats, base } = input
  const plan = plans[exercise] || plans.custom
  const counts = { good: 0, warn: 0, info: 0 }
  const note =
    exercise === 'custom'
      ? '같은 세트 안의 2D 변화입니다. 의도한 부분 반복이나 속도 변화는 목표에 맞게 해석하세요.'
      : guides[exercise]?.note || ''
  if (!frames?.length || !reps?.length) return { findings: [], counts, note }
  const side = i =>
    exercise !== 'highrow' ? base : stats[i]?.arm === '오른팔' ? 1 : stats[i]?.arm === '왼팔' ? 0 : base
  const row = (f, s) => ({ t: f.t, p: f.p, m: motionRow(f, s) })
  const cache = new Map()
  const torsos = frames
    .map(f =>
      good(f.p[11 + base]) && good(f.p[23 + base]) ? distance(f.p[11 + base], f.p[23 + base]) : null
    )
    .filter(Number.isFinite)
  const ctx = {
    reps,
    stats,
    base,
    side,
    torso: torsos.length ? median(torsos) : 0,
    all: frames.map(f => row(f, base)),
    segment(i) {
      if (!cache.has(i))
        cache.set(
          i,
          frames.filter(f => f.t >= reps[i].a && f.t <= reps[i].e).map(f => row(f, side(i)))
        )
      return cache.get(i)
    }
  }
  const findings = plan.rules.map(rule => rule(ctx)).filter(Boolean)
  if (exercise === 'custom' && signal !== 'manual') {
    ctx.torso = torsoScale(frames)
    findings.push(...patternFeedback(ctx, input))
  } else if (!plan.steady) {
    if (exercise === 'highrow') findings.push(...highRowAngles(ctx), ...armConsistency(ctx))
    else findings.push(romConsistency(ctx))
    // 버티는 구간은 기본 설정(기준 관절·방향)을 그대로 쓸 때만 앞뒤를 알 수 있다.
    const standard =
      exercise === 'squat' || (signal === profiles[exercise]?.[1] && direction === profiles[exercise]?.[2])
    if (plan.ecc && standard) findings.push(tempo(ctx, plan.ecc))
  } else {
    const swing = sway(8)(ctx)
    if (swing) findings.push({ ...swing, title: '몸통 흔들림' })
  }
  const list = findings.filter(Boolean).sort((a, b) => order[a.level] - order[b.level])
  for (const f of list) counts[f.level]++
  return { findings: list, counts, note }
}
// 기록에 남길 한 줄 요약.
export const headline = counts =>
  counts.good + counts.warn + counts.info
    ? '좋아요 ' + counts.good + ' · 고칠 점 ' + counts.warn + (counts.info ? ' · 참고 ' + counts.info : '')
    : '판정할 수 있는 항목이 없습니다'
