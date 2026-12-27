// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { wrapText } from './movie.js'

export function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'FORM-LAB-' + name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
function canvasFor(width, height) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return c
}
const encode = (canvas, type) =>
  new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(Error('저장할 이미지를 만들지 못했습니다.'))), type, 0.92)
  )
export async function card(title, subtitle, stats, lines, filename) {
  const c = canvasFor(1080, 1350)
  const g = c.getContext('2d')
  g.font = '36px sans-serif'
  const list = lines.map(s => wrapText(s, 924, t => g.measureText(t).width))
  c.height = Math.max(1350, 610 + list.reduce((h, a) => h + a.length * 54 + 52, 0))
  g.fillStyle = '#0c1116'
  g.fillRect(0, 0, c.width, c.height)
  const text = (t, x, y, size, color = '#fff', width = 920) => {
    g.fillStyle = color
    g.font = 'bold ' + size + 'px sans-serif'
    g.fillText(t, x, y, width)
  }
  text('FORM LAB    /    ' + title, 72, 107, 36, '#bdff32')
  text(subtitle, 72, 236, 68)
  stats.slice(0, 3).forEach(([label, value], i) => {
    const x = 72 + i * 316
    g.fillStyle = '#1c252c'
    g.fillRect(x, 304, 298, 172)
    text(label, x + 22, 361, 30, '#bdc7d0', 255)
    text(value, x + 22, 436, 48, '#bdff32', 255)
  })
  let y = 553
  for (const a of list) {
    g.fillStyle = '#35404b'
    g.fillRect(74, y - 26, 932, 2)
    for (const line of a) {
      text(line, 76, y + 33, 36, '#e2e9ec')
      y += 54
    }
    y += 52
  }
  text('© 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지', 74, c.height - 36, 24, '#98a9b8')
  download(await encode(c, 'image/png'), filename + '.png')
}

// 한글 글꼴을 외부로 요청하지 않고 기기 캔버스의 각 페이지를 JPEG로 삽입한다.
export function pdfBytes(pages) {
  const enc = new TextEncoder(),
    parts = [],
    offset = [0]
  let length = 0
  const add = v => {
    const b = typeof v === 'string' ? enc.encode(v) : v
    parts.push(b)
    length += b.length
  }
  const obj = (id, body) => {
    offset[id] = length
    add(id + ' 0 obj\n' + body + '\nendobj\n')
  }
  add('%PDF-1.4\n')
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
  obj(
    2,
    '<< /Type /Pages /Count ' +
      pages.length +
      ' /Kids [' +
      pages.map((_, i) => 3 + i * 3 + ' 0 R').join(' ') +
      '] >>'
  )
  pages.forEach((image, i) => {
    const id = 3 + i * 3
    obj(
      id,
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /I ' +
        (id + 2) +
        ' 0 R >> >> /Contents ' +
        (id + 1) +
        ' 0 R >>'
    )
    const command = 'q 595 0 0 842 0 0 cm /I Do Q\n'
    obj(id + 1, '<< /Length ' + command.length + ' >>\nstream\n' + command + 'endstream')
    offset[id + 2] = length
    add(
      id +
        2 +
        ' 0 obj\n<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
        image.length +
        ' >>\nstream\n'
    )
    add(image)
    add('\nendstream\nendobj\n')
  })
  const pos = length
  add('xref\n0 ' + offset.length + '\n0000000000 65535 f \n')
  for (const n of offset.slice(1)) add(String(n).padStart(10, '0') + ' 00000 n \n')
  add('trailer\n<< /Size ' + offset.length + ' /Root 1 0 R >>\nstartxref\n' + pos + '\n%%EOF\n')
  return new Blob(parts, { type: 'application/pdf' })
}
export async function savePdf(text) {
  const c = canvasFor(1190, 1684),
    g = c.getContext('2d'),
    pages = []
  const draw = t => {
    g.font = '31px sans-serif'
    return g.measureText(t).width
  }
  const lines = text.split('\n').flatMap(x => (x ? wrapText(x, 1010, draw) : ['']))
  while (lines.length) {
    g.fillStyle = 'white'
    g.fillRect(0, 0, c.width, c.height)
    g.fillStyle = '#15232b'
    g.fillRect(0, 0, 1190, 166)
    g.font = 'bold 46px sans-serif'
    g.fillStyle = '#bdff32'
    g.fillText('FORM LAB   /   운동 성장 리포트', 82, 103)
    g.fillStyle = '#18262c'
    g.font = '31px sans-serif'
    lines.splice(0, 26).forEach((line, i) => g.fillText(line, 82, 252 + i * 51, 1020))
    g.font = '24px sans-serif'
    g.fillStyle = '#496475'
    g.fillText('© 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지', 82, 1616)
    g.fillText(String(pages.length + 1), 1050, 1616)
    pages.push(new Uint8Array(await (await encode(c, 'image/jpeg')).arrayBuffer()))
  }
  download(pdfBytes(pages), 'growth.pdf')
}
export async function pairFilm({ sides, demo, signal, frame, details, growth = false }) {
  const c = canvasFor(720, 1280),
    g = c.getContext('2d')
  const type =
    window.MediaRecorder &&
    ['video/mp4;codecs=avc1.42E01F', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(x =>
      MediaRecorder.isTypeSupported(x)
    )
  if (!type || !c.captureStream) throw Error('이 기기에서는 영상 저장이 지원되지 않습니다.')
  const stream = c.captureStream(24),
    parts = []
  let rec, failed
  try {
    rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4000000 })
    rec.ondataavailable = e => {
      if (e.data.size) parts.push(e.data)
    }
    rec.onerror = () => {
      failed = Error('녹화 오류가 발생했습니다.')
    }
    const done = new Promise(resolve => (rec.onstop = resolve))
    const text = (t, x, y, size, color = '#eef5f7', w = 640) => {
      g.fillStyle = color
      g.font = 'bold ' + size + 'px sans-serif'
      g.fillText(t, x, y, w)
    }
    for (let i = 0; i <= 50; i++) {
      signal.throwIfAborted()
      if (document.hidden || failed) throw failed || Error('화면이 가려져 저장을 중단했습니다.')
      await frame(i * 2)
      signal.throwIfAborted()
      g.fillStyle = '#0d1417'
      g.fillRect(0, 0, 720, 1280)
      text(
        'FORM LAB  /  ' +
          (growth ? (demo ? '성장 기록 예시' : '성장 기록') : demo ? '비교 예시' : '동작 비교'),
        32,
        75,
        34,
        '#bdff32'
      )
      text(sides[0].data.summary.title, 32, 141, 42)
      sides.forEach((s, j) => {
        const x = 16 + 348 * j
        text(
          (j ? '현재' : '이전') + ' · ' + (s.rep.selectedIndex + 1) + '회',
          x + 10,
          219,
          30,
          j ? '#bdff32' : '#8bdcff'
        )
        const ratio = Math.min(340 / s.canvas.width, 596 / s.canvas.height),
          w = s.canvas.width * ratio,
          h = s.canvas.height * ratio
        g.drawImage(s.canvas, x + (340 - w) / 2, 243 + (596 - h) / 2, w, h)
        text(s.stamp.textContent, x + 10, 876, 26)
      })
      g.fillStyle = '#33434b'
      g.fillRect(28, 914, 664, 8)
      g.fillStyle = '#bdff32'
      g.fillRect(28, 914, (i * 664) / 50, 8)
      details.slice(0, 5).forEach((s, k) => text(s, 32, 988 + k * 49, 29))
      text('시작·전환·끝 동기화   /   2D 추정', 32, 1250, 22, '#a8bac2')
      if (!i) rec.start(500)
      await new Promise(resolve => setTimeout(resolve, i === 50 ? 450 : 78))
    }
    rec.stop()
    await Promise.race([
      done,
      new Promise((_, reject) => setTimeout(() => reject(Error('녹화 종료 시간 초과')), 7000))
    ])
    signal.throwIfAborted()
    if (failed || !parts.length) throw failed || Error('다시 시도하세요.')
    return { blob: new Blob(parts, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm' }
  } finally {
    if (rec?.state === 'recording') rec.stop()
    stream.getTracks().forEach(t => t.stop())
  }
}
