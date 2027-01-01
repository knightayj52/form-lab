// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { restore } from './engine.js'
import { keyOf } from './store.js'
import { signals } from './profiles.js'

const wrong = () => {
  throw Error('백업 형식이나 계정이 일치하지 않습니다.')
}
// 원본 파일 없이 복원하므로 영상 식별자·요약과 기존 좌표 검증을 모두 거친다.
export function unpack(item, owner) {
  if (!item || item.format !== 'form-lab-drive/1' || item.owner !== owner) wrong()
  const { summary: s, record: r } = item,
    id = r?.id
  const date = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v
  const text = (v, len) => typeof v === 'string' && v.length <= len
  if (
    !s ||
    !id ||
    !text(id.digest, 64) ||
    !/^[0-9a-f]{64}$/.test(id.digest) ||
    ![id.width, id.height, id.size].every(v => Number.isSafeInteger(v) && v > 0) ||
    !Number.isFinite(id.duration) ||
    id.duration <= 0 ||
    s.key !== keyOf(id) ||
    !date(s.saved) ||
    !Number.isSafeInteger(s.when) ||
    Math.abs(s.when) > 8640000000000000 ||
    !text(s.title, 100) ||
    !text(s.name, 1024) ||
    !text(s.signal, 30) ||
    !(s.signal === 'pull' || Object.hasOwn(signals, s.signal)) ||
    ![null, undefined, '°', 'px', '%'].includes(s.unit) ||
    ![s.avgRom, s.avgTotal].every(v => v == null || Number.isFinite(v)) ||
    !Array.isArray(s.findings) ||
    s.findings.length > 100 ||
    s.findings.some(
      f => !f || !['good', 'warn', 'info'].includes(f.level) || !text(f.title, 180) || !text(f.text, 5000)
    ) ||
    !['good', 'warn', 'info'].every(
      k => Number.isSafeInteger(s.counts?.[k]) && s.counts[k] >= 0 && s.counts[k] <= 100
    )
  )
    wrong()
  const data = restore(r, id)
  if (s.exercise !== data.exercise || s.reps !== data.reps.length) wrong()
  const { method, exercise, pattern, focus, camera } = data
  return {
    summary: {
      key: s.key,
      saved: s.saved,
      when: s.when,
      title: s.title,
      name: s.name,
      signal: s.signal,
      reps: s.reps,
      avgRom: s.avgRom,
      avgTotal: s.avgTotal,
      ...([0, 1].includes(s.measuredSide) ? { measuredSide: s.measuredSide } : {}),
      unit: s.unit,
      findings: s.findings,
      counts: s.counts,
      method,
      exercise,
      pattern,
      focus,
      camera
    },
    record: { ...data, id, version: 'form-lab/0.8' }
  }
}
