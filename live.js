// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { liveModes, liveConfig, demoAt, metricTitle, liveTracker, speechGuide } from './realtime.js'
import { model, landmarkGroups } from './media.js'
import { fmt, render } from './draw.js'
import { esc } from './views.js'
import { views } from './profiles.js'
import { unit } from './motion.js'
import { localDay } from './journal.js'

const $ = id => document.getElementById(id)
export const options = (map, selected) =>
  Object.entries(map)
    .map(
      ([k, v]) =>
        '<option value="' + esc(k) + '" ' + (k === selected ? 'selected' : '') + '>' + esc(v) + '</option>'
    )
    .join('')
export function openLive({
  open,
  modal,
  journal,
  mode = 'auto',
  title = '',
  goal = 8,
  camera = 'unknown',
  rest,
  equipment,
  back
}) {
  if (!Object.hasOwn(liveModes, mode)) mode = 'auto'
  let lens = 'user',
    voice = 'off'
  const audio = speechGuide(window, msg => {
    if ($('voiceStatus')) $('voiceStatus').textContent = msg
  })
  function setup(error = '') {
    open(
      '실시간 코치',
      `<form id="liveForm" class="journal">
 <div class="coachIntro"><b>카메라로 바로 확인</b><small>한 사람이 화면 안에 들어오게 휴대폰을 고정하세요. 처음에는 분석 모델을 내려받습니다. 영상은 이 기기에서만 처리하며 녹화하거나 마이크를 켜지 않습니다.</small></div>
 <div class="fail" role="alert">${esc(error)}</div>
 <label>움직임 유형<select name="mode">${options(liveModes, mode)}</select></label>
 <label>운동 이름 (선택)<input name="exerciseName" maxlength="80" placeholder="예 · 시티드 로우" value="${esc(title)}"></label>
 <div class="twoCoach"><label>카메라<select name="lens">${options({ user: '전면', environment: '후면' }, lens)}</select></label><label>촬영 방향<select name="camera">${options(views, camera)}</select></label>
 <label>목표 횟수<input type="number" required min="1" max="100" name="goal" value="${esc(goal)}"></label><label>음성 안내<select name="voice">${options({ off: '자막만', count: '횟수', coach: '횟수와 교정' }, voice)}</select></label></div>
 <small id="voiceStatus" role="status">기기에 설치된 한국어 음성을 사용합니다. 자동 모드는 반복 신호를 찾습니다. 각도는 2D 추정값입니다. 자세 조언은 유형을 직접 고르면 더 구체적입니다.</small>
 <button class="cta" id="cameraStart">카메라 시작</button>
 <button type="button" id="demoLive">카메라 없이 4회 체험</button>
 ${back ? '<button type="button" id="returnPlan">계획으로 돌아가기</button>' : ''}</form>`
    )
    const form = $('liveForm'),
      f = form.elements
    const sync = () => {
      const fixed = ['sport-squat', 'sport-frontSquat'].includes(f.mode.value)
      f.camera.disabled = fixed
      if (fixed) f.camera.value = liveConfig(f.mode.value).camera
    }
    sync()
    f.mode.onchange = () => {
      sync()
      f.exerciseName.value = ''
      if (!f.camera.disabled) f.camera.value = 'unknown'
    }
    f.voice.onchange = () => {
      audio.stop()
      $('voiceStatus').textContent =
        f.voice.value === 'off' ? '화면 자막으로 안내합니다.' : '한국어 안내를 재생합니다.'
      if (f.voice.value !== 'off') audio.say('음성 안내를 시작합니다.', 0, true)
    }
    modal.addEventListener('close', audio.stop, { once: true })
    if (back)
      $('returnPlan').onclick = () => {
        audio.stop()
        back()
      }
    function begin(demo) {
      if (!form.reportValidity()) return
      modal.removeEventListener('close', audio.stop)
      mode = f.mode.value
      camera = f.camera.value
      goal = +f.goal.value
      title = f.exerciseName.value.trim()
      lens = f.lens.value
      voice = f.voice.value
      audio.stop()
      run(demo)
    }
    form.onsubmit = e => {
      e.preventDefault()
      begin(false)
    }
    $('demoLive').onclick = () => begin(true)
  }
  async function run(demo) {
    const cfg = liveConfig(mode, camera),
      label = demo ? (mode === 'auto' ? '자동 · 당기기 예시' : liveModes[mode]) : title || liveModes[mode]
    const target = demo ? 4 : goal
    open(
      demo ? '실시간 체험' : '실시간 코치',
      `<section class="journal streaming" id="streaming">
 <div class="between"><b>${esc(label)}</b><small id="elapsed">준비</small></div>
 <canvas id="liveView" aria-label="동작과 관절 위치"></canvas>
 <div class="between"><strong id="repsNow">0 / ${target}회</strong><span id="jointNow"></span></div>
 <progress id="repBar" max="${target}" value="0"></progress>
 <div id="cueNow" role="status"> ${demo ? '예시 동작을 시작합니다.' : '카메라 권한을 확인하고 있습니다.'}</div>
 <div class="twoCoach"><button id="toggleVoice">음성 켜기</button><button class="cta" id="endLive">종료</button></div>
 <small id="voiceStatus"></small><small>${demo ? '합성 예시 · 일지에 남지 않습니다.' : '3분에 자동 종료 · 앱을 벗어나면 카메라가 꺼집니다.'}</small></section>`
    )
    const container = $('streaming'),
      canvas = $('liveView'),
      video = document.createElement('video'),
      img = document.createElement('canvas')
    const ctx = img.getContext('2d'),
      recent = []
    let emptyFrames = 0,
      bright = false,
      stream,
      tracker,
      ai,
      disposed = false,
      task,
      limit,
      start,
      warning = '',
      warnAt = 0,
      tip = '',
      tipUntil = 0
    const alive = () => !disposed && modal.open && container.isConnected
    function dispose() {
      if (disposed) return
      disposed = true
      clearTimeout(task)
      clearTimeout(limit)
      audio.stop()
      modal.removeEventListener('close', dispose)
      window.removeEventListener('pagehide', dispose)
      document.removeEventListener('visibilitychange', hidden)
      stream?.getTracks().forEach(track => track.stop())
      video.pause()
      video.srcObject = null
      canvas.width = img.width = 0
    }
    function hidden() {
      if (document.hidden) finish('화면을 벗어나 세트를 종료했습니다.')
    }
    function finish(reason = '') {
      const visible = alive()
      dispose()
      if (!visible) return
      const data = tracker?.summary()
      if (!data) return setup(reason)
      const { events, count } = data
      open(
        demo ? '체험 결과' : '세트 결과',
        `<div class="journal">
 <div class="coachIntro"><small>${esc(label)}</small><strong>${count}회 · 목표 ${target}회</strong>
 <small>${esc(reason)} ${demo ? '합성 동작으로 체험한 결과입니다.' : count ? '추정 횟수를 확인하고 일지에서 수정할 수 있습니다.' : '몸 전체와 움직이는 관절이 보이는지 확인해 주세요.'}</small></div>
 ${!demo && count ? '<button class="cta" id="logLive">세트 확인 후 기록</button>' : ''}
 <button id="againLive">다시 설정</button>${back ? '<button id="returnPlan">계획으로 돌아가기</button>' : ''}
 ${events.length ? '<small>반복별 움직임 범위 · %는 몸통 길이 대비 이동 폭입니다.</small>' : ''}
 ${events.map(e => `<article class="coachIntro"><b>${e.count}회 ${esc(e.arm)} · ${fmt(e.seconds, 1, '초')} · ${fmt(e.range, 0, e.unit)}</b>${e.cue ? '<small>' + esc(e.cue.detail) + '</small><span>' + esc(e.cue.tip) + '</span>' : ''}</article>`).join('')}</div>`
      )
      $('againLive').onclick = () => setup()
      if (back) $('returnPlan').onclick = back
      if ($('logLive'))
        $('logLive').onclick = () =>
          journal.form({
            title: title || (mode === 'auto' ? '' : label),
            date: localDay(),
            reps: count,
            live: { mode, tip: events.findLast(e => e.cue)?.cue.tip || '' },
            rest,
            equipment
          })
    }
    modal.addEventListener('close', dispose, { once: true })
    window.addEventListener('pagehide', dispose)
    document.addEventListener('visibilitychange', hidden)
    $('endLive').onclick = () => finish()
    const voiceLabel = () => ($('toggleVoice').textContent = voice === 'off' ? '음성 켜기' : '음성 끄기')
    voiceLabel()
    $('toggleVoice').onclick = () => {
      voice = voice === 'off' ? 'coach' : 'off'
      audio.stop()
      voiceLabel()
      $('voiceStatus').textContent = ''
      if (voice !== 'off') audio.say('음성 안내를 시작합니다.', -2, true)
    }
    try {
      if (!demo) {
        if (!navigator.mediaDevices?.getUserMedia)
          return finish('카메라를 지원하는 브라우저에서 HTTPS로 접속해 주세요.')
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: lens }, width: { ideal: 960 }, height: { ideal: 720 } }
        })
        if (!alive()) {
          stream.getTracks().forEach(track => track.stop())
          return
        }
        stream.getVideoTracks().forEach(track => (track.onended = () => finish('카메라 연결이 끊겼습니다.')))
        video.muted = true
        video.playsInline = true
        video.srcObject = stream
        $('cueNow').textContent = '분석 모델을 준비하고 있습니다.'
        limit = setTimeout(() => finish('모델 준비 시간이 길어져 종료했습니다. 연결을 확인하세요.'), 45000)
        await video.play()
        if (!alive()) return
        ai = await model()
        if (!alive()) return
        clearTimeout(limit)
        if (!video.videoWidth) throw Error()
      }
      const w = demo ? 960 : video.videoWidth,
        h = demo ? 540 : video.videoHeight
      img.width = Math.round((w * 640) / Math.max(w, h))
      img.height = Math.round((h * 640) / Math.max(w, h))
      tracker = liveTracker(mode, w, h, camera)
      if (!demo && ai.cpu)
        $('voiceStatus').textContent = '간편 모델로 측정 중입니다. 화면에 한 사람만 들어오게 해 주세요.'
      start = performance.now() + (demo ? 0 : 3000)
      limit = setTimeout(() => finish('3분이 지나 종료했습니다.'), 183000)
      if (voice !== 'off') audio.say(demo ? '체험 시작' : '시작 자세를 준비하세요.', -3, true)
      async function step() {
        if (!alive()) return dispose()
        const now = performance.now(),
          t = (now - start) / 1000
        try {
          if (!demo && (video.videoWidth !== w || video.videoHeight !== h))
            return finish('화면 방향이 바뀌어 종료했습니다.')
          let result
          if (t >= 0) {
            if (!demo) {
              // 미리보기는 원래 밝기를 유지하고, 연속 미감지 때만 분석용 캔버스의 밝기를 바꾼다.
              if (emptyFrames >= 6 && 'filter' in ctx) {
                bright = !bright
                ctx.filter = bright ? 'brightness(150%)' : 'none'
                emptyFrames = 0
              }
              ctx.drawImage(video, 0, 0, img.width, img.height)
            }
            const groups = demo ? [demoAt(mode, t).p] : landmarkGroups(await ai.detect(img), w, h, ai.cpu)
            if (!alive()) return dispose()
            emptyFrames = groups.length === 0 || (bright && groups.length > 1) ? emptyFrames + 1 : 0
            result = tracker.read(groups, t, demo && t >= 14.5)
          }
          if (result) recent.push(result.frame)
          if (recent.length > 36) recent.shift()
          render(canvas, demo ? null : video, result?.frame, recent, {
            overlay: !result?.warning,
            lines: true,
            coaching: true,
            key: result?.key,
            side: result?.side || 0,
            scale: 1.5,
            exercise: cfg.exercise,
            example: demo && cfg.exercise === 'custom' ? (mode === 'auto' ? 'row' : mode) : null
          })
          $('elapsed').textContent = t < 0 ? '준비' : Math.floor(t) + '초'
          if (t < 0) $('cueNow').textContent = Math.ceil(-t) + '초 뒤 시작 · 화면 안에 몸을 맞추세요.'
          if (result) {
            const { event, count, key, value } = result
            $('jointNow').textContent = result.measured
              ? (metricTitle(key) || '') + ' ' + fmt(value, 0, unit(key))
              : '측정 대기'
            if (bright) $('elapsed').textContent += ' · 밝기 보정'
            if (event) {
              $('repsNow').textContent = count + ' / ' + target + '회'
              $('repBar').value = count
              tip =
                (count === target ? '목표 달성! ' : '') +
                (event.cue?.tip ||
                  '방금 반복 ' + fmt(event.seconds, 1, '초') + ' · 범위 ' + fmt(event.range, 0, event.unit))
              tipUntil = t + 4
              if (voice !== 'off')
                audio.say(
                  count +
                    '회. ' +
                    (count === target ? '목표 달성. ' : '') +
                    (voice === 'coach' ? event.cue?.tip.split(/(?<=[.!?])\s+/)[0] || '' : ''),
                  t,
                  count === target || voice === 'count'
                )
            }
            if (result.warning !== warning) {
              warning = result.warning
              warnAt = t
            }
            if (warning && t - warnAt > 0.8 && voice === 'coach') audio.say(warning, t)
            $('cueNow').textContent =
              warning ||
              (t < tipUntil
                ? tip
                : count >= target
                  ? '목표에 도달했습니다. 세트를 종료해 주세요.'
                  : '출발 자세로 돌아오면 횟수를 셉니다.')
          }
          if (demo && t >= 14.5) return finish()
          task = setTimeout(step, Math.max(0, 85 - (performance.now() - now)))
        } catch {
          finish('동작 측정이 중단되었습니다. 다시 설정해 주세요.')
        }
      }
      step()
    } catch (e) {
      finish(
        e.name === 'NotAllowedError'
          ? '카메라 권한이 꺼져 있습니다. 사이트 권한을 확인하거나 체험을 이용하세요.'
          : stream
            ? '카메라 재생 또는 모델 준비에 실패했습니다. 네트워크를 확인하세요.'
            : '카메라를 열 수 없습니다. 다른 앱의 사용 여부를 확인하세요.'
      )
    }
  }
  setup()
}
