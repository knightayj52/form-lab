// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { esc } from './views.js'

export const equipment = ['미지정', '맨몸', '덤벨', '바벨', '머신', '케이블', '밴드']
export const posture = ['미지정', '서서', '앉아서', '누워서', '엎드려', '몸통 숙여']
export const support = ['미지정', '지지 없음', '가슴 지지', '등 지지', '한 손 지지']
export const conditionKeys = ['equipment', 'posture', 'support']
export const choices = { equipment, posture, support }
const pad = n => String(n).padStart(2, '0')
export const localDay = (date = new Date()) =>
  [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
export function validDate(x) {
  return typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && localDay(new Date(x + 'T12:00:00')) === x
}
export function liveNote(live) {
  if (!live || typeof live.mode !== 'string' || typeof live.tip !== 'string') return {}
  return { live: { mode: live.mode.slice(0, 40), tip: live.tip.slice(0, 320) } }
}
export function normalizeSet(raw) {
  const title = String(raw.title || '').trim()
  if (!title || title.length > 100 || !validDate(raw.date)) throw Error('운동 이름과 날짜를 확인하세요.')
  const out = { title, date: raw.date, arm: ['왼팔', '오른팔', '양팔'].includes(raw.arm) ? raw.arm : '' }
  for (const [k, low, high, step, label] of [
    ['kg', 0, 5000, 0.01, '중량'],
    ['reps', 1, 9999, 1, '횟수'],
    ['rpe', 1, 10, 0.5, 'RPE'],
    ['rir', 0, 99, 1, 'RIR'],
    ['rest', 0, 3600, 1, '휴식 시간']
  ]) {
    const v = raw[k]
    if ((v == null || v === '') && k !== 'reps') {
      out[k] = null
      continue
    }
    const n = Number(v)
    if (!Number.isFinite(n) || n < low || n > high || Math.abs(n / step - Math.round(n / step)) > 1e-6)
      throw Error(label + ' 입력 범위를 확인하세요.')
    out[k] = n
  }
  for (const k of conditionKeys) out[k] = choices[k].includes(raw[k]) ? raw[k] : choices[k][0]
  return out
}
export const conditionLabel = x => conditionKeys.map(k => x?.[k] || '미지정').join(' · ')
export const volumeText = x =>
  x == null ? '—' : Number(x.toFixed(2)).toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + ' kg'
export function performance(sets) {
  const weighted = sets.filter(s => Number.isFinite(s.kg))
  const volume = weighted.reduce((v, s) => v + s.reps * s.kg, 0)
  const daily = new Map()
  for (const s of weighted) daily.set(s.date, (daily.get(s.date) || 0) + s.kg * s.reps)
  return {
    count: sets.length,
    reps: sets.reduce((n, s) => n + s.reps, 0),
    weighted: weighted.length,
    volume: weighted.length ? +volume.toFixed(2) : null,
    peak: weighted.length ? Math.max(...weighted.map(s => s.kg)) : null,
    bestReps: Math.max(0, ...sets.map(s => s.reps)),
    bestDay: weighted.length ? Math.max(...daily.values()) : null
  }
}
export function linked(s, entries) {
  const item = entries.find(x => x.video === s.key && x.title === s.title)
  if (!item) return s
  const time = new Date(s.when)
  const date = new Date(item.date + 'T12:00:00')
  date.setHours(time.getHours(), time.getMinutes(), time.getSeconds(), time.getMilliseconds())
  return { ...s, when: +date, log: { ...item, reps: s.reps } }
}
export function allSets(entries, records) {
  return [
    ...entries.filter(s => !s.video),
    ...records
      .filter(s => s.reps)
      .map(s => ({
        ...(s.log || {}),
        title: s.title,
        reps: s.reps,
        date: localDay(new Date(s.when)),
        video: s.key
      }))
  ]
}
export function monthGrid(date) {
  const d = new Date(date + 'T12:00:00'),
    year = d.getFullYear(),
    month = d.getMonth()
  return Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) =>
    localDay(new Date(year, month, i + 1))
  )
}
export function routineNames(text) {
  const names = text
    .split(/[\n,]/)
    .map(s => s.trim())
    .filter(Boolean)
  if (!names.length || names.length > 40 || names.some(n => n.length > 80))
    throw Error('운동을 한 줄에 하나씩 40개까지 적어 주세요.')
  return names
}
const clock = sec => pad(Math.floor(sec / 60)) + ':' + pad(sec % 60)
export const remaining = (end, now = Date.now()) => Math.max(0, Math.ceil((end - now) / 1000))
export const selectConditions = data =>
  conditionKeys
    .map(
      (k, i) =>
        '<label>' +
        ['운동 기구', '수행 자세', '지지 조건'][i] +
        '<select name="' +
        k +
        '">' +
        choices[k]
          .map(x => '<option' + (x === data?.[k] ? ' selected' : '') + '>' + x + '</option>')
          .join('') +
        '</select></label>'
    )
    .join('')
export function sessionFields(x) {
  if (!x?.workout) return {}
  return { workout: x.workout, slot: x.slot, kind: x.kind, region: x.region }
}
export function createJournal({ open, modal, records, changed, history, notify, share }) {
  let key,
    content,
    raw,
    date,
    selectedTitle = '',
    routineId,
    alarm,
    announced = 0
  const $ = id => document.getElementById(id)
  function save(next) {
    try {
      if (localStorage.getItem(key) !== raw)
        throw Error('다른 창에서 기록을 변경했습니다. 새로고침 후 다시 시도하세요.')
      const json = JSON.stringify(next)
      localStorage.setItem(key, json)
      content = next
      raw = json
      tick()
      changed()
      return true
    } catch (e) {
      const msg = e.message.startsWith('다른 창')
        ? e.message
        : '기기에 저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.'
      if ($('logError')) $('logError').textContent = msg
      else notify(msg)
      return false
    }
  }
  function tick() {
    clearTimeout(alarm)
    const sec = remaining(content.until)
    if (content.until && !sec && announced !== content.until) {
      announced = content.until
      if (Date.now() - content.until < 4000) {
        notify('휴식이 끝났습니다.')
        try {
          navigator.vibrate?.([140, 80, 140])
        } catch {}
      }
    }
    $('restDock').hidden = !content.until
    $('restClock').textContent = sec ? clock(sec) : '휴식 끝'
    if ($('endRest')) $('endRest').hidden = !content.until
    if ($('timerValue')) $('timerValue').textContent = content.until ? (sec ? clock(sec) : '휴식 끝') : '준비'
    if (sec) alarm = setTimeout(tick, 350)
  }
  function switchSpace(scope) {
    announced = 0
    key = scope + '-training-v1'
    selectedTitle = ''
    routineId = null
    date = localDay()
    content = { sets: [], routines: [], until: 0 }
    try {
      raw = localStorage.getItem(key)
      const data = raw && JSON.parse(raw)
      if (data && Array.isArray(data.sets) && Array.isArray(data.routines)) {
        content = {
          active: data.active || null,
          workouts: data.workouts || [],
          templates: data.templates || [],
          goal: data.goal || null,
          sets: data.sets.map(s => ({
            ...normalizeSet(s),
            ...sessionFields(s),
            ...liveNote(s.live),
            id: s.id,
            video: s.video
          })),
          routines: data.routines,
          plan: data.plan ?? null,
          previousPlan: data.previousPlan ?? null,
          machines: Array.isArray(data.machines)
            ? data.machines
                .filter(x => typeof x?.title === 'string' && typeof x.mode === 'string')
                .slice(0, 30)
            : [],
          until: Number(data.until) || 0
        }
      }
    } catch {
      raw = undefined
      notify('운동 일지를 읽지 못했습니다. 기기 저장 설정을 확인하세요.')
    }
    tick()
  }
  function setTimer(sec) {
    save({ ...content, until: sec ? Date.now() + sec * 1000 : 0 })
  }
  $('restStop').onclick = () => setTimer(0)
  function show() {
    const sets = allSets(content.sets, records())
    const daily = sets.filter(s => s.date === date)
    const grid = monthGrid(date)
    const labels = [...new Set(sets.map(s => s.title))]
    const title = labels.includes(selectedTitle) ? selectedTitle : daily[0]?.title || labels[0]
    const personal = sets.filter(s => s.title === title)
    const top = performance(personal)
    const armStats = ['왼팔', '오른팔', '양팔']
      .map(arm => {
        const data = performance(personal.filter(s => s.arm === arm))
        return data.count
          ? '<p>' +
              arm +
              ' · ' +
              data.count +
              '세트 · ' +
              data.reps +
              '회 · ' +
              volumeText(data.volume) +
              '</p>'
          : ''
      })
      .join('')
    const today = performance(daily)
    const routine = content.routines.find(r => r.id === routineId) || content.routines[0]
    const row = (s, i) =>
      '<button class="logRow" data-row="' +
      i +
      '"><span><b>' +
      esc(s.title) +
      '</b><small>' +
      [
        s.video ? '영상' : esc(s.kind || '직접 기록'),
        s.arm,
        s.rpe != null ? 'RPE ' + s.rpe : '',
        s.rir != null ? 'RIR ' + s.rir : '',
        s.rest != null ? '휴식 ' + s.rest + '초' : ''
      ]
        .filter(Boolean)
        .join(' · ') +
      '</small></span><strong>' +
      (s.kg != null ? volumeText(s.kg) + ' × ' : '') +
      s.reps +
      '회</strong></button>'
    const routineBody = routine
      ? '<select aria-label="저장된 루틴" id="routinePick">' +
        content.routines
          .map(
            (r, i) =>
              '<option value="' +
              i +
              '" ' +
              (r === routine ? 'selected' : '') +
              '>' +
              esc(r.name) +
              '</option>'
          )
          .join('') +
        '</select>' +
        routine.names
          .map(
            (n, i) =>
              '<button class="logRow" data-step="' +
              i +
              '">' +
              (i + 1) +
              '. ' +
              esc(n) +
              '<small>' +
              daily.filter(s => s.title === n).length +
              '세트 · 추가</small></button>'
          )
          .join('') +
        '<div class="row"><button id="editRoutine">순서 수정</button><button id="dropRoutine">루틴 삭제</button></div>'
      : '<small>자주 하는 운동을 순서대로 저장해 보세요.</small>'
    open(
      '운동 일지',
      '<div class="journal"><div class="logActions"><button id="newLog" class="cta">＋ 세트 기록</button><button id="oldHistory">영상 기록</button></div><div class="between"><button id="prevMonth" aria-label="이전 달">‹</button><b>' +
        date.slice(0, 7).replace('-', '년 ') +
        '월</b><button id="logToday">오늘</button><button id="nextMonth" aria-label="다음 달">›</button></div><div class="logGrid">' +
        '일월화수목금토'
          .split('')
          .map(x => '<small>' + x + '</small>')
          .join('') +
        grid
          .map(
            (d, i) =>
              '<button data-day="' +
              d +
              '" aria-pressed="' +
              (d === date) +
              '" class="' +
              (sets.some(s => s.date === d) ? 'hasSet' : '') +
              '" ' +
              (!i ? 'style="grid-column:' + (1 + new Date(d + 'T12:00:00').getDay()) + '"' : '') +
              '>' +
              (i + 1) +
              '</button>'
          )
          .join('') +
        '</div><div class="between"><h3>' +
        date.slice(5).replace('-', '월 ') +
        '일 · ' +
        daily.length +
        '세트</h3><strong>' +
        today.reps +
        '회 · ' +
        volumeText(today.volume) +
        '</strong></div>' +
        (daily.length
          ? daily.map(row).join('') + '<button class="wide" id="dailyCard">운동 카드 저장</button>'
          : '<small>영상을 찍지 않은 날에도 기록할 수 있어요.</small>') +
        '<div class="timerSet"><b id="timerValue">준비</b>' +
        [30, 60, 90, 120].map(n => '<button data-timer="' + n + '">' + n + '초</button>').join('') +
        '</div><button id="endRest" hidden>휴식 종료</button><details id="myRoutine"><summary>내 루틴 · ' +
        content.routines.length +
        '개</summary>' +
        routineBody +
        '<button id="makeRoutine" class="wide">＋ 루틴 만들기</button></details>' +
        (title
          ? '<div class="reportChange"><h3>개인 최고 기록</h3><select id="bestPick" aria-label="개인 기록 운동 선택">' +
            labels
              .map(
                (x, i) =>
                  '<option value="' + i + '" ' + (x === title ? 'selected' : '') + '>' + esc(x) + '</option>'
              )
              .join('') +
            '</select><p>한 세트 최대 중량 ' +
            volumeText(top.peak) +
            ' · 최다 ' +
            top.bestReps +
            '회</p><p>하루 최대 운동량 ' +
            volumeText(top.bestDay) +
            '</p>' +
            armStats +
            '<small>같은 운동 이름 기준 · 중량 미입력 세트는 운동량에서 제외</small></div>'
          : '') +
        '<small>일지와 루틴은 현재 기기의 선택한 계정에만 저장됩니다.</small><p class="fail" id="logError"></p></div>'
    )
    const root = modal.querySelector('.journal')
    root.onclick = e => {
      const b = e.target.closest('button')
      if (!b) return
      const d = b.dataset
      if (d.day) {
        date = d.day
        show()
      }
      if (b.id === 'logToday') {
        date = localDay()
        show()
      }
      if (['prevMonth', 'nextMonth'].includes(b.id)) {
        const t = new Date(date + 'T12:00:00')
        date = localDay(new Date(t.getFullYear(), t.getMonth() + (b.id === 'prevMonth' ? -1 : 1), 1))
        show()
      }
      if (b.id === 'oldHistory') history()
      if (b.id === 'newLog') form({ date, title: selectedTitle })
      if (d.row != null) form(daily[d.row])
      if (d.step != null) form({ title: routine.names[d.step], date })
      if (b.id === 'endRest') setTimer(0)
      if (d.timer) setTimer(+d.timer)
      if (b.id === 'dailyCard') share(date, daily, today)
      if (b.id === 'makeRoutine' || b.id === 'editRoutine')
        routineForm(b.id === 'editRoutine' ? routine : null)
      if (
        b.id === 'dropRoutine' &&
        confirm('이 루틴을 삭제할까요? 세트 기록은 유지됩니다.') &&
        save({ ...content, routines: content.routines.filter(r => r !== routine) })
      )
        show()
    }
    if ($('bestPick'))
      $('bestPick').onchange = e => {
        selectedTitle = labels[e.target.value]
        show()
        $('bestPick').scrollIntoView({ block: 'center' })
      }
    if ($('routinePick'))
      $('routinePick').onchange = e => {
        routineId = content.routines[e.target.value].id
        showRoutine()
      }
    tick()
  }
  function showRoutine() {
    show()
    $('myRoutine').open = true
    $('myRoutine').scrollIntoView({ block: 'center' })
  }
  function routineForm(r) {
    open(
      '루틴 만들기',
      '<form class="journal" id="routineForm"><label>루틴 이름<input name="title" required maxlength="40" placeholder="등 운동" value="' +
        esc(r?.name) +
        '"></label><label>운동 순서<textarea name="items" required rows="6" placeholder="운동을 한 줄에 하나씩 입력하세요">' +
        esc(r?.names.join('\n')) +
        '</textarea></label><p class="fail" id="logError"></p><button class="wide cta">루틴 저장</button></form>'
    )
    $('routineForm').onsubmit = e => {
      e.preventDefault()
      try {
        const fields = new FormData(e.target),
          name = fields.get('title').trim(),
          names = routineNames(fields.get('items'))
        if (!name) throw Error('루틴 이름을 입력하세요.')
        routineId = r?.id || crypto.randomUUID()
        if (
          save({
            ...content,
            routines: [{ name, names, id: routineId }, ...content.routines.filter(x => x !== r)]
          })
        )
          showRoutine()
      } catch (err) {
        $('logError').textContent = err.message
      }
    }
  }
  function form(input) {
    const existing = content.sets.find(x =>
      input.video ? x.video === input.video : input.id && x.id === input.id
    )
    const item = {
      ...input,
      ...(existing?.video && existing.title !== input.title ? {} : existing),
      ...(input.video ? { title: input.title, reps: input.reps } : {})
    }
    const locked = input.video ? ' readonly' : ''
    const field = (label, k, min, max, step = 1) =>
      '<label>' +
      label +
      '<input name="' +
      k +
      '" type="number" inputmode="' +
      (step < 1 ? 'decimal' : 'numeric') +
      '" min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '" value="' +
      esc(item[k]) +
      '" ' +
      (k === 'reps' ? 'required' + locked : '') +
      '></label>'
    open(
      input.video ? '영상 세트 기록' : existing ? '세트 수정' : '새 세트 기록',
      '<form id="setForm" class="journal">' +
        (item.live
          ? '<small>실시간 코치 · 세트를 저장하면 운동 유형과 마지막 교정 문구도 이 기기에 남습니다. ' +
            esc(item.live.tip) +
            '</small>'
          : '') +
        '<label>운동 이름<input name="title" list="exerciseNames" required maxlength="80" value="' +
        esc(item.title) +
        '" placeholder="예) 하이로우"' +
        locked +
        '></label><datalist id="exerciseNames">' +
        [...new Set(content.sets.map(s => s.title))]
          .map(t => '<option value="' + esc(t) + '"></option>')
          .join('') +
        '</datalist><label>운동일<input type="date" name="date" required value="' +
        esc(item.date) +
        '"></label><button type="button" id="reuse">이전 중량과 조건 불러오기</button><div class="logFields">' +
        field('중량 (kg)', 'kg', 0, 5000, 0.01) +
        field('반복 횟수', 'reps', 1, 9999) +
        field('체감 강도 RPE (1~10)', 'rpe', 1, 10, 0.5) +
        field('남은 횟수 RIR', 'rir', 0, 99) +
        field('휴식 (초)', 'rest', 0, 3600) +
        (input.video
          ? ''
          : '<label>사용한 팔<select name="arm"><option value="">해당 없음</option>' +
            ['왼팔', '오른팔', '양팔']
              .map(x => '<option ' + (x === item.arm ? 'selected' : '') + '>' + x + '</option>')
              .join('') +
            '</select></label>') +
        selectConditions(item) +
        '</div><small>총 중량 × 반복 수로 계산합니다. 모르면 비워 두세요. 기구·자세·지지 조건은 영상 코칭에 반영합니다.</small><label class="restCheck"><input type="checkbox" name="start" ' +
        (!existing ? 'checked' : '') +
        '> 저장 후 입력한 시간만큼 휴식</label><p class="fail" id="logError" role="alert"></p><button class="wide cta" id="saveSet">세트 저장</button><div class="row"><button type="button" id="logBack">일지로</button>' +
        (existing
          ? '<button type="button" id="dropLog">' +
            (input.video ? '추가 정보 삭제' : '세트 삭제') +
            '</button>'
          : '') +
        '</div></form>'
    )
    const f = $('setForm')
    $('reuse').onclick = () => {
      const prev = content.sets
        .filter(
          x =>
            x.title === f.elements.title.value.trim() &&
            x.date <= f.elements.date.value &&
            x.id !== existing?.id
        )
        .sort((a, b) => b.date.localeCompare(a.date))[0]
      if (!prev) {
        $('logError').textContent = '이전에 저장한 같은 이름의 운동이 없습니다.'
        return
      }
      for (const k of ['kg', 'rest', ...conditionKeys]) f.elements[k].value = prev[k] ?? ''
      $('logError').textContent = prev.date + ' 기록을 불러왔습니다.'
    }
    $('logBack').onclick = show
    if (existing)
      $('dropLog').onclick = () => {
        if (
          confirm('이 항목을 삭제할까요? 영상 분석은 유지됩니다.') &&
          save({ ...content, sets: content.sets.filter(s => s !== existing) })
        )
          show()
      }
    f.onsubmit = e => {
      e.preventDefault()
      try {
        const item = normalizeSet(Object.fromEntries(new FormData(f)))
        const entry = {
          ...item,
          ...sessionFields(existing),
          ...liveNote(existing?.live || input.live),
          id: existing?.id || crypto.randomUUID(),
          video: input.video || null
        }
        const until = f.elements.start.checked && entry.rest ? Date.now() + entry.rest * 1000 : content.until
        if (!save({ ...content, until, sets: [entry, ...content.sets.filter(s => s !== existing)] })) return
        date = item.date
        selectedTitle = item.title
        if (input.video) {
          modal.close()
          notify('운동일과 세트 정보를 연결했습니다.')
        } else show()
      } catch (err) {
        $('logError').textContent = err.message
      }
    }
  }
  return {
    isCurrent: () => localStorage.getItem(key) === raw,
    data: () => content,
    patch: changes => save({ ...content, ...changes }),
    switchSpace,
    show,
    form,
    attach: s => linked(s, content.sets),
    plan: () => content.plan || null,
    savePlan: plan => save({ ...content, plan, previousPlan: plan ? content.plan || null : null }),
    previousPlan: () => content.previousPlan,
    machines: () => content.machines || [],
    saveMachines: machines => save({ ...content, machines }),
    routines: () => content.routines,
    addRoutine(name, names) {
      const id = crypto.randomUUID()
      if (!save({ ...content, routines: [{ id, name, names }, ...content.routines] })) return false
      routineId = id
      return true
    },
    manual: () => content.sets.filter(s => !s.video),
    remove: key => save({ ...content, sets: content.sets.filter(s => s.video !== key) })
  }
}
