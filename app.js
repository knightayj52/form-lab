// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { setupIntro } from './intro.js'
import { analyzeMotion, motionHtml, formNumbers } from './dynamics.js'
import { workoutUI } from './workout.js'
import { dashboard30 } from './training.js'
import { openVault, templateOf } from './vault.js'
import { openEquipment } from './equipment.js'
import { insight } from './insight.js'
import { openGuidePair } from './guidePair.js'
import { openPlan, modeOf, todayPlan } from './planner.js'
import { openLive } from './live.js'
import { avg, clamp, nearest, sideOf, measure, restore, note } from './engine.js'
import { patterns, checks, allowedFocus, focusOf, patternConfig, patternOf, choicesFor } from './patterns.js'
import { exampleFrame } from './examples.js'
import { detect, metrics } from './squat.js'
import { openComparison } from './compare.js'
import { timings, analyze, identity } from './media.js'
import { icon, fmt, demoFrame, render, chart } from './draw.js'
import { makeScenes, highlights, cueAt, recap } from './scenes.js'
import { coach } from './coach.js'
import { guideHtml, findingsHtml, historyGroups, historyPanel, groupKey, trendText, esc } from './views.js'
import { keyOf, createSaver, guest } from './store.js'
import { summaryCards, samples, trends } from './dashboard.js'
import { compareSessions, movementBox } from './sessionCompare.js'
import { compatible, reportGroups, reportKey, growthReport, exampleSets } from './growth.js'
import {
  conditionLabel,
  createJournal,
  localDay,
  selectConditions,
  allSets,
  performance as loadStats,
  volumeText
} from './journal.js'
import { quality, qualityLines, personalPanel, mission, cues } from './personal.js'
import { card, savePdf } from './share.js'
import { chronological } from './growth.js'
import { setupAccount } from './account.js'
let db = guest,
  sourceFile = null,
  installPrompt = null
const $ = id => document.getElementById(id),
  put = (id, txt) => ($(id).textContent = txt),
  html = (id, txt) => ($(id).innerHTML = txt)
const click = (id, fn) => ($(id).onclick = fn),
  on = (id, state) => $(id).classList.toggle('on', state)
const secs = x => fmt(x, 2, '초'),
  num = x => fmt(x, 2, ''),
  px = x => fmt(relativeWidth(x, scale), 0, '%')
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
  modal.scrollTop = 0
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
      homeHint() +
      '</p><h3>올바른 자세</h3>' +
      guideHtml($('sport').value, $('homePattern').value) +
      '<p>카메라를 고정하고 준비와 복귀를 포함하세요. 한 명의 전신이 잘 보이는 H.264 MP4를 권장합니다. 최대 180초 구간을 초당 약 8~12회 분석합니다.</p><button class="cta wide" id="choose">영상 선택</button>'
  )
  click('choose', choose)
}
click('guide', help)
click('settings', () => {
  open(
    '설정 및 도움말',
    '<button id="introReplay" class="wide">' +
      icon('demo') +
      '소개 영상 다시 보기 · 54초</button><h3>프레임 간격 설정</h3><p>표시 시간표가 없는 영상에서만 근사 탐색에 사용합니다.</p><label>추정 FPS <input type="number" min="1" max="240" id="fps" value="' +
      fps +
      '"></label><p>' +
      $('explain').textContent +
      '</p><p>' +
      note +
      '</p><small>FORM LAB v0.32.0 · 분석은 이 기기에서 진행됩니다. 설정에서 로그인하면 Google Drive에 자동으로 백업합니다.<br>© 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지</small>'
  )
  click('introReplay', replayIntro)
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
  preview = null,
  busy = false,
  report = { findings: [], counts: { good: 0, warn: 0, info: 0 }, note: '' }, // 자세 피드백
  sessions = []
import { createPlayback } from './playback.js'
const player = createPlayback({
  media: () => v,
  duration: () => state.id.duration,
  rate: () => +$('rate').value,
  bounds,
  draw,
  notify: toast,
  clearMode: () => {
    mode = ''
  },
  change: playing => {
    html('play', icon(playing ? 'pause' : 'play'))
    $('play').ariaLabel = playing ? '일시정지' : '재생'
  }
})
const { clock, pause, play, jump } = player
import { profiles, signals, cameraOf, views } from './profiles.js'
import { describe, cycles, summarize, motionRow, unit, torsoScale, relativeWidth } from './motion.js'
import { recordVideo } from './movie.js'
let scale = null,
  key = 'knee',
  base = 0
const front = () => state?.exercise === 'frontSquat'
const squat = () => state?.exercise === 'squat',
  high = () => state?.exercise === 'highrow'
let dynamic = null,
  savedSetup = null,
  firstSign = 0,
  scenes = [],
  preferred = null
const typed = () => patternOf(state)
function phaseNames() {
  const p = typed()
  if (p && state.pattern !== 'turn' && firstSign) {
    return p.sign === firstSign
      ? ['시작', p.action, p.end, '복귀', '종료']
      : ['시작', '되돌리기', '전환', p.action, p.end]
  }
  return squat() || front()
    ? ['준비', '하강', '최저점', '상승', '기립']
    : high()
      ? ['준비', '당김', '당김 끝', '복귀', '완료']
      : ['시작', '진행', '기준점', '후반', '종료']
}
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
for (const [k, label] of Object.entries(views)) $('camera').add(new Option(label, k))
for (const [k, label] of Object.entries(signals)) $('signal').add(new Option(label, k))
for (const id of ['homePattern', 'pattern']) {
  $(id).add(new Option('자동 · 움직임 찾기', 'auto'))
  for (const [value, p] of Object.entries(patterns)) $(id).add(new Option(p.label, value))
}
for (const [value, text] of Object.entries(checks)) $('focus').add(new Option(text, value))
for (const k of ['handGap', 'legGap', 'cross']) $('metric').add(new Option(signals[k] + ' px', k))
let preset = 'squat'
const homePattern = () => patternOf({ exercise: $('sport').value, pattern: $('homePattern').value })
function homeHint() {
  if ($('sport').value !== 'custom') return hint($('sport').value)
  const p = homePattern()
  return p
    ? '예시 · ' + p.example + ' / ' + p.view
    : '이름은 기록용입니다. 동작을 고르거나 분석 후 측정한 관절에 맞춰 선택하세요.'
}
function updateHome(keep = false) {
  if (keep !== true) savedSetup = null
  const sport = $('sport').value,
    custom = sport === 'custom',
    p = homePattern()
  put('picked', custom ? $('homeName').value.trim() || p?.label || '자동' : profiles[sport][0])
  $('presetBox').hidden = custom
  $('customSetup').hidden = !custom
  $('byPattern').setAttribute('aria-pressed', String(custom))
  $('bySport').setAttribute('aria-pressed', String(!custom))
  put(
    'demoText',
    custom
      ? p
        ? '유형 예시'
        : '밀기 예시'
      : { frontSquat: '정면 예시', highrow: '하이로우 예시', hold: '정지 구간 예시' }[sport] || '스쿼트 예시'
  )
  put('hint', homeHint())
  put('guideTitle', (p?.label || profiles[sport][0]) + ' · 자세 안내')
  html('guideBody', guideHtml(sport, $('homePattern').value))
}
$('sport').onchange = () => {
  if ($('sport').value !== 'custom') preset = $('sport').value
  updateHome()
}
$('homeName').oninput = updateHome
$('homePattern').onchange = updateHome
click('byPattern', () => {
  $('sport').value = 'custom'
  updateHome()
})
click('bySport', () => {
  $('sport').value = preset
  updateHome()
})
$('sport').value = 'custom'
updateHome()
const config = exercise => ({
  exercise,
  pattern: 'auto',
  focus: 'auto',
  camera: cameraOf({ exercise }),
  signal: profiles[exercise][1],
  direction: profiles[exercise][2],
  autoSide: !['highrow', 'squat', 'frontSquat'].includes(exercise),
  customName: ''
})
function homeConfig() {
  if (savedSetup) return { ...savedSetup }
  const exercise = $('sport').value
  return exercise === 'custom'
    ? {
        ...config(exercise),
        ...patternConfig($('homePattern').value),
        customName: $('homeName').value.trim()
      }
    : config(exercise)
}

const metricName = () => (high() ? '손목 세로' : signals[key])
const valueText = n => (unit(key) === 'px' ? px(n) : fmt(n))
const defaultJoint = () =>
  squat()
    ? 25 + base
    : high()
      ? 15
      : ({ knee: 25, hip: 23, y: 23, footY: 27, footX: 27, legGap: 25, trunk: 11, chest: 11, shoulder: 13 }[
          key
        ] || 15) + base
const getTitle = () => state.customName.trim() || typed()?.label || profiles[state.exercise][0]
const generic = () => !squat() && !high() && !front()
$('metric').add(new Option('무릎 간격 / 발목 간격 %', 'spacing'))
function sync() {
  $('exercise').value = state.exercise
  $('cameraBox').hidden = front() || squat()
  $('camera').value = cameraOf(state)
  $('customName').hidden = !['custom', 'hold'].includes(state.exercise)
  $('customName').value = state.customName
  $('patternBox').hidden = state.exercise !== 'custom'
  $('focusBox').hidden = state.exercise !== 'custom' || state.signal === 'manual'
  $('pattern').value = state.pattern
  $('focus').value = state.focus
  $('focus').options[0].textContent = '기본 · ' + checks[typed()?.focus || 'none']
  $('signalBox').hidden = !generic() || !!typed()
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
            [
              'left',
              'right',
              'wristY',
              'elbow',
              'wristX',
              'footY',
              'footX',
              'chest',
              'shoulder',
              'legGap',
              'handGap',
              'cross'
            ].includes(option.value)
  put(
    'configHelp',
    typed()
      ? typed().view + ' · ' + typed().cue
      : hint(state.exercise) +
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
            ? '두 손목의 세로 좌표로 당김과 복귀를 검출하고, 좌우 손목 이동 폭으로 사용한 팔을 추정합니다. '
            : '') +
          '이동 폭은 분석 구간의 최댓값과 최솟값의 차이입니다. 몸통 변화는 기울기의 10~90 백분위 차이입니다. 낮은 신뢰도는 수치에서 제외합니다. 스페이스로 재생하고 방향키로 프레임을 이동하세요.'
  )
  put(
    'explain',
    $('explain').textContent +
      ' 이동 폭과 하강량은 화면에서 어깨와 고관절 사이의 대표 길이를 100%로 봅니다. 촬영 방향과 원근에 따라 차이가 납니다. 그래프의 원본 위치는 픽셀 단위입니다.'
  )
  if (state.exercise === 'custom' && state.signal !== 'manual')
    put(
      'explain',
      $('explain').textContent +
        ' 유형 분석은 시작·전환·종료 부근의 중앙값을 씁니다. 처음 두 유효 반복보다 범위가 18% 넘게 줄거나 시간이 30% 넘게 짧아지면 표시합니다. 시작·종료 차이가 변화 폭의 22%를 넘을 때도 표시합니다. 요약과 그래프는 전체 구간의 최댓값과 최솟값을 사용합니다.'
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
  const result = cycles(rows, key, state.direction, state.id.height, typed() ? state.pattern : '')
  firstSign = result.sign || 0
  return result
}
function recalculate() {
  state.reps = compute().reps
  selected = 0
  clock.segment = null
  clock.loop = false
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
$('exercise').onchange = e =>
  configure({
    ...config(e.target.value),
    camera: cameraOf({ exercise: e.target.value, camera: state.camera })
  })
function selectPattern(value) {
  const changes = patternConfig(value)
  if (changes.signal === state.signal || (state.signal === 'auto' && key === changes.signal && rows.length)) {
    pause()
    checkpoint()
    Object.assign(state, { pattern: value, signal: changes.signal, focus: 'auto' })
    sync()
    refresh()
  } else configure(changes)
}
$('pattern').onchange = e => selectPattern(e.target.value)
$('focus').onchange = e => {
  pause()
  checkpoint()
  state.focus = e.target.value
  refresh()
}
$('suggestions').onclick = e => {
  const id = e.target.closest('[data-pattern]')?.dataset.pattern
  if (id && Object.hasOwn(patterns, id)) selectPattern(id)
}
$('camera').onchange = e => {
  state.camera = e.target.value
  refresh()
}
$('customName').oninput = e => {
  state.customName = e.target.value
  put('workTitle', getTitle())
  if (state.frames.length) persist(summaryOf())
}
$('customName').onchange = () => {
  if (state.frames.length) refresh()
}
$('signal').onchange = e => configure({ signal: e.target.value, direction: 0, focus: 'auto' })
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
          : ['handGap', 'legGap', 'cross'].includes(key)
            ? '양쪽 기준'
            : (base ? '오른쪽' : '왼쪽') + ' 기준') +
    '</p><small>' +
    metricName() +
    ' · ' +
    (!v ? '모의 관절 데이터' : state.method === 'MoveNet CPU' ? 'MoveNet CPU' : 'MediaPipe') +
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

const current = () => (state?.frames.length ? state.frames[nearest(state.frames, clock.time)] : null)
function view(name) {
  pause()
  for (const id of ['home', 'work', 'newSet', 'growth', 'account']) $(id).hidden = id !== name
  for (const n of ['home', 'work', 'growth', 'account']) {
    const tab = $(n + 'Nav'),
      current =
        n === name ||
        (name === 'newSet' && n === 'work') ||
        (n === 'home' && ['work', 'newSet'].includes(name))
    tab.classList.toggle('active', current)
    if (current) tab.setAttribute('aria-current', 'page')
    else tab.removeAttribute('aria-current')
  }
  $('resume').hidden = $('resumeSet').hidden = !state
  if (name === 'home' || name === 'growth') dashboard()
  if (name === 'account') {
    cloud.refresh()
    cloud.prepare()
  }
  window.scrollTo(0, 0)
  if (name === 'work') refresh(false)
}
let rawSessions = [],
  reference = null,
  trial = null,
  priorRate = '1',
  loadTitle = ''
function clearGhost() {
  if (reference) {
    $('rate').value = priorRate
    clock.loop = false
  }
  reference = null
  $('stopGhost').hidden = true
}
click('stopGhost', () => {
  pause()
  clock.loop = false
  clearGhost()
  draw()
})
const exportError = err => toast(err.message || '파일을 만들지 못했습니다.')
function showLoadReport(sets) {
  const titles = [...new Set(sets.map(x => x.title))]
  const title = titles.includes(loadTitle) ? loadTitle : titles[0]
  $('loadReport').hidden = !title
  if (!title) {
    html('loadReport', '')
    return
  }
  const group = sets.filter(s => s.title === title)
  const total = loadStats(group)
  const dates = [...new Set(group.map(x => x.date))].sort().slice(-7)
  const days = dates.map(d => ({ d, ...loadStats(group.filter(x => x.date === d)) }))
  const max = Math.max(1, ...days.map(x => x.volume || 0))
  html(
    'loadReport',
    '<h2>중량과 운동량</h2><select id="loadTitle" aria-label="운동량 종목">' +
      titles
        .map(
          (t, i) =>
            '<option value="' + i + '" ' + (t === title ? 'selected' : '') + '>' + esc(t) + '</option>'
        )
        .join('') +
      '</select><small>최근 운동일 최대 7일 · 중량 × 반복 수</small>' +
      days
        .map(
          x =>
            '<div class="loadBar"><small>' +
            esc(x.d.slice(5)) +
            '</small><span><i style="width:' +
            ((x.volume || 0) * 100) / max +
            '%"></i></span><b>' +
            volumeText(x.volume) +
            '</b></div>'
        )
        .join('') +
      '<p>전체 ' +
      total.count +
      '세트 · ' +
      total.reps +
      '회 · 최고 중량 ' +
      volumeText(total.peak) +
      '</p><small>중량 입력 ' +
      total.weighted +
      '세트 · 미입력일은 — 로 표시합니다.</small><button class="wide" id="loadPdf">운동 일지 PDF 저장</button>'
  )
  $('loadTitle').onchange = e => {
    loadTitle = titles[+e.target.value]
    showLoadReport(sets)
  }
  click('loadPdf', () =>
    savePdf(
      [
        '운동 일지 · ' + title,
        '총 ' + total.count + '세트 · ' + total.reps + '회 · 운동량 ' + volumeText(total.volume),
        '최고 중량 ' + volumeText(total.peak) + ' · 하루 최대 운동량 ' + volumeText(total.bestDay),
        ...group
          .slice()
          .sort((a, b) => a.date.localeCompare(b.date))
          .map(
            s =>
              s.date +
              ' · ' +
              volumeText(s.kg) +
              ' × ' +
              s.reps +
              '회 · RPE ' +
              (s.rpe ?? '—') +
              ' · RIR ' +
              (s.rir ?? '—') +
              ' · 휴식 ' +
              (s.rest ?? '—') +
              '초'
          )
      ].join('\n')
    ).catch(exportError)
  )
}
const journal = createJournal({
  modal,
  open,
  records: () => sessions,
  history: () => record(),
  notify: toast,
  changed: () => {
    updateSessions()
    if (state && state.frames.length) showPersonal(summaryOf())
  },
  share: (date, sets, total) =>
    card(
      '운동 일지',
      date,
      [
        ['세트', total.count + '개'],
        ['반복', total.reps + '회'],
        ['운동량', volumeText(total.volume)]
      ],
      sets.map(s => s.title + '  ·  ' + volumeText(s.kg) + ' × ' + s.reps + '회'),
      'training'
    ).catch(e => put('logError', e.message))
})
journal.switchSpace(db.scope)
const openWorkout = workoutUI({ open, modal, journal, records: () => sessions, toast })
click('workout30', openWorkout)
click('vault30', async () => {
  const storage = db
  if (!(await flush())) return toast('먼저 저장하지 못한 분석을 확인하세요.')
  if (storage === db && !modal.open) openVault({ open, db, journal, reload: loadSessions, modal })
})
function templates() {
  const list = journal.data().templates || []
  html(
    'saved30',
    list.length
      ? list
          .map(
            (t, i) =>
              '<div class="between"><button data-template="' +
              i +
              '">' +
              esc(t.name) +
              '</button><button data-forget="' +
              i +
              '">삭제</button></div>'
          )
          .join('')
      : '<small>촬영 방향, 측정 기준과 유형을 다음 운동에서도 사용할 수 있습니다.</small>'
  )
  $('saved30').onclick = e => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.dataset.forget != null) {
      if (confirm('저장한 분석 기준을 삭제할까요?')) {
        journal.patch({ templates: list.filter((x, i) => i !== +b.dataset.forget) })
        savedSetup = null
      }
      return
    }
    const t = list[+b.dataset.template]
    $('sport').value = t.exercise
    $('homeName').value = t.customName
    $('homePattern').value = t.pattern
    if (t.exercise !== 'custom') preset = t.exercise
    savedSetup = t
    updateHome(true)
    $('templates30').open = false
    put(
      'hint',
      t.name +
        ' · ' +
        views[t.camera] +
        ' · ' +
        (signals[t.signal] || '손목 세로') +
        ' · ' +
        (t.autoSide ? '자동 측정' : t.side ? '오른쪽' : '왼쪽')
    )
  }
}
function remember(cfg) {
  const list = journal.data().templates || []
  open(
    '내 분석 기준 저장',
    '<form class="journal" id="saveTemplate"><label>기준 이름<input required maxlength="40" name="name" value="' +
      esc(cfg.customName || patterns[cfg.pattern]?.label || profiles[cfg.exercise][0]) +
      '"></label><small>운동 유형, 측정 관절과 방향, 보조 항목, 촬영 방향과 좌우 설정을 저장합니다. 직접 입력한 운동은 기준 이름을 운동명으로 사용합니다.</small><span id="logError" role="alert"></span><button class="cta">저장</button></form>'
  )
  $('saveTemplate').onsubmit = e => {
    e.preventDefault()
    const name = e.target.elements.name.value.trim()
    if (!name) return put('logError', '기준 이름을 입력하세요.')
    const prior = list.filter(x => x.name !== name)
    if (prior.length === list.length && list.length >= 40)
      return put('logError', '최대 40개까지 저장할 수 있습니다.')
    if (prior.length < list.length && !confirm('같은 이름의 기준을 바꿀까요?')) return
    const item = templateOf({ ...cfg, name, side: cfg.side ?? 0 })
    if (journal.patch({ templates: [item, ...prior] })) {
      modal.close()
      toast('새 운동 분석 → 내 분석 기준에서 적용하세요.')
    }
  }
}
click('remember30', () => remember(state))
click('rememberHome', () => remember(homeConfig()))
function updateSessions() {
  sessions = rawSessions.map(journal.attach).sort((a, b) => chronological(b, a))
  dashboard()
}
function dashboard() {
  const session = journal.data().active
  put('sessionTitle', session ? '운동 이어하기' : '오늘 운동 시작')
  put(
    'sessionHint',
    session
      ? (session.running ? '진행 중 · ' : '일시 정지 · ') +
          session.items.find(x => x.id === session.current).title
      : '기록으로 추천받기 · 직접 구성'
  )
  templates()
  dashboard30($('training30'), journal, sessions, openWorkout)
  const sets = allSets(journal.manual(), sessions)
  const plan = todayPlan(journal.plan(), sets)
  put('todayHeading', plan?.title || '나의 운동 계획')
  put('todayDetail', plan?.subtitle || '목표에 맞는 7일 루틴 만들기')
  $('planRing').style.setProperty('--arc', plan?.total ? (plan.done / plan.total) * 360 + 'deg' : '0deg')
  $('planAction').textContent = plan ? '계획 보기' : '시작하기'
  $('todayLive').hidden = !plan?.next
  $('todayLive').onclick = () => {
    if (plan?.next) openLive({ open, modal, journal, ...plan.next, goal: plan.next.reps })
  }
  showLoadReport(sets)
  for (const [id, content] of Object.entries(
    summaryCards(
      sessions,
      new Date(),
      sets.map(s => ({ ...s, when: +new Date(s.date + 'T12:00:00') }))
    )
  ))
    html(id, content)
  showReport()
}
let reportSelection = null,
  reportDays = 0,
  examples = null,
  visibleReport = null
const reportRecords = () => (examples ? examples.map(item => item.summary) : sessions)
function showReport() {
  const list = reportRecords()
  const selected = list.find(s => reportKey(s) === reportSelection) || list.find(s => s.reps) || list[0]
  reportSelection = selected ? reportKey(selected) : null
  visibleReport = selected ? growthReport(list, selected, reportDays) : null
  $('tryReport').textContent = examples ? '내 기록' : '예시 보기'
  $('exampleNotice').hidden = !examples
  html('trends', trends(list, selected, reportDays, visibleReport))
}
click('tryReport', () => {
  examples = examples ? null : exampleSets()
  reportSelection = null
  reportDays = 0
  showReport()
})
function showPair(list, selected, live = null, demos = null) {
  const storage = db
  compareSessions({
    list,
    open,
    modal,
    selected,
    demo: !!demos,
    active: !demos && sourceFile && state ? { key: keyOf(state.id), file: sourceFile } : null,
    snapshot: key =>
      demos
        ? demos.find(s => s.summary.key === key)
        : live?.summary.key === key
          ? live
          : storage.snapshot(key)
  })
}
$('trends').onchange = e => {
  if (e.target.id !== 'growthFilter') return
  reportSelection = reportKey(reportGroups(reportRecords())[+e.target.value])
  showReport()
}
$('trends').onclick = e => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.id === 'growthStart') view('newSet')
  if (b.dataset.days != null) {
    reportDays = +b.dataset.days
    showReport()
  }
  if (b.id === 'growthCompare') showPair(visibleReport.list, null, null, examples)
  if (b.id === 'reportPdf')
    savePdf((examples ? '모의 세트 예시\n' : '') + visibleReport.text).catch(exportError)
  if (b.id === 'reportSave') {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([(examples ? '모의 세트 예시\n' : '') + visibleReport.text], {
        type: 'text/plain;charset=utf-8'
      })
    )
    a.download = 'FORM-LAB-' + (examples ? 'example-' : '') + 'growth-' + Date.now() + '.txt'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }
}
click('pastCompare', () => {
  if (!v) {
    const sets = exampleSets()
    showPair(sets.map(s => s.summary).reverse(), null, null, sets)
    return
  }
  if (!stats.length) return toast('먼저 영상을 분석하고 반복 구간을 확인해 주세요.')
  const summary = journal.attach(summaryOf())
  const list = compatible([...sessions.filter(s => s.key !== summary.key), summary], summary)
  showPair(list, summary.key, { summary, record: recordOf() })
})
$('recentList').onclick = e => {
  const btn = e.target.closest('button')
  if (!btn) return
  if (btn.id === 'firstSet') view('newSet')
  else record(sessions[+btn.dataset.recent])
}
html('samples', samples())
$('samples').onclick = e => {
  const id = e.target.closest('[data-sample]')?.dataset.sample
  if (id) demo('custom', id)
}
click('switchDemo', () => demo('alternate'))
click('holdDemo', () => demo('hold'))
click('quickDemo', () => demo('squat'))
for (const id of ['customize', 'allTypes']) click(id, () => view('newSet'))
for (const id of ['accountNav', 'accountQuick']) click(id, () => view('account'))
for (const id of ['growthNav', 'seeStats']) click(id, () => view('growth'))
for (const id of ['seeAll', 'showHistory']) click(id, () => record())
click('homeGuide', help)
click('preferences', () => $('settings').click())
addEventListener('beforeinstallprompt', e => {
  e.preventDefault()
  installPrompt = e
})
addEventListener('appinstalled', () => {
  installPrompt = null
  toast('홈 화면에 앱을 추가했습니다.')
})
click('install', async () => {
  if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone)
    return toast('이미 앱 화면으로 실행 중입니다.')
  if (installPrompt) {
    const prompt = installPrompt
    installPrompt = null
    await prompt.prompt()
    return
  }
  open(
    '홈 화면에 설치',
    '<h3>iPhone · Safari</h3><p>공유 → 홈 화면에 추가 → 웹 앱으로 열기를 켜고 추가하세요.</p><h3>Android · Chrome</h3><p>오른쪽 위 메뉴에서 홈 화면에 추가 또는 앱 설치를 누르세요.</p><small>설치 전 중요한 기록은 내보내거나 백업하세요. 앱과 브라우저는 저장 공간이 다를 수 있습니다.</small>'
  )
})
$('jumps').onclick = e => {
  const id = e.target.closest('[data-jump]')?.dataset.jump
  if (id) $(id).scrollIntoView({ block: 'start' })
}
click('moreTools', () => {
  const on = $('work').classList.toggle('pro')
  $('moreTools').textContent = on ? '고급 분석 접기' : '고급 분석 보기'
  $('moreTools').setAttribute('aria-expanded', on)
  if (on) draw()
})
click('homeNav', () => view('home'))
click('brand', () => view('home'))
for (const id of ['back', 'resumeSet']) click(id, () => view('work'))
click('workNav', () => view(state && $('work').hidden ? 'work' : 'newSet'))
click('library', choose)
for (const id of ['shoot', 'shoot2']) click(id, () => $('cameraFile').click())
$('cameraFile').onchange = e => {
  load(e.target.files[0])
  e.target.value = ''
}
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
$('home').ondragover = $('drop').ondragover = e => e.preventDefault()
$('home').ondrop = $('drop').ondrop = e => {
  e.preventDefault()
  load(e.dataTransfer.files[0])
}
function reset(data, video, table, src) {
  trial = null
  clearGhost()
  pause()
  if (v) v.onseeked = null
  saver.reset()
  if (url) URL.revokeObjectURL(url)
  state = { ...(video ? homeConfig() : config('squat')), ...data }
  v = video
  pts = table
  url = src
  clock.time = 0
  selected = 0
  history = []
  zoom = clock.loop = false
  overlay = true
  anchor = clock.segment = null
  mode = ''
  preview = null
  $('config').open = !!video && !state.frames.length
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
    if (!(await canLeave())) {
      URL.revokeObjectURL(src)
      return
    }
    sourceFile = file
    reset(
      {
        name: file.name,
        when: file.lastModified || Date.now(),
        id,
        lo: 0,
        hi: Math.min(180, id.duration),
        frames: [],
        reps: [],
        side: savedSetup?.side ?? 0,
        lockedSide: !!savedSetup && !savedSetup.autoSide
      },
      video,
      table,
      src
    )
    // 같은 영상을 전에 분석했다면 저장해 둔 결과를 바로 이어서 보여 준다.
    const earlier = await db.loadSession(keyOf(id)).catch(() => {
      toast('저장된 기록을 읽지 못했습니다. 분석 후 파일로 내보내세요.')
      return null
    })
    if (earlier) {
      try {
        applyRecord(restore(earlier, id))
        toast('이 영상의 이전 분석을 불러왔습니다.')
      } catch {
        toast('이전 기록을 복원할 수 없습니다. 새로 분석하기 전에 기존 기록을 내보내세요.')
      }
    }
  } catch {
    URL.revokeObjectURL(src)
    toast('영상을 열지 못했습니다. 길이와 용량을 줄이거나 H.264 MP4로 변환해 다시 시도하세요.')
  } finally {
    busy = false
    if (v === video) draw()
  }
}
click('demo', () => demo($('sport').value, $('homePattern').value))
async function demo(sport, pattern) {
  if (busy || !replaceOK() || !(await canLeave())) return
  const specialDemo = sport === 'alternate' || sport === 'hold'
  const exercise =
    sport === 'alternate'
      ? 'highrow'
      : ['highrow', 'frontSquat', 'custom', 'hold'].includes(sport)
        ? sport
        : 'squat'
  const example = exercise === 'custom' ? (Object.hasOwn(patterns, pattern) ? pattern : 'press') : null
  const frames = Array.from({ length: 175 }, (_, i) =>
    example ? exampleFrame(i / 12, example) : demoFrame(i / 12, specialDemo ? sport : exercise)
  )
  const data = {
    ...config(exercise),
    ...(example ? patternConfig(example) : {}),
    example: specialDemo ? sport : example,
    ...(sport === 'alternate' ? { camera: 'front' } : {}),
    id: {
      duration: 14.5,
      width: 960,
      height: 540,
      size: 0,
      digest: exercise === 'squat' ? 'synthetic-04' : 'synthetic-' + (example || exercise)
    },
    name:
      (specialDemo
        ? sport === 'alternate'
          ? '좌우 교대 · '
          : '정지 · '
        : example
          ? patterns[example].label + ' · '
          : '') + '예시 체험 · 모의 관절 데이터',
    lo: 0,
    hi: 14.5,
    side: 1,
    frames
  }
  if (exercise === 'squat') data.reps = detect(frames.map(f => measure(f, 1))).reps
  else {
    const { rows, key } = describe(data)
    data.reps = cycles(rows, key, data.direction, data.id.height, example).reps
  }
  sourceFile = null
  reset(data, null, null, '')
  if (example) {
    $('joint').value = String(defaultJoint())
    $('metric').value = key
  }
  jump(state.reps[0]?.c ?? 0)
}
click('play', play)
$('rate').onchange = () => {
  if (clock.playing) {
    pause()
    play()
  }
}
const step = n => player.step(n, pts, fps)
click('prev', () => step(-1))
click('next', () => step(1))
$('scrub').oninput = e => jump(+e.target.value)
click('loop', () => {
  pause()
  clock.loop = !clock.loop
  if (!clock.loop) clock.segment = null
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
  const { side, r } = active(clock.time)
  const coaching = $('coaching').checked && !busy && !mode && overlay
  const scene = coaching ? cueAt(scenes, clock.time, preferred) : null
  return {
    reference,
    side: reference ? side : (scene?.side ?? side),
    coaching,
    scene,
    rep: scene ? stats[scene.i] : r,
    exercise: state.exercise,
    example: state.example,
    key,
    zoom,
    overlay,
    lines: $('lines').checked,
    trace: $('trace').checked,
    joint: high() && +$('joint').value === 15 && side === 1 ? 16 : +$('joint').value,
    center: $('center').checked,
    anchor: mode === 'target' || clock.time === +$('lo').value ? anchor : null
  }
}
function draw() {
  if (!state || $('work').hidden) return
  const f = preview || current(),
    near = f && Math.abs(f.t - clock.time) < 0.135 ? f : null
  const opt = options()
  inverse = render($('view'), v, near, state.frames, opt)
  if (!$('scenePanel').hidden) {
    const card = opt.scene
    const caption = !opt.coaching
      ? '장면을 선택하면 코칭 표시가 켜집니다.'
      : card
        ? card.title + ' · ' + card.detail + ' ' + card.tip
        : scenes.length
          ? '장면을 누르면 해당 시점과 연습 방법을 볼 수 있어요.'
          : recap(state, scenes).text
    if ($('cueText').textContent !== caption) put('cueText', caption)
    const selectedScene = $('sceneLinks').children[scenes.indexOf(card)]
    const previous = $('sceneLinks').querySelector('.selected')
    if (previous !== selectedScene) {
      previous?.classList.remove('selected')
      selectedScene?.classList.add('selected')
    }
  }
  const { side, phase: stage } = active(clock.time)
  const m = near ? motionRow(near, opt.side) : {}
  const lower = squat() || (typed() && ['knee', 'hip', 'legGap', 'footY'].includes(key))
  const items = lower ? ['무릎', '고관절', '발목', '몸통 기울기'] : ['팔꿈치', '어깨', '무릎', '몸통 기울기']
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
            fmt((lower ? [m.knee, m.hip, m.ankle, m.trunk] : [m.elbow, m.shoulder, m.knee, m.trunk])[i]) +
            '</b></div>'
        )
        .join('')
    )
  $('scrub').value = clock.time
  put('clock', num(clock.time) + ' / ' + num(state.id.duration) + 's')
  on('zoom', zoom)
  on('loop', clock.loop)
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
  if (rows.length && !busy)
    chart(
      $('plot'),
      rows,
      $('metric').value,
      clock.time,
      state.lo,
      state.hi,
      state.reps,
      opt.coaching ? scenes : []
    )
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
  $('lo').value = clock.time
  anchor = null
  clock.segment = null
})
click('setHi', () => {
  $('hi').value = clock.time
  clock.segment = null
})
$('lo').oninput = () => {
  anchor = clock.segment = null
}
$('hi').oninput = () => (clock.segment = null)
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
  if (!mode && Math.abs(clock.time - Number($('lo').value)) > 0.1) {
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
    completed = false,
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
          clock.time = f.t
          preview = f
          draw()
        },
        ctl.signal
      ),
      new Promise((_, reject) => ctl.signal.addEventListener('abort', () => reject(ctl.signal.reason)))
    ])
    const side = state.lockedSide ? state.side : sideOf(frames)
    const reps = []
    Object.assign(state, { lo, hi, side, frames, reps, method })
    recalculate()
    history = []
    selected = 0
    clock.segment = null
    clock.loop = false
    if (frames.at(-1).t < hi - 0.2)
      msg = '운동자를 놓쳐 분석을 중단했습니다. 마지막 구간에서 대상을 다시 선택하세요.'
    else
      msg =
        key === 'manual'
          ? '관절 분석 완료 · 원하는 구간을 표시하세요.'
          : '분석 완료 · ' + state.reps.length + '회 검출'
    $('config').open = false
    completed = true
    end = state.reps[0]?.c ?? lo
  } catch (e) {
    msg = ctl.signal.aborted ? '분석을 취소했습니다. 이전 기록을 유지합니다.' : e.message
  } finally {
    preview = null
    busy = false
    dialog.close()
    refresh(completed)
    jump(end)
    toast(msg)
  }
})
import { createEditor, checkpointOf } from './editor.js'
const checkpoint = () => checkpointOf(history, state, selected)
const editor = createEditor({
  getState: () => state,
  signal: () => ({ rows, key }),
  clock,
  pause,
  jump,
  toast,
  open,
  modal,
  apply: (reps, index) => {
    pause()
    checkpoint()
    state.reps = reps
    selected = index
    clock.segment = null
    clock.loop = false
    refresh()
  }
})
click('undo', () => {
  if (!history.length) return
  pause()
  const { selected: index, ...prior } = JSON.parse(history.pop())
  Object.assign(state, prior)
  selected = index
  clock.loop = false
  clock.segment = null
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
  state.lockedSide = true
  state.autoSide = false
  $('autoSide').checked = false
  if (generic() && key !== 'manual') recalculate()
  refresh()
}
function changePoint(point) {
  const f = current(),
    k = +$('joint').value
  if (!f || Math.abs(f.t - clock.time) > 0.15) return toast('분석한 구간으로 이동하세요.')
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
  if (!f || Math.abs(f.t - clock.time) > 0.15) return toast('분석한 구간으로 이동하세요.')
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
  clock.loop = repeat
  clock.segment = [r.a, r.e]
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
          clock.segment = [r.a, r.e]
          jump([r.a, (r.a + r.b) / 2, r.c, r.d + (r.e - r.d) * 0.1, r.e][i], true)
          if ($('player').getBoundingClientRect().bottom < 160) $('player').scrollIntoView({ block: 'start' })
        })
    )
  editor.bind(selected)
}
click('add', () => editor.edit(-1))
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
function filmHint() {
  const n = highlights(scenes).length
  $('echo30').disabled = key === 'manual' || stats.length < 2
  $('filmStyle').querySelector('[value="highlight"]').disabled = !n
  if (!n && $('filmStyle').value === 'highlight') $('filmStyle').value = 'coach'
  put(
    'filmHint',
    ($('filmStyle').value === 'highlight'
      ? '장면 전후를 0.5배속으로 이어 붙입니다. '
      : $('filmStyle').value === 'pt'
        ? '핵심 구간을 0.5배속으로 바꾸고 관절이 보이면 확대합니다. '
        : '') +
      ($('filmStyle').value !== 'basic'
        ? (n ? '핵심 ' + n + '장면을 잠시 멈추고 설명합니다. ' : '') + '마지막에 세트 요약을 넣습니다. '
        : '관절과 운동 단계를 표시합니다. ') +
      '무음 · 화면을 열어 두세요.'
  )
}
$('filmStyle').onchange = filmHint
$('coaching').onchange = () => {
  if ($('coaching').checked) overlay = true
  draw()
}
$('sceneLinks').onclick = e => {
  const b = e.target.closest('[data-scene]')
  if (!b) return
  preferred = scenes[b.dataset.scene]
  selected = preferred.i
  const r = stats[selected]
  clock.segment = [r.a, r.e]
  overlay = $('coaching').checked = true
  list()
  jump(preferred.t, true)
  $('player').scrollIntoView({ block: 'start' })
}
function showPersonal(s) {
  $('motion30').hidden = !dynamic
  if (dynamic) {
    const item = v ? journal.attach(s) : s
    const past = v
      ? compatible(sessions, item)
          .filter(
            a =>
              a.key !== item.key &&
              chronological(a, item) < 0 &&
              conditionLabel(a.log) === conditionLabel(item.log) &&
              a.measuredSide === item.measuredSide
          )
          .at(-1)
      : null
    html('motion30', motionHtml(dynamic, state, key, stats, past, item))
    $('motion30').onclick = e => {
      const b = e.target.closest('button')
      if (!b) return
      if (b.dataset.moment != null) {
        clearGhost()
        pause()
        jump(+b.dataset.moment)
        $('player').scrollIntoView({ block: 'start' })
      }
      if (b.id === 'level30') {
        const show = b.textContent === '상세 분석'
        b.textContent = show ? '간단히 보기' : '상세 분석'
        $('motion30')
          .querySelectorAll('.note30 small')
          .forEach(el => (el.hidden = !show))
      }
      if (b.id === 'applyHolds' && (!stats.length || confirm('현재 수동 구간을 정지 구간으로 교체할까요?'))) {
        pause()
        checkpoint()
        state.reps = dynamic.holds.map(x => ({ ...x }))
        selected = 0
        clock.segment = null
        refresh()
        jump(state.reps[0].a)
      }
    }
  }
  $('insight').hidden = !stats.length || key === 'manual'
  $('personal').hidden = !stats.length
  if (!stats.length) {
    html('personal', '')
    html('insight', '')
    return
  }
  const current = v ? journal.attach(s) : { ...s, log: trial }
  const before = v
    ? compatible(sessions, current)
        .filter(
          x =>
            x.key !== current.key &&
            chronological(x, current) < 0 &&
            conditionLabel(x.log) === conditionLabel(current.log) &&
            x.measuredSide === current.measuredSide
        )
        .at(-1)
    : null
  const q = quality(stats, rows, key, scale, report.findings)
  const tip = insight({ current, history: v ? sessions : [], scenes, stats, rows, key, scale })
  html('insight', tip.html)
  click('insightJump', () => {
    clearGhost()
    overlay = $('coaching').checked = true
    jump(tip.lead?.t ?? stats[tip.index].c)
    preferred = tip.lead || null
    draw()
    $('player').scrollIntoView({ block: 'start' })
  })
  if (tip.unique)
    click('outlierJump', () => {
      clearGhost()
      review(tip.unique.i)
      $('player').scrollIntoView({ block: 'start' })
    })
  click('openGuidePair', () => {
    pause()
    clearGhost()
    openGuidePair({ open, modal, state, stats, base, url, index: tip.index, scenes })
  })
  html('personal', personalPanel(current, before, q, !v))
  click('attachSet', async () => {
    pause()
    if (v) {
      const original = state
      if (!(await flush())) return toast('먼저 분석 기록 저장을 다시 시도하세요.')
      await loadSessions()
      if (state !== original || modal.open || $('work').hidden) return
      const saved = sessions.find(x => x.key === s.key && x.title === s.title)
      if (!saved) return toast('저장된 분석 기록이 없습니다. 기록 메뉴에서 저장 상태를 확인하세요.')
      return journal.form({
        video: s.key,
        title: s.title,
        reps: s.reps,
        date: localDay(new Date(saved.when))
      })
    }
    open(
      '코칭 조건 체험',
      '<form class="journal" id="trialForm">' +
        selectConditions(trial) +
        '<small>예시에는 저장되지 않습니다.</small><button class="wide cta">조건 적용</button></form>'
    )
    $('trialForm').onsubmit = e => {
      e.preventDefault()
      trial = Object.fromEntries(new FormData(e.target))
      modal.close()
      showPersonal(s)
    }
  })
  const focus = scenes.find(x => !x.held && !x.reference)
  if (focus) {
    $('slowScene').hidden = false
    put('slowScene', focus.i + 1 + '회 · ' + focus.title + ' 느리게 보기')
    click('slowScene', () => {
      pause()
      clearGhost()
      $('rate').value = '0.5'
      preferred = focus
      overlay = $('coaching').checked = true
      review(focus.i, false)
      $('player').scrollIntoView({ block: 'start' })
    })
  }
  if (q.pick) {
    const { ref, target } = q.pick
    click('bestCompare', () => {
      pause()
      clearGhost()
      compare(ref, target)
    })
    click('ghostPlay', () => {
      pause()
      clearGhost()
      priorRate = $('rate').value
      reference = { ref: stats[ref], target: stats[target] }
      $('rate').value = '0.5'
      $('stopGhost').hidden = false
      overlay = true
      review(target, true)
      $('player').scrollIntoView({ block: 'start' })
    })
  }
  click('postureCard', () =>
    card(
      !v ? '자세 분석 예시' : '자세 분석',
      s.title,
      [
        ['반복', s.reps + '회'],
        ['평균 시간', s.avgTotal?.toFixed(2) + '초'],
        ['범위 측정', q.valid + '회']
      ],
      [
        ...qualityLines(q),
        ...mission(before, current),
        ...cues(current, q),
        '단일 카메라의 2D 추정치입니다.'
      ],
      'posture'
    ).catch(exportError)
  )
}
function refresh(save = true) {
  clearGhost()
  const { frames, reps, side } = state
  const previousKey = key
  const found = compute()
  if (state.signal === 'auto' && rows.length && key !== previousKey) $('metric').value = key
  scale = torsoScale(frames)
  issues = found.issues
  stats = reps.map(r => (squat() ? metrics(rows, r) : summarize(rows, r, key)))
  dynamic = frames.length ? analyzeMotion({ state, stats, key, base, rows, scale }) : null
  report = coach({ ...state, stats, base, resolved: key })
  for (const option of $('focus').options)
    option.disabled = !allowedFocus(state.signal === 'auto' && !rows.length ? 'auto' : key, option.value)
  if (state.signal === 'auto' && rows.length && !allowedFocus(key, state.focus)) {
    state.focus = $('focus').value = 'auto'
  }
  const suggested =
    state.exercise === 'custom' && !typed() && key !== 'manual' && rows.some(x => Number.isFinite(x[key]))
      ? choicesFor(key, rows, scale)
      : []
  put('configSummary', typed()?.label || metricName())
  $('jumps').hidden = !stats.length
  const motionTab = $('jumps').children[1]
  motionTab.dataset.jump = key === 'manual' ? 'motion30' : 'insight'
  motionTab.textContent = key === 'manual' ? '정지 구간' : '맞춤 코치'
  $('cloudOriginal').hidden = !v || !sourceFile || !cloud.canVideo()
  $('cloudOriginal').lastChild.textContent = '원본 영상 Drive에 저장'
  $('suggestions').hidden = !suggested.length
  if (suggested.length && state.signal === 'auto') $('config').open = true
  html(
    'suggestions',
    suggested.length
      ? '<b>' +
          esc(signals[key]) +
          ' 기준</b> · 여러 관절의 움직임에서 찾은 후보입니다. 실제 동작을 골라 자세를 확인하세요.<div class="row">' +
          suggested
            .map(id => '<button data-pattern="' + id + '">' + esc(patterns[id].label) + '</button>')
            .join('') +
          '</div>'
      : ''
  )
  $('recalc').hidden = key === 'manual'
  $('config').hidden = !v && !state.example
  preferred = null
  scenes = makeScenes(state, report, key)
  $('scenePanel').hidden = !stats.length
  html(
    'sceneLinks',
    scenes
      .map(
        (x, i) =>
          '<button data-scene="' +
          i +
          '" class="' +
          (x.held ? 'held' : x.reference ? 'reference' : '') +
          '">' +
          (x.i + 1) +
          '회 · ' +
          esc(x.title) +
          '<small>' +
          secs(x.t) +
          '</small></button>'
      )
      .join('')
  )
  $('movie').hidden = $('filmTools').hidden = !frames.length
  filmHint()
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
        : '<h3>분석 준비</h3><p>동작을 시작하기 전부터 한 세트가 끝나는 지점까지 구간을 정하세요. 한 명만 보이면 바로 분석할 수 있습니다.</p>'
  )
  if (typed())
    $('summary').insertAdjacentHTML(
      'afterbegin',
      '<span class="patternName">' + esc(typed().label) + ' · ' + esc(checks[focusOf(state)]) + '</span>'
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
  put('pastLabel', v ? '이전 영상과 비교' : '다른 세트 비교 체험 · 당기기 예시')
  const current = summaryOf()
  showPersonal(current)
  const trend = trendText(
    v &&
      sessions.find(
        x =>
          groupKey(x) === groupKey(current) && x.key !== current.key && x.when <= journal.attach(current).when
      ),
    journal.attach(current)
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
      guideHtml(state.exercise, state.pattern) +
      '</details>'
  )
  // 피드백을 누르면 문제가 보이는 반복의 그 장면으로 이동한다.
  $('feedback')
    .querySelectorAll('[data-f]')
    .forEach(button => {
      button.onclick = () => {
        const finding = report.findings[+button.dataset.f]
        preferred = scenes.find(x => x.index === +button.dataset.f)
        if (preferred) overlay = $('coaching').checked = true
        const i =
          finding.target ??
          finding.reps[0] ??
          (Number.isFinite(finding.t)
            ? state.reps.findIndex(r => r.a <= finding.t && r.e >= finding.t)
            : stats.length - 1)
        if (!state.reps[i]) return
        selected = i
        clock.segment = [state.reps[i].a, state.reps[i].e]
        list()
        jump(finding.t ?? (finding.title === '돌려보내기' ? state.reps[i].e : state.reps[i].c), true)
        if ($('player').getBoundingClientRect().bottom < 160) $('player').scrollIntoView({ block: 'start' })
      }
    })
  if (state.exercise === 'custom' && report.findings.length) {
    const first = report.findings.find(f => f.reps.length)
    const shortcut = document.createElement('button')
    shortcut.className = 'wide feedbackJump'
    shortcut.textContent = first
      ? '피드백 보기 · ' + (first.reps[0] + 1) + '회차 ' + first.title
      : '자세 피드백 보기'
    shortcut.onclick = () => $('feedback').scrollIntoView({ block: 'start' })
    $('summary').append(shortcut)
  }
  if (stats.length) click('first', () => review(0, true))
  if (stats.length > 1) click('final', () => review(stats.length - 1, true))

  if (save) persist(current)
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
    camera: cameraOf(state),
    signal: key,
    pattern: state.pattern,
    focus: state.focus,
    unit: unit(key) === 'px' ? '%' : '°',
    reps: stats.length,
    avgTotal: mean('total'),
    form: {
      variation: formNumbers(stats)?.variation ?? null,
      delta: ['front', 'back'].includes(cameraOf(state)) ? (dynamic?.sides?.delta ?? null) : null
    },
    ...(!['frontSquat', 'highrow'].includes(state.exercise) &&
    !['handGap', 'legGap', 'cross', 'manual'].includes(key)
      ? { measuredSide: base }
      : {}),
    avgRom: unit(key) === 'px' ? relativeWidth(mean('rom'), scale) : mean('rom'),
    ...(high() ? { arms: quality(stats, rows, key, scale).arms } : {}),
    counts: report.counts,
    findings: report.findings.map(({ level, title, text, reps }) => ({
      level,
      title,
      text,
      ...(level === 'info' && reps?.length && !/가림|보류|촬영|확인 불가/.test(title)
        ? { practice: true }
        : {})
    })),
    method: state.method || 'MediaPipe'
  }
}
// 같은 영상을 다시 열었을 때 복원할 내용.
function recordOf() {
  const { id, lo, hi, side, frames, reps, exercise, signal, direction, autoSide, customName, method } = state
  return {
    version: 'form-lab/0.8',
    camera: cameraOf(state),
    pattern: state.pattern,
    focus: state.focus,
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
const saver = createSaver(
  async ({ summary, record }) => {
    await db.saveSession(summary, record)
    cloud.changed(summary)
    await loadSessions()
  },
  ({ failure, removed }) => {
    $('storageAlert').hidden = !failure && !removed
    put(
      'storageText',
      failure ||
        (removed ? '기록을 삭제해 이 영상의 자동 저장을 껐습니다. 현재 분석은 화면에만 남습니다.' : '')
    )
  }
)
function persist(summary) {
  if (v && state.frames.length) saver.queue({ summary, record: recordOf() })
}
const flush = () => saver.flush()
async function canLeave() {
  return (
    (await flush()) ||
    confirm('저장하지 못한 기록이 있습니다. 이대로 닫으면 변경 사항이 사라집니다. 계속할까요?')
  )
}
async function loadSessions() {
  const current = db
  const list = await current.listSessions().catch(() => [])
  if (current === db) {
    rawSessions = list
    updateSessions()
  }
}
const cloud = setupAccount({
  flush,
  reload: loadSessions,
  activeKey: () => state && keyOf(state.id),
  toast,
  canSwitch: () =>
    !busy &&
    (!state ||
      confirm('계정을 전환하면 현재 분석 화면이 닫힙니다. 저장된 기록은 기존 공간에 남습니다. 계속할까요?')),
  async switchTo(next) {
    if (!(await flush()) || busy || modal.open || $('account').hidden) {
      toast('분석과 저장을 마친 후 설정에서 다시 시도하세요.')
      return false
    }
    pause()
    saver.reset()
    if (v) v.onseeked = null
    if (url) URL.revokeObjectURL(url)
    url = ''
    sourceFile = v = state = preview = null
    rows = []
    stats = []
    history = []
    sessions = rawSessions = []
    clearGhost()
    trial = null
    loadTitle = ''
    html('personal', '')
    dynamic = savedSetup = null
    html('insight', '')
    html('motion30', '')
    journal.switchSpace(next.scope)
    examples = visibleReport = reportSelection = null
    reportDays = 0
    scenes = []
    html('sceneLinks', '')
    put('cueText', '')
    dashboard()
    issues = []
    report = { findings: [], counts: { good: 0, warn: 0, info: 0 }, note: '' }
    for (const k of [
      'workTitle',
      'filename',
      'summary',
      'feedback',
      'reps',
      'steps',
      'angles',
      'issues',
      'suggestions'
    ])
      html(k, '')
    for (const k of ['view', 'plot']) $(k).getContext('2d').clearRect(0, 0, $(k).width, $(k).height)
    $('resume').hidden = $('resumeSet').hidden = true
    $('homeName').value = $('customName').value = ''
    $('sport').value = 'custom'
    $('homePattern').value = 'auto'
    preset = 'squat'
    updateHome()
    db = next
    await loadSessions()
    return true
  }
})
click('cloudOriginal', async () => {
  if (!cloud.canVideo()) {
    view('account')
    toast('설정에서 로그인하세요. 로그인 시에는 원본을 다시 열어야 합니다.')
    return
  }
  if (sourceFile) await cloud.saveVideo(sourceFile, sourceFile.name, '원본 영상')
})
loadSessions()
addEventListener('pagehide', flush)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (clock.playing) pause()
    flush()
  }
})
function applyRecord(data) {
  Object.assign(state, data)
  history = []
  clock.segment = anchor = null
  selected = 0
  clock.loop = false
  $('lo').value = state.lo
  $('hi').value = state.hi
  $('config').open = false
  sync()
  compute()
  $('joint').value = String(defaultJoint())
  $('metric').value = front() ? 'spacing' : key === 'manual' ? 'trunk' : key
  modal.close()
  view('work')
  jump(state.reps[0]?.c ?? state.lo)
}
function downloadRecord(data) {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
  const a = document.createElement('a')
  a.download = 'form-lab-' + Date.now() + '.json'
  a.href = URL.createObjectURL(blob)
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
async function record(recent) {
  pause()
  await flush()
  await loadSessions()
  let chosen = recent?.key
    ? recent
    : (!$('work').hidden && state && sessions.find(s => s.key === keyOf(state.id))) || null
  let filter = chosen ? groupKey(chosen) : null
  open(
    '내 영상',
    (saver.failure || saver.removed
      ? '<div class="recovery"><p>' +
        esc(saver.failure || '현재 영상의 자동 저장이 꺼져 있습니다.') +
        '</p><button id="retrySave">' +
        (saver.removed ? '자동 저장 다시 켜기' : '다시 저장') +
        '</button></div>'
      : '') +
      '<p>분석 결과는 이 기기에 최대 120개까지 저장됩니다. 같은 영상을 다시 열면 분석이 복원됩니다. 내보낸 파일에는 영상 이름과 관절 좌표가 들어 있습니다.</p><div id="historyPanel">' +
      historyPanel(sessions, filter) +
      '</div><details ' +
      (saver.failure ? 'open' : '') +
      '><summary>파일로 내보내기·가져오기</summary><p>다른 기기로 옮기거나 따로 보관할 때 JSON 파일을 사용합니다. 가져오려면 같은 영상을 먼저 여세요.</p><div class="row"><button id="export">기록 내보내기</button><button id="restore">기록 가져오기</button></div></details><button id="choose" class="cta wide">영상 선택</button><p id="error" class="fail"></p>'
  )
  if ($('retrySave'))
    click('retrySave', async () => {
      $('retrySave').disabled = true
      saver.reset()
      persist(summaryOf())
      const ok = await flush()
      if (modal.open) modal.close()
      toast(ok ? '기기에 저장했습니다.' : saver.failure)
    })
  $('export').disabled = !state?.frames.length
  $('restore').disabled = !state
  const panel = $('historyPanel')
  if (recent?.key) {
    const row = Array.from(panel.querySelectorAll('[data-backup]'))
      .find(b => b.dataset.backup === recent.key)
      ?.closest('details')
    if (row) row.open = true
  }
  panel.onchange = e => {
    if (e.target.id !== 'trendFilter') return
    chosen = historyGroups(sessions)[+e.target.value]
    filter = chosen ? groupKey(chosen) : null
    html('historyPanel', historyPanel(sessions, filter))
  }
  panel.onclick = async e => {
    const vs = e.target.closest('[data-vs]')
    if (vs) {
      const s = sessions.find(item => item.key === vs.dataset.vs)
      if (s) showPair(s.reps ? compatible(sessions, s) : [], s.key)
      return
    }
    const backup = e.target.closest('[data-backup]')
    if (backup) {
      backup.disabled = true
      try {
        const key = backup.dataset.backup,
          data = await db.loadSession(key)
        if (!data) throw Error()
        downloadRecord({ ...data, summary: rawSessions.find(item => item.key === key) })
      } catch {
        if (panel.isConnected) put('error', '기록을 내보내지 못했습니다. 목록을 다시 열어 확인하세요.')
      } finally {
        backup.disabled = false
      }
      return
    }
    const button = e.target.closest('[data-del]')
    if (
      !button ||
      !confirm('이 기록을 기기에서 삭제할까요? 기기 삭제는 취소할 수 없으며 Drive 백업은 남습니다.')
    )
      return
    try {
      await db.deleteSession(button.dataset.del)
      journal.remove(button.dataset.del)
      cloud.removed(button.dataset.del)
      if (state && keyOf(state.id) === button.dataset.del) {
        saver.reset(true)
        modal.close()
        toast('삭제했습니다. 현재 화면에서 기록 관리를 누르면 자동 저장을 다시 켤 수 있습니다.')
        await loadSessions()
        return
      }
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
      version: 'form-lab/0.8',
      view: cameraOf(state) === 'unknown' ? 'unspecified' : cameraOf(state),
      ...state,
      stats,
      torsoPixels: scale,
      summary: summaryOf(),
      note,
      coaching: coaching(0, stats.length - 1),
      feedback: report.findings,
      saved: new Date().toISOString()
    }
    downloadRecord(data)
  })
}
function scanEquipment() {
  openEquipment({
    open,
    modal,
    journal,
    apply: ({ title, mode }, live) => {
      if (mode.startsWith('sport-')) {
        preset = mode.slice(6)
        $('sport').value = preset
      } else {
        $('sport').value = 'custom'
        $('homePattern').value = mode
      }
      $('homeName').value = mode.startsWith('sport-') ? '' : title
      updateHome()
      if (live) openLive({ open, modal, journal, mode, title, equipment: '머신' })
      else {
        modal.close()
        view('newSet')
      }
    }
  })
}
for (const id of ['scanEquipment', 'setupMachine']) click(id, scanEquipment)
click('planGrowth', startPlan)
click('setupLive', startLive)
function startLive() {
  const cfg = homeConfig()
  openLive({
    open,
    modal,
    journal,
    mode: modeOf(cfg),
    title: cfg.exercise === 'custom' ? cfg.customName : profiles[cfg.exercise][0],
    camera: cfg.camera
  })
}
async function startPlan() {
  pause()
  const space = db
  await flush()
  await loadSessions()
  if (db === space && !modal.open) openPlan({ open, modal, journal, records: () => sessions })
}
click('openLive', startLive)
click('openPlan', startPlan)
async function openJournal() {
  pause()
  const space = db
  await flush()
  await loadSessions()
  if (db === space && !modal.open) journal.show()
}
click('openLog', openJournal)
click('recordNav', () => record())
click('save', record)
click('reviewStorage', record)
$('json').onchange = async e => {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  try {
    if (file.size > 16000000) throw Error('16MB 이하의 기록을 선택하세요.')
    const data = restore(JSON.parse(await file.text()), state.id)
    if (!replaceOK()) return
    if (!(await canLeave())) return
    saver.reset()
    applyRecord(data)
    persist(summaryOf())
    toast('분석 기록을 복원했습니다.')
  } catch (err) {
    put('error', err instanceof SyntaxError ? 'JSON 형식이 잘못되었습니다.' : err.message)
  }
}
if ('serviceWorker' in navigator && location.protocol === 'https:')
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {})
click('movie', async () => {
  if (busy || !state?.frames.length) return
  pause()
  const prev = clock.time,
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
    const coaching = $('filmStyle').value !== 'basic'
    const plan = {
      ...options(),
      reference: null,
      statistics: stats,
      style: $('filmStyle').value,
      echo: $('echo30').checked && !$('echo30').disabled,
      vertical: $('filmStyle').value === 'vertical',
      crop: $('filmStyle').value === 'vertical' ? movementBox(state.frames, state.id) : null,
      coaching,
      scene: null,
      scenes: highlights(scenes),
      summary: recap(state, scenes),
      title: getTitle(),
      demo: !v
    }
    const { blob, ext } = await recordVideo(v, state, plan, active, ctl.signal, report)
    const link = URL.createObjectURL(blob)
    dialog.close()
    const name = 'FORM-LAB-' + (v ? '' : 'DEMO-') + (coaching ? 'COACH-' : '') + state.exercise + '.' + ext
    const signed = !!v && cloud.canVideo()
    open(
      '분석 영상 준비 완료',
      '<p>' +
        (coaching ? '코칭 자막과 세트 요약을 담은' : '관절과 단계를 표시한') +
        ' 무음 ' +
        ext.toUpperCase() +
        ' 영상입니다. ' +
        note +
        '</p><a class="green" id="downloadMovie">' +
        (signed ? '기기에도 저장' : '기기에 저장') +
        '</a><p id="movieStatus" role="status"></p>'
    )
    if (signed) {
      const send = document.createElement('button')
      send.className = 'wide'
      const upload = async auto => {
        send.disabled = true
        send.textContent = 'Drive에 올리는 중…'
        const ok = await cloud.saveVideo(blob, '분석-' + Date.now() + '.' + ext, '분석 영상', auto)
        if (!send.isConnected) return
        send.textContent = ok ? 'Drive에 저장 완료' : 'Drive에 다시 올리기'
        send.disabled = ok
        put('movieStatus', ok ? '내 Google Drive에 올렸습니다.' : $('cloudMessage').textContent)
      }
      send.textContent = '분석 영상 Drive에 저장'
      send.onclick = () => upload(false)
      $('body').append(send)
      if (cloud.autoVideo()) upload(true)
    } else if (v)
      put('movieStatus', '설정에서 Google 계정으로 로그인하면 분석 영상이 Drive에 자동으로 올라갑니다.')
    $('downloadMovie').href = link
    $('downloadMovie').download = name
    modal.addEventListener('close', () => URL.revokeObjectURL(link), { once: true })
  } catch (e) {
    toast(ctl.signal.aborted ? '영상 저장을 취소했습니다.' : e.message)
  } finally {
    dialog.close()
    busy = false
    jump(prev)
  }
})

$('upload').disabled = $('demo').disabled = false
if (location.hash === '#hold') demo('hold')
if (location.hash === '#alternate') demo('alternate')
if (location.hash === '#workout')
  loadSessions().then(() => {
    if (!modal.open) openWorkout()
  })
if (location.hash === '#backup') $('vault30').click()
if (location.hash === '#machine') scanEquipment()
if (location.hash === '#coach') demo('custom', 'row')
if (location.hash === '#live') startLive()
if (location.hash === '#plan') startPlan()
if (location.hash === '#analyze') view('newSet')
if (location.hash === '#journal') openJournal()
if (location.hash === '#growth') view('growth')
if (location.hash === '#account') view('account')

const replayIntro = setupIntro({
  active: journal.data().active,
  start: () => {
    if (sourceFile && !state?.frames.length && !confirm('선택한 영상을 닫고 예시를 볼까요?')) return
    if (modal.open) modal.close()
    demo('squat')
  }
})
