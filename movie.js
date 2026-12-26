// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { render } from './draw.js'
import { seekVideo } from './media.js'
import { nearest } from './engine.js'
export async function recordVideo(v, state, opt, active, signal, progress) {
  const canvas = document.createElement('canvas')
  if (!canvas.captureStream || !window.MediaRecorder)
    throw Error('이 브라우저는 캔버스 영상 저장을 지원하지 않습니다.')
  const mimeType = ['video/mp4;codecs=avc1.42E01F', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(
    t => MediaRecorder.isTypeSupported(t)
  )
  if (!mimeType) throw Error('지원되는 영상 녹화 형식이 없습니다.')
  const { lo, hi, frames } = state
  const ratio = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight))
  const width = 2 * Math.round((v.videoWidth * ratio) / 2),
    height = 2 * Math.round((v.videoHeight * ratio) / 2)
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d'),
    rect = { width: width / 2, height: height / 2 },
    size = Math.max(12, Math.round(Math.min(width, height) / 28))
  function paint() {
    const t = v.currentTime,
      { phase, side } = active(t),
      f = frames[nearest(frames, t)]
    render(canvas, v, Math.abs(t - f.t) < 0.15 ? f : null, frames, {
      ...opt,
      overlay: true,
      zoom: false,
      side,
      rect,
      scale: size / 15,
      anchor: null,
      joint: opt.exercise === 'highrow' ? 15 + side : opt.joint
    })
    g.fillStyle = '#0d1116df'
    g.fillRect(0, 0, width, size * 2.3)
    g.font = 'bold ' + size + 'px sans-serif'
    g.fillStyle = '#beff32'
    g.fillText('FORM LAB   ' + phase, size * 0.65, size * 1.55, width * 0.74)
    g.textAlign = 'right'
    g.fillStyle = 'white'
    g.fillText(t.toFixed(1) + 's', width - size * 0.6, size * 1.55)
    g.textAlign = 'left'
    g.fillStyle = '#beff32'
    g.fillRect(0, height - 4, (width * (t - lo)) / (hi - lo), 4)
  }
  await seekVideo(v, lo, signal)
  signal.throwIfAborted()
  paint()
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
        1000 * (hi - lo + 25)
      )
      function tick() {
        try {
          if (document.hidden) return fail(Error('화면이 가려져 녹화를 중단했습니다. 앱을 열어 두세요.'))
          paint()
          progress((v.currentTime - lo) / (hi - lo))
          if (v.ended || v.currentTime >= hi) {
            v.pause()
            recorder.stop()
            return
          }
          raf = requestAnimationFrame(tick)
        } catch (e) {
          fail(e)
        }
      }
      recorder.start(1000)
      v.playbackRate = 1
      v.play().then(() => {
        if (!watch.signal.aborted) tick()
      }, fail)
    })
    if (!parts.length) throw Error('녹화할 프레임이 없습니다.')
    return { blob: new Blob(parts, { type: mimeType }), ext: mimeType.includes('mp4') ? 'mp4' : 'webm' }
  } finally {
    watch.abort()
    v.pause()
    clearTimeout(timer)
    cancelAnimationFrame(raf)
    if (recorder?.state === 'recording') recorder.stop()
    stream.getTracks().forEach(t => t.stop())
  }
}
