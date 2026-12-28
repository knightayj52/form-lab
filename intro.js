// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
const preference = 'form-lab-intro'
const session = 'form-lab-intro-skipped'

// The Storage getter itself can throw in private or restricted browsing contexts.
export function introHistory(host) {
  function read(storage, key) {
    try {
      return host[storage].getItem(key)
    } catch {
      return null
    }
  }
  function write(storage, key, value) {
    try {
      if (value) host[storage].setItem(key, value)
      else host[storage].removeItem(key)
      return true
    } catch {
      return false
    }
  }
  const status = () => read('localStorage', preference)
  return {
    auto: (hash, active) => !hash && !active && !status() && !read('sessionStorage', session),
    hidden: () => status() === 'hidden',
    hide: yes => write('localStorage', preference, yes ? 'hidden' : null),
    skip: () => write('sessionStorage', session, '1'),
    complete() {
      if (!status() && !write('localStorage', preference, 'watched')) this.skip()
    }
  }
}

export const guideSource = portrait => './guide/' + (portrait ? 'Mobile' : 'PC')

export function setupIntro({ start, active }) {
  const get = id => document.getElementById(id)
  const dialog = get('intro')
  const player = get('introFilm')
  const stage = get('introStage')
  const history = introHistory(window)
  const hide = get('introHide')
  const skip = get('introSkip')
  const replay = get('introPlay')
  const coach = get('introCoach')
  const notice = get('introNotice')
  let manual = false
  let attempt = 0

  function display(mode) {
    stage.dataset.mode = mode
    const done = mode === 'done'
    const error = mode === 'error'
    get('introOverlay').hidden = mode === 'playing'
    get('introMessage').textContent = done
      ? '첫 코칭을 시작할까요?'
      : error
        ? '영상을 불러올 수 없어요. 연결을 확인하거나 바로 코칭을 체험하세요.'
        : ''
    replay.textContent = done ? '다시 재생' : error ? '다시 시도' : '영상 재생'
    skip.textContent = manual ? '닫기' : done ? '홈으로' : '건너뛰기'
    if (done) {
      get('introActions').prepend(coach)
      coach.focus({ preventScroll: true })
    } else {
      get('introFooter').append(coach)
      if (mode !== 'playing') replay.focus({ preventScroll: true })
    }
  }

  async function play() {
    const token = ++attempt
    display('playing')
    try {
      if (player.error) player.load()
      if (player.ended) player.currentTime = 0
      await player.play()
    } catch (e) {
      if (token !== attempt || !dialog.open) return
      if (e.name === 'AbortError' && !player.error) return
      display(player.error || e.name === 'NotSupportedError' ? 'error' : 'blocked')
    }
  }
  function show(fromSettings) {
    if (dialog.open) return
    manual = fromSettings
    hide.checked = history.hidden()
    notice.hidden = true
    const portrait = matchMedia('(orientation: portrait)').matches
    const src = guideSource(portrait)
    dialog.classList.toggle('portrait', portrait)
    player.muted = true
    player.poster = src + '.webp'
    player.src = src + '.mp4'
    display('playing')
    dialog.showModal()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) display('blocked')
    else play()
  }
  function dismiss() {
    if (!manual) history.skip()
    ++attempt
    player.pause()
    player.removeAttribute('src')
    player.removeAttribute('poster')
    player.load()
    dialog.close()
  }
  player.onended = () => {
    if (!dialog.open || !player.ended) return
    if (!manual) history.complete()
    display('done')
  }
  player.onerror = () => {
    if (dialog.open && player.error) display('error')
  }
  hide.onchange = () => {
    notice.hidden = history.hide(hide.checked)
    if (!notice.hidden) hide.checked = history.hidden()
  }
  skip.onclick = dismiss
  dialog.oncancel = e => {
    e.preventDefault()
    dismiss()
  }
  replay.onclick = play
  coach.onclick = () => {
    dismiss()
    start()
  }
  if (location.hash === '#intro') show(true)
  else if (history.auto(location.hash, active)) show(false)
  return () => show(true)
}
