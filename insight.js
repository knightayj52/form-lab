// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { compatible, chronological } from './growth.js'
import { conditionLabel } from './journal.js'
import { esc } from './views.js'
import { guides } from './coach.js'
import { patterns } from './patterns.js'
import { relativeWidth, unit } from './motion.js'
import { nearest } from './engine.js'

const finite = Number.isFinite
const usable = x => [x.avgRom, x.avgTotal, x.reps].every(n => finite(n) && n > 0)
const dist = (a, b) => Math.abs(Math.log(a / b))
// 과거 세트의 교정 항목을 레이블로 사용하는 거리 가중 k-NN. 이번 측정에서도 관찰된 항목만 정렬한다.
export function neighbors(current, history) {
  if (!usable(current) || current.unit === 'px') return []
  const arms = s =>
    Object.keys(s.arms || {})
      .sort()
      .join(',')
  const seen = new Set([current.key])
  return compatible(history, current)
    .filter(
      s =>
        usable(s) &&
        chronological(s, current) < 0 &&
        s.key &&
        conditionLabel(current.log) === conditionLabel(s.log) &&
        current.measuredSide === s.measuredSide &&
        (current.exercise !== 'highrow' || (arms(current) && arms(s) === arms(current))) &&
        Array.isArray(s.findings)
    )
    .map(s => ({
      s,
      d: Math.hypot(
        dist(current.avgRom, s.avgRom),
        dist(current.avgTotal, s.avgTotal),
        0.25 * dist(current.reps, s.reps)
      )
    }))
    .filter(x => x.d < 0.65)
    .sort((a, b) => a.d - b.d)
    .filter(({ s }) => {
      if (seen.has(s.key)) return false
      seen.add(s.key)
      return true
    })
    .slice(0, 3)
}
const actionable = f => (f.level === 'warn' || f.practice) && !/보류|가림|촬영|확인 불가/.test(f.title)
export function orderIssues(current, history, scenes) {
  const near = neighbors(current, history)
  return scenes
    .filter(x => !x.held && !x.reference && !/보류|가림|촬영|확인 불가/.test(x.title))
    .map(x => {
      let support = 0,
        matches = 0
      for (const { s, d } of near) {
        if (s.findings.some(f => f?.title === x.title && actionable(f))) {
          support += 1 / (0.1 + d)
          matches++
        }
      }
      return { ...x, matches, available: near.length, support }
    })
    .sort((a, b) => b.support - a.support || a.rank - b.rank || a.t - b.t)
}
// 각 반복의 가장 가까운 두 이웃과의 거리로 세트 내에서 유독 다른 구간을 찾는다.
export function standout(stats, rows, key, scale) {
  const samples = []
  if (key === 'manual') return null
  for (const [i, r] of stats.entries()) {
    if (!(r.total > 0 && r.rom > 0) || r.arm === '미확인') continue
    const a = rows.filter(x => x.t >= r.a && x.t <= r.e)
    const valid = a.filter(x => finite(x[key]))
    if (
      valid.length < 5 ||
      valid.length < a.length * 0.75 ||
      valid.some((x, j) => j && x.t - valid[j - 1].t > 0.55)
    )
      continue
    const points = [r.a, r.c, r.e].map(t => valid[nearest(valid, t)])
    if (points.some((x, j) => Math.abs(x.t - [r.a, r.c, r.e][j]) > 0.15)) continue
    const change = points[1][key] - points[0][key]
    const range = unit(key) === 'px' ? relativeWidth(r.rom, scale) : r.rom
    if (!(range > 0) || Math.abs(change) < r.rom * 0.15) continue
    samples.push({
      i,
      range,
      total: r.total,
      ratio: (r.c - r.a) / r.total,
      sign: Math.sign(change),
      arm: r.arm
    })
  }
  let pick = null
  for (const x of samples) {
    const two = samples
      .filter(y => y !== x && y.arm === x.arm && y.sign === x.sign)
      .map(y => ({ y, d: Math.hypot(dist(x.range, y.range), dist(x.total, y.total), x.ratio - y.ratio) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 2)
    if (two.length < 2) continue
    const score = (two[0].d + two[1].d) / 2
    const mean = k => (two[0].y[k] + two[1].y[k]) / 2
    if (!pick || score > pick.score)
      pick = { ...x, score, refs: two.map(o => o.y.i), avgRange: mean('range'), avgTime: mean('total') }
  }
  return pick && pick.score > 0.12 ? pick : null
}
export function insight({ current, history, scenes, stats, rows, key, scale }) {
  const ranked = orderIssues(current, history, scenes)
  const lead = ranked[0],
    unique = standout(stats, rows, key, scale)
  const index = lead?.i ?? unique?.i ?? 0
  const p = current.exercise === 'custom' ? patterns[current.pattern] : null
  const fallback =
    p?.fix ||
    guides[current.exercise]?.points?.at(-1) ||
    '시작 자세와 돌아왔을 때의 위치를 나란히 확인하세요.'
  const tip =
    lead?.tip ||
    (!unique && (key === 'manual' || scenes.some(x => x.held))
      ? '관절이 가려지지 않는 구도로 다시 촬영하고 반복 구간을 확인하세요.'
      : fallback)
  const title = lead
    ? lead.i + 1 + '회 · ' + lead.title
    : unique
      ? unique.i + 1 + '회 · 차이가 큰 반복'
      : '이번 세트 확인'
  const evidence =
    lead?.detail ||
    (!unique
      ? scenes.find(x => x.held)?.detail || '확인할 수 있는 반복에서 우선 교정할 항목이 뚜렷하지 않습니다.'
      : '')
  const u = unit(key) === 'px' ? '%' : '°'
  const delta = unique
    ? `${unique.i + 1}회는 ${unique.range.toFixed(1)}${u} · ${unique.total.toFixed(1)}초입니다. 가까운 두 반복(${unique.refs.map(i => i + 1 + '회').join(', ')}) 평균은 ${unique.avgRange.toFixed(1)}${u} · ${unique.avgTime.toFixed(1)}초입니다.`
    : ''
  const past = lead?.matches
    ? `비슷한 이전 ${lead.available}세트 중 ${lead.matches}세트에서도 확인한 항목입니다.`
    : ''
  return {
    index,
    lead,
    unique,
    html: `<div class="coachTop"><span class="miniTag">맞춤 코치</span><small>기기 내 분석</small></div>
 <h3>${esc(title)}</h3><p>${esc(evidence)}</p>${past ? '<small>' + esc(past) + '</small>' : ''}
 <div class="nextCue"><b>다음 세트에서</b><span>${esc(tip)}</span></div>
 <div class="twoCoach"><button id="insightJump">${index + 1}회 확인</button><button class="cta" id="openGuidePair">시범과 비교</button></div>
 <details class="why"><summary>분석 근거 보기</summary>
 ${delta ? '<p>' + esc(delta) + '</p><button id="outlierJump">' + (unique.i + 1) + '회 재생</button>' : '<p>같은 방향과 팔로 측정한 반복이 3개 미만이거나 차이가 작아 별도 표시하지 않습니다.</p>'}
 <p>범위는 한 반복의 최댓값과 최솟값 차이입니다. 교정 문구에서는 시작과 전환 부근의 대표값을 비교하므로 수치가 다를 수 있습니다. %는 몸통 길이 대비 이동 폭입니다.</p>
 <small>범위와 시간, 전환 시점을 가장 가까운 두 반복과 비교합니다. 같은 촬영·운동 조건의 이전 기록이 있으면 가장 비슷한 세 세트까지 찾아 겹치는 항목을 먼저 보여 줍니다. 차이만으로 자세를 평가하지 않습니다.</small></details>`
  }
}
