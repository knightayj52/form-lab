// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { pairFilm } from './share.js'
import { measure, restore, nearest, good } from './engine.js'
import { metrics } from './squat.js'
import { describe, summarize, relativeWidth, torsoScale, unit } from './motion.js'
import { comparisonFrame } from './compare.js'
import { render } from './draw.js'
import { seekVideo, identity } from './media.js'
import { esc } from './views.js'
import { keyOf } from './store.js'
import { cameraOf } from './profiles.js'
import { change, dayLabel, groupLabel, observations, reportKey } from './growth.js'

export function phaseTime(rep, percent) {
  const t = Math.min(100, Math.max(0, percent)) / 50
  return t <= 1 ? rep.a + (rep.c - rep.a) * t : rep.c + (rep.e - rep.c) * (t - 1)
}
// 양쪽 영상을 같은 캔버스에 맞추되 재생 중에는 배율과 중심을 고정한다.
export function movementBox(frames, id) {
  let left = id.width,
    right = 0,
    top = id.height,
    bottom = 0
  for (const { p } of frames)
    for (const q of Object.values(p)) {
      if (!good(q)) continue
      left = Math.min(left, q.x)
      right = Math.max(right, q.x)
      top = Math.min(top, q.y)
      bottom = Math.max(bottom, q.y)
    }
  if (right <= left || top >= bottom) return null
  const margin = Math.max(bottom - top, right - left) * 0.12
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    width: Math.min(id.width, right - left + 2 * margin),
    height: Math.min(id.height, bottom - top + 2 * margin)
  }
}
export function prepareSet({ summary: s, record: r }, expected) {
  if (
    s.key !== expected.key ||
    keyOf(r.id) !== s.key ||
    reportKey(s) !== reportKey(expected) ||
    s.saved !== expected.saved
  )
    throw Error('기록이 변경되었습니다. 목록에서 다시 선택하세요.')
  const data = { ...restore(r, r.id), id: r.id }
  if (
    !data.reps.length ||
    data.reps.length !== s.reps ||
    data.exercise !== s.exercise ||
    cameraOf(data) !== cameraOf(s) ||
    (data.signal !== 'auto' && s.signal !== data.signal)
  )
    throw Error('기록과 측정 기준이 일치하지 않습니다.')
  const squat = data.exercise === 'squat'
  const resolved = squat ? null : describe(data)
  const { rows, key, base } = squat
    ? { rows: data.frames.map(f => measure(f, data.side)), key: 'knee', base: data.side }
    : resolved.key === s.signal
      ? resolved
      : describe({ ...data, signal: s.signal })
  const scale = torsoScale(data.frames)
  const stats = data.reps.map(rep => {
    const item = squat ? metrics(rows, rep) : summarize(rows, rep, key)
    const at = t => rows[nearest(rows, t)]
    const start = at(rep.a),
      peak = at(rep.c)
    const sign =
      [start[key], peak[key]].every(Number.isFinite) &&
      Math.abs(start.t - rep.a) < 0.135 &&
      Math.abs(peak.t - rep.c) < 0.135
        ? Math.sign(peak[key] - start[key])
        : 0
    const range = unit(key) === 'px' ? relativeWidth(item.rom, scale) : item.rom
    return { ...item, sign, range, base }
  })
  return { record: r, summary: s, stats, key, base, crop: movementBox(r.frames, r.id) }
}
export function repChanges(a, b, key) {
  if (a.arm !== b.arm || a.arm === '미확인')
    return ['사용한 팔이 다르거나 확인되지 않습니다. 같은 팔의 반복을 선택해 주세요.']
  if (a.sign * b.sign < 0) return ['기준점까지 움직인 방향이 다릅니다. 같은 구간인지 확인해 주세요.']
  const result = ['전체 시간 ' + change(a.total, b.total, '초', 2)]
  if (key === 'manual') return result
  result.push('시작 → 전환 ' + change(a.down, b.down, '초', 2))
  if (a.hold || b.hold) result.push('전환 구간 ' + change(a.hold, b.hold, '초', 2))
  result.push('복귀 시간 ' + change(a.up, b.up, '초', 2))
  const relative = unit(key) === 'px'
  if (a.base !== b.base && !['pull', 'handGap', 'legGap', 'cross'].includes(key))
    result.push('측정한 쪽이 달라 범위 비교를 보류합니다.')
  else result.push((relative ? '이동 폭 ' : '가동범위 ') + change(a.range, b.range, relative ? '%' : '°'))
  return result
}

function release(video) {
  if (!video) return
  URL.revokeObjectURL(video.src)
  video.removeAttribute('src')
  video.load()
}
async function original(file, record, signal) {
  const v = document.createElement('video')
  v.muted = true
  v.playsInline = true
  v.preload = 'auto'
  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(fail, 12000)
      function finish() {
        clearTimeout(timeout)
        signal.removeEventListener('abort', fail)
        v.onloadedmetadata = v.onerror = null
      }
      function fail() {
        finish()
        reject(Error('영상을 열 수 없습니다. 원본 MP4를 확인하세요.'))
      }
      signal.addEventListener('abort', fail, { once: true })
      v.onloadedmetadata = () => {
        finish()
        resolve()
      }
      v.onerror = fail
      v.src = URL.createObjectURL(file)
    })
    restore(record, await identity(file, v))
    signal.throwIfAborted()
    return v
  } catch (err) {
    release(v)
    throw err
  }
}

export function compareSessions({ list, open, modal, snapshot, active, demo = false, selected }) {
  if (list.length < 2) {
    open(
      '이전 영상과 비교',
      '<p>운동 이름·움직임 유형·촬영 방향·측정 기준이 같은 서로 다른 영상에 반복 구간이 있어야 합니다. 다음 세트를 같은 설정으로 분석해 주세요.</p>'
    )
    return
  }
  const options = list
    .map(
      (s, i) =>
        '<option value="' +
        i +
        '">' +
        dayLabel(s.when) +
        ' · ' +
        esc(s.name) +
        ' · ' +
        (i + 1) +
        '번째</option>'
    )
    .join('')
  const columns = ['이전', '현재']
    .map(
      (name, i) =>
        '<div class="pairSide"><strong>' +
        name +
        '</strong><select aria-label="' +
        name +
        ' 기록">' +
        options +
        '</select><canvas aria-label="' +
        name +
        ' 동작"></canvas><small class="stamp"></small><select aria-label="' +
        name +
        ' 반복"></select>' +
        (demo
          ? ''
          : '<button class="wide">원본 연결</button><input type="file" accept="video/*" hidden><small class="fileState" role="status"></small>') +
        '</div>'
    )
    .join('')
  open(
    '이전·현재 영상 비교',
    '<div class="pair"><small>' +
      (demo ? '예시 · ' : '') +
      esc(groupLabel(list[0])) +
      '</small><div class="pairGrid">' +
      columns +
      '</div><input type="range" min="0" max="100" value="0" aria-label="두 동작 진행률"><div class="pairControls"><button data-at="0">시작</button><button data-at="50">전환</button><button data-at="100">끝</button><button class="cta" id="pairPlay">함께 재생</button></div><label class="pairFit"><input type="checkbox" checked>동작에 맞춰 확대</label><small role="status" id="pairStatus"></small><label>영상 유형<select id="pairStyle"><option value="pair">이전·현재 비교</option><option value="growth">성장 기록 · 날짜와 세트 변화</option></select></label><button class="wide" id="savePair">비교 영상 저장 · 9:16</button><a class="green" hidden id="pairDownload">비교 영상 내려받기</a><div class="reportChange" id="pairChanges"></div><div class="reportNotes" id="pairNotes"></div><small>두 반복의 시작·전환점·끝을 맞춰 재생합니다. 시간은 원본 기준입니다. 이동 폭은 몸통 길이를 100%로 봅니다. 같은 방향과 중량에서 비교하세요. ' +
      (demo
        ? '모의 관절로 만든 예시입니다.'
        : '원본을 연결하면 관절 아래에 영상이 표시됩니다. 이 창을 닫으면 연결이 해제됩니다.') +
      '</small></div>'
  )
  modal.classList.add('past')
  const root = modal.querySelector('.pair'),
    slider = root.querySelector('input[type=range]'),
    play = root.querySelector('#pairPlay'),
    status = root.querySelector('#pairStatus')
  const fit = root.querySelector('.pairFit input')
  const sides = [...root.querySelectorAll('.pairSide')].map(el => {
    const [set, rep] = el.querySelectorAll('select')
    return {
      set,
      rep,
      canvas: el.querySelector('canvas'),
      stamp: el.querySelector('.stamp'),
      button: el.querySelector('button'),
      file: el.querySelector('input'),
      info: el.querySelector('.fileState')
    }
  })
  const save = root.querySelector('#savePair'),
    link = root.querySelector('#pairDownload')
  let exporting = null
  function discard() {
    if (!link.hidden) URL.revokeObjectURL(link.href)
    link.hidden = true
    link.removeAttribute('href')
  }
  let closed = false,
    playing = false,
    timer,
    seek
  const latest = list.findIndex(s => s.key === selected)
  sides[1].set.selectedIndex = latest > 0 ? latest : list.length - 1
  sides[0].set.selectedIndex = latest === 0 ? 0 : sides[1].set.selectedIndex - 1
  const chosen = s => s.data.stats[s.rep.selectedIndex]
  const ready = () => !closed && sides.every(s => s.data)
  function stop() {
    playing = false
    clearTimeout(timer)
    play.textContent = '함께 재생'
  }
  function reset(s) {
    s.task?.abort()
    release(s.video)
    s.video = s.data = null
    s.rep.replaceChildren()
    s.canvas.width = s.canvas.width
    s.stamp.textContent = '불러오는 중…'
    if (s.button) {
      s.button.disabled = true
      s.button.textContent = '원본 연결'
      s.info.textContent = ''
    }
  }
  async function paint(film = false) {
    if (!ready()) return
    seek?.abort()
    const task = (seek = new AbortController())
    const times = sides.map(s => phaseTime(chosen(s), +slider.value))
    try {
      await Promise.all(sides.map((s, i) => s.video && seekVideo(s.video, times[i], task.signal)))
      task.signal.throwIfAborted()
      sides.forEach((s, i) => {
        const { record, key, base } = s.data,
          rep = chosen(s),
          frame = comparisonFrame(record.frames, times[i])
        const side = rep.arm === '오른팔' ? 1 : rep.arm === '왼팔' ? 0 : base
        render(s.canvas, s.video, frame, record.frames, {
          rect: film ? { width: 170, height: 298 } : undefined,
          dimensions: record.id,
          crop: fit.checked ? s.data.crop : null,
          pointsOnly: true,
          overlay: true,
          side,
          key,
          exercise: record.exercise,
          coaching: true,
          rep,
          scale: 1.15
        })
        s.stamp.textContent =
          times[i].toFixed(2) + '초 · ' + (frame ? (s.video ? '원본' : '관절') : '좌표 없음')
      })
      status.textContent = slider.value + '% · 시작과 전환점, 끝을 맞춘 재생'
      if (playing) {
        if (+slider.value >= 100) stop()
        else
          timer = setTimeout(() => {
            slider.value = +slider.value + 2
            paint()
          }, 80)
      }
    } catch (err) {
      if (film) throw err
      if (task.signal.aborted) return
      stop()
      status.textContent = err.message
    }
  }
  async function connect(s, file) {
    if (!file || !s.data) return
    stop()
    const signal = s.task.signal
    s.button.disabled = true
    s.info.textContent = '원본 확인 중…'
    try {
      const video = await original(file, s.data.record, signal)
      if (signal.aborted) {
        release(video)
        return
      }
      release(s.video)
      discard()
      s.video = video
      s.button.textContent = '원본 해제'
      s.info.textContent = file.name
      stop()
      paint()
    } catch (err) {
      if (!signal.aborted) s.info.textContent = err.message
    } finally {
      if (!signal.aborted) s.button.disabled = false
    }
  }
  const paragraphs = lines => lines.map(line => '<p>' + esc(line) + '</p>').join('')
  function refresh() {
    discard()
    stop()
    if (!ready()) return
    save.disabled = play.disabled = slider.disabled = false
    const [a, b] = sides.map(chosen)
    root.querySelector('#pairChanges').innerHTML =
      '<h3>선택한 반복의 차이</h3>' + paragraphs(repChanges(a, b, sides[0].data.key))
    const summaries = sides.map(s => s.data.summary)
    root.querySelector('#pairNotes').innerHTML =
      '<h3>두 세트의 피드백</h3>' + paragraphs(observations(summaries))
    paint()
  }
  async function load(s) {
    stop()
    seek?.abort()
    reset(s)
    discard()
    save.disabled = play.disabled = slider.disabled = true
    root.querySelector('#pairChanges').textContent = ''
    root.querySelector('#pairNotes').textContent = ''
    const summary = list[s.set.selectedIndex]
    const task = (s.task = new AbortController())
    try {
      const result = await snapshot(summary.key)
      if (task.signal.aborted) return
      if (!result) throw Error('관절 기록이 없습니다. 같은 영상을 다시 분석하세요.')
      s.data = prepareSet(result, summary)
      s.data.stats.forEach((r, i) =>
        s.rep.add(new Option(i + 1 + '회차 ' + (r.arm || '') + ' · ' + r.total.toFixed(2) + '초', i))
      )
      if (s.button) s.button.disabled = false
      refresh()
      if (active?.key === summary.key && active.file) connect(s, active.file)
    } catch (err) {
      if (!task.signal.aborted) s.stamp.textContent = err.message
    }
  }
  function restrict() {
    sides.forEach((s, i) =>
      [...s.set.options].forEach(
        (o, j) => (o.disabled = i ? j <= sides[0].set.selectedIndex : j >= sides[1].set.selectedIndex)
      )
    )
  }
  restrict()
  for (const s of sides) {
    s.set.onchange = () => {
      restrict()
      load(s)
    }
    s.rep.onchange = refresh
    if (s.button) {
      s.button.onclick = () => {
        if (!s.video) return s.file.click()
        stop()
        seek?.abort()
        release(s.video)
        discard()
        s.video = null
        s.info.textContent = ''
        s.button.textContent = '원본 연결'
        paint()
      }
      s.file.onchange = () => {
        connect(s, s.file.files[0])
        s.file.value = ''
      }
    }
    load(s)
  }
  fit.onchange = () => {
    discard()
    stop()
    paint()
  }
  slider.oninput = () => {
    stop()
    paint()
  }
  root.querySelectorAll('[data-at]').forEach(
    b =>
      (b.onclick = () => {
        slider.value = b.dataset.at
        slider.oninput()
      })
  )
  play.onclick = () => {
    if (playing) return stop()
    if (+slider.value >= 100) slider.value = 0
    playing = true
    play.textContent = '일시 정지'
    paint()
  }
  const filmStyle = root.querySelector('#pairStyle')
  filmStyle.onchange = discard
  save.onclick = async () => {
    if (exporting) {
      exporting.abort()
      seek?.abort()
      return
    }
    if (!ready() || sides.some(s => s.button?.disabled)) {
      status.textContent = '원본 확인이 끝난 후 다시 시도하세요.'
      return
    }
    stop()
    discard()
    const previous = slider.value
    const controls = [...root.querySelectorAll('input,button,select')].filter(b => b !== save && !b.disabled)
    controls.forEach(b => (b.disabled = true))
    const ctl = (exporting = new AbortController())
    const cancel = () => {
      if (document.hidden) {
        ctl.abort()
        seek?.abort()
      }
    }
    document.addEventListener('visibilitychange', cancel)
    let message
    try {
      const [a, b] = sides.map(s => s.data.summary)
      const growth = filmStyle.value === 'growth'
      const result = await pairFilm({
        growth,

        sides,
        demo,
        signal: ctl.signal,
        details: growth
          ? [
              dayLabel(a.when) + ' → ' + dayLabel(b.when),
              '세트 반복 수 ' + a.reps + '회 → ' + b.reps + '회',
              ...repChanges(...sides.map(chosen), sides[0].data.key).slice(0, 1),
              ...observations([a, b]).slice(0, 2)
            ]
          : repChanges(...sides.map(chosen), sides[0].data.key),
        frame: async p => {
          slider.value = p
          save.textContent = '저장 중 ' + p + '% · 취소'
          await paint(true)
        }
      })
      if (closed) return
      link.href = URL.createObjectURL(result.blob)
      link.download = 'FORM-LAB-compare.' + result.ext
      link.hidden = false
      message = '무음 비교 영상이 준비되었습니다.'
    } catch (e) {
      message = ctl.signal.aborted ? '저장을 취소했습니다.' : e.message
    } finally {
      document.removeEventListener('visibilitychange', cancel)
      exporting = null
      if (!closed) {
        save.textContent = '비교 영상 저장 · 9:16'
        slider.value = previous
        await paint()
        controls.forEach(b => (b.disabled = false))
        status.textContent = message
      }
    }
  }
  const resize = () => {
    if (exporting) return
    stop()
    paint()
  }
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', stop)
  modal.addEventListener(
    'close',
    () => {
      closed = true
      exporting?.abort()
      discard()
      stop()
      seek?.abort()
      sides.forEach(reset)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', stop)
      modal.classList.remove('past')
    },
    { once: true }
  )
}
