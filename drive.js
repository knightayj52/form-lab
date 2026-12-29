// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { restore } from './engine.js'
import { keyOf } from './store.js'
import { signals } from './profiles.js'

export const DATA = 'https://www.googleapis.com/auth/drive.appdata'
export const VIDEO = 'https://www.googleapis.com/auth/drive.file'
export const validClient = id =>
  typeof id === 'string' && /^\d+(?:-[a-zA-Z0-9_-]+)?\.apps\.googleusercontent\.com$/.test(id)
const profile = 'https://openidconnect.googleapis.com/v1/userinfo'
const api = 'https://www.googleapis.com/drive/v3/files'
const upload = 'https://www.googleapis.com/upload/drive/v3/files'
const maxBytes = 16000000
const wrong = () => {
  throw Error('백업 형식이나 계정이 일치하지 않습니다.')
}
export const expired = 'Google 연결이 만료됐습니다. 마이에서 다시 연결하세요.'
export function access(clientId, permissions, subject, oauth, request = fetch) {
  if (!validClient(clientId) || !oauth)
    throw Error('Google 로그인을 준비하지 못했습니다. 설정과 네트워크를 확인하세요.')
  return new Promise((resolve, reject) => {
    const fail = () => reject(Error('Google 연결을 마치지 못했습니다. 팝업을 허용하고 다시 시도하세요.'))
    const client = oauth.initTokenClient({
      client_id: clientId,
      scope: ['openid', 'email', 'profile', ...permissions].join(' '),
      include_granted_scopes: false,
      prompt: subject ? '' : 'select_account',
      ...(subject ? { login_hint: subject } : {}),
      error_callback: fail,
      callback: async result => {
        try {
          if (result.error || !result.access_token || !(result.expires_in > 0)) return fail()
          const scopes = new Set((result.scope || '').split(/\s+/))
          if (permissions.some(s => !scopes.has(s)))
            throw Error('요청한 Drive 권한이 없어 기존 연결을 유지합니다.')
          const response = await request(profile, {
            headers: { Authorization: 'Bearer ' + result.access_token },
            cache: 'no-store',
            redirect: 'error'
          })
          if (!response.ok) return fail()
          const { sub, email, name } = await response.json()
          if (typeof sub !== 'string' || !/^[-\w]{1,255}$/.test(sub) || typeof email !== 'string' || !email)
            return fail()
          if (subject && sub !== subject) throw Error('처음 로그인한 Google 계정을 선택하세요.')
          resolve({
            sub,
            email,
            name: typeof name === 'string' ? name : email,
            token: result.access_token,
            until: Date.now() + result.expires_in * 1000 - 10000,
            permissions: [...permissions]
          })
        } catch (e) {
          reject(e)
        }
      }
    })
    client.requestAccessToken()
  })
}

// 원본 파일 없이 복원하므로 영상 식별자·요약과 기존 좌표 검증을 모두 거친다.
export function unpack(item, owner) {
  if (!item || item.format !== 'form-lab-drive/1' || item.owner !== owner) wrong()
  const { summary: s, record: r } = item,
    id = r?.id
  const date = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v
  const text = (v, len) => typeof v === 'string' && v.length <= len
  if (
    !s ||
    !id ||
    !text(id.digest, 64) ||
    !/^[0-9a-f]{64}$/.test(id.digest) ||
    ![id.width, id.height, id.size].every(v => Number.isSafeInteger(v) && v > 0) ||
    !Number.isFinite(id.duration) ||
    id.duration <= 0 ||
    s.key !== keyOf(id) ||
    !date(s.saved) ||
    !Number.isSafeInteger(s.when) ||
    Math.abs(s.when) > 8640000000000000 ||
    !text(s.title, 100) ||
    !text(s.name, 1024) ||
    !text(s.signal, 30) ||
    !(s.signal === 'pull' || Object.hasOwn(signals, s.signal)) ||
    ![null, undefined, '°', 'px', '%'].includes(s.unit) ||
    ![s.avgRom, s.avgTotal].every(v => v == null || Number.isFinite(v)) ||
    !Array.isArray(s.findings) ||
    s.findings.length > 100 ||
    s.findings.some(
      f => !f || !['good', 'warn', 'info'].includes(f.level) || !text(f.title, 180) || !text(f.text, 5000)
    ) ||
    !['good', 'warn', 'info'].every(
      k => Number.isSafeInteger(s.counts?.[k]) && s.counts[k] >= 0 && s.counts[k] <= 100
    )
  )
    wrong()
  const data = restore(r, id)
  if (s.exercise !== data.exercise || s.reps !== data.reps.length) wrong()
  const { method, exercise, pattern, focus, camera } = data
  return {
    summary: {
      key: s.key,
      saved: s.saved,
      when: s.when,
      title: s.title,
      name: s.name,
      signal: s.signal,
      reps: s.reps,
      avgRom: s.avgRom,
      avgTotal: s.avgTotal,
      ...([0, 1].includes(s.measuredSide) ? { measuredSide: s.measuredSide } : {}),
      unit: s.unit,
      findings: s.findings,
      counts: s.counts,
      method,
      exercise,
      pattern,
      focus,
      camera
    },
    record: { ...data, id, version: 'form-lab/0.8' }
  }
}
const fileId = id => {
  if (typeof id !== 'string' || !/^[-_a-zA-Z0-9]+$/.test(id)) wrong()
  return id
}
export function drive(auth, request = fetch, signal) {
  const call = async (url, permission, options = {}) => {
    if (!auth?.token || !Number.isFinite(auth.until) || auth.until <= Date.now()) throw Error(expired)
    if (!auth.permissions.includes(permission)) throw Error('설정에서 해당 Drive 기능을 먼저 연결하세요.')
    const result = await request(url, {
      ...options,
      headers: { ...options.headers, Authorization: 'Bearer ' + auth.token },
      signal,
      cache: 'no-store',
      redirect: 'error'
    })
    if (result.status === 401) throw Error(expired)
    if (!result.ok)
      throw Error(
        result.status === 403
          ? 'Drive API 사용 설정, 계정 권한과 저장 공간을 확인하세요.'
          : 'Drive 요청 실패 (' + result.status + '). 다시 시도하세요.'
      )
    return result
  }
  async function latest() {
    const all = new Map(),
      seen = new Set()
    let pageToken = ''
    do {
      if (seen.has(pageToken)) throw Error('Drive 목록을 다시 불러오세요.')
      seen.add(pageToken)
      const params = new URLSearchParams({
        spaces: 'appDataFolder',
        q: "trashed = false and appProperties has { key='formlab' and value='record1' }",
        fields: 'nextPageToken,files(id,appProperties,size)',
        pageSize: '100',
        ...(pageToken ? { pageToken } : {})
      })
      const json = await (await call(api + '?' + params, DATA)).json()
      for (const f of json.files) {
        const { key, saved } = f.appProperties || {}
        if (
          !/^[a-f0-9]{64}:\d+$/.test(key) ||
          !Number.isFinite(Date.parse(saved)) ||
          new Date(saved).toISOString() !== saved
        )
          continue
        if (!all.has(key) || saved > all.get(key).saved)
          all.set(key, { id: fileId(f.id), key, saved, size: Number(f.size) })
      }
      pageToken = json.nextPageToken
    } while (pageToken)
    return all
  }
  // 단일 세션 URI로 파일 내용 전송. 위치 헤더를 검증한 뒤에만 토큰을 사용한다.
  async function send(metadata, blob, permission, id = '') {
    const begin = await call(
      upload + (id ? '/' + fileId(id) : '') + '?uploadType=resumable&fields=id',
      permission,
      {
        method: id ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': blob.type,
          'X-Upload-Content-Length': String(blob.size)
        },
        body: JSON.stringify(metadata)
      }
    )
    const endpoint = new URL(begin.headers.get('Location'))
    if (
      endpoint.origin !== 'https://www.googleapis.com' ||
      !endpoint.pathname.startsWith('/upload/drive/v3/files') ||
      endpoint.username ||
      endpoint.password
    )
      wrong()
    const result = await call(endpoint.href, permission, {
      method: 'PUT',
      headers: { 'Content-Type': blob.type },
      body: blob
    })
    return fileId((await result.json()).id)
  }
  async function backup(summary, record, index) {
    const { key, saved } = summary,
      old = index.get(key)
    if (old && old.saved >= saved) return false
    const item = { format: 'form-lab-drive/1', owner: auth.sub, summary, record }
    const data = unpack(item, auth.sub)
    const blob = new Blob([JSON.stringify({ ...item, ...data })], { type: 'application/json' })
    if (blob.size > maxBytes) throw Error('백업 한도 16MB를 넘는 기록입니다. 구간을 줄여 주세요.')
    const meta = {
      appProperties: { formlab: 'record1', key, saved },
      ...(!old ? { name: 'form-lab-' + key.slice(0, 16) + '.json', parents: ['appDataFolder'] } : {})
    }
    const id = await send(meta, blob, DATA, old?.id)
    index.set(key, { key, saved, id, size: blob.size })
    return true
  }
  async function download(file) {
    if (!(file.size > 0 && file.size <= maxBytes)) wrong()
    const response = await call(api + '/' + fileId(file.id) + '?alt=media', DATA)
    const bytes = await response.blob()
    if (bytes.size > maxBytes) wrong()
    const result = unpack(JSON.parse(await bytes.text()), auth.sub)
    if (result.summary.key !== file.key || result.summary.saved !== file.saved) wrong()
    return result
  }
  async function video(blob, name) {
    if (!blob?.size || !blob.type.startsWith('video/')) throw Error('영상 파일을 확인하세요.')
    return send({ name: 'FORM LAB · ' + name, mimeType: blob.type }, blob, VIDEO)
  }
  return { latest, backup, download, video }
}
