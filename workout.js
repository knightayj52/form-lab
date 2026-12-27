// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import {
  allSets,
  equipment,
  normalizeSet,
  localDay,
  performance,
  volumeText,
  remaining,
  liveNote
} from './journal.js'
import { overview, regions, regionFor } from './training.js'
import { recommend, validPlan, progressOf } from './planner.js'
import { options, openLive } from './live.js'
import { esc } from './views.js'

const $ = id => document.getElementById(id)
const listOptions = (a, v) => options(Object.fromEntries(a.map(x => [x, x])), v)
export const elapsed = (w, now = Date.now()) =>
  w.seconds + (w.running ? Math.max(0, Math.floor((now - w.running) / 1000)) : 0)
const clock = n =>
  [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map(x => String(x).padStart(2, '0')).join(':')
const count = (items, x) => items.filter(s => s.slot === x.id).length
export function nextSlot(w, entries, combo) {
  const i = w.items.findIndex(x => x.id === w.current)
  const left = x => count(entries, x) < x.sets
  if (i < 0) return w.items.find(left)
  if (!combo && left(w.items[i])) return w.items[i]
  return [...w.items.slice(i + 1), ...w.items.slice(0, i + 1)].find(left)
}
export function remainingToday(plan, sets, today = localDay()) {
  if (!validPlan(plan)) return []
  const day = plan.schedule.find(x => x.date === today)
  if (!day) return []
  const { counts } = progressOf([day], sets, today)
  return day.items
    .map((x, i) => ({
      ...x,
      sets: x.sets - counts[0][i],
      reason: counts[0][i] ? counts[0][i] + '세트 기록 완료 · 남은 분량' : x.reason
    }))
    .filter(x => x.sets > 0)
}
export function suggestToday(inputs, entries, records, today = localDay()) {
  const { choices, schedule } = recommend(
    { minutes: inputs.minutes, tool: inputs.tool, aim: 'form', days: 1 },
    entries,
    records,
    today
  )
  const { body } = overview(allSets(entries, records), [], today)
  const score = x => x.priority + (regionFor(x.title) !== '기타' && !body[regionFor(x.title)] ? 15 : 0)
  const pool = choices.sort((a, b) => score(b) - score(a))
  const picked = []
  while (picked.length < schedule[0].items.length) {
    const best = pool
      .filter(x => !picked.includes(x))
      .sort((a, b) => {
        const weight = x =>
          score(x) - picked.filter(p => regionFor(p.title) === regionFor(x.title)).length * 17
        return weight(b) - weight(a)
      })[0]
    if (!best) break
    picked.push(best)
  }
  return picked.map(x => ({
    ...x,
    reason:
      (regionFor(x.title) !== '기타' && !body[regionFor(x.title)]
        ? '이번 주 ' + regionFor(x.title) + ' 기록 없음 · '
        : '') + x.reason
  }))
}
export const kinds = ['일반', '슈퍼세트', '드롭세트']
export function finishSet(w, data, raw, now = Date.now()) {
  if (!w.running || w.end) throw Error('운동을 먼저 재개하세요.')
  const x = w.items.find(a => a.id === w.current)
  if (!x || !kinds.includes(raw.kind) || !regions.includes(raw.region))
    throw Error('운동과 세트 유형을 확인하세요.')
  const s = {
    ...normalizeSet({ ...raw, date: localDay(new Date(now)), title: x.title, equipment: x.equipment }),
    id: crypto.randomUUID(),
    workout: w.id,
    slot: x.id,
    kind: raw.kind,
    region: raw.region,
    ...liveNote(raw.live)
  }
  const sets = [s, ...data.sets]
  const combo = s.kind === '슈퍼세트'
  const next = nextSlot(
    w,
    sets.filter(e => e.workout === w.id),
    combo
  )
  const immediate = combo && next && next.id !== x.id
  const until = s.rest && !immediate ? now + s.rest * 1000 : 0
  const current = next?.id || x.id
  return {
    sets,
    until,
    active: {
      ...w,
      current,
      items: w.items.map(a => (a.id === x.id ? { ...a, region: s.region, rest: s.rest ?? 0 } : a))
    }
  }
}
export function workoutUI({ open, modal, journal, records, toast }) {
  let timer,
    lock,
    enabled = false,
    request = 0
  const data = journal.data
  const sets = () => allSets(journal.manual(), records())
  const active = () => data().active
  const slot = x => ({
    id: crypto.randomUUID(),
    title: x.title,
    equipment: x.equipment || '미지정',
    mode: x.mode || 'auto',
    reps: x.reps || 10,
    rest: x.rest ?? 60,
    sets: x.sets || 3,
    region: regionFor(x.title)
  })
  const patch = obj => journal.patch({ active: { ...active(), ...obj } })
  const pool = () => recommend({}, journal.manual(), records()).choices
  function release() {
    request++
    lock?.release().catch(() => {})
    lock = null
  }
  async function wake() {
    release()
    if (!enabled || !active()?.running || document.hidden || !$('session30') || !modal.open) return
    const n = request
    try {
      const token = await navigator.wakeLock.request('screen')
      if (n !== request) return token.release()
      lock = token
      if ($('wake30')) $('wake30').textContent = '화면 유지 중'
    } catch {
      enabled = false
      toast('이 브라우저는 화면 유지를 사용할 수 없습니다.')
      if ($('wake30')) $('wake30').textContent = '화면 유지 불가'
    }
  }
  document.addEventListener('visibilitychange', wake)
  function cleanup() {
    release()
    clearInterval(timer)
    enabled = false
    modal.removeEventListener('close', cleanup)
  }
  function setup() {
    const p = journal.plan(),
      today = localDay()
    const day = remainingToday(p, sets(), today)
    const routines = journal.routines()
    open(
      '오늘 운동 구성',
      `<section class="journal" id="build30">
 <label>운동 구성<select id="source30">${day.length ? '<option value="plan">오늘의 계획 · 남은 운동</option>' : ''}<option value="auto">기록으로 추천받기</option><option value="free">직접 입력</option>${routines.map((r, i) => '<option value="' + i + '">' + esc(r.name) + '</option>').join('')}</select></label>
 <div class="twoCoach" id="filters30"><label>운동 시간<select id="minutes30">${options({ 10: '10분', 20: '20분', 30: '30분', 45: '45분' }, '20')}</select></label><label>사용 기구<select id="tool30">${listOptions(['전체', ...equipment.slice(1)], '전체')}</select></label></div>
 <label id="names30" hidden>운동 이름 · 쉼표로 구분<textarea rows="3" id="free30" placeholder="하이로우 머신, 덤벨컬"></textarea></label>
 <div id="preview30"></div><small>추천은 기록과 운동 조건을 이용합니다. 상황에 맞게 순서와 운동을 바꿀 수 있습니다.</small>
 <button class="cta" id="begin30">운동 시작</button><span id="logError" role="alert"></span><div id="recent30"></div></section>`
    )
    let items = []
    function preview() {
      const value = $('source30').value
      $('filters30').hidden = value !== 'auto'
      $('names30').hidden = value !== 'free'
      const names =
        value === 'free'
          ? [
              ...new Set(
                $('free30')
                  .value.split(/[,\n]/)
                  .map(s => s.trim())
                  .filter(Boolean)
              )
            ]
          : routines[Number(value)]?.names || []
      const choices = pool()
      items =
        value === 'plan'
          ? day
          : value === 'auto'
            ? suggestToday(
                { minutes: +$('minutes30').value, tool: $('tool30').value },
                journal.manual(),
                records()
              )
            : names.map(title => ({ ...choices.find(x => x.title === title), title, sets: 3 }))
      $('begin30').disabled = !items.length || items.length > 40 || items.some(x => x.title.length > 100)
      $('preview30').innerHTML = items
        .map(
          x =>
            '<article><b>' +
            esc(x.title) +
            ' · ' +
            x.sets +
            '세트</b><small>' +
            esc(x.reason || '직접 구성') +
            '</small></article>'
        )
        .join('')
      $('logError').textContent = $('begin30').disabled
        ? '운동 이름을 100자 이내로 최대 40개 입력하세요.'
        : ''
    }
    $('build30').onchange = preview
    $('free30').oninput = preview
    preview()
    $('begin30').onclick = () => {
      if (active() || !items.length) return
      const queue = items.map(slot),
        now = Date.now()
      if (
        journal.patch({
          active: {
            id: crypto.randomUUID(),
            date: localDay(),
            running: now,
            seconds: 0,
            items: queue,
            current: queue[0].id
          },
          until: 0
        })
      )
        show()
    }
    const recent = data().workouts || []
    $('recent30').innerHTML = recent
      .slice(0, 10)
      .map(
        (w, i) => '<button data-summary="' + i + '">' + w.date + ' · ' + clock(w.seconds) + ' 리포트</button>'
      )
      .join('')
    $('recent30').onclick = e => {
      const b = e.target.closest('[data-summary]')
      if (b) report(recent[+b.dataset.summary])
    }
  }
  function report(w) {
    const rows = journal.manual().filter(x => x.workout === w.id),
      s = performance(rows)
    const names = [...new Set(rows.map(r => r.title))]
    open(
      '운동 리포트',
      '<section class="journal"><article class="coachIntro"><small>' +
        w.date +
        '</small><strong>' +
        clock(w.seconds) +
        '</strong><b>' +
        s.count +
        '세트 · ' +
        s.reps +
        '회 · ' +
        volumeText(s.volume) +
        '</b></article>' +
        names
          .map(
            x =>
              '<article><b>' +
              esc(x) +
              '</b><p>' +
              rows
                .filter(s => s.title === x)
                .reverse()
                .map(
                  s => esc(s.kind) + ' · ' + (s.kg != null ? volumeText(s.kg) + ' × ' : '') + s.reps + '회'
                )
                .join('<br>') +
              '</p></article>'
          )
          .join('') +
        '<small>일지에 남아 있는 세트를 기준으로 집계합니다. 휴식은 포함하고 일시 정지 시간은 제외합니다.</small><button id="new30">다음 운동 구성</button></section>'
    )
    $('new30').onclick = setup
  }
  function show(live = null) {
    clearInterval(timer)
    release()
    const w = active()
    if (!w) return setup()
    const current = w.items.find(x => x.id === w.current),
      rows = journal.manual().filter(x => x.workout === w.id)
    const last = sets()
      .filter(
        s =>
          s.title === current.title &&
          s.date <= localDay() &&
          s.kg != null &&
          (s.equipment || '미지정') === current.equipment
      )
      .sort((a, b) => b.date.localeCompare(a.date))[0]
    const finished = w.items.every(x => count(rows, x) >= x.sets)
    const alternatives = pool()
      .filter(x => !w.items.some(y => y.title === x.title))
      .sort(
        (a, b) =>
          Number(regionFor(b.title) === current.region) - Number(regionFor(a.title) === current.region)
      )
    const field = (name, label, value, min, max, step = 1, required = false) =>
      '<label>' +
      label +
      '<input type="number" name="' +
      name +
      '" min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '" inputmode="decimal" ' +
      (required ? 'required' : '') +
      ' value="' +
      esc(value ?? '') +
      '"></label>'
    open(
      '오늘 운동',
      `<section class="journal" id="session30">
 <div class="between"><strong id="elapsed30"></strong><button id="pause30">${w.running ? '일시 정지' : '계속하기'}</button><button id="wake30">${enabled ? '화면 유지 중' : '화면 유지'}</button></div>
 <div class="between"><b>${rows.length}세트 기록</b><button id="end30">운동 종료</button></div>
 <div class="rail30">${w.items.map((x, i) => '<button data-slot="' + i + '" aria-pressed="' + (x === current) + '">' + esc(x.title) + ' ' + count(rows, x) + '/' + x.sets + '</button>').join('')}</div>
 <div class="coachIntro"><small>${finished ? '목표 완료 · 추가 기록 또는 운동 종료' : count(rows, current) + 1 + '번째 세트 · 목표 ' + current.reps + '회'}</small><strong>${esc(current.title)}</strong><small>${last ? '최근 ' + volumeText(last.kg) + ' × ' + last.reps + '회' : '이전 중량 기록 없음'}</small>
 <div class="between"><b role="status" id="rest30"></b><button id="skip30">휴식 종료</button></div></div>
 <form id="round30" class="journal">
 <div class="twoCoach">${field('kg', '중량 kg', last?.kg, 0, 5000, 0.01)}${field('reps', '반복 횟수', live?.reps ?? current.reps, 1, 9999, 1, true)}${field('rpe', '체감 강도 RPE', '', 1, 10, 0.5)}${field('rest', '휴식 초', current.rest, 0, 3600, 1, true)}</div>
 <div class="twoCoach"><label>세트 유형<select name="kind">${listOptions(kinds, '일반')}</select></label><label>대표 부위<select name="region">${listOptions(regions, current.region)}</select></label></div>
 <small>슈퍼세트는 다음 운동으로 바로 넘어갑니다. 드롭세트는 낮춘 중량을 직접 입력해 각 단계를 기록하세요.</small>
 <span id="logError" role="alert"></span><button class="cta" id="done30" ${!w.running ? 'disabled' : ''}>세트 완료</button></form>
 <button id="live30" ${!w.running ? 'disabled' : ''}>실시간 코치로 측정</button>
 <details><summary>운동 순서 · 기구 대체 · 추가</summary>
 <div class="twoCoach"><button data-move="-1">앞으로</button><button data-move="1">뒤로</button></div>
 <label>대체 운동 · 같은 부위 우선<select id="swap30">${alternatives.map((x, i) => '<option value="' + i + '">' + esc(regionFor(x.title) + ' · ' + x.title + ' / ' + x.equipment) + '</option>').join('')}</select></label>
 <button id="replace30" ${alternatives.length ? '' : 'disabled'}>남은 세트 바꾸기</button>
 <label>추가할 운동<input id="extra30" maxlength="80"></label><button id="add30">운동 추가</button></details>
 <small>닫아도 운동 시간은 계속됩니다. 휴식 알림과 진동은 앱이 열려 있는 지원 기기에서 동작합니다.</small></section>`
    )
    modal.addEventListener('close', cleanup, { once: true })
    const rail = $('session30').querySelector('.rail30')
    const button = rail.querySelector('[aria-pressed=true]')
    rail.scrollLeft = button.offsetLeft - rail.offsetLeft - 14
    const tick = () => {
      if (!$('session30') || !modal.open) return cleanup()
      $('elapsed30').textContent = clock(elapsed(w))
      const rest = remaining(data().until)
      $('rest30').textContent = rest ? '휴식 ' + clock(rest) : data().until ? '휴식 끝' : '준비'
      $('skip30').hidden = !rest
    }
    tick()
    timer = setInterval(tick, 500)
    wake()
    $('skip30').onclick = () => {
      journal.patch({ until: 0 })
      tick()
    }
    $('wake30').onclick = () => {
      enabled = !enabled
      $('wake30').textContent = enabled ? '화면 유지 중' : '화면 유지'
      wake()
    }
    $('pause30').onclick = () => {
      const input = new FormData($('round30'))
      if (patch({ running: w.running ? 0 : Date.now(), seconds: elapsed(w) })) {
        show(live)
        for (const [name, value] of input) $('round30').elements.namedItem(name).value = value
      }
    }
    $('session30').onclick = e => {
      const b = e.target.closest('button')
      if (!b) return
      if (
        b.dataset.slot != null &&
        w.items[+b.dataset.slot] !== current &&
        patch({ current: w.items[+b.dataset.slot].id })
      )
        show()
      if (b.dataset.move) {
        const list = w.items.slice(),
          i = list.indexOf(current),
          j = i + Number(b.dataset.move)
        if (j >= 0 && j < list.length) {
          list.splice(i, 1)
          list.splice(j, 0, current)
          if (patch({ items: list })) show()
        }
      }
    }
    $('round30').onsubmit = e => {
      e.preventDefault()
      try {
        const values = Object.fromEntries(new FormData(e.target))
        const update = finishSet(w, data(), { ...values, live: live?.live })
        if (journal.patch(update)) show()
      } catch (err) {
        $('logError').textContent = err.message
      }
    }
    $('live30').onclick = () => {
      cleanup()
      openLive({
        open,
        modal,
        journal: { form: x => show(x) },
        ...current,
        goal: current.reps,
        back: () => show()
      })
    }
    $('replace30').onclick = () => {
      const n = count(rows, current)
      if (n >= current.sets) return toast('이미 완료한 운동입니다.')
      const x = slot(alternatives[+$('swap30').value])
      x.sets = current.sets - n
      if (patch({ items: w.items.map(v => (v === current ? x : v)), current: x.id })) show()
    }
    $('add30').onclick = () => {
      const title = $('extra30').value.trim()
      if (!title || w.items.length >= 40) return toast('운동 이름을 입력하세요. 최대 40개입니다.')
      const x = slot({ ...pool().find(a => a.title === title), title })
      if (patch({ items: [...w.items, x], current: x.id })) show()
    }
    $('end30').onclick = () => {
      if (!confirm('운동을 종료하고 기록한 세트로 리포트를 만들까요?')) return
      const done = { id: w.id, date: w.date, seconds: elapsed(w), end: Date.now() }
      if (journal.patch({ active: null, until: 0, workouts: [done, ...(data().workouts || [])] })) {
        cleanup()
        report(done)
      }
    }
  }
  return () => show()
}
