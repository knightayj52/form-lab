// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { clamp, nearest } from './engine.js'

// 한 번의 재생 요청만 화면과 시계를 갱신한다. 늦게 끝난 play()는 무시한다.
export function createPlayback({
  media,
  duration,
  rate,
  bounds,
  draw,
  change,
  notify,
  clearMode,
  schedule = fn => requestAnimationFrame(fn),
  cancel = id => cancelAnimationFrame(id),
  now = () => performance.now()
}) {
  let generation = 0,
    frame = null
  const clock = { time: 0, loop: false, segment: null, playing: false }
  function pause() {
    generation++
    if (frame !== null) cancel(frame)
    frame = null
    clock.playing = false
    media()?.pause()
    change(false)
  }
  function jump(t, keep = false) {
    pause()
    clearMode()
    if (!keep) clock.segment = null
    clock.time = clamp(t, 0, duration())
    const v = media()
    if (v) v.currentTime = clamp(clock.time, 0, Math.max(0, v.duration - 0.0001))
    draw()
  }
  async function play() {
    if (clock.playing) return pause()
    clearMode()
    const v = media()
    let a, b
    try {
      ;[a, b] = clock.segment || (clock.loop && v ? bounds() : [0, duration()])
    } catch (e) {
      return notify(e.message)
    }
    if (clock.time >= b - 0.001 || clock.time < a) jump(a, true)
    const token = ++generation
    clock.playing = true
    change(true)
    const current = () => generation === token && v === media()
    const fail = () => {
      if (!current()) return
      pause()
      notify('재생 속도를 변경하거나 MP4로 변환해 주세요.')
    }
    if (v) {
      try {
        v.playbackRate = rate()
        await v.play()
      } catch {
        return fail()
      }
      if (!current()) return
    }
    let last = now()
    function tick(at) {
      if (!current()) return
      clock.time = v ? v.currentTime : clock.time + Math.max(0, at - last) * 0.001 * rate()
      last = at
      if (clock.time >= b - 0.0001 || v?.ended) {
        if (!clock.loop) return jump(b, true)
        clock.time = a
        if (v) {
          v.currentTime = a
          if (v.paused) v.play().catch(fail)
        }
      }
      draw()
      if (current()) frame = schedule(tick)
    }
    frame = schedule(tick)
  }
  function step(n, pts, fps) {
    if (!pts?.length) return jump(clock.time + n / (media() ? fps : 12))
    const i = nearest(pts, clock.time, x => x)
    jump(pts[clamp(i + n, 0, pts.length - 1)] + 0.00001)
  }
  return { clock, pause, play, jump, step }
}
