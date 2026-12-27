// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { checks, focusOf, patternOf } from './patterns.js'
import { guides } from './coach.js'
import { clamp } from './engine.js'

const targets = {
  '앉는 깊이': 'knee',
  '상체 각도': 'trunk',
  '일어나는 순서': 'trunk',
  '들어 올리는 순서': 'hip',
  뒤꿈치: 'heel',
  '무릎 간격': 'legGap',
  '몸 일직선': 'hip',
  '올라가는 높이': 'wristY',
  '올리는 높이': 'shoulder',
  '자세 유지': 'hip',
  '몸통 흔들림': 'trunk',
  '상체 고정': 'trunk'
}
const auxiliary = {
  shin: 'knee',
  rise: 'trunk',
  torso: 'trunk',
  upperArm: 'shoulder',
  bend: 'elbow',
  knee: 'knee',
  hip: 'hip',
  level: 'handGap',
  pelvis: 'pelvis',
  shoulderLine: 'shoulders'
}

// 판정과 영상이 같은 근거를 쓴다. 관절이 가려진 장면은 동작 교정과 구분한다.
export function makeScenes(input, report, key) {
  const focus = focusOf(input, key)
  const scenes = []
  for (const [index, f] of report.findings.entries()) {
    if (!f.reps.length && !f.scenes?.length) continue
    const held = /보류|촬영 확인|촬영 방향/.test(f.title)
    const joint = f.title === checks[focus] ? auxiliary[focus] : targets[f.title] || key
    const items = f.scenes ?? f.reps.map((i, j) => ({ i, t: j === 0 ? f.t : undefined, detail: f.text }))
    for (const x of items) {
      const r = input.reps[x.i]
      if (!r) continue
      const detail = x.detail
      const tip = x.tip || ''
      const t = clamp(x.t ?? r.c, r.a, r.e)
      scenes.push({
        index,
        reference: f.level === 'good',
        i: x.i,
        t,
        side: x.side,
        held,
        title: f.title,
        detail,
        tip,
        joint: held ? null : x.joint || joint,
        rank: held ? 3 : f.level === 'good' ? 2 : f.level === 'warn' ? 0 : 1
      })
    }
  }
  return scenes.sort((a, b) => a.rank - b.rank || a.t - b.t)
}
export function highlights(scenes) {
  const selected = []
  for (const x of scenes) {
    if (selected.length === 4) break
    if (selected.some(s => s.index === x.index || Math.abs(s.t - x.t) < 1.2)) continue
    selected.push(x)
  }
  return selected.sort((a, b) => a.t - b.t)
}
export function cueAt(scenes, t, preferred) {
  if (preferred && Math.abs(preferred.t - t) < 0.15) return preferred
  let best
  for (const s of scenes) {
    const d = Math.abs(s.t - t)
    if (d <= 0.64 && (!best || d < Math.abs(best.t - t))) best = s
  }
  return best
}
export function recap(input, scenes) {
  const p = patternOf(input)
  const first = scenes.find(x => !x.reference) ?? scenes[0]
  if (first)
    return {
      title: (first.held ? '촬영 확인' : '다음 세트') + ' · ' + first.title,
      text: first.tip || first.detail
    }
  if (!input.reps.length)
    return { title: '구간 확인', text: '반복 구간을 직접 표시하거나 촬영 방향과 분석 기준을 확인하세요.' }
  return {
    title: '다음 세트에서 확인할 점',
    text: p?.cue || guides[input.exercise]?.points[0] || '처음과 마지막 움직임을 같은 위치에서 비교해 보세요.'
  }
}
export const traceIds = (k, s) => {
  const both = { handGap: [15, 16], legGap: [25, 26], cross: [15, 16], pelvis: [23, 24], shoulders: [11, 12] }
  if (both[k]) return both[k]
  const joint = {
    trunk: 11,
    hip: 23,
    y: 23,
    knee: 25,
    footX: 27,
    footY: 27,
    ankle: 27,
    heel: 29,
    chest: 11,
    shoulder: 13,
    elbow: 13,
    wristX: 15,
    wristY: 15,
    pull: 15
  }[k]
  return joint ? [joint + s] : []
}
