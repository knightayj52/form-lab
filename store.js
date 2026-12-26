// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
// 분석 결과를 이 기기의 브라우저(IndexedDB)에 저장한다. 서버로 보내지 않으며 영상 원본은 저장하지 않는다.
// summaries: 목록에 쓰는 가벼운 요약 / records: 같은 영상을 다시 열 때 복원할 관절 좌표와 반복 경계
const NAME = 'form-lab'
const KEEP = 120 // 오래된 기록은 이 개수를 넘으면 지운다.
let opening

function database() {
  if (!globalThis.indexedDB) return Promise.reject(Error('이 브라우저는 기기 저장을 지원하지 않습니다.'))
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('summaries', { keyPath: 'key' })
      request.result.createObjectStore('records', { keyPath: 'key' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  opening.catch(() => (opening = null))
  return opening
}
// 하나의 트랜잭션 안에서 작업하고, 끝나면 결과를 돌려준다.
async function run(mode, work) {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['summaries', 'records'], mode)
    let result
    tx.oncomplete = () => resolve(result)
    tx.onerror = tx.onabort = () => reject(tx.error || Error('기기 저장에 실패했습니다.'))
    result = work(tx.objectStore('summaries'), tx.objectStore('records'))
  })
}
const ask = request =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

// 같은 영상(같은 지문)은 하나의 기록으로 덮어쓴다.
export const keyOf = id => id.digest + ':' + id.size

export async function saveSession(summary, record) {
  await run('readwrite', (summaries, records) => {
    summaries.put(summary)
    records.put({ key: summary.key, record })
  })
  const all = await listSessions()
  for (const old of all.slice(KEEP)) await deleteSession(old.key)
}
export async function listSessions() {
  const all = await run('readonly', summaries => ask(summaries.getAll()))
  // 촬영일(파일 날짜)이 최근인 것부터. 같은 날이면 나중에 저장한 것이 먼저.
  return all.sort((a, b) => (b.when || 0) - (a.when || 0) || (a.saved < b.saved ? 1 : -1))
}
export async function loadSession(key) {
  const found = await run('readonly', (_, records) => ask(records.get(key)))
  return found?.record || null
}
export function deleteSession(key) {
  return run('readwrite', (summaries, records) => {
    summaries.delete(key)
    records.delete(key)
  })
}
