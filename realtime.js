// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { pick, sideOf, measure } from './engine.js'
import { detect, metrics } from './squat.js'
import { cycles, describe, summarize, unit, torsoScale, relativeWidth } from './motion.js'
import { patterns, patternConfig } from './patterns.js'
import { profiles, cameraOf, signals } from './profiles.js'
import { coach } from './coach.js'
import { exampleFrame } from './examples.js'
import { demoFrame } from './draw.js'
export const special = ['highrow', 'frontSquat', 'squat']
export const liveModes = {
  auto: '자동 · 움직임 찾기',
  ...Object.fromEntries(Object.entries(patterns).map(([k, v]) => [k, v.label])),
  ...Object.fromEntries(special.map(k => ['sport-' + k, profiles[k][0]]))
}
export function liveConfig(mode, camera = 'unknown') {
  if (!Object.hasOwn(liveModes, mode)) throw Error('움직임을 선택하세요.')
  const sport = mode.startsWith('sport-')
  const exercise = sport ? mode.slice(6) : 'custom'
  return {
    exercise,
    camera: cameraOf({ exercise, camera }),
    customName: '',
    ...(sport
      ? {
          pattern: 'auto',
          focus: 'auto',
          signal: profiles[exercise][1],
          direction: profiles[exercise][2],
          autoSide: false
        }
      : patternConfig(mode))
  }
}
export const demoAt = (mode, t) =>
  mode.startsWith('sport-') ? demoFrame(t, mode.slice(6)) : exampleFrame(t, mode === 'auto' ? 'row' : mode)
export const metricTitle = key => (key === 'pull' ? '손목 세로' : signals[key])
export function feedbackFor(findings, index, pattern) {
  const selected = findings.find(
    f => f.level !== 'good' && f.reps?.includes(index) && !/보류|가림|촬영/.test(f.title)
  )
  if (!selected) return null
  const scene = selected.scenes?.find(s => s.i === index)
  const tip = scene?.tip || selected.text.split(/(?<=[.!?])\s+/).at(-1) || patterns[pattern]?.fix
  return { title: selected.title, tip, detail: scene?.detail || selected.text }
}
// 한 세트 안에서 확정한 동작의 전환점을 다시 세지 않는다. 가림 전후는 별개 구간으로 본다.
export function liveTracker(mode, width, height, camera) {
  const cfg = liveConfig(mode, camera)
  const state = { ...cfg, id: { width, height }, side: 0 }
  let frames = [],
    target = null,
    lastTime = -1,
    lastScan = -1,
    latest = null,
    locked = null,
    count = 0,
    lastEnd = -1,
    valid = 0,
    samples = 0,
    missingSince = null
  const events = []
  function reset() {
    frames = []
    target = null
    latest = locked = null
    lastEnd = -1
    lastScan = -1
    missingSince = null
  }
  function read(groups, t, final = false) {
    if (t <= lastTime || !Number.isFinite(t) || t < 0) return null
    if (t - lastTime > 0.55) reset()
    lastTime = t
    samples++
    const who = groups.length === 1 ? pick(groups, target) : null
    const frame = { p: who?.p || {}, t }
    const output = { frame, count, side: locked?.base ?? 0, key: locked?.key || cfg.signal, measured: false }
    if (!who) {
      missingSince ??= t
      if (groups.length > 1 || t - missingSince > 0.5) reset()
      return {
        ...output,
        warning:
          groups.length > 1
            ? '한 사람만 화면에 들어오게 해 주세요.'
            : '어깨와 골반이 보이게 위치를 조정하세요.'
      }
    }
    missingSince = null
    target = who
    const squat = cfg.exercise === 'squat'
    // 측면에서 양쪽 무릎의 추정치가 크게 다르면 어느 쪽도 채택하지 않는다.
    if (squat && measure(frame, 0).diff > 45) {
      reset()
      return {
        ...output,
        warning: '양쪽 무릎의 추정값 차이가 큽니다. 카메라를 옆으로 옮겨 다리가 잘 보이게 해 주세요.'
      }
    }
    frames.push(frame)
    const quick = latest && t - lastScan < 0.21 && !final
    if (!quick) lastScan = t
    // 최근 구간만 다시 계산한다. 확정 횟수와 요약은 세트가 끝날 때까지 유지한다.
    if (frames.length > 360) frames = frames.slice(-300)
    const selection = quick ? latest : locked
    const data = {
      ...state,
      frames: quick ? [frame] : frames,
      side: selection?.base ?? sideOf(frames),
      ...(selection ? { signal: selection.key, autoSide: false } : {})
    }
    const { rows, key, base } = squat
      ? { rows: data.frames.map(f => measure(f, data.side)), key: 'knee', base: data.side }
      : describe(data)
    latest = { key, base }
    const value = rows.at(-1)[key]
    const measured = Number.isFinite(value)
    const result = { ...output, key, side: base, measured, value }
    if (!measured) return { ...result, warning: '측정할 관절이 가려졌습니다. 자세 판정을 잠시 보류합니다.' }
    valid++
    if (quick || frames.length < 7) return result
    const found = squat
      ? detect(rows)
      : cycles(rows, key, locked?.sign || cfg.direction, height, cfg.pattern === 'auto' ? '' : cfg.pattern)
    const reps = found.reps.filter(r => r.e - r.a >= 0.48)
    const i = reps.length - 1,
      r = reps[i]
    if (!r || r.c <= lastEnd + 0.08 || r.a < lastEnd - 0.25) return result
    if (!locked && mode === 'auto' && !final && t - r.c < 1.28) return result
    // 현재의 유효한 측정값이 출발점 부근으로 돌아왔을 때만 횟수를 확정한다.
    const segment = rows.filter(x => x.t >= r.a && x.t <= r.e)
    const reliable = segment.filter(x => Number.isFinite(x[key]))
    if (
      reliable.length < 5 ||
      reliable.length < segment.length * 0.75 ||
      reliable.some((p, j) => j && p.t - reliable[j - 1].t > 0.55)
    )
      return result
    const start = reliable[0][key],
      end = reliable.at(-1)[key]
    const dist = Math.max(...reliable.map(x => Math.abs(x[key] - start)))
    if (!dist || Math.abs(end - start) > dist * 0.12) return result
    const stats = reps.map(rep => (squat ? metrics(rows, rep) : summarize(rows, rep, key)))
    const stat = stats[i]
    if (!Number.isFinite(stat.rom)) return result
    if (!locked) locked = { key, base, sign: found.sign }
    const report = coach({ ...data, base, reps, stats, resolved: key })
    const cue = feedbackFor(report.findings, i, cfg.pattern)
    lastEnd = r.e
    count++
    const range = unit(key) === 'px' ? relativeWidth(stat.rom, torsoScale(frames)) : stat.rom
    const event = {
      count,
      range,
      unit: unit(key) === 'px' ? '%' : '°',
      seconds: stat.total,
      arm: stat.arm || '',
      cue,
      t
    }
    events.push(event)
    return { ...result, count, event }
  }
  return { read, reset, summary: () => ({ count, events: events.slice(), samples, valid }) }
}

export const deviceVoice = voices => voices.find(v => v.localService === true && /^ko($|[-_])/i.test(v.lang))
export function speechGuide(host, notify) {
  const synth = host.speechSynthesis
  let current = null,
    previous = '',
    last = -Infinity
  function stop() {
    if (current) {
      current.onend = current.onerror = null
      current = null
      synth?.cancel()
    }
    previous = ''
    last = -Infinity
  }
  function say(text, t, force = false) {
    if (!text || (!force && (t - last < 1.4 || (previous === text && t - last < 6)))) return false
    const voice = deviceVoice(synth?.getVoices?.() || [])
    if (!voice || !host.SpeechSynthesisUtterance) {
      notify('기기용 한국어 음성을 사용할 수 없어 자막으로 안내합니다.')
      return false
    }
    stop()
    try {
      const u = new host.SpeechSynthesisUtterance(text)
      u.voice = voice
      u.lang = 'ko-KR'
      u.rate = 1.05
      u.onend = () => {
        if (current === u) current = null
      }
      u.onerror = () => {
        if (current === u) {
          current = null
          notify('음성을 재생하지 못해 자막으로 안내합니다.')
        }
      }
      current = u
      last = t
      previous = text
      synth.speak(u)
      return true
    } catch {
      notify('자막으로 안내합니다.')
      return false
    }
  }
  return { say, stop }
}
