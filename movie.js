// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { render } from './draw.js'
import { seekVideo } from './media.js'
import { nearest } from './engine.js'
// 한글 단어가 너무 길어지면 글자 단위로 나눈다. 마지막 줄까지 항상 표시한다.
export function wrapText(text, width, measure) {
  const lines = []
  let current = ''
  for (const word of text.trim().split(/\s+/)) {
    if (current && measure(current + ' ' + word) > width) {
      lines.push(current)
      current = ''
    }
    if (current) current += ' '
    for (const ch of word) {
      if (current && measure(current + ch) > width) {
        lines.push(current)
        current = ''
      }
      current += ch
    }
  }
  if (current) lines.push(current)
  return lines
}
function paragraph(g, text, x, y, width, size, maxLines) {
  let lines
  do {
    g.font = size + 'px sans-serif'
    lines = wrapText(text, width, t => g.measureText(t).width)
    if (lines.length <= maxLines || size <= 8) break
    size--
  } while (true)
  g.fillStyle = '#f2f6f4'
  lines.slice(0, maxLines).forEach((line, i) => g.fillText(line, x, y + size * 1.34 * i, width))
}
export const holdSeconds = scene => Math.min(6, Math.max(2.4, (scene.detail.length + scene.tip.length) / 17))
export function moviePlan(opt, lo, hi) {
  const stops = opt.coaching
    ? opt.scenes.filter(x => x.t >= lo && x.t <= hi).map(x => ({ ...x, seconds: holdSeconds(x) }))
    : []
  return { stops, duration: hi - lo + stops.reduce((sum, x) => sum + x.seconds, 0) + (opt.coaching ? 3 : 0) }
}
export async function recordVideo(v, state, opt, active, signal, progress) {
  const canvas = document.createElement('canvas')
  if (!canvas.captureStream || !window.MediaRecorder)
    throw Error('이 브라우저는 캔버스 영상 저장을 지원하지 않습니다.')
  const mimeType = ['video/mp4;codecs=avc1.42E01F', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(
    t => MediaRecorder.isTypeSupported(t)
  )
  if (!mimeType) throw Error('지원되는 영상 녹화 형식이 없습니다.')
  const { lo, hi, frames } = state
  const { stops, duration } = moviePlan(opt, lo, hi)
  const w = v?.videoWidth || 960,
    h = v?.videoHeight || 540
  const ratio = Math.min(1280 / Math.max(w, h), Math.max(1, 480 / w))
  const width = opt.vertical ? 720 : Math.max(2, 2 * Math.round((w * ratio) / 2)),
    height = Math.max(2, 2 * Math.round((h * ratio) / 2))
  const size = opt.vertical ? 30 : Math.max(12, Math.round(Math.min(width / 23, height / 20)))
  const panel = opt.coaching ? 2 * Math.ceil(size * 4.1) : 0
  canvas.width = width
  const visibleHeight = opt.vertical ? 1280 - panel : height
  canvas.height = visibleHeight + panel
  const picture = opt.coaching ? document.createElement('canvas') : canvas
  const g = canvas.getContext('2d'),
    rect = { width: width / 2, height: visibleHeight / 2 }
  const tint = '#beff32'
  const label = (text, y, scale = 1, color = tint, max = width - size * 2) => {
    g.font = 'bold ' + size * scale + 'px sans-serif'
    g.fillStyle = color
    g.fillText(text, size, y, max)
  }
  const count = (state.reps?.length || 0) + (opt.key === 'manual' ? '개 구간' : '회')
  const stamp = v ? 'FORM LAB' : 'FORM LAB · 예시'
  function paint(t, scene) {
    const { phase, side, r } = active(t),
      f = frames[nearest(frames, t)]
    const focus = scene?.side ?? side
    render(picture, v, Math.abs(t - f.t) < 0.15 ? f : null, frames, {
      ...opt,
      scene,
      rep: scene ? state.reps[scene.i] : r,
      overlay: true,
      zoom: false,
      side: focus,
      rect,
      scale: size / 15,
      anchor: null,
      joint: opt.exercise === 'highrow' ? 15 + focus : opt.joint
    })
    if (panel) {
      g.drawImage(picture, 0, 0)
      g.fillStyle = '#10191c'
      g.fillRect(0, visibleHeight, width, panel)
      label(
        scene ? scene.i + 1 + '회 · ' + scene.title : opt.title + '   /   ' + count,
        visibleHeight + size * 1.66,
        1,
        scene ? (scene.held ? '#71d9ff' : scene.reference ? tint : '#ffb25c') : tint
      )
      if (scene)
        paragraph(
          g,
          (scene.detail + ' ' + scene.tip).trim(),
          size,
          visibleHeight + size * 3.2,
          width - 2 * size,
          size,
          4
        )
      else {
        label(phase || '준비 · 움직임 확인', visibleHeight + size * 3.7, 1.3, '#ffffff')
        label('파란 선은 관절이 지나온 경로입니다', visibleHeight + size * 6.6, 0.8, '#acdff4')
      }
    }
    g.fillStyle = '#0d1116df'
    g.fillRect(0, 0, width, size * 2.3)
    label(stamp + '   ' + (scene ? '다시 보기' : phase), size * 1.55, 1, tint, width * 0.7)
    g.textAlign = 'right'
    g.fillStyle = 'white'
    g.fillText(t.toFixed(1) + 's', width - size * 0.6, size * 1.55, width * 0.2)
    g.textAlign = 'left'
    g.fillStyle = tint
    g.fillRect(0, canvas.height - 4, (width * (t - lo)) / (hi - lo), 4)
  }
  function endCard() {
    const y = canvas.height * 0.34
    g.fillStyle = '#0c1617'
    g.fillRect(0, 0, width, canvas.height)
    label(stamp + '    /    세트 요약', size * 2)
    label(opt.title, y - size * 2, 1, '#ffffff')
    label(count + '   ·   ' + (hi - lo).toFixed(1) + '초', y + size, 1.9)
    label(opt.summary.title, y + size * 4, 1.2, '#ffc278')
    paragraph(g, opt.summary.text, size, y + size * 6, width - 2 * size, size, 5)
    label(
      '단일 영상 기반 2D 추정 · 촬영 방향과 가림을 확인하세요',
      canvas.height - size * 1.4,
      0.75,
      '#b7c7c9'
    )
  }
  if (v) await seekVideo(v, lo, signal)
  signal.throwIfAborted()
  paint(lo)
  const stream = canvas.captureStream(30),
    parts = []
  const watch = new AbortController()
  let recorder, raf, timer
  try {
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5000000 })
    recorder.ondataavailable = e => {
      if (e.data.size) parts.push(e.data)
    }
    await new Promise((resolve, reject) => {
      const fail = e => reject(e instanceof Error ? e : Error('영상 저장 중 문제가 발생했습니다.'))
      const hidden = () => {
        if (document.hidden) fail(Error('화면이 가려져 녹화를 중단했습니다. 앱을 열어 두세요.'))
      }
      document.addEventListener('visibilitychange', hidden, { signal: watch.signal })
      recorder.onerror = fail
      recorder.onstop = resolve
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      timer = setTimeout(
        () => fail(Error('녹화 시간이 초과됐습니다. 짧은 구간에서 시도하세요.')),
        1000 * (duration + 25)
      )
      let start = 0,
        index = 0,
        held = 0,
        freeze = null,
        ending = null
      const resume = async () => {
        if (v && !v.ended && v.currentTime < hi) await v.play()
        if (!watch.signal.aborted) {
          start = performance.now()
          raf = requestAnimationFrame(tick)
        }
      }
      async function tick(now) {
        try {
          if (watch.signal.aborted) return
          if (document.hidden) return hidden()
          if (ending !== null) {
            endCard()
            const elapsed = (now - ending) / 1000
            progress(Math.min(1, (duration - 3 + elapsed) / duration))
            if (elapsed >= 3) {
              recorder.stop()
              return
            }
          } else if (freeze) {
            const elapsed = (now - freeze.at) / 1000
            const x = freeze.scene
            if (elapsed >= x.seconds) {
              held += x.seconds
              freeze = null
              if (v && x.t < hi && !v.ended) await v.play()
            } else {
              paint(x.t, x)
              progress((x.t - lo + held + elapsed) / duration)
            }
          } else {
            const t = Math.max(lo, Math.min(hi, v ? v.currentTime : lo + (now - start) / 1000 - held))
            const next = stops[index]
            if (next && (t >= next.t || v?.ended)) {
              v?.pause()
              if (v && Math.abs(t - next.t) > 0.045) await seekVideo(v, next.t, signal)
              if (watch.signal.aborted) return
              paint(next.t, next)
              freeze = { scene: next, at: performance.now() }
              index++
            } else if (v?.ended || t >= hi) {
              v?.pause()
              if (!panel) {
                progress(1)
                recorder.stop()
                return
              }
              ending = now
              endCard()
            } else {
              paint(t)
              progress((t - lo + held) / duration)
            }
          }
          if (!watch.signal.aborted) raf = requestAnimationFrame(tick)
        } catch (e) {
          fail(e)
        }
      }
      recorder.start(1000)
      if (v) v.playbackRate = 1
      resume().catch(fail)
    })
    signal.throwIfAborted()
    if (!parts.length) throw Error('녹화할 프레임이 없습니다.')
    return { blob: new Blob(parts, { type: mimeType }), ext: mimeType.includes('mp4') ? 'mp4' : 'webm' }
  } finally {
    watch.abort()
    v?.pause()
    clearTimeout(timer)
    cancelAnimationFrame(raf)
    if (recorder?.state === 'recording') recorder.stop()
    stream.getTracks().forEach(t => t.stop())
  }
}
