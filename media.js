// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { pick, nearest } from './engine.js'
// MP4/MOV의 표시 시간표를 읽는다. 복잡한 편집 목록 또는 불일치 시 근사 탐색으로 돌아간다.
export async function timings(file, duration) {
  let read = async (i, n) => new DataView(await file.slice(i, i + n).arrayBuffer()),
    str = (d, i) => String.fromCharCode(...[0, 1, 2, 3].map(x => d.getUint8(i + x)))
  for (let pos = 0, count = 0; pos < file.size - 8 && count++ < 5000;) {
    let h = await read(pos, 16),
      n = h.getUint32(0),
      skip = 8
    if (n === 1) {
      n = Number(h.getBigUint64(8))
      skip = 16
    }
    if (n < skip) return
    if (str(h, 4) === 'moov' && n < 64000000) {
      let d = await read(pos + skip, n - skip)
      function boxes(i, end) {
        let a = {}
        while (i + 8 <= end) {
          let z = d.getUint32(i)
          if (z < 8 || i + z > end) break
          ;(a[str(d, i + 4)] ??= []).push([i + 8, i + z])
          i += z
        }
        return a
      }
      for (let tr of boxes(0, d.byteLength).trak || []) {
        if (boxes(...tr).edts) {
          const list = boxes(...boxes(...tr).edts[0]).elst
          if (list && d.getUint32(list[0][0] + 4) > 1) continue
        }
        let md = boxes(...boxes(...tr).mdia[0])
        if (str(d, md.hdlr[0][0] + 8) !== 'vide') continue
        let p = md.mdhd[0][0],
          rate = d.getUint32(p + (d.getUint8(p) ? 20 : 12)),
          st = boxes(...boxes(...md.minf[0]).stbl[0])
        function vals(type) {
          let arr = []
          if (!st[type]) return arr
          let [i, e] = st[type][0],
            signed = type === 'ctts' && d.getUint8(i) === 1
          for (i += 8; i + 8 <= e; i += 8) {
            let k = d.getUint32(i),
              v = signed ? d.getInt32(i + 4) : d.getUint32(i + 4)
            if (k + arr.length > 1500000) throw Error()
            while (k--) arr.push(v)
          }
          return arr
        }
        let lens = vals('stts'),
          off = vals('ctts'),
          t = 0,
          pts = lens
            .map((v, i) => {
              let x = t + (off[i] || 0)
              t += v
              return x / rate
            })
            .sort((x, y) => x - y),
          o = pts[0]
        if (pts.length && rate > 0 && Math.abs(duration - t / rate) < 0.05) return pts.map(x => x - o)
      }
    }
    pos += n
  }
}

export async function seekVideo(v, t, signal) {
  signal?.throwIfAborted()
  if (!v.seeking && Math.abs(v.currentTime - t) < 0.00001 && v.readyState >= 2) return
  await new Promise((resolve, reject) => {
    const timer = setTimeout(fail, 8000)
    function clean() {
      clearTimeout(timer)
      v.removeEventListener('seeked', done)
      v.removeEventListener('error', fail)
      signal?.removeEventListener('abort', abort)
    }
    function done() {
      clean()
      resolve()
    }
    function fail() {
      clean()
      reject(Error('영상 탐색에 실패했습니다. 짧은 MP4로 다시 시도하세요.'))
    }
    function abort() {
      clean()
      reject(signal.reason)
    }
    v.addEventListener('seeked', done)
    v.addEventListener('error', fail)
    signal?.addEventListener('abort', abort, { once: true })
    try {
      v.currentTime = t
    } catch {
      fail()
    }
  })
}
let engine
export async function model() {
  if (engine) return engine
  const probe = document.createElement('canvas')
  if (!probe.getContext('webgl2') && !probe.getContext('webgl')) return (engine = await cpuModel())
  const base = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
  try {
    const { FilesetResolver, PoseLandmarker } = await import(base + '/vision_bundle.mjs')
    const files = await FilesetResolver.forVisionTasks(base + '/wasm')
    engine = await PoseLandmarker.createFromOptions(files, {
      baseOptions: {
        modelAssetPath:
          'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
        delegate: 'CPU'
      },
      numPoses: 4,
      runningMode: 'IMAGE',
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.45
    })
    return engine
  } catch {
    return (engine = await cpuModel())
  }
}
export async function analyze(v, pts, lo, hi, anchor, progress, signal) {
  let ai = await model()
  signal.throwIfAborted()
  const w = v.videoWidth,
    h = v.videoHeight
  const img = document.createElement('canvas'),
    scale = Math.min(1, 960 / Math.max(w, h))
  img.width = Math.round(w * scale)
  img.height = Math.round(h * scale)
  const ctx = img.getContext('2d'),
    frames = []
  let target = anchor,
    lost = 0
  const n = Math.ceil((hi - lo) * (ai.cpu ? 8 : 12))
  for (let i = 0; i <= n; i++) {
    signal.throwIfAborted()
    let t = lo + ((hi - lo) * i) / n
    if (pts) t = Math.min(hi, Math.max(lo, pts[nearest(pts, t, x => x)]))
    if (frames.length && t <= frames.at(-1).t) continue
    await seekVideo(v, Math.min(v.duration - 0.0001, t + 0.00001), signal)
    signal.throwIfAborted()
    ctx.drawImage(v, 0, 0, img.width, img.height)
    let result
    try {
      result = await ai.detect(img)
    } catch {
      signal.throwIfAborted()
      if (ai.cpu || frames.length) throw Error('관절 추론에 실패했습니다. 구간을 줄여 재시도하세요.')
      ai = engine = await cpuModel()
      signal.throwIfAborted()
      result = await ai.detect(img)
    }
    signal.throwIfAborted()
    const groups = landmarkGroups(result, w, h, ai.cpu)
    const person = lost < 6 ? pick(groups, target) : null
    if (!frames.length && !person && groups.length > 1)
      throw Error('여러 사람이 보입니다. 시작 화면에서 분석할 사람의 몸통을 선택하세요.')
    if (person) {
      target = person
      lost = 0
    } else lost++
    frames.push({ t, p: person?.p || {} })
    progress((i + 1) / (n + 1), frames.at(-1), ai.cpu)
    if (lost >= 6) break
    await new Promise(resolve => setTimeout(resolve, 0))
  }
  if (!frames.some(f => f.p[23] || f.p[24]))
    throw Error('운동자를 찾지 못했습니다. 전신이 보이는 시작 지점과 몸통을 다시 선택하세요.')
  return { frames, method: ai.cpu ? 'MoveNet CPU' : 'MediaPipe' }
}
export async function identity(file, v) {
  const parts = [],
    size = file.size
  for (let t of [0, 0.25, 0.5, 0.75, 1]) {
    const a = Math.floor(Math.max(0, size - 65536) * t)
    parts.push(file.slice(a, a + 65536))
  }
  const bytes = await new Blob(parts).arrayBuffer()
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), x =>
    x.toString(16).padStart(2, '0')
  ).join('')
  return { digest, width: v.videoWidth, height: v.videoHeight, duration: v.duration, size }
}

// WebGL이 없는 환경에서 MoveNet MultiPose의 17개 점을 공통 좌표에 매핑한다.
async function cpuModel() {
  const script = src =>
    new Promise((resolve, reject) => {
      const tag = document.createElement('script')
      tag.src = src
      tag.onload = resolve
      tag.onerror = reject
      document.head.appendChild(tag)
    })
  const base = 'https://cdn.jsdelivr.net/npm/@tensorflow/'
  try {
    if (!window.tf) await script(base + 'tfjs@4.22.0/dist/tf.min.js')
    const tf = window.tf
    try {
      const wasm = base + 'tfjs-backend-wasm@4.22.0/dist/'
      if (!tf.wasm) await script(wasm + 'tf-backend-wasm.js')
      tf.wasm.setWasmPaths(wasm)
      if (!(await tf.setBackend('wasm'))) throw Error()
    } catch {
      await tf.setBackend('cpu')
    }
    await tf.ready()
    const net = await tf.loadGraphModel('https://tfhub.dev/google/tfjs-model/movenet/multipose/lightning/1', {
      fromTFHub: true
    })
    const ids = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
    return {
      cpu: true,
      async detect(image, size = 256) {
        const scale = size / Math.max(image.width, image.height)
        const dims = [image.height, image.width].map(x => Math.max(32, Math.round((x * scale) / 32) * 32))
        const input = tf.tidy(() =>
          tf.image.resizeBilinear(tf.browser.fromPixels(image), dims).toInt().expandDims()
        )
        let pred
        try {
          pred = await net.executeAsync(input)
          const [poses] = await pred.array()
          return {
            landmarks: poses
              .filter(row => row[55] > 0.22)
              .map(row => {
                const out = []
                ids.forEach(
                  (id, j) => (out[id] = { x: row[j * 3 + 1], y: row[j * 3], visibility: row[j * 3 + 2] })
                )
                return out
              })
          }
        } finally {
          tf.dispose([input, pred])
        }
      }
    }
  } catch {
    throw Error('모델 준비에 실패했습니다. 인터넷 연결과 브라우저 그래픽 지원을 확인하세요.')
  }
}

export function landmarkGroups(result, w, h, cpu = false) {
  return result.landmarks.map(landmarks => {
    const p = {}
    landmarks.forEach(({ x, y, visibility }, i) => {
      if (x >= 0 && x <= 1 && y >= 0 && y <= 1)
        p[i] = { x: x * w, y: y * h, v: visibility ?? 0, ...(cpu ? { cpu: true } : {}) }
    })
    return p
  })
}
