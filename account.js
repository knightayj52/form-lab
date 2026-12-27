// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { access, validClient, drive, DATA, VIDEO, expired } from './drive.js'
import { GOOGLE_CLIENT_ID } from './google-config.js'
import { guest, storageFor, storageMessage } from './store.js'

const localId = 'form-lab.public-client'
function configured() {
  try {
    return GOOGLE_CLIENT_ID || localStorage.getItem(localId) || ''
  } catch {
    return GOOGLE_CLIENT_ID
  }
}
const $ = id => document.getElementById(id)
const put = (id, text) => ($(id).textContent = text)
const click = (id, fn) => ($(id).onclick = fn)
const message = s => put('cloudMessage', s)
const fresh = a => a?.until > Date.now()
let script
function sdk() {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  if (!script)
    script = new Promise((ok, fail) => {
      const tag = document.createElement('script')
      tag.src = 'https://accounts.google.com/gsi/client'
      tag.async = true
      tag.onload = ok
      tag.onerror = () => {
        script = null
        tag.remove()
        fail(Error('Google 로그인 모듈을 불러오지 못했습니다. 네트워크를 확인하세요.'))
      }
      document.head.append(tag)
    })
  return script
}
export function setupAccount({ switchTo, flush, canSwitch, reload, activeKey, toast }) {
  let id = configured(),
    auth = null,
    store = guest,
    sdkReady = false,
    loading = false,
    connecting = false,
    job = null,
    timer,
    autoTimer
  const pending = new Map()
  const granted = p => fresh(auth) && auth.permissions.includes(p)
  const enabled = () => granted(DATA) && $('autoCloud').checked
  const say = s => {
    message(s)
    toast(s)
  }
  put('origin', location.origin)
  $('clientId').value = id
  function paint() {
    const signed = !!auth,
      lock = connecting || !!job
    put('profileName', auth?.name || '게스트')
    put('profileMail', auth?.email || '이 기기에만 기록을 저장합니다.')
    put('accountBadge', signed ? '내 계정' : '로그인')
    $('signOut').hidden = $('copyGuest').hidden = !signed
    $('signIn').hidden = signed && fresh(auth)
    $('clientSettings').hidden = signed || !!GOOGLE_CLIENT_ID
    put(
      'signIn',
      signed
        ? 'Google 다시 연결'
        : !validClient(id)
          ? 'Google 로그인 설정'
          : loading
            ? 'Google 준비 중…'
            : sdkReady
              ? 'Google 계정으로 로그인'
              : 'Google 로그인 준비'
    )
    put(
      'authHint',
      !validClient(id)
        ? 'Google 로그인에는 웹 클라이언트 ID가 필요합니다. 설정 전에도 게스트로 분석할 수 있어요.'
        : connecting
          ? 'Google 계정을 확인하고 있습니다.'
          : signed
            ? '다시 열면 로그인이 필요합니다. 게스트 기록은 별도로 보관합니다.'
            : 'Google 계정별로 기록이 구분됩니다. Drive는 로그인 후 선택해 연결하세요.'
    )
    put(
      'driveState',
      !signed
        ? '로그인 필요'
        : !fresh(auth)
          ? '다시 연결 필요'
          : granted(DATA) && granted(VIDEO)
            ? '기록 · 영상 연결됨'
            : granted(DATA)
              ? '기록 연결됨'
              : granted(VIDEO)
                ? '영상 연결됨'
                : '연결 전'
    )
    $('dataControls').hidden = !granted(DATA)
    $('connectData').hidden = granted(DATA)
    $('connectVideo').hidden = granted(VIDEO)
    $('stopCloud').hidden = !job
    for (const el of [
      'applyClient',
      'forgetClient',
      'signOut',
      'signIn',
      'copyGuest',
      'connectData',
      'connectVideo',
      'pushCloud',
      'pullCloud',
      'autoCloud'
    ])
      $(el).disabled = lock || loading || (!signed && ['connectData', 'connectVideo'].includes(el))
  }
  async function prepare() {
    if (!validClient(id) || loading || sdkReady) return
    loading = true
    paint()
    try {
      await sdk()
      sdkReady = true
    } catch (e) {
      say(e.message)
    } finally {
      loading = false
      paint()
    }
  }
  click('applyClient', () => {
    const value = $('clientId').value.trim()
    if (!validClient(value)) return toast('웹 클라이언트 ID 형식을 확인하세요. 비밀키는 입력하지 마세요.')
    try {
      localStorage.setItem(localId, value)
    } catch {
      return toast('이 브라우저에서 설정을 저장할 수 없습니다.')
    }
    id = value
    $('clientSettings').open = false
    paint()
    prepare()
    toast('이 기기에 공개 ID를 저장했습니다.')
  })
  click('forgetClient', () => {
    try {
      localStorage.removeItem(localId)
    } catch {
      return toast('설정을 지우지 못했습니다.')
    }
    id = $('clientId').value = ''
    paint()
    toast('이 기기의 ID 설정을 지웠습니다.')
  })
  async function authorize(extra) {
    if (!validClient(id)) {
      $('clientSettings').open = true
      $('clientId').focus()
      return
    }
    if (!sdkReady) return prepare()
    if (connecting || job || (!auth && !canSwitch())) return
    connecting = true
    paint()
    try {
      const permissions = [...new Set([...(auth?.permissions || []), ...(extra ? [extra] : [])])]
      const next = await access(id, permissions, auth?.sub, window.google.accounts.oauth2)
      if (!auth) {
        const db = storageFor(next.sub)
        if (!(await switchTo(db))) return
        store = db
      }
      auth = next
      clearTimeout(timer)
      timer = setTimeout(
        () => {
          if (auth === next) {
            auth.token = ''
            say(expired)
            paint()
          }
        },
        Math.max(0, next.until - Date.now())
      )
      say(
        extra === DATA
          ? '기록 연결 완료 · 기록 복원으로 이전 분석을 가져오세요.'
          : extra === VIDEO
            ? '영상 연결 완료 · 분석 화면에서 저장할 영상을 선택하세요.'
            : 'Google 계정이 연결됐습니다.'
      )
      if (enabled() && pending.size) schedule()
    } catch (e) {
      say(e.message || 'Google 설정을 확인하세요.')
    } finally {
      connecting = false
      paint()
    }
  }
  click('signIn', () => authorize())
  click('connectData', () => authorize(DATA))
  click('connectVideo', () => authorize(VIDEO))
  click('signOut', async () => {
    if (connecting || job || !canSwitch()) return
    connecting = true
    paint()
    try {
      if (!(await switchTo(guest))) return
      clearTimeout(timer)
      clearTimeout(autoTimer)
      pending.clear()
      auth = null
      store = guest
      $('autoCloud').checked = false
      message('')
      toast('로그아웃했습니다. 게스트 기록으로 돌아갑니다.')
    } finally {
      connecting = false
      paint()
    }
  })
  click('stopCloud', () => job?.abort())
  async function run(title, fn) {
    if (!auth || connecting || job) return false
    job = new AbortController()
    const { signal } = job
    paint()
    message(title)
    try {
      if (!(await flush())) throw Error('기기에 먼저 저장해 주세요.')
      signal.throwIfAborted()
      const result = await fn(drive(auth, fetch, signal), signal)
      if (result) say(result)
      else message('')
      return true
    } catch (e) {
      if (e.message === expired) {
        auth.token = ''
        auth.until = 0
      }
      say(
        signal.aborted
          ? '전송을 중지했습니다. 이미 완료된 기록은 유지됩니다.'
          : /QuotaExceededError|RecordLimitError/.test(e.name)
            ? storageMessage(e)
            : e.message || '전송 실패 · 다시 시도하세요.'
      )
      return false
    } finally {
      await reload()
      job = null
      paint()
    }
  }
  async function backup(all) {
    return run('Drive 기록 확인 중…', async (api, signal) => {
      const index = await api.latest()
      const records = await store.listSessions()
      for (const [key, saved] of pending)
        if (!records.some(s => s.key === key && s.saved === saved)) pending.delete(key)
      const list = records.filter(s => all || pending.has(s.key))
      let count = 0
      for (const [i, s] of list.entries()) {
        signal.throwIfAborted()
        message('백업 중 · ' + (i + 1) + ' / ' + list.length)
        if (!index.has(s.key) || index.get(s.key).saved < s.saved) {
          const pair = await store.snapshot(s.key)
          if (!pair || pair.summary.saved !== s.saved) continue
          const { record } = pair
          if (await api.backup(s, record, index)) count++
        }
        if (pending.get(s.key) === s.saved) pending.delete(s.key)
      }
      return '기록 ' + count + '건 백업 · Drive의 같거나 더 최근 기록은 유지했습니다.'
    })
  }
  function schedule() {
    clearTimeout(autoTimer)
    autoTimer = setTimeout(async () => {
      if (!enabled() || !pending.size) return
      if (job || connecting) return schedule()
      if ((await backup(false)) && pending.size) schedule()
    }, 4000)
  }
  $('autoCloud').onchange = () => {
    if (!enabled()) {
      pending.clear()
      clearTimeout(autoTimer)
      return message('자동 백업을 껐습니다.')
    }
    message('이번 로그인 동안 지금부터 변경한 기록을 백업합니다. 기존 기록은 기록 백업을 누르세요.')
  }
  click('pushCloud', () => {
    if (confirm('이 계정의 운동명, 파일명, 좌표와 피드백을 Drive에 백업할까요? 영상은 제외됩니다.'))
      backup(true)
  })
  click('pullCloud', () =>
    run('백업 확인 중…', async (api, signal) => {
      const index = await api.latest()
      const local = new Map((await store.listSessions()).map(s => [s.key, s.saved]))
      const list = [...index.values()]
        .filter(f => !local.has(f.key) || f.saved > local.get(f.key))
        .sort((a, b) => b.saved.localeCompare(a.saved))
      if (!list.length) return '새로 복원할 기록이 없습니다.'
      const existing = list.filter(f => local.has(f.key)).length
      if (
        !confirm(
          '새 기록 ' +
            (list.length - existing) +
            '건과 Drive 쪽이 더 최근인 ' +
            existing +
            '건을 복원할까요? 기존 기록은 더 최근 버전으로 교체하며 열어 둔 영상은 건너뜁니다.'
        )
      )
        return ''
      let count = 0,
        skipped = 0
      for (const [i, file] of list.entries()) {
        signal.throwIfAborted()
        message('복원 중 · ' + (i + 1) + ' / ' + list.length)
        if (file.key === activeKey()) {
          skipped++
          continue
        }
        const { summary, record } = await api.download(file)
        signal.throwIfAborted()
        if (file.key === activeKey()) {
          skipped++
          continue
        }
        await store.saveSession(summary, record, local.get(file.key) ?? null)
        count++
      }
      return count + '건 복원 완료' + (skipped ? ' · 현재 영상은 앱을 다시 연 뒤 복원하세요.' : '')
    })
  )
  click('copyGuest', () =>
    run('게스트 기록 확인 중…', async (_, signal) => {
      const records = await guest.listSessions()
      const keys = new Set((await store.listSessions()).map(x => x.key))
      const list = records.filter(s => !keys.has(s.key) && s.key !== activeKey())
      if (!list.length) return '복사할 새 게스트 기록이 없습니다.'
      if (
        !confirm(
          '이 기기의 게스트 기록 ' +
            list.length +
            '건을 ' +
            auth.email +
            ' 계정의 기기 저장 공간에 복사할까요? Drive 전송은 별도입니다.'
        )
      )
        return ''
      for (const s of list) {
        signal.throwIfAborted()
        const pair = await guest.snapshot(s.key)
        if (!pair || pair.summary.saved !== s.saved)
          throw Error('게스트 기록이 변경됐습니다. 다시 시도하세요.')
        await store.saveSession(s, pair.record, null)
      }
      return list.length + '건 복사 완료 · 원래 게스트 기록도 보존했습니다.'
    })
  )
  async function saveVideo(blob, name, label) {
    if (!granted(VIDEO)) {
      toast('마이에서 로그인한 후 영상 저장을 연결하세요.')
      return false
    }
    if (job || connecting) {
      toast('기존 전송이 끝난 뒤 다시 시도하세요.')
      return false
    }
    if (
      !confirm(
        label +
          ' 전체를 ' +
          auth.email +
          '의 내 드라이브에 저장할까요? (' +
          (blob.size / 1048576).toFixed(1) +
          ' MB)'
      )
    )
      return false
    return run('영상 전송 중…', async api => {
      await api.video(blob, name)
      return '내 드라이브에 영상을 저장했습니다.'
    })
  }
  paint()
  return {
    prepare,
    saveVideo,
    canVideo: () => granted(VIDEO),
    refresh: paint,
    changed(s) {
      if (enabled()) {
        pending.set(s.key, s.saved)
        schedule()
      }
    },
    removed(key) {
      pending.delete(key)
    }
  }
}
