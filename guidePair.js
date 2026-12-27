// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { phaseTime, movementBox } from './sessionCompare.js'
import { comparisonFrame } from './compare.js'
import { render, fmt } from './draw.js'
import { demoAt, liveModes, liveConfig } from './realtime.js'
import { modeOf } from './planner.js'
import { patterns } from './patterns.js'
import { guides } from './coach.js'
import { esc } from './views.js'
import { seekVideo } from './media.js'
import { motionRow } from './motion.js'
import { good } from './engine.js'

import { frontFacing } from './examples.js'
import { cameraOf, views } from './profiles.js'

export function viewHint(mode, state) {
  const view = mode === 'sport-frontSquat' || mode === 'sport-highrow' || frontFacing(mode) ? 'front' : 'side'
  const camera = cameraOf(state)
  return camera !== 'unknown' && view !== camera
    ? '시범은 ' +
        views[view] +
        ', 내 동작은 ' +
        views[camera] +
        '입니다. 움직이는 순서를 중심으로 확인하세요.'
    : ''
}

// 합성 세트의 첫 동작만 시범으로 사용한다. 후반의 의도적인 자세 변화는 넣지 않는다.
export function guidePhase(mode, percent, reverse = false) {
  const [a, c, e] =
    mode === 'sport-squat' ? [0.6, 1.9, 3.1] : mode.startsWith('sport-') ? [0.4, 1.9, 3.4] : [0.5, 2, 3.5]
  const t = phaseTime({ a, c, e }, percent)
  const phase = percent <= 50 ? percent / 50 : (100 - percent) / 50
  return demoAt(mode, reverse ? a + (c - a) * (1 - phase) : t)
}
export function guideValue(f, key, s) {
  if (!f) return null
  if (key === 'pull') {
    const wrists = [f.p[15], f.p[16]].filter(good)
    return wrists.length ? Math.min(...wrists.map(q => q.y)) : null
  }
  if (key === 'y' && good(f.p[23]) && good(f.p[24])) return (f.p[23].y + f.p[24].y) / 2
  return motionRow(f, s)[key]
}
export function directionOf(start, peak, k, side) {
  const a = guideValue(start, k, side),
    b = guideValue(peak, k, side)
  return Number.isFinite(a) && Number.isFinite(b) ? Math.sign(b - a) : 0
}
const $ = id => document.getElementById(id)
export function openGuidePair({ open, modal, state, stats, base, url, index, scenes }) {
  const initial = modeOf(state)
  const items = Object.entries(liveModes).filter(([k]) => k !== 'auto')
  open(
    '시범과 나란히',
    `<div class="journal" id="pairLab">
 <div class="twoCoach"><label>비교할 반복<select id="pairRep">${stats.map((r, i) => '<option value="' + i + '">' + (i + 1) + '회 ' + esc(r.arm) + '</option>').join('')}</select></label>
 <label>시범 유형<select id="pairKind">${initial === 'auto' ? '<option value="auto">유형 선택</option>' : ''}${items.map(([k, n]) => '<option value="' + k + '">' + esc(n) + '</option>').join('')}</select></label></div>
 <div class="twoCoach pairFrames"><div><b>동작 시범</b><canvas id="pairModel"></canvas></div><div><b>${url ? '내 영상' : '분석 예시'}</b><canvas id="pairMine"></canvas></div></div>
 <div class="between"><span id="pairLabel"></span><button id="pairPlay">천천히 재생</button></div>
 <input id="pairSlider" type="range" min="0" max="100" value="50" aria-label="비교 동작 진행률">
 <div class="phaseBtns"><button data-stage="0">시작</button><button data-stage="50">전환</button><button data-stage="100">복귀</button></div>
 <div id="pairAdvice" class="coachIntro"></div><small id="pairStatus" role="status"></small>
 <small>합성 시범과 반복의 시작·전환·끝을 맞췄습니다. 체형·기구·촬영 방향에 따라 보이는 각도가 다릅니다. 시범 각도는 개인 목표값이 아닙니다.</small></div>`
  )
  const left = $('pairModel'),
    right = $('pairMine'),
    rep = $('pairRep'),
    kind = $('pairKind'),
    slider = $('pairSlider'),
    play = $('pairPlay'),
    status = $('pairStatus')
  rep.value = index
  kind.value = initial
  const video = url ? document.createElement('video') : null
  let playing = false,
    timer,
    abort,
    serial = 0,
    reverse = false,
    sourceBox,
    refBox,
    side,
    ref,
    disposed = false,
    ready = !video
  function pause() {
    clearTimeout(timer)
    playing = false
    play.textContent = '천천히 재생'
  }
  function dispose() {
    disposed = true
    pause()
    abort?.abort()
    serial++
    if (video) {
      video.onloadeddata = video.onerror = null
      video.removeAttribute('src')
      video.load()
    }
    modal.removeEventListener('close', dispose)
    document.removeEventListener('visibilitychange', pause)
  }
  modal.addEventListener('close', dispose, { once: true })
  document.addEventListener('visibilitychange', pause)
  function set() {
    pause()
    const mode = kind.value,
      i = +rep.value,
      r = stats[i]
    side = r.arm === '오른팔' ? 1 : r.arm === '왼팔' ? 0 : base
    sourceBox = movementBox(
      state.frames.filter(x => x.t >= r.a && x.t <= r.e),
      state.id
    )
    ref = mode === 'auto' ? null : liveConfig(mode)
    play.disabled = !ref || !ready
    if (ref) {
      const frames = Array.from({ length: 21 }, (_, i) => guidePhase(mode, i * 5))
      refBox = movementBox(frames, { width: 960, height: 540 })
      const signal = ref.signal
      const actual = directionOf(
        comparisonFrame(state.frames, r.a),
        comparisonFrame(state.frames, r.c),
        signal,
        side
      )
      const expected = directionOf(frames[0], frames[10], signal, 0)
      reverse = actual * expected < 0 && !mode.startsWith('sport-')
      const scene = scenes.find(x => x.i === i && !x.held && !x.reference)
      const hint = viewHint(mode, state)
      const guide =
        patterns[mode]?.cue || guides[ref.exercise]?.points?.[2] || guides[ref.exercise]?.points?.[1]
      $('pairAdvice').innerHTML =
        '<b>' +
        esc(liveModes[mode]) +
        '</b><span>' +
        esc(guide) +
        '</span>' +
        (mode === initial && scene ? '<small>' + esc(scene.tip || scene.detail) + '</small>' : '') +
        (hint ? '<small>' + esc(hint) + '</small>' : '') +
        (reverse ? '<small>출발 방향을 맞추기 위해 시범을 반대 단계에서 시작합니다.</small>' : '')
    } else $('pairAdvice').textContent = '직접 분석한 동작과 가장 가까운 시범 유형을 선택하세요.'
    show()
  }
  async function show() {
    if (disposed || !modal.open || !right.isConnected) return
    const id = ++serial
    abort?.abort()
    abort = new AbortController()
    const r = stats[+rep.value],
      pct = +slider.value,
      t = phaseTime(r, pct),
      f = comparisonFrame(state.frames, t)
    $('pairLabel').textContent =
      (pct === 0 ? '시작' : pct === 50 ? '전환' : pct === 100 ? '복귀' : pct < 50 ? '진행' : '돌아오기') +
      ' · ' +
      fmt(t, 2, '초')
    status.textContent = ready ? '' : '원본 영상 준비 중…'
    if (!ready) return
    try {
      if (video) await seekVideo(video, Math.min(t, video.duration - 0.0001), abort.signal)
      if (id !== serial || disposed || !modal.open) return
      const opts = { overlay: true, lines: true, coaching: true, scale: 1.25 }
      if (ref) {
        const refFrame = guidePhase(kind.value, pct, reverse)
        render(left, null, refFrame, [refFrame], {
          ...opts,
          exercise: ref.exercise,
          example: ref.exercise === 'custom' ? kind.value : null,
          side: 0,
          key: ref.signal,
          crop: refBox
        })
      } else left.width = left.width
      render(right, video, f, state.frames, {
        ...opts,
        exercise: state.exercise,
        example: state.example,
        side,
        key: ref?.signal || state.signal,
        crop: sourceBox,
        dimensions: state.id,
        pointsOnly: !f
      })
      if (!f || !Object.values(f.p).some(good)) status.textContent = '이 시점은 관절 인식이 부족합니다.'
      if (playing) {
        if (pct >= 100) return pause()
        timer = setTimeout(
          () => {
            slider.value = pct + 2
            show()
          },
          Math.max(50, r.total * 40)
        )
      }
    } catch (e) {
      if (disposed || id !== serial) return
      pause()
      status.textContent = '원본 장면을 열 수 없습니다. 영상을 다시 연결해 주세요.'
    }
  }
  slider.oninput = () => {
    pause()
    show()
  }
  rep.onchange = kind.onchange = set
  play.onclick = () => {
    if (playing) return pause()
    if (+slider.value >= 100 || +slider.value === 50) slider.value = 0
    playing = true
    play.textContent = '일시 정지'
    show()
  }
  $('pairLab')
    .querySelectorAll('[data-stage]')
    .forEach(
      b =>
        (b.onclick = () => {
          pause()
          slider.value = b.dataset.stage
          show()
        })
    )
  set()
  if (video) {
    video.muted = true
    video.playsInline = true
    video.onloadeddata = () => {
      ready = true
      set()
    }
    video.onerror = () => {
      pause()
      status.textContent = '원본 영상을 다시 연결해 주세요.'
    }
    video.src = url
    video.load()
  }
}
