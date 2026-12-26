// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { avg, clamp, nearest, sideOf, measure, restore, validRep, note } from './engine.js'
import { detect, metrics } from './squat.js'
import { openComparison } from './compare.js'
import { timings, analyze, identity } from './media.js'
import { icon, fmt, demoFrame, render, chart } from './draw.js'
import { coach } from './coach.js'
import { guideHtml, findingsHtml, historyGroups, historyPanel, groupKey, trendText, esc } from './views.js'
import { keyOf, saveSession, listSessions, loadSession, deleteSession } from './store.js'
const $ = id => document.getElementById(id),
  put = (id, txt) => ($(id).textContent = txt),
  html = (id, txt) => ($(id).innerHTML = txt)
const click = (id, fn) => ($(id).onclick = fn),
  on = (id, state) => $(id).classList.toggle('on', state)
const secs = x => fmt(x, 2, '초'),
  num = x => fmt(x, 2, ''),
  px = x => fmt(relativeWidth(x, scale), 0, '%')
const keys = ['a', 'b', 'c', 'd', 'e']
const explain =
  '무릎은 고관절–무릎–발목, 고관절은 어깨–고관절–무릎, 발목은 무릎–발목–발끝의 화면상 내각입니다. 몸통은 어깨와 고관절을 잇는 선이 수직선과 이루는 각도입니다. 가동범위는 반복 중 무릎 최대 내각과 최소 내각의 차입니다. 픽셀 위치는 위에서 아래로 커집니다. MediaPipe 가시성 0.6 미만 또는 MoveNet 신뢰도 0.35 미만은 계산에서 제외합니다. 스페이스로 재생·정지, 좌우 방향키로 한 프레임씩 이동합니다.'
put('explain', explain)
put('warning', note)
document.querySelectorAll('[data-i]').forEach(b => b.insertAdjacentHTML('afterbegin', icon(b.dataset.i)))
let timer
function toast(s) {
  clearTimeout(timer)
  put('toast', s)
  $('toast').hidden = false
  timer = setTimeout(() => ($('toast').hidden = true), 4500)
}
const modal = $('modal')
function open(title, body, dual = false) {
  pause()
  modal.classList.toggle('dual', dual)
  put('modalTitle', title)
  html('body', body)
  modal.showModal()
}
click('close', () => modal.close())
modal.onclose = () => {
  html('body', '')
  if (!$('work').hidden) draw()
}
function help() {
  open(
    '운동 영상 촬영 가이드',
    '<h3>' +
      profiles[$('sport').value][0] +
      '</h3><p>' +
      hint($('sport').value) +
      '</p><h3>올바른 자세</h3>' +
      guideHtml($('sport').value) +
      '<p>카메라를 고정하고 준비와 복귀를 포함하세요. 한 명의 전신이 잘 보이는 H.264 MP4를 권장합니다. 최대 180초 구간을 초당 약 8~12회 분석합니다.</p><button class="cta wide" id="choose">영상 선택</button>'
  )
  click('choose', choose)
}
click('guide', help)
click('settings', () => {
  open(
    '설정 및 도움말',
    '<h3>프레임 간격 설정</h3><p>표시 시간표가 없는 영상에서만 근사 탐색에 사용합니다.</p><label>추정 FPS <input type="number" min="1" max="240" id="fps" value="' +
      fps +
      '"></label><p>' +
      $('explain').textContent +
      '</p><p>' +
      note +
      '</p><small>FORM LAB v0.7.1 · 로그인 없이 기기에서 처리됩니다. 분석 결과는 이 기기에만 저장됩니다.<br>© 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지</small>'
  )
  $('fps').onchange = e => {
    fps = clamp(+e.target.value || 25, 1, 240)
    e.target.value = fps
    if (state) updateAccuracy()
  }
})
let state = null,
  v = null,
  pts = null,
  url = '',
  time = 0,
  playing = false,
  loop = false,
  segment = null,
  mode = '',
  anchor = null,
  zoom = false,
  overlay = true,
  inverse,
  selected = 0,
  history = [],
  rows = [],
  stats = [],
  issues = [],
  fps = 25,
  tickId = 0,
  last = 0,
  preview = null,
  busy = false,
  report = { findings: [], counts: { good: 0, warn: 0, info: 0 }, note: '' }, // 자세 피드백
  sessions = [], // 이 기기에 저장된 기록 요약
  pending = null, // 곧 저장할 기록
  saveTimer = 0
import { profiles, signals } from './profiles.js'
import { describe, cycles, summarize, motionRow, unit, torsoScale, relativeWidth } from './motion.js'
import { recordVideo } from './movie.js'
let scale = null,
  key = 'knee',
  base = 0
const front = () => state?.exercise === 'frontSquat'
const squat = () => state?.exercise === 'squat',
  high = () => state?.exercise === 'highrow'
const phaseNames = () =>
  squat() || front()
    ? ['준비', '하강', '최저점', '상승', '기립']
    : high()
      ? ['준비', '당김', '당김 끝', '복귀', '완료']
      : ['시작', '진행', '기준점', '후반', '종료']
const hint = k =>
  k === 'frontSquat'
    ? '정면에서 양쪽 무릎과 발목이 모두 보이게 촬영하세요.'
    : k === 'squat'
      ? '측면에서 전신과 발끝이 보이게 촬영하세요.'
      : k === 'highrow'
        ? '한 팔씩 또는 양팔로 당기는 동작을 분석합니다. 양손목과 어깨를 화면에 담으세요.'
        : k === 'hold'
          ? '유지 시간과 관절 움직임을 확인하고 원하는 구간을 표시하세요.'
          : '관절과 이동 방향을 선택하거나 자동 분석을 사용하세요.'
for (const id of ['sport', 'exercise'])
  for (const [k, [label]] of Object.entries(profiles)) $(id).add(new Option(label, k))
for (const [k, label] of Object.entries(signals)) $('signal').add(new Option(label, k))
$('sport').onchange = () => {
  put('hint', hint($('sport').value))
  put('guideTitle', profiles[$('sport').value][0] + ' · 올바른 자세')
  html('guideBody', guideHtml($('sport').value))
}
$('sport').onchange()
const config = exercise => ({
  exercise,
  signal: profiles[exercise][1],
  direction: profiles[exercise][2],
  autoSide: !['highrow', 'squat', 'frontSquat'].includes(exercise),
  customName: ''
})
const metricName = () => (high() ? '손목 세로' : signals[key])
const valueText = n => (unit(key) === 'px' ? px(n) : fmt(n))
const defaultJoint = () =>
  squat()
    ? 25 + base
    : high()
      ? 15
      : ({ knee: 25, hip: 23, y: 23, footY: 27, footX: 27, trunk: 11, chest: 11, shoulder: 13 }[key] || 15) +
        base
const getTitle = () => state.customName.trim() || profiles[state.exercise][0]
const generic = () => !squat() && !high() && !front()
$('metric').add(new Option('무릎 간격 / 발목 간격 %', 'spacing'))
function sync() {
  $('exercise').value = state.exercise
  $('customName').hidden = !['custom', 'hold'].includes(state.exercise)
  $('customName').value = state.customName
  $('signalBox').hidden = !generic()
  $('dirBox').hidden = $('autoBox').hidden = !generic() || state.signal === 'manual'
  $('autoSide').checked = state.autoSide
  $('direction').value = state.direction
  $('signal').value = state.signal
  put('workTitle', getTitle())
  for (const option of $('metric').options)
    option.hidden = front()
      ? !['spacing', 'y'].includes(option.value)
      : option.value === 'spacing'
        ? true
        : option.value === 'pull'
          ? !high()
          : squat() &&
            ['left', 'right', 'wristY', 'elbow', 'wristX', 'footY', 'footX', 'chest', 'shoulder'].includes(
              option.value
            )
  put(
    'configHelp',
    hint(state.exercise) +
      (generic()
        ? ' 세로 좌표는 아래로, 가로 좌표는 오른쪽으로 커집니다. 반복이 없으면 직접 표시를 선택하세요.'
        : '')
  )
  put(
    'explain',
    front()
      ? '양쪽 골반의 평균 높이로 반복을 나눕니다. 정면 무릎 간격은 발목 간격을 100%로 환산합니다. 시작에 비해 15%p 이상 좁아지고 100% 미만인 장면을 참고로 표시합니다.'
      : squat()
        ? explain
        : '팔꿈치는 어깨–팔꿈치–손목, 어깨는 고관절–어깨–팔꿈치의 화면상 내각입니다. 손목이 겹치거나 팔이 짧게 투영되면 팔꿈치 각도를 숨깁니다. 몸통은 어깨와 고관절을 잇는 선의 수직선 대비 기울기입니다. ' +
          (high()
            ? '위쪽 손목의 세로 좌표로 당김과 복귀를 검출하고, 좌우 손목 이동 폭으로 사용한 팔을 추정합니다. '
            : '') +
          '이동 폭은 분석 구간의 최댓값과 최솟값의 차이입니다. 몸통 변화는 기울기의 10~90 백분위 차이입니다. 낮은 신뢰도는 수치에서 제외합니다. 스페이스로 재생하고 방향키로 프레임을 이동하세요.'
  )
  put(
    'explain',
    $('explain').textContent +
      ' 이동 폭과 하강량은 화면에서 어깨와 고관절 사이의 대표 길이를 100%로 봅니다. 촬영 방향과 원근에 따라 차이가 납니다. 그래프의 원본 위치는 픽셀 단위입니다.'
  )
  $('trace').checked = !squat()
  $('joint').value = squat() ? '26' : '15'
  $('metric').value = front()
    ? 'spacing'
    : squat()
      ? 'knee'
      : state.signal === 'manual'
        ? 'trunk'
        : state.signal === 'auto'
          ? 'elbow'
          : state.signal
  $('player').classList.toggle('portrait', state.id.height > state.id.width)
}
function compute() {
  if (squat()) {
    base = state.side
    key = 'knee'
    rows = state.frames.map(f => measure(f, base))
    return detect(rows)
  }
  const d = describe(state)
  rows = d.rows
  key = d.key
  base = d.base
  return cycles(rows, key, state.direction, state.id.height)
}
function recalculate() {
  state.reps = compute().reps
  selected = 0
  segment = null
  loop = false
  $('metric').value = front() ? 'spacing' : key === 'manual' ? 'trunk' : key
  $('joint').value = String(defaultJoint())
}
function configure(changes) {
  if (
    state.reps.length &&
    !confirm('현재 좌표로 반복 구간을 다시 계산합니다. 수정한 경계는 실행 취소로 복원할 수 있습니다.')
  )
    return sync()
  pause()
  checkpoint()
  Object.assign(state, changes)
  sync()
  recalculate()
  refresh()
}
$('exercise').onchange = e => configure(config(e.target.value))
$('customName').oninput = e => {
  state.customName = e.target.value
  put('workTitle', getTitle())
  if (state.frames.length) persist(summaryOf())
}
$('signal').onchange = e => configure({ signal: e.target.value, direction: 0 })
$('direction').onchange = e => configure({ direction: +e.target.value })
$('autoSide').onchange = e => configure({ autoSide: e.target.checked })
function active(t) {
  const i = stats.findIndex(r => t >= r.a && t <= r.e),
    r = stats[i]
  const side = high() && r?.arm === '오른팔' ? 1 : high() && r?.arm === '왼팔' ? 0 : base
  const labels = phaseNames()
  const phase = r
    ? i +
      1 +
      '회 ' +
      (r.arm || '') +
      ' · ' +
      labels[
        Math.abs(t - r.a) < 0.03
          ? 0
          : Math.abs(t - r.e) < 0.03
            ? 4
            : Math.abs(t - r.c) < 0.1 || (t >= r.b && t <= r.d)
              ? 2
              : t < r.b
                ? 1
                : 3
      ]
    : ''
  return { side, phase, r }
}
function details(r) {
  return (
    (r.arm ? r.arm + ' · ' : '') +
    (key === 'manual' ? '구간 길이 ' + secs(r.total) : metricName() + ' 변화 폭 ' + valueText(r.rom)) +
    (front() ? '' : '<br>몸통 기울기 변화 ' + fmt(r.sway)) +
    ' · 전체 ' +
    secs(r.total)
  )
}
function motionSummary() {
  if (!rows.length) return '<h3>분석 준비</h3><p>' + hint(state.exercise) + '</p>'
  const count = arm => stats.filter(r => r.arm === arm).length
  const groups = ['왼팔', '오른팔', '양팔', '미확인']
    .filter(count)
    .map(a => {
      const rs = stats.filter(r => r.arm === a)
      return a + ' ' + rs.length + '회'
    })
    .join(' · ')
  const firstLast = high()
    ? ['왼팔', '오른팔', '양팔']
        .map(a => {
          const ids = stats.flatMap((r, i) => (r.arm === a ? [i] : []))
          return ids.length > 1
            ? '<button data-pair="' + ids[0] + ',' + ids.at(-1) + '">' + a + ' 첫 회와 마지막 회</button>'
            : ''
        })
        .join('')
    : ''
  const manual = key === 'manual'
  const cells = [
    ['분석 구간', secs(state.hi - state.lo)],
    [manual ? '표시 구간' : '검출 반복', stats.length + (manual ? '개' : '회')],
    ['평균 시간', secs(avg(stats.map(r => r.total)))],
    manual
      ? ['관절 표본', rows.length + '개']
      : ['평균 변화 폭', valueText(avg(stats.map(r => r.rom).filter(Number.isFinite)))]
  ]
  return (
    '<h3>세트 요약</h3><div class="stats">' +
    cells.map(([a, b]) => '<div><small>' + a + '</small><b>' + b + '</b></div>').join('') +
    '</div><p class="green">' +
    (front()
      ? '정면 · 양쪽 골반 기준'
      : high()
        ? groups
        : manual
          ? '직접 표시'
          : (base ? '오른쪽' : '왼쪽') + ' 기준') +
    '</p><small>' +
    metricName() +
    ' · ' +
    (state.method === 'MoveNet CPU' ? 'MoveNet CPU' : 'MediaPipe') +
    '<br>' +
    (unit(key) === 'px'
      ? scale
        ? '몸통 길이 = 100% · '
        : '몸통이 가려져 이동 폭을 계산하지 못했습니다. '
      : '') +
    (high()
      ? '가까이 겹친 손목은 팔꿈치 각도 비교에서 제외합니다.'
      : manual
        ? '반복 없이 관절과 시간을 확인할 수 있습니다.'
        : '자동 구간을 확인하고 필요하면 기준을 바꿔 보세요.') +
    '</small>' +
    (firstLast ? '<div class="row">' + firstLast + '</div>' : '')
  )
}
function motionFeedback(a, b) {
  if (!rows.length) return '분석할 구간을 정하고 분석 시작을 누르세요.'
  if (!a)
    return key === 'manual'
      ? '재생 위치를 정하고 ＋ 추가로 시작·끝 시각을 지정하세요.'
      : '영상에서 관절이 보이는지 확인하세요. 반복 검출이 어려우면 구간을 직접 추가하세요.'
  if (!b || a === b) return '구간 길이는 ' + secs(a.total) + '입니다. 단계 버튼으로 장면을 확인하세요.'
  const diff = '두 구간의 소요 시간은 ' + secs(a.total) + ', ' + secs(b.total) + '입니다.'
  if (key === 'manual') return diff
  if (high() && a.arm !== b.arm)
    return diff + ' 서로 다른 팔은 원근 차이가 있습니다. 같은 팔의 첫 회와 마지막 회를 선택해 비교하세요.'
  return (
    diff +
    ' ' +
    (a.rom == null || b.rom == null || (unit(key) === 'px' && !scale)
      ? '가림으로 변화 폭 비교를 보류합니다.'
      : metricName() + ' 변화 폭은 ' + valueText(a.rom) + '에서 ' + valueText(b.rom) + '로 바뀌었습니다.')
  )
}

const current = () => (state?.frames.length ? state.frames[nearest(state.frames, time)] : null)
function view(name) {
  pause()
  $('home').hidden = name !== 'home'
  $('work').hidden = name !== 'work'
  for (const n of ['home', 'work']) $(n + 'Nav').classList.toggle('active', name === n)
  $('resume').hidden = !state
  window.scrollTo(0, 0)
  if (name === 'work') refresh()
}
click('homeNav', () => view('home'))
click('brand', () => view('home'))
click('back', () => view('work'))
click('workNav', () => (state ? view('work') : choose()))
function choose() {
  modal.close()
  $('file').click()
}
click('upload', choose)
click('change', choose)
$('file').onchange = e => {
  load(e.target.files[0])
  e.target.value = ''
}
$('drop').ondragover = e => e.preventDefault()
$('drop').ondrop = e => {
  e.preventDefault()
  load(e.dataTransfer.files[0])
}
function reset(data, video, table, src) {
  pause()
  if (url) URL.revokeObjectURL(url)
  state = { ...config(video ? $('sport').value : 'squat'), ...data }
  v = video
  pts = table
  url = src
  time = 0
  selected = 0
  history = []
  zoom = loop = false
  overlay = true
  anchor = segment = null
  mode = ''
  preview = null
  $('tools').open = false
  $('metric').value = 'knee'
  $('side').value = state.side
  $('scrub').max = state.id.duration
  put('filename', state.name)
  $('setup').hidden = !v
  $('lo').value = state.lo
  $('hi').value = state.hi
  put('anchorText', '여러 명이면 시작 장면에서 운동자의 몸통을 눌러 주세요.')
  if (v) {
    v.onseeked = () => {
      if (!busy) draw()
    }
    v.onended = () => {
      if (!loop) {
        time = v.duration
        pause()
        draw()
      }
    }
  }
  sync()
  updateAccuracy()
  view('work')
}
function updateAccuracy() {
  put('accuracy', pts ? '영상 표시 시각 사용' : '근사 탐색 · ' + fps + 'fps')
}
function replaceOK() {
  return !state?.frames.length || confirm('현재 분석 화면을 닫고 교체합니다. 계속할까요?')
}
async function load(file) {
  if (!file || busy || !replaceOK()) return
  busy = true
  pause()
  const video = document.createElement('video'),
    src = URL.createObjectURL(file)
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  try {
    await new Promise((ok, no) => {
      const timeout = setTimeout(no, 18000)
      video.onloadeddata = () => {
        clearTimeout(timeout)
        ok()
      }
      video.onerror = () => {
        clearTimeout(timeout)
        no()
      }
      video.src = src
      video.load()
    })
    if (!isFinite(video.duration) || video.duration < 0.1 || !video.videoWidth) throw Error()
    const table = await timings(file, video.duration).catch(() => null)
    const id = await identity(file, video)
    await flush()
    reset(
      {
        name: file.name,
        when: file.lastModified || Date.now(),
        id,
        lo: 0,
        hi: Math.min(180, id.duration),
        frames: [],
        reps: [],
        side: 0
      },
      video,
      table,
      src
    )
    // 같은 영상을 전에 분석했다면 저장해 둔 결과를 바로 이어서 보여 준다.
    const earlier = await loadSession(keyOf(id)).catch(() => null)
    if (earlier) {
      try {
        applyRecord(restore(earlier, id))
        toast('이 영상의 이전 분석을 불러왔습니다.')
      } catch {
        /* 형식이 맞지 않는 옛 기록은 무시하고 새로 분석한다. */
      }
    }
  } catch {
    URL.revokeObjectURL(src)
    toast('영상을 열지 못했습니다. 길이와 용량을 줄이거나 H.264 MP4로 변환해 다시 시도하세요.')
  } finally {
    busy = false
  }
}
click('demo', () => {
  if (!replaceOK()) return
  const frames = Array.from({ length: 175 }, (_, i) => demoFrame(i / 12))
  reset(
    {
      id: { duration: 14.5, width: 960, height: 540, size: 0, digest: 'synthetic-04' },
      name: '예시 체험 · 모의 관절 데이터',
      lo: 0,
      hi: 14.5,
      side: 1,
      frames,
      reps: detect(frames.map(f => measure(f, 1))).reps
    },
    null,
    null,
    ''
  )
  jump(state.reps[0].c)
})
function pause() {
  playing = false
  v?.pause()
  cancelAnimationFrame(tickId)
  html('play', icon('play'))
  $('play').ariaLabel = '재생'
}
function jump(t, keep = false) {
  pause()
  mode = ''
  if (!keep) segment = null
  time = clamp(t, 0, state.id.duration)
  if (v) v.currentTime = Math.min(time, v.duration - 0.0001)
  draw()
}
async function play() {
  if (playing) return pause()
  mode = ''
  let a, b
  try {
    ;[a, b] = segment || (loop && v ? bounds() : [0, state.id.duration])
  } catch (e) {
    return toast(e.message)
  }
  if (time >= b - 0.001 || time < a) jump(a, true)
  playing = true
  html('play', icon('pause'))
  $('play').ariaLabel = '일시정지'
  if (v) {
    try {
      v.playbackRate = +$('rate').value
      await v.play()
    } catch {
      if (playing) toast('재생 속도를 변경하거나 MP4로 변환해 주세요.')
      return pause()
    }
  }
  last = performance.now()
  function tick(now) {
    if (!playing) return
    time = v ? v.currentTime : time + (now - last) * 0.001 * +$('rate').value
    last = now
    if (time >= b - 0.0001 || v?.ended) {
      if (loop) {
        time = a
        if (v) {
          v.currentTime = a
          v.play().catch(pause)
        }
      } else {
        jump(b, true)
        return
      }
    }
    draw()
    tickId = requestAnimationFrame(tick)
  }
  if (playing) tickId = requestAnimationFrame(tick)
}
click('play', play)
$('rate').onchange = () => {
  if (playing) {
    pause()
    play()
  }
}
function step(n) {
  if (pts) {
    const i = nearest(pts, time, x => x)
    jump(pts[clamp(i + n, 0, pts.length - 1)] + 0.00001)
  } else jump(time + n / (v ? fps : 12))
}
click('prev', () => step(-1))
click('next', () => step(1))
$('scrub').oninput = e => jump(+e.target.value)
click('loop', () => {
  pause()
  loop = !loop
  if (!loop) segment = null
  draw()
})
click('zoom', () => {
  zoom = !zoom
  draw()
})
click('overlay', () => {
  overlay = !overlay
  draw()
})
click('full', async () => {
  const player = $('player')
  if (document.fullscreenElement) return document.exitFullscreen()
  if (player.classList.contains('expanded')) return player.classList.remove('expanded')
  try {
    await player.requestFullscreen()
  } catch {
    player.classList.add('expanded')
  }
})
document.addEventListener('keydown', e => {
  if (!state || busy || $('work').hidden || modal.open || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName))
    return
  if (e.key === 'Escape') $('player').classList.remove('expanded')
  if (['ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
    if (e.key === ' ' && e.target.matches('button:focus-visible')) return
    e.preventDefault()
    e.key === ' ' ? play() : step(e.key === 'ArrowLeft' ? -1 : 1)
  }
})
function options() {
  const { side } = active(time)
  return {
    side,
    exercise: state.exercise,
    key,
    zoom,
    overlay,
    lines: $('lines').checked,
    trace: $('trace').checked,
    joint: high() && +$('joint').value === 15 && side === 1 ? 16 : +$('joint').value,
    center: $('center').checked,
    anchor: mode === 'target' || time === +$('lo').value ? anchor : null
  }
}
function draw() {
  if (!state || $('work').hidden) return
  const f = preview || current(),
    near = f && Math.abs(f.t - time) < 0.135 ? f : null
  inverse = render($('view'), v, near, state.frames, options())
  const { side, phase: stage } = active(time)
  const m = near ? motionRow(near, side) : {}
  const items = squat()
    ? ['무릎', '고관절', '발목', '몸통 기울기']
    : ['팔꿈치', '어깨', '무릎', '몸통 기울기']
  if (front()) {
    const row = near && !busy ? rows[nearest(rows, near.t)] : null
    html(
      'angles',
      '<div style="grid-column:span 2"><small>발목 대비 무릎 간격</small><b>' +
        fmt(row?.spacing, 0, '%') +
        '</b></div><div style="grid-column:span 2"><small>기준</small><b>발목 100%</b></div>'
    )
  } else
    html(
      'angles',
      items
        .map(
          (k, i) =>
            '<div><small>' +
            k +
            '</small><b>' +
            fmt((squat() ? [m.knee, m.hip, m.ankle, m.trunk] : [m.elbow, m.shoulder, m.knee, m.trunk])[i]) +
            '</b></div>'
        )
        .join('')
    )
  $('scrub').value = time
  put('clock', num(time) + ' / ' + num(state.id.duration) + 's')
  on('zoom', zoom)
  on('loop', loop)
  on('target', mode === 'target')
  on('editPoint', mode === 'point')
  put('overlay', overlay ? '원본' : '분석')
  put(
    'phase',
    mode === 'point'
      ? '보정 위치를 누르세요'
      : mode === 'target'
        ? '몸통을 누르세요'
        : stage || (!v ? '예시 체험' : '')
  )
  if (rows.length && !busy) chart($('plot'), rows, $('metric').value, time, state.lo, state.hi, state.reps)
}
new ResizeObserver(() => draw()).observe($('view'))
$('metric').onchange = draw
$('plot').onclick = e => {
  const x = clamp((e.offsetX - 42) / ($('plot').clientWidth - 58), 0, 1)
  jump(state.lo + x * (state.hi - state.lo))
}
function bounds() {
  const lo = +$('lo').value,
    hi = +$('hi').value
  if (
    lo < 0 ||
    hi > state.id.duration + 0.00001 ||
    hi - lo < 0.5 ||
    hi - lo > 180.001 ||
    !$('hi').value ||
    !$('lo').value
  )
    throw Error('영상 안에서 0.5~180초 길이의 구간을 지정하세요.')
  return [lo, Math.min(hi, state.id.duration)]
}
click('setLo', () => {
  $('lo').value = time
  anchor = null
  segment = null
})
click('setHi', () => {
  $('hi').value = time
  segment = null
})
$('lo').oninput = () => {
  anchor = segment = null
}
$('hi').oninput = () => (segment = null)
click('target', () => {
  if (mode === 'target') {
    mode = ''
    draw()
    return
  }
  jump(+$('lo').value)
  mode = 'target'
  draw()
})
$('view').onclick = e => {
  if (!inverse || busy) return
  if (!mode && (!v || state.frames.length)) return play()
  if (!mode && Math.abs(time - Number($('lo').value)) > 0.1) {
    jump(+$('lo').value)
    mode = 'target'
    draw()
    return
  }
  const q = inverse(e.offsetX, e.offsetY)
  if (q.x < 0 || q.y < 0 || q.x > state.id.width || q.y > state.id.height)
    return toast('영상 안쪽을 눌러 주세요.')
  if (mode === 'point') changePoint({ ...q, v: 1, manual: true })
  else {
    anchor = q
    put('anchorText', '대상을 지정했습니다. 다른 사람을 따라가면 시작 위치와 대상을 다시 선택하세요.')
  }
  mode = ''
  draw()
}
click('analyze', async () => {
  let lo, hi
  try {
    ;[lo, hi] = bounds()
  } catch (e) {
    return toast(e.message)
  }
  if (busy || !replaceOK()) return
  pause()
  busy = true
  mode = ''
  overlay = true
  const ctl = new AbortController(),
    dialog = $('progress')
  dialog.showModal()
  put('status', '관절 인식 모델을 불러오는 중…')
  $('bar').value = 0
  const cancel = () => ctl.abort()
  click('cancel', cancel)
  dialog.oncancel = e => {
    e.preventDefault()
    cancel()
  }
  let msg = '',
    end = lo
  try {
    const { frames, method } = await Promise.race([
      analyze(
        v,
        pts,
        lo,
        hi,
        anchor,
        (p, f, cpu) => {
          $('bar').value = p
          put('status', (cpu ? 'CPU 보조 분석 중 · ' : '관절 추적 중 · ') + Math.round(p * 100) + '%')
          time = f.t
          preview = f
          draw()
        },
        ctl.signal
      ),
      new Promise((_, reject) => ctl.signal.addEventListener('abort', () => reject(ctl.signal.reason)))
    ])
    const side = sideOf(frames)
    const reps = []
    Object.assign(state, { lo, hi, side, frames, reps, method })
    recalculate()
    history = []
    selected = 0
    segment = null
    loop = false
    if (frames.at(-1).t < hi - 0.2)
      msg = '운동자를 놓쳐 분석을 중단했습니다. 마지막 구간에서 대상을 다시 선택하세요.'
    else
      msg =
        key === 'manual'
          ? '관절 분석 완료 · 원하는 구간을 표시하세요.'
          : '분석 완료 · ' + state.reps.length + '회 검출'
    end = state.reps[0]?.c ?? lo
  } catch (e) {
    msg = ctl.signal.aborted ? '분석을 취소했습니다. 이전 기록을 유지합니다.' : e.message
  } finally {
    preview = null
    busy = false
    dialog.close()
    refresh()
    jump(end)
    toast(msg)
  }
})
function checkpoint() {
  history.push(
    JSON.stringify({
      frames: state.frames,
      reps: state.reps,
      side: state.side,
      exercise: state.exercise,
      signal: state.signal,
      direction: state.direction,
      autoSide: state.autoSide,
      customName: state.customName
    })
  )
  while (history.length > 1 && (history.length > 15 || history.reduce((n, s) => n + s.length, 0) > 16000000))
    history.shift()
}
click('undo', () => {
  if (!history.length) return
  pause()
  Object.assign(state, JSON.parse(history.pop()))
  segment = null
  sync()
  refresh()
})
const joints = {
  0: '코',
  7: '귀',
  11: '어깨',
  13: '팔꿈치',
  15: '손목',
  23: '고관절',
  25: '무릎',
  27: '발목',
  29: '뒤꿈치',
  31: '발끝',
  33: '바벨'
}
for (const [k, name] of Object.entries(joints)) {
  for (const s of [0, 1]) {
    if (s && (+k === 0 || +k === 33)) continue
    $('joint').add(new Option((+k === 0 || +k === 33 ? '' : s ? '오른쪽 ' : '왼쪽 ') + name, +k + s))
  }
}
$('joint').value = '26'
for (const id of ['trace', 'center', 'lines', 'joint']) $(id).onchange = draw
$('side').onchange = () => {
  pause()
  checkpoint()
  state.side = +$('side').value
  state.autoSide = false
  $('autoSide').checked = false
  if (generic() && key !== 'manual') recalculate()
  refresh()
}
function changePoint(point) {
  const f = current(),
    k = +$('joint').value
  if (!f || Math.abs(f.t - time) > 0.15) return toast('분석한 구간으로 이동하세요.')
  if (!point && !f.p[k]) return toast('이 시점에 표시한 점이 없습니다.')
  checkpoint()
  f.p[k] = point || { ...f.p[k], v: 0, manual: true }
  refresh()
}
click('editPoint', () => {
  if (mode === 'point') {
    mode = ''
    return draw()
  }
  const f = current()
  if (!f || Math.abs(f.t - time) > 0.15) return toast('분석한 구간으로 이동하세요.')
  jump(f.t)
  mode = 'point'
  overlay = true
  draw()
})
click('hidePoint', () => {
  pause()
  mode = ''
  changePoint(null)
})
function review(i, repeat = false) {
  selected = i
  const r = state.reps[i]
  loop = repeat
  segment = [r.a, r.e]
  jump(r.a, true)
  list()
  play()
  if ($('player').getBoundingClientRect().bottom < 160) $('player').scrollIntoView({ block: 'start' })
}
function list() {
  const { reps, id } = state,
    phases = phaseNames()
  selected = clamp(selected, 0, Math.max(0, reps.length - 1))
  const flagged = new Set(report.findings.filter(f => f.level === 'warn').flatMap(f => f.reps))
  html(
    'bands',
    reps
      .map(
        (r, i) =>
          '<button aria-label="' +
          (i + 1) +
          '회 구간" style="left:' +
          (100 * r.a) / id.duration +
          '%;width:' +
          (100 * (r.e - r.a)) / id.duration +
          '%" class="' +
          (i === selected ? 'chosen' : '') +
          '"></button>'
      )
      .join('')
  )
  Array.from($('bands').children).forEach((b, i) => (b.onclick = () => review(i)))
  html(
    'reps',
    reps.length
      ? '<div class="rep head"><span>반복</span><span>' +
          (squat() ? '최소각' : high() ? '사용 팔' : key === 'manual' ? '시작' : '변화 폭') +
          '</span><span>' +
          phases[1] +
          '</span><span>' +
          phases[3] +
          '</span><span>합계</span></div>' +
          stats
            .map(
              (r, i) =>
                '<button class="rep ' +
                (i === selected ? 'chosen' : '') +
                '">' +
                [
                  i + 1 + '회' + (flagged.has(i) ? '<i class="flag" title="고칠 점 있음">!</i>' : ''),
                  squat() ? fmt(r.min) : high() ? r.arm : key === 'manual' ? num(r.a) : valueText(r.rom),
                  num(r.down),
                  num(r.up),
                  num(r.total)
                ]
                  .map(x => '<span>' + x + '</span>')
                  .join('') +
                '</button>'
            )
            .join('')
      : '<p>' +
          (rows.length
            ? '완료한 반복이 없습니다. 구간을 확인하고 직접 추가할 수 있습니다.'
            : '분석 후 반복별 시간과 움직임을 확인하세요.') +
          '</p>'
  )
  $('reps')
    .querySelectorAll('button')
    .forEach((b, i) => (b.onclick = () => review(i)))
  const r = stats[selected]
  if (!r) return html('steps', '')
  html(
    'steps',
    '<div class="stepRow">' +
      phases
        .map(
          (name, i) =>
            '<button>' +
            name +
            '<small>' +
            num([r.a, (r.a + r.b) / 2, r.c, r.d + (r.e - r.d) * 0.1, r.e][i]) +
            '</small></button>'
        )
        .join('') +
      '</div><small>' +
      (selected + 1) +
      '회 · ' +
      (squat()
        ? '최저점 정지 ' +
          secs(r.hold) +
          ' · 가동범위 ' +
          fmt(r.rom) +
          '<br>골반 하강 ' +
          px(r.dy) +
          ' · 평균 상승 속도 ' +
          fmt(relativeWidth(r.velocity, scale), 0, '%/s')
        : details(r)) +
      '</small><div class="row"><button id="modify">경계 수정</button><button id="split">분할</button><button id="merge">다음과 병합</button><button id="remove">삭제</button></div>'
  )
  $('steps')
    .querySelectorAll('.stepRow button')
    .forEach(
      (b, i) =>
        (b.onclick = () => {
          segment = [r.a, r.e]
          jump([r.a, (r.a + r.b) / 2, r.c, r.d + (r.e - r.d) * 0.1, r.e][i], true)
          if ($('player').getBoundingClientRect().bottom < 160) $('player').scrollIntoView({ block: 'start' })
        })
    )
  click('modify', () => edit(selected))
  click('remove', () => commit(selected, 1, []))
  $('merge').disabled = selected >= reps.length - 1
  click('merge', () => commit(selected, 2, [span(r.a, reps[selected + 1].e)]))
  click('split', () => {
    if (time <= r.a + 0.15 || time >= r.e - 0.15)
      return toast('선택한 반복 안에서 두 동작 사이로 이동한 후 분할하세요.')
    commit(selected, 1, [span(r.a, time), span(time, r.e)])
  })
}
function span(a, e) {
  const f = rows
    .filter(f => f.t > a && f.t < e && f[key] != null)
    .sort((x, y) => (state.direction > 0 ? y[key] - x[key] : x[key] - y[key]))[0]
  const c = f?.t ?? (a + e) / 2
  return { a, b: c, c, d: c, e }
}
function commit(i, n, parts) {
  const reps = state.reps.slice()
  reps.splice(i, n, ...parts)
  reps.sort((x, y) => x.a - y.a)
  if (reps.some((r, j) => !validRep(r, reps[j - 1]?.e ?? state.lo, state.hi)) || reps.length > 400)
    return false
  pause()
  checkpoint()
  state.reps = reps
  selected = parts.length ? reps.indexOf(parts[0]) : i
  segment = null
  loop = false
  refresh()
  return true
}
function edit(i) {
  if (key === 'manual') {
    const r = state.reps[i] || { a: Math.min(state.hi - 0.1, Math.max(time, state.lo)), e: state.hi }
    open(
      '구간 표시',
      '<p>원하는 동작의 시작과 끝을 초 단위로 입력하세요. 두 구간을 비교할 때는 각 구간의 가운데 장면을 사용합니다.</p><div class="row"><label>시작 <input id="ra" type="number" step="any" value="' +
        r.a +
        '"></label><label>끝 <input id="re" type="number" step="any" value="' +
        r.e +
        '"></label></div><p class="fail" id="bad"></p><button class="cta wide" id="apply">적용</button>'
    )
    click('apply', () => {
      const a = $('ra').valueAsNumber,
        e = $('re').valueAsNumber,
        c = (a + e) / 2
      if (!commit(i < 0 ? state.reps.length : i, i < 0 ? 0 : 1, [{ a, b: c, c, d: c, e }]))
        return put('bad', '구간이 겹치는지, 시간 순서가 맞는지 확인하세요.')
      modal.close()
      jump(c)
    })
    return
  }
  const r =
    state.reps[i] ||
    span(
      clamp(time, state.lo, Math.max(state.lo, state.hi - 0.5)),
      Math.min(state.hi, Math.max(state.lo, time) + 2)
    )
  open(
    i < 0 ? '반복 추가' : '반복 경계 수정',
    '<p>영상의 초 단위 시각을 입력하세요. 정지 없이 방향을 바꾸면 가운데 세 시각을 같게 맞추세요.</p><div class="form">' +
      keys
        .map(
          (k, j) =>
            '<label>' +
            (squat()
              ? ['하강 시작', '정지 시작', '최저점', '상승 시작', '기립 완료']
              : ['시작', '전환 시작', '기준점', '전환 끝', '종료'])[j] +
            '<input type="number" id="r' +
            k +
            '" value="' +
            Math.round(r[k] * 1000) / 1000 +
            '" step=".01"></label>'
        )
        .join('') +
      '</div><p class="fail" id="bad"></p><button class="cta wide" id="apply">적용</button>'
  )
  click('apply', () => {
    const item = Object.fromEntries(
      keys.map(k => [
        k,
        Math.round(r[k] * 1000) / 1000 === $('r' + k).valueAsNumber ? r[k] : $('r' + k).valueAsNumber
      ])
    )
    if (!commit(i < 0 ? state.reps.length : i, i < 0 ? 0 : 1, [item]))
      return put('bad', '분석 구간 안에서 겹치지 않게 시간 순서를 확인하세요.')
    modal.close()
    jump(item.c)
  })
}
click('add', () => edit(-1))
click('recalc', () => {
  if (!confirm('보정된 관절로 반복 경계를 새로 찾습니다. 직접 수정한 경계는 실행 취소로 복구할 수 있습니다.'))
    return
  pause()
  checkpoint()
  recalculate()
  refresh()
})
const delta = (n, d, u) => (n > 0 ? '+' : '') + fmt(n, d, u)
function coaching(i, j) {
  const a = stats[i],
    b = stats[j]
  if (!squat()) return motionFeedback(a, b)
  if (!a && rows.length && rows.every(x => x.knee == null))
    return '무릎 각도를 계산할 수 없습니다. 기준 방향을 바꾸거나 고관절·무릎·발목이 보이도록 촬영하세요.'
  if (!a) return '한 세트의 시작과 끝에 선 자세가 보이도록 촬영하세요.'
  if (!b || i === j) return '최저점에서 골반과 무릎 위치를 확인하세요. 두 번 이상 완료하면 변화를 비교합니다.'
  if (a.min == null || b.min == null)
    return '가려진 관절이 있어 각도 비교를 보류했습니다. 가림 구간을 먼저 확인하세요.'
  return (
    i +
    1 +
    '회와 ' +
    (j + 1) +
    '회의 무릎 최소 내각은 ' +
    fmt(a.min) +
    ', ' +
    fmt(b.min) +
    '입니다. 골반 하강량 변화는 ' +
    (scale ? delta(relativeWidth(b.dy - a.dy, scale), 0, '%p') : '측정 불가') +
    ', 상승 시간 변화는 ' +
    delta(b.up - a.up, 2, '초') +
    '입니다. 다음 세트에서는 두 최저점의 깊이가 의도한 범위에 들어오는지 확인하세요.'
  )
}
function refresh() {
  const { frames, reps, side } = state
  const found = compute()
  scale = torsoScale(frames)
  issues = found.issues
  stats = reps.map(r => (squat() ? metrics(rows, r) : summarize(rows, r, key)))
  report = coach({ ...state, stats, base })
  $('recalc').hidden = key === 'manual'
  $('config').hidden = !v
  $('movie').hidden = !v || !frames.length
  $('side').value = base
  $('tools').hidden = $('plotBox').hidden = $('compare').hidden = $('add').hidden = !rows.length
  $('compare').disabled = stats.length < 2
  $('undo').disabled = !history.length
  const avgKey = k => avg(stats.map(v => v[k]).filter(Number.isFinite))
  const valid = rows.filter(f => f.knee != null).length
  html(
    'summary',
    !squat()
      ? motionSummary()
      : rows.length
        ? '<h3>세트 요약</h3><div class="stats">' +
          [
            ['완료 반복', stats.length + '회'],
            ['평균 소요 시간', secs(avgKey('total'))],
            ['평균 가동범위', fmt(avgKey('rom'))],
            ['무릎 인식률', fmt((100 * valid) / rows.length, 0, '%')]
          ]
            .map(([a, b]) => '<div><small>' + a + '</small><b>' + b + '</b></div>')
            .join('') +
          '</div><p>' +
          (side ? '오른쪽' : '왼쪽') +
          ' 기준 · 펴진 쪽 기준각 ' +
          fmt(found.straight) +
          '<br>무릎 인식률은 유효한 표본 비율입니다.</p><small>' +
          (state.method === 'MoveNet CPU'
            ? 'MoveNet CPU · 발목 각도 미지원'
            : v
              ? 'MediaPipe'
              : '모의 관절 데이터') +
          '</small>'
        : '<h3>분석 준비</h3><p>곧게 선 자세에서 시작해 한 세트가 끝나는 지점까지 구간을 정하세요. 한 명만 보이면 바로 분석할 수 있습니다.</p>'
  )
  $('summary')
    .querySelectorAll('[data-pair]')
    .forEach(btn => (btn.onclick = () => compare(...btn.dataset.pair.split(',').map(Number))))
  list()
  html(
    'issues',
    rows.length && issues.length
      ? '<details><summary class="fail">자동 검토 후보 ' +
          issues.length +
          '개</summary>' +
          issues.map(q => '<button>' + secs(q.t) + ' · ' + q.msg + '</button>').join('') +
          '</details>'
      : ''
  )
  $('issues')
    .querySelectorAll('button')
    .forEach((b, i) => (b.onclick = () => jump(issues[i].t)))
  const current = summaryOf()
  const trend = trendText(
    sessions.find(x => groupKey(x) === groupKey(current) && x.key !== current.key && x.when <= current.when),
    current
  )
  html(
    'feedback',
    '<h3 class="green">자세 피드백</h3>' +
      findingsHtml(report) +
      (stats.length ? '<h4>' + (stats.length > 1 ? '첫 반복과 마지막 반복' : '확인할 점') + '</h4>' : '') +
      '<p>' +
      coaching(0, stats.length - 1) +
      '</p>' +
      (trend && stats.length ? '<p class="trend">' + trend + '</p>' : '') +
      (stats.length
        ? '<div class="row"><button id="first">1회 다시 보기</button>' +
          (stats.length > 1 ? '<button id="final">' + stats.length + '회 다시 보기</button>' : '') +
          '</div>'
        : '') +
      '<details><summary>' +
      esc(getTitle()) +
      ' · 올바른 자세</summary>' +
      guideHtml(state.exercise) +
      '</details>'
  )
  // 피드백을 누르면 문제가 보이는 반복의 그 장면으로 이동한다.
  $('feedback')
    .querySelectorAll('[data-f]')
    .forEach(button => {
      button.onclick = () => {
        const finding = report.findings[+button.dataset.f]
        const i =
          finding.target ??
          finding.reps[0] ??
          (Number.isFinite(finding.t)
            ? state.reps.findIndex(r => r.a <= finding.t && r.e >= finding.t)
            : stats.length - 1)
        if (!state.reps[i]) return
        selected = i
        segment = [state.reps[i].a, state.reps[i].e]
        list()
        jump(finding.t ?? (finding.title === '돌려보내기' ? state.reps[i].e : state.reps[i].c), true)
        if ($('player').getBoundingClientRect().bottom < 160) $('player').scrollIntoView({ block: 'start' })
      }
    })
  if (stats.length) click('first', () => review(0, true))
  if (stats.length > 1) click('final', () => review(stats.length - 1, true))
  persist(current)
  draw()
}
function compare(first = 0, last = stats.length - 1) {
  if (!state || stats.length < 2)
    return (
      open(
        '영상 비교',
        '<p>한 영상에서 완료한 반복이 두 번 이상이면 두 기준 장면을 나란히 비교할 수 있습니다.</p><button class="cta wide" id="go">운동 분석 열기</button>'
      ),
      click('go', () => {
        modal.close()
        state ? view('work') : choose()
      })
    )
  openComparison({
    first,
    last,
    stats,
    frames: state.frames,
    url: v ? url : null,
    isSquat: squat() || front(),
    isRow: high(),
    open,
    options,
    active,
    coaching,
    details: r =>
      squat()
        ? '<b>최소 내각 ' +
          fmt(r.min) +
          '</b><p>하강량 ' +
          px(r.dy) +
          '<br>상승 ' +
          secs(r.up) +
          '<br>전체 ' +
          secs(r.total) +
          '</p>'
        : details(r),
    play: i => {
      modal.close()
      view('work')
      review(i, true)
    }
  })
}
click('compare', () => compare())
click('compareNav', () => compare())
// ───────────── 기기 저장과 누적 기록 ─────────────
// 목록에 보여 줄 요약. 영상 원본과 관절 좌표는 들어가지 않는다.
function summaryOf() {
  const mean = k => avg(stats.map(r => r[k]).filter(Number.isFinite))
  return {
    key: keyOf(state.id),
    saved: new Date().toISOString(),
    when: state.when || Date.now(),
    name: state.name,
    title: getTitle(),
    exercise: state.exercise,
    signal: key,
    unit: unit(key) === 'px' ? '%' : '°',
    reps: stats.length,
    avgTotal: mean('total'),
    avgRom: unit(key) === 'px' ? relativeWidth(mean('rom'), scale) : mean('rom'),
    counts: report.counts,
    findings: report.findings.map(({ level, title, text }) => ({ level, title, text })),
    method: state.method || 'MediaPipe'
  }
}
// 같은 영상을 다시 열었을 때 복원할 내용.
function recordOf() {
  const { id, lo, hi, side, frames, reps, exercise, signal, direction, autoSide, customName, method } = state
  return {
    version: 'form-lab/0.7',
    id,
    lo,
    hi,
    side,
    frames,
    reps,
    exercise,
    signal,
    direction,
    autoSide,
    customName,
    method
  }
}
// 분석이 바뀔 때마다 잠시 뒤 자동 저장한다. 예시 체험은 저장하지 않는다.
function persist(summary) {
  if (!v || !state.frames.length) return
  if (pending && pending.summary.key !== summary.key) flush()
  pending = { summary, record: recordOf() }
  clearTimeout(saveTimer)
  saveTimer = setTimeout(flush, 700)
}
function flush() {
  clearTimeout(saveTimer)
  const job = pending
  pending = null
  if (!job) return Promise.resolve()
  return saveSession(job.summary, job.record)
    .then(loadSessions)
    .catch(() => toast('기기에 저장하지 못했습니다. 사생활 보호 모드이거나 저장 공간이 부족할 수 있습니다.'))
}
const loadSessions = () =>
  listSessions()
    .then(list => (sessions = list))
    .catch(() => (sessions = []))
loadSessions()
addEventListener('pagehide', flush)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flush()
})
function applyRecord(data) {
  Object.assign(state, data)
  history = []
  segment = anchor = null
  selected = 0
  loop = false
  $('lo').value = state.lo
  $('hi').value = state.hi
  sync()
  compute()
  $('joint').value = String(defaultJoint())
  $('metric').value = front() ? 'spacing' : key === 'manual' ? 'trunk' : key
  modal.close()
  view('work')
  jump(state.reps[0]?.c ?? state.lo)
}
async function record() {
  await flush()
  await loadSessions()
  let chosen = (state && sessions.find(s => s.key === keyOf(state.id))) || sessions[0]
  let filter = chosen ? groupKey(chosen) : null
  open(
    '운동 기록',
    '<p>분석이 끝나면 결과가 이 기기에 자동으로 쌓입니다. 영상 원본은 저장하지 않으며, 같은 영상을 다시 열면 분석이 그대로 복원됩니다.</p><div id="historyPanel">' +
      historyPanel(sessions, filter) +
      '</div><details><summary>파일로 내보내기·가져오기</summary><p>다른 기기로 옮기거나 따로 보관할 때 JSON 파일을 사용합니다. 가져오려면 같은 영상을 먼저 여세요.</p><div class="row"><button id="export">기록 내보내기</button><button id="restore">기록 가져오기</button></div></details><button id="choose" class="cta wide">영상 선택</button><p id="error" class="fail"></p>'
  )
  $('export').disabled = !state?.frames.length
  $('restore').disabled = !state
  const panel = $('historyPanel')
  panel.onchange = e => {
    if (e.target.id !== 'trendFilter') return
    chosen = historyGroups(sessions)[+e.target.value]
    filter = chosen ? groupKey(chosen) : null
    html('historyPanel', historyPanel(sessions, filter))
  }
  panel.onclick = async e => {
    const button = e.target.closest('[data-del]')
    if (!button || !confirm('이 기록을 기기에서 삭제할까요? 되돌릴 수 없습니다.')) return
    try {
      await deleteSession(button.dataset.del)
      await loadSessions()
      if (!sessions.some(s => groupKey(s) === filter)) filter = null
      if (panel.isConnected) html('historyPanel', historyPanel(sessions, filter))
    } catch {
      if (panel.isConnected) put('error', '기록을 삭제하지 못했습니다. 다시 시도하세요.')
    }
  }
  click('choose', choose)
  click('restore', () => $('json').click())
  click('export', () => {
    const data = {
      version: 'form-lab/0.7',
      view: front() ? 'front' : squat() ? 'side' : 'unspecified',
      ...state,
      stats,
      torsoPixels: scale,
      summary: summaryOf(),
      note,
      coaching: coaching(0, stats.length - 1),
      feedback: report.findings,
      saved: new Date().toISOString()
    }
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
    const a = document.createElement('a')
    a.download = 'form-lab-' + Date.now() + '.json'
    a.href = URL.createObjectURL(blob)
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  })
}
click('recordNav', record)
click('save', record)
$('json').onchange = async e => {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  try {
    if (file.size > 16000000) throw Error('16MB 이하의 기록을 선택하세요.')
    const data = restore(JSON.parse(await file.text()), state.id)
    if (!replaceOK()) return
    applyRecord(data)
    toast('분석 기록을 복원했습니다.')
  } catch (err) {
    put('error', err instanceof SyntaxError ? 'JSON 형식이 잘못되었습니다.' : err.message)
  }
}
if ('serviceWorker' in navigator && location.protocol === 'https:')
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {})
click('movie', async () => {
  if (!v || busy || !state.frames.length) return
  pause()
  const prev = time,
    dialog = $('progress'),
    ctl = new AbortController()
  busy = true
  dialog.showModal()
  $('bar').value = 0
  const report = x => {
    put('status', '무음 분석 영상 저장 중 · ' + Math.round(100 * x) + '% · 화면을 열어 두세요.')
    $('bar').value = x
  }
  report(0)
  click('cancel', () => ctl.abort())
  dialog.oncancel = e => {
    e.preventDefault()
    ctl.abort()
  }
  try {
    const { blob, ext } = await recordVideo(v, state, options(), active, ctl.signal, report)
    const link = URL.createObjectURL(blob)
    dialog.close()
    open(
      '분석 영상 준비 완료',
      '<p>관절과 단계가 표시된 무음 ' +
        ext.toUpperCase() +
        ' 영상입니다. ' +
        note +
        '</p><a class="green" id="downloadMovie">영상 내려받기</a>'
    )
    $('downloadMovie').href = link
    $('downloadMovie').download = 'FORM-LAB-' + state.exercise + '.' + ext
    modal.addEventListener('close', () => URL.revokeObjectURL(link), { once: true })
  } catch (e) {
    toast(ctl.signal.aborted ? '영상 저장을 취소했습니다.' : e.message)
  } finally {
    dialog.close()
    busy = false
    jump(prev)
  }
})
