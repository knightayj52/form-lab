// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { liveModes } from './realtime.js'
import { options } from './live.js'

const catalog = [
  ['하이로우 머신', 'sport-highrow', 'high row|high rowing|하이로우|하이로|1hp503'],
  ['시티드 로우', 'row', 'seated row|low row|machine row|시티드 로우|로우 머신|로우로우'],
  ['랫풀다운', 'pulldown', 'lat pulldown|pulldown|lat pull|랫 풀다운|풀 다운|풀다운'],
  ['체스트 프레스', 'press', 'chest press|bench press|체스트 프레스|벤치 프레스'],
  ['숄더 프레스', 'overhead', 'shoulder press|overhead press|숄더 프레스|오버헤드 프레스'],
  ['레그프레스', 'squat', 'leg press|레그 프레스'],
  ['핵 스쿼트', 'squat', 'hack squat|핵 스쿼트|핵 스쿼'],
  ['레그 익스텐션', 'kneeExt', 'leg extension|레그 익스텐션|무릎 펴기'],
  ['레그 컬', 'legCurl', 'leg curl|레그 컬'],
  ['힙 쓰러스트', 'bridge', 'hip thrust|glute drive|힙 쓰러스트|힙 스러스트'],
  ['힙 어브덕션', 'outward', 'abductor|abduction|어브덕션|외전근'],
  ['힙 어덕션', 'inward', 'adductor|adduction|어덕션|내전근'],
  ['카프 레이즈', 'calf', 'calf raise|카프 레이즈'],
  ['펙 덱 플라이', 'fly', 'pec deck|pectoral fly|chest fly|펙 덱|플라이 머신'],
  ['리버스 플라이', 'open', 'reverse fly|rear delt|리버스 플라이|리어 델트'],
  ['레터럴 레이즈', 'raise', 'lateral raise|레터럴 레이즈'],
  ['암 컬', 'curl', 'biceps curl|preacher curl|arm curl|바이셉스 컬|암 컬'],
  ['트라이셉스 익스텐션', 'extend', 'triceps extension|triceps press|pushdown|트라이셉스|푸시다운'],
  ['백 익스텐션', 'hinge', 'back extension|백 익스텐션'],
  ['로터리 토르소', 'turn', 'rotary torso|로터리 토르소'],
  ['사이드 벤드', 'sidebend', 'side bend|사이드 벤드']
]
const compact = s =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]/g, '')
export function matchLabel(text) {
  const s = compact(text)
  const candidates = []
  for (const [title, mode, aliases] of catalog) {
    const match = [title, ...aliases.split('|')]
      .map(compact)
      .filter(a => s.includes(a))
      .sort((a, b) => b.length - a.length)[0]
    if (match) candidates.push({ mode, title, match })
  }
  return candidates.filter(
    x => !candidates.some(y => x !== y && y.match.includes(x.match) && x.mode !== y.mode)
  )
}
// 밝기와 색을 직접 저장하지 않고 8×8 구역의 기울기 방향별 강도만 남긴다.
export function edgeFeatures(gray) {
  const vector = Array(8 * 8 * 4).fill(0)
  for (let y = 1; y < 63; y++)
    for (let x = 1; x < 63; x++) {
      const i = y * 64 + x,
        dx = gray[i + 1] - gray[i - 1],
        dy = gray[i + 64] - gray[i - 64]
      const bin = (Math.round((4 * Math.atan2(dy, dx)) / Math.PI) + 4) % 4
      vector[(Math.floor(y / 8) * 8 + Math.floor(x / 8)) * 4 + bin] += Math.hypot(dx, dy)
    }
  const length = Math.hypot(...vector)
  if (!Number.isFinite(length) || length < 450) return null
  return vector.map(x => Math.round((1000 * x) / length))
}
export function visualChoice(vector, records) {
  if (!vector) return null
  const scored = records
    .filter(
      r =>
        r?.vector?.length === 256 &&
        Array.isArray(r.vector) &&
        r.vector.every(n => Number.isInteger(n) && n >= 0 && n <= 1000) &&
        Object.hasOwn(liveModes, r.mode) &&
        typeof r.title === 'string'
    )
    .map(r => ({ ...r, similarity: r.vector.reduce((n, x, i) => n + x * vector[i], 0) / 1e6 }))
    .sort((a, b) => b.similarity - a.similarity)
  const best = scored[0]
  return best?.similarity > 0.88 &&
    !scored.some(
      r => (r.title !== best.title || r.mode !== best.mode) && r.similarity > best.similarity - 0.06
    )
    ? { title: best.title, mode: best.mode }
    : null
}
function features(canvas) {
  const mini = document.createElement('canvas')
  mini.width = mini.height = 64
  const ctx = mini.getContext('2d')
  ctx.drawImage(canvas, 0, 0, 64, 64)
  const { data } = ctx.getImageData(0, 0, 64, 64)
  return edgeFeatures(
    Array.from({ length: 4096 }, (_, i) => (data[4 * i] + 2 * data[4 * i + 1] + data[4 * i + 2]) / 4)
  )
}
const $ = id => document.getElementById(id)
export function openEquipment({ open, modal, journal, apply }) {
  open(
    '기구 사진으로 설정',
    `<section class="journal" id="machineLab">
 <small>기구의 이름이나 모델 번호가 크게 보이게 찍어 주세요. 첫 글자 인식에는 인터넷이 필요합니다. 사진은 기기에서만 읽습니다.</small>
 <div class="twoCoach"><button class="cta" id="snapPlate">표지판 촬영</button><button id="choosePlate">사진 선택</button></div>
 <input type="file" accept="image/*" id="plateFile" hidden><input type="file" capture="environment" accept="image/*" id="plateCamera" hidden>
 <canvas hidden id="platePreview" aria-label="인식할 기구 사진"></canvas>
 <button id="plateSample">하이로우 표지판 예시 읽기</button>
 <small role="status" id="readStatus">사진 없이 기구 이름을 입력해도 됩니다.</small>
 <label>읽은 글자 또는 기구 이름<input maxlength="160" id="readName" placeholder="예 · HIGH ROW"></label>
 <div id="machineMatches"></div>
 <label>운동 이름<input id="plateTitle" maxlength="40" placeholder="예 · 하이로우 머신"></label>
 <label>분석 유형<select id="plateMode">${options(liveModes, 'auto')}</select></label>
 <label id="plateRemember" hidden><input type="checkbox" id="plateSave"> 이 기구의 윤곽 특징 기억하기</label>
 <small id="plateMemory"></small><button id="plateClear">등록한 기구 모두 지우기</button>
 <span role="alert" class="fail" id="logError"></span>
 <div class="twoCoach"><button id="usePlate">영상 분석 설정</button><button id="livePlate" class="cta">실시간 코치</button></div></section>`
  )
  const canvas = $('platePreview'),
    ctx = canvas.getContext('2d'),
    status = $('readStatus'),
    name = $('readName'),
    title = $('plateTitle'),
    mode = $('plateMode')
  let generation = 0,
    worker = null,
    vector = null,
    timeout,
    auto = true
  const alive = n => n === generation && canvas.isConnected && modal.open
  function cancel() {
    generation++
    clearTimeout(timeout)
    worker?.terminate()
    worker = null
  }
  function dispose() {
    cancel()
    canvas.width = 0
    modal.removeEventListener('close', dispose)
  }
  modal.addEventListener('close', dispose, { once: true })
  const memory = () => {
    const n = journal.machines().length
    $('plateClear').hidden = !n
    $('plateMemory').textContent = n
      ? '이 기기에 ' + n + '개 등록 · 비슷한 구도에서만 찾습니다. 원본은 저장하지 않습니다.'
      : ''
  }
  memory()
  $('plateClear').onclick = () => {
    if (confirm('이 기기에 등록된 기구 특징을 모두 지울까요?') && journal.saveMachines([])) {
      memory()
      status.textContent = '기구 특징을 삭제했습니다.'
    }
  }
  function select(x) {
    title.value = x.title
    mode.value = x.mode
  }
  function show(text, visual = null) {
    const list = matchLabel(text)
    if (visual && !list.some(x => x.mode === visual.mode && x.title === visual.title)) list.push(visual)
    if (auto) select(list.length === 1 ? list[0] : { title: '', mode: 'auto' })
    $('machineMatches').replaceChildren()
    for (const item of list) {
      const b = document.createElement('button')
      b.textContent = (item === visual ? '등록 사진 · ' : '') + item.title
      b.onclick = () => {
        auto = false
        select(item)
      }
      $('machineMatches').append(b)
    }
    status.textContent =
      list.length === 1
        ? '후보를 찾았습니다. 이름과 분석 유형을 확인하세요.'
        : list.length
          ? '여러 후보가 있습니다. 사용할 운동을 골라 주세요.'
          : '일치하는 기구가 없습니다. 이름과 움직임을 직접 정해 주세요.'
  }
  name.oninput = () => {
    cancel()
    auto = true
    show(name.value)
  }
  title.oninput = mode.onchange = () => {
    auto = false
  }
  async function read(file) {
    cancel()
    const n = generation
    auto = true
    vector = null
    name.value = ''
    select({ title: '', mode: 'auto' })
    $('machineMatches').replaceChildren()
    $('plateRemember').hidden = true
    $('plateSave').checked = false
    canvas.hidden = true
    status.textContent = '사진을 준비하고 있습니다.'
    try {
      if (file) {
        if (file.size > 24 * 1024 * 1024) throw Error()
        const pic = new Image(),
          url = URL.createObjectURL(file)
        try {
          pic.src = url
          await pic.decode()
          if (!alive(n)) return
          const scale = Math.min(2, 1500 / Math.max(pic.naturalWidth, pic.naturalHeight))
          canvas.width = Math.max(1, Math.round(pic.naturalWidth * scale))
          canvas.height = Math.max(1, Math.round(pic.naturalHeight * scale))
          ctx.drawImage(pic, 0, 0, canvas.width, canvas.height)
        } finally {
          URL.revokeObjectURL(url)
        }
        vector = features(canvas)
        $('plateRemember').hidden = !vector
      } else {
        canvas.width = 940
        canvas.height = 230
        ctx.fillStyle = '#191d20'
        ctx.fillRect(0, 0, 940, 230)
        ctx.font = 'bold 108px sans-serif'
        ctx.fillStyle = 'white'
        ctx.textAlign = 'center'
        ctx.fillText('HIGH ROW', 470, 154)
      }
    } catch {
      if (alive(n)) status.textContent = '사진을 열지 못했습니다. 24MB 이하 JPG 또는 PNG로 시도하세요.'
      return
    }
    canvas.hidden = false
    const visual = visualChoice(vector, journal.machines())
    if (visual && alive(n)) show('', visual)
    status.textContent =
      (visual ? '등록 특징과 비슷한 기구 · ' + visual.title + ' / ' : '') + '글자를 읽고 있습니다…'
    const failed = () => {
      if (!alive(n)) return
      cancel()
      status.textContent = visual
        ? '등록 특징에서 후보를 찾았습니다. 글자 인식에 실패했으니 직접 확인하세요.'
        : '글자를 읽지 못했습니다. 기구 이름이나 유형을 직접 선택하세요.'
    }
    timeout = setTimeout(failed, 50000)
    try {
      const base = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/'
      const { default: ocr } = await import(base + 'tesseract.esm.min.js')
      if (!alive(n)) return
      const engine = await ocr.createWorker(['eng', 'kor'], 1, {
        workerPath: base + 'worker.min.js',
        corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
        errorHandler: failed
      })
      if (!alive(n)) {
        engine.terminate()
        return
      }
      worker = engine
      const { data } = await engine.recognize(canvas)
      if (!alive(n)) return
      cancel()
      const text = data.text.replace(/\s+/g, ' ').trim()
      name.value = text.slice(0, 160)
      show(text, visual)
    } catch {
      failed()
    }
  }
  $('plateSample').onclick = () => read(null)
  for (const [b, input] of [
    ['snapPlate', 'plateCamera'],
    ['choosePlate', 'plateFile']
  ]) {
    $(b).onclick = () => $(input).click()
    $(input).onchange = e => {
      const f = e.target.files[0]
      e.target.value = ''
      if (f) read(f)
    }
  }
  for (const id of ['usePlate', 'livePlate'])
    $(id).onclick = () => {
      const item = { title: title.value.trim(), mode: mode.value }
      if (!item.title) {
        $('logError').textContent = '후보를 고르거나 운동 이름을 적어 주세요.'
        title.focus()
        return
      }
      if (vector && $('plateSave').checked) {
        const next = [{ ...item, vector }, ...journal.machines().filter(m => m.title !== item.title)]
        if (next.length > 30) {
          $('logError').textContent = '등록은 30개까지 가능합니다. 체크를 해제해 계속하세요.'
          return
        }
        if (!journal.saveMachines(next)) return
      }
      dispose()
      apply(item, id === 'livePlate')
    }
}
