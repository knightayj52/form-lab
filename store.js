// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
// 분석 결과를 이 기기의 브라우저(IndexedDB)에 저장한다. 서버로 보내지 않으며 영상 원본은 저장하지 않는다.
// summaries: 목록에 쓰는 가벼운 요약 / records: 같은 영상을 다시 열 때 복원할 관절 좌표와 반복 경계
export const accountName = subject => (subject ? 'form-lab-google-' + subject : 'form-lab')
export const KEEP = 120 // 한도에 도달하면 기존 기록을 보존하고 새 기록의 저장을 보류한다.
export const keyOf = id => id.digest + ':' + id.size

export const canStore = (keys, key) => keys.length < KEEP || keys.includes(key)
export function storageFor(subject) {
  let opening

  function database() {
    if (!globalThis.indexedDB) return Promise.reject(Error('이 브라우저는 기기 저장을 지원하지 않습니다.'))
    opening ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(accountName(subject), 1)
      request.onupgradeneeded = () => {
        request.result.createObjectStore('summaries', { keyPath: 'key' })
        request.result.createObjectStore('records', { keyPath: 'key' })
      }
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => {
          db.close()
          opening = null
        }
        db.onclose = () => {
          opening = null
        }
        resolve(db)
      }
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
      let result, failure
      const abort = err => {
        failure = err
        tx.abort()
      }
      tx.oncomplete = () => resolve(result?.result)
      tx.onerror = e => {
        failure ??= e.target.error
      }
      tx.onabort = () => reject(failure || tx.error || Error('기기 저장에 실패했습니다.'))
      try {
        result = work(tx.objectStore('summaries'), tx.objectStore('records'), abort)
      } catch (error) {
        abort(error)
      }
    })
  }

  // 같은 영상(같은 지문)은 하나의 기록으로 덮어쓴다.
  async function saveSession(summary, record, expectedSaved) {
    return run('readwrite', (summaries, records, abort) => {
      const keys = summaries.getAllKeys()
      keys.onsuccess = () => {
        if (!canStore(keys.result, summary.key))
          return abort(new DOMException('기록 한도', 'RecordLimitError'))
        try {
          if (expectedSaved !== undefined) {
            const current = summaries.get(summary.key)
            current.onsuccess = () => {
              if ((current.result?.saved ?? null) !== expectedSaved)
                return abort(Error('현재 기록이 변경됐습니다. 다시 확인하세요.'))
              try {
                summaries.put(summary)
                records.put({ key: summary.key, record })
              } catch (error) {
                abort(error)
              }
            }
            return
          }
          summaries.put(summary)
          records.put({ key: summary.key, record })
        } catch (error) {
          abort(error)
        }
      }
    })
  }
  async function listSessions() {
    const all = await run('readonly', summaries => summaries.getAll())
    // 촬영일(파일 날짜)이 최근인 것부터. 같은 날이면 나중에 저장한 것이 먼저.
    return all.sort((a, b) => (b.when || 0) - (a.when || 0) || (a.saved < b.saved ? 1 : -1))
  }
  async function loadSession(key) {
    const found = await run('readonly', (_, records) => records.get(key))
    return found?.record || null
  }
  function deleteSession(key) {
    return run('readwrite', (summaries, records) => {
      summaries.delete(key)
      records.delete(key)
    })
  }

  // 전송 대기 중 다른 창에서 편집해도 같은 버전의 요약과 좌표를 읽는다.
  function snapshot(key) {
    return run('readonly', (summaries, records) => {
      const a = summaries.get(key),
        b = records.get(key)
      return {
        get result() {
          return a.result && b.result ? { summary: a.result, record: b.result.record } : null
        }
      }
    })
  }
  function addMissing(items) {
    return run('readwrite', (summaries, records, abort) => {
      const keys = summaries.getAllKeys()
      keys.onsuccess = () => {
        const pending = items.filter(item => !keys.result.includes(item.summary.key))
        if (keys.result.length + pending.length > KEEP)
          return abort(Error('분석 기록 120개 한도를 초과합니다.'))
        try {
          for (const { summary, record } of pending) {
            summaries.add(summary)
            records.add({ key: summary.key, record })
          }
        } catch (e) {
          abort(e)
        }
      }
    })
  }
  return {
    listSessions,
    saveSession,
    loadSession,
    deleteSession,
    snapshot,
    addMissing,
    scope: accountName(subject)
  }
}
export const guest = storageFor('')
export const { listSessions, saveSession, loadSession, deleteSession } = guest
export function storageMessage(error) {
  if (error?.name === 'RecordLimitError')
    return '기록 120개가 찼습니다. 필요한 기록을 내보낸 뒤 이전 기록을 정리하세요.'
  if (error?.name === 'QuotaExceededError')
    return '기기 저장 공간이 부족합니다. 공간을 확보하거나 현재 기록을 파일로 내보내세요.'
  return '기기에 저장할 수 없습니다. 브라우저의 저장 권한을 확인하거나 현재 기록을 파일로 내보내세요.'
}

// 쓰기 도중 들어온 변경은 마지막 상태까지 순서대로 반영한다.
// 오류가 나면 현재 화면을 유지하고, 명시적으로 다시 저장할 때만 재시도한다.
export function createSaver(write, status, delay = 700) {
  let pending,
    running,
    timer,
    failure = null,
    removed = false
  function publish() {
    status({ failure, removed, dirty: !!pending || !!running })
  }
  function queue(job) {
    if (removed) return
    pending = job
    clearTimeout(timer)
    if (!failure) timer = setTimeout(flush, delay)
    publish()
  }
  async function drain() {
    while (pending && !failure) {
      const job = pending
      pending = null
      try {
        await write(job)
      } catch (error) {
        pending ??= job
        failure = storageMessage(error)
      }
    }
    return !failure
  }
  function flush() {
    clearTimeout(timer)
    if (running) return running
    if (!pending || failure) return Promise.resolve(!failure)
    running = drain().finally(() => {
      running = null
      publish()
    })
    return running
  }
  function reset(deleted = false) {
    clearTimeout(timer)
    pending = null
    failure = null
    removed = deleted
    publish()
  }
  return {
    queue,
    flush,
    reset,
    get failure() {
      return failure
    },
    get removed() {
      return removed
    }
  }
}
