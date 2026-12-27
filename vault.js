// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { unpack } from './drive.js'
import { download } from './share.js'
import { normalizeSet, validDate, liveNote, equipment, sessionFields, localDay, allSets } from './journal.js'
import { validPlan } from './planner.js'
import { liveModes } from './realtime.js'
import { signals, views, profiles } from './profiles.js'
import { allowedFocus, patterns } from './patterns.js'
import { regions } from './training.js'
import { kinds, elapsed } from './workout.js'
import { KEEP } from './store.js'

const version = 'form-lab-local/1'
function check(value) {
  if (!value) throw Error('백업 파일 형식이나 기록 내용이 잘못되었습니다. 원본 파일을 확인하세요.')
}
const str = (x, max = 100) => typeof x === 'string' && x.trim().length > 0 && x.length <= max
const id = x => str(x) && /^[a-z0-9-]+$/i.test(x)
const int = (x, a = 0, b = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(x) && x >= a && x <= b
function unique(list, key, max = 100000) {
  check(
    Array.isArray(list) &&
      list.length <= max &&
      list.every(x => x && typeof x === 'object') &&
      new Set(list.map(key)).size === list.length
  )
  return list
}
export function templateOf(x) {
  check(
    str(x.name, 40) &&
      Object.hasOwn(profiles, x.exercise) &&
      Object.hasOwn(views, x.camera) &&
      [0, 1].includes(x.side) &&
      [0, 1, -1].includes(x.direction) &&
      typeof x.autoSide === 'boolean' &&
      allowedFocus(x.signal, x.focus)
  )
  check(x.exercise === 'highrow' ? x.signal === 'pull' : Object.hasOwn(signals, x.signal))
  if (['squat', 'frontSquat'].includes(x.exercise)) check(x.signal === profiles[x.exercise][1])
  check(
    x.pattern === 'auto' || (Object.hasOwn(patterns, x.pattern) && patterns[x.pattern].signal === x.signal)
  )
  if (x.exercise !== 'custom') check(x.pattern === 'auto' && x.focus === 'auto')
  const { name, exercise, signal, direction, side, autoSide, camera, pattern, focus } = x
  return {
    name,
    exercise,
    signal,
    direction,
    side,
    autoSide,
    camera,
    pattern,
    focus,
    customName: ['custom', 'hold'].includes(exercise) ? name : ''
  }
}
function checkedPlan(p) {
  if (!p) return null
  check(
    validPlan(p) &&
      p.excluded.every(x => str(x)) &&
      p.schedule.every(d => d.items.every(a => str(a.title) && typeof a.reason === 'string'))
  )
  return p
}
function checkedSet(s) {
  check(id(s.id) && (!s.video || (typeof s.video === 'string' && /^[a-f0-9]{64}:\d+$/.test(s.video))))
  if (s.workout) check(id(s.workout) && id(s.slot) && kinds.includes(s.kind) && regions.includes(s.region))
  return { ...normalizeSet(s), ...sessionFields(s), ...liveNote(s.live), id: s.id, video: s.video || null }
}
function validateLog(data) {
  const sets = unique(data.sets, x => x.id).map(checkedSet)
  const routines = unique(data.routines, x => x.id).map(r => {
    check(
      id(r.id) &&
        str(r.name, 100) &&
        Array.isArray(r.names) &&
        r.names.length > 0 &&
        r.names.length <= 40 &&
        r.names.every(v => str(v, 100))
    )
    return { id: r.id, name: r.name, names: r.names }
  })
  const machines = unique(data.machines || [], x => x.title, 30).map(({ title, mode, vector }) => {
    check(
      str(title, 40) &&
        Object.hasOwn(liveModes, mode) &&
        Array.isArray(vector) &&
        vector.length === 256 &&
        vector.every(x => int(x, 0, 1000))
    )
    return { title, mode, vector }
  })
  const workouts = unique(data.workouts || [], w => w.id).map(({ id: key, date, end, seconds }) => {
    check(id(key) && validDate(date) && int(end, 1) && int(seconds))
    return { id: key, date, end, seconds }
  })
  const templates = unique(data.templates || [], x => x.name, 40).map(templateOf)
  let active = null
  if (data.active) {
    const w = data.active
    check(
      id(w.id) && !workouts.some(x => x.id === w.id) && validDate(w.date) && int(w.seconds) && int(w.running)
    )
    unique(w.items, x => x.id, 40)
    check(
      w.items.some(x => x.id === w.current) &&
        w.items.every(
          x =>
            id(x.id) &&
            str(x.title) &&
            regions.includes(x.region) &&
            equipment.includes(x.equipment) &&
            Object.hasOwn(liveModes, x.mode) &&
            int(x.rest, 0, 3600) &&
            int(x.reps, 1, 9999) &&
            int(x.sets, 1, 5)
        )
    )
    active = { ...w, running: 0 }
  }
  check(!data.goal || int(data.goal, 1, 7))
  return {
    sets,
    routines,
    machines,
    templates,
    workouts,
    active,
    goal: data.goal || null,
    plan: checkedPlan(data.plan),
    previousPlan: checkedPlan(data.previousPlan)
  }
}
export function verifyBundle(bundle) {
  check(bundle?.format === version && bundle.log)
  const records = unique(bundle.records, x => x.summary?.key, KEEP).map(x => {
    const item = unpack(
      { format: 'form-lab-drive/1', owner: 'local', summary: x.summary, record: x.record },
      'local'
    )
    const { arms, form } = x.summary
    if (arms) {
      check(
        Object.entries(arms).every(
          ([k, a]) =>
            ['양팔', '왼팔', '오른팔'].includes(k) &&
            int(a.count) &&
            [a.rom, a.total].every(n => n == null || Number.isFinite(n))
        )
      )
      item.summary.arms = arms
    }
    if (form) {
      check([form.variation, form.delta].every(n => n == null || Number.isFinite(n)))
      item.summary.form = { variation: form.variation, delta: form.delta }
    }
    return item
  })
  return { records, log: validateLog(bundle.log) }
}
export function mergeBundle(local, existing, bundle) {
  const incoming = verifyBundle(bundle)
  const records = incoming.records.filter(x => !existing.some(s => s.key === x.summary.key))
  if (records.length + existing.length > KEEP) throw Error('복원 후 분석 기록이 120개를 초과합니다.')
  const keys = new Set([...existing, ...records.map(x => x.summary)].map(s => s.key))
  const log = incoming.log
  const merged = { ...local }
  const linked = new Set(local.sets.map(s => s.video).filter(Boolean))
  let missing = 0,
    skipped = 0,
    added = 0
  for (const [field, k] of [
    ['sets', 'id'],
    ['routines', 'id'],
    ['machines', 'title'],
    ['templates', 'name'],
    ['workouts', 'id']
  ]) {
    const old = local[field] || [],
      known = new Set(old.map(x => x[k]))
    const extra = log[field].filter(x => {
      if (known.has(x[k]) || (field === 'workouts' && local.active?.id === x.id)) {
        skipped++
        return false
      }
      if (field === 'sets' && x.video) {
        if (!keys.has(x.video)) {
          missing++
          return false
        }
        if (linked.has(x.video)) {
          skipped++
          return false
        }
        linked.add(x.video)
      }
      return true
    })
    merged[field] = [...old, ...extra]
    added += extra.length
  }
  if (merged.machines.length > 30 || merged.templates.length > 40)
    throw Error('기구 30개 또는 내 분석 기준 40개 한도를 초과합니다.')
  if (!local.plan && log.plan) {
    merged.plan = log.plan
    merged.previousPlan = log.previousPlan
    added++
  }
  if (!local.goal && log.goal) {
    merged.goal = log.goal
    added++
  }
  if (!local.active && log.active && !merged.workouts.some(x => x.id === log.active.id)) {
    merged.active = log.active
    added++
  }
  return { records, merged, added, missing, duplicates: skipped + bundle.records.length - records.length }
}
export function csvOf(sets) {
  const cell = x => {
    let s = String(x ?? '')
    if (typeof x === 'string' && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s)) s = "'" + s
    return '"' + s.replaceAll('"', '""') + '"'
  }
  return (
    '\uFEFF' +
    [
      [
        '날짜',
        '운동명',
        '기구',
        '부위',
        '중량(kg)',
        '횟수',
        'RPE',
        'RIR',
        '휴식(초)',
        '세트 유형',
        '좌우',
        '출처'
      ],
      ...sets.map(s => [
        s.date,
        s.title,
        s.equipment,
        s.region,
        s.kg,
        s.reps,
        s.rpe,
        s.rir,
        s.rest,
        s.kind,
        s.arm,
        s.video ? '영상' : s.live ? '실시간' : '직접'
      ])
    ]
      .map(row => row.map(cell).join(','))
      .join('\r\n')
  )
}
export function openVault({ open, db, journal, reload, modal }) {
  open(
    '내 기록 이전',
    `<section class="journal"><p>현재 사용자 공간의 일지·세션·계획·루틴·기구·분석 기준과 영상별 관절 좌표를 한 파일로 옮깁니다.</p><small>원본 영상과 로그인 정보는 제외합니다. 파일명과 운동 기록이 포함된 암호화되지 않은 파일이므로 개인 공간에 보관하세요.</small>
 <button id="bundle30" class="cta">전체 백업 파일 저장</button><button id="csv30">운동 일지 CSV 저장</button>
 <label>다른 기기에서 복원<input id="import30" type="file" accept=".json,application/json"></label>
 <small>현재 기기 기록을 우선합니다. 같은 분석과 식별자가 같은 세트, 동일한 기구명·분석 기준명은 건너뜁니다. 계획·목표·진행 중 운동은 비어 있을 때만 채웁니다. 가져온 운동은 일시 정지됩니다.</small>
 <p id="previewVault" role="status"></p><button id="merge30" hidden>확인한 기록 추가</button></section>`
  )
  const $ = id => document.getElementById(id)
  const preview = $('previewVault'),
    merge = $('merge30'),
    input = $('import30')
  const buttons = [$('bundle30'), $('csv30'), input, merge]
  let generation = 0
  function task(fn) {
    return async () => {
      const n = ++generation
      buttons.forEach(b => (b.disabled = true))
      merge.hidden = true
      preview.textContent = '기록 확인 중…'
      const working = () => n === generation && modal.open && preview.isConnected
      try {
        await fn(working)
      } catch (e) {
        preview.textContent = e instanceof SyntaxError ? 'JSON 백업 파일을 확인하세요.' : e.message
      } finally {
        buttons.forEach(b => (b.disabled = false))
      }
    }
  }
  $('bundle30').onclick = task(async working => {
    if (!journal.isCurrent()) throw Error('다른 창에서 변경했습니다. 새로고침 후 다시 시도하세요.')
    const data = journal.data()
    const records = []
    for (const s of await db.listSessions()) {
      if (!working()) return
      const pair = await db.snapshot(s.key)
      if (!pair || pair.summary.saved !== s.saved) throw Error('분석이 변경됐습니다. 다시 백업하세요.')
      records.push(pair)
    }
    const log = {
      ...data,
      until: 0,
      active: data.active ? { ...data.active, running: 0, seconds: elapsed(data.active) } : null
    }
    const bundle = { format: version, log, records }
    if (!journal.isCurrent()) throw Error('일지가 변경됐습니다. 다시 내보내세요.')
    verifyBundle(bundle)
    const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json' })
    if (working()) {
      download(blob, 'local-' + localDay() + '.json')
      preview.textContent =
        '분석 ' + records.length + '건 · 일지 ' + log.sets.length + '건을 파일로 만들었습니다.'
    }
  })
  $('csv30').onclick = task(async working => {
    const sets = allSets(journal.manual(), (await db.listSessions()).map(journal.attach))
    if (working()) {
      download(new Blob([csvOf(sets)], { type: 'text/csv;charset=utf-8' }), 'sets-' + localDay() + '.csv')
      preview.textContent = sets.length + '세트를 내보냈습니다.'
    }
  })
  input.onchange = task(async working => {
    const file = input.files[0]
    input.value = ''
    if (!file) return
    const original = journal.data(),
      bundle = JSON.parse(await file.text())
    const next = mergeBundle(original, await db.listSessions(), bundle)
    if (!working()) return
    preview.textContent =
      '추가할 분석 ' +
      next.records.length +
      '건 · 일지 및 설정 ' +
      next.added +
      '건 · 중복 ' +
      next.duplicates +
      '건 · 연결할 분석이 없는 일지 ' +
      next.missing +
      '건 제외'
    merge.hidden = !(next.records.length || next.added)
    merge.onclick = task(async valid => {
      if (!valid() || !journal.isCurrent() || original !== journal.data())
        throw Error('기록이 바뀌었습니다. 다시 확인하세요.')
      if (next.records.length) await db.addMissing(next.records)
      if (!valid() || !journal.isCurrent() || original !== journal.data() || !journal.patch(next.merged)) {
        await reload()
        throw Error(
          '일지 저장이 완료되지 않았습니다. 추가된 분석은 유지됩니다. 용량 확인 후 다시 복원하세요.'
        )
      }
      await reload()
      preview.textContent = '복원 완료 · 기존 기록은 그대로 유지했습니다.'
    })
  })
}
