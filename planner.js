// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { allSets, localDay, validDate, equipment } from './journal.js'
import { esc } from './views.js'
import { openLive, options } from './live.js'
import { liveModes } from './realtime.js'
import { profiles } from './profiles.js'

const aims = { habit: '습관 만들기', balance: '전신 균형', form: '자세 연습', repeat: '반복 수 연습' }
const focus = { all: '전신', upper: '상체 중심', lower: '하체 중심' }
const tools = ['전체', ...equipment.slice(1)]
const modes = {
  deadlift: 'hinge',
  bench: 'press',
  overhead: 'overhead',
  row: 'row',
  pullup: 'pulldown',
  pushup: 'press',
  lunge: 'squat',
  curl: 'curl',
  lateral: 'raise',
  legpress: 'squat',
  lat: 'pulldown'
}
export const modeOf = s =>
  ['squat', 'frontSquat', 'highrow'].includes(s.exercise)
    ? 'sport-' + s.exercise
    : Object.hasOwn(liveModes, s.pattern) && s.pattern !== 'auto'
      ? s.pattern
      : Object.hasOwn(modes, s.exercise)
        ? modes[s.exercise]
        : 'auto'
const library = [
  ['맨몸 스쿼트', 'sport-squat'],
  ['벽 푸시업', 'press'],
  ['힙 브리지', 'bridge'],
  ['맨몸 리버스 플라이', 'open'],
  ['카프 레이즈', 'calf'],
  ['팔 옆으로 들기', 'raise'],
  ['맨몸 런지', 'squat'],
  ['푸시업', 'press'],
  ['덤벨 로우', 'row', '덤벨'],
  ['덤벨컬', 'curl', '덤벨'],
  ['덤벨 숄더 프레스', 'overhead', '덤벨'],
  ['덤벨 데드리프트', 'hinge', '덤벨'],
  ['하이로우 머신', 'sport-highrow', '머신'],
  ['레그프레스', 'squat', '머신'],
  ['체스트 프레스', 'press', '머신'],
  ['레그 컬', 'legCurl', '머신'],
  ['바벨로우', 'row', '바벨'],
  ['바벨 스쿼트', 'sport-squat', '바벨'],
  ['벤치프레스', 'press', '바벨'],
  ['케이블 로우', 'row', '케이블'],
  ['케이블 푸시다운', 'extend', '케이블'],
  ['밴드 로우', 'row', '밴드'],
  ['밴드 풀어파트', 'open', '밴드']
].map(([title, mode, equipment = '맨몸']) => ({ title, mode, equipment }))
const lower = new Set([
  'sport-squat',
  'sport-frontSquat',
  'squat',
  'calf',
  'hinge',
  'bridge',
  'legCurl',
  'kneeExt',
  'inward',
  'outward'
])
const shift = (date, n) => {
  const d = new Date(date + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return localDay(d)
}
const matches = (item, source) =>
  item.title === source.title &&
  (!source.equipment || source.equipment === '미지정' || source.equipment === item.equipment)
const defaults = { aim: 'habit', focus: 'all', days: 3, minutes: 20, tool: '전체', preferred: '' }
export function recommend(input, entries = [], records = [], today = localDay()) {
  const settings = { ...defaults, start: today, ...input }
  const { aim, focus: area, days, minutes, tool, start, preferred } = settings
  if (
    !Object.hasOwn(aims, aim) ||
    !Object.hasOwn(focus, area) ||
    !tools.includes(tool) ||
    ![1, 2, 3, 4, 5].includes(days) ||
    ![10, 20, 30, 45].includes(minutes) ||
    !validDate(start) ||
    !validDate(shift(start, 6)) ||
    !validDate(today)
  )
    throw Error('계획 조건을 확인하세요.')
  const from = shift(today, -27)
  const sets = allSets(entries, records)
    .filter(x => x.date >= from && x.date <= today && x.reps > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
  const sources = new Map(records.map(s => [s.key, s]))
  const favorites = [
    ...new Set(
      preferred
        .split(/[,\n]/)
        .map(x => x.trim())
        .filter(Boolean)
    )
  ]
  if (favorites.length > 12 || favorites.some(n => n.length > 80))
    throw Error('선호 운동은 이름당 80자, 총 12개까지 입력하세요.')
  const pool = new Map()
  function add(x) {
    if ((tool !== '전체' && x.equipment !== tool && x.equipment !== '맨몸') || pool.has(x.title)) return
    const history = sets.filter(s => matches(x, s))
    const prev = history[0]
    const video = history.find(s => s.video || s.live)
    const summary = video?.video && sources.get(video.video)
    const note = video?.live?.tip
      ? { title: '실시간 코치', text: video.live.tip }
      : summary?.findings?.find(
          f => (f.level === 'warn' || f.practice) && !/보류|가림|촬영|확인 불가/.test(f.title)
        )
    const hard = prev?.rpe >= 9 || (prev?.rir != null && prev.rir <= 1)
    const lighter = hard || !!note
    const reps = Math.min(aim === 'form' ? 5 : aim === 'repeat' ? 12 : 8, prev?.reps || 8)
    const rounds = minutes === 10 || lighter || aim === 'habit' ? 1 : minutes >= 30 && aim !== 'form' ? 3 : 2
    const reasons = []
    if (favorites.includes(x.title)) reasons.push('선호 운동')
    if (prev)
      reasons.push(
        '최근 ' +
          history.length +
          '세트 · 지난번 ' +
          (prev.kg != null ? prev.kg + 'kg × ' : '') +
          prev.reps +
          '회'
      )
    if (hard) reasons.push('지난 세트 강도가 높아 1세트로 제안')
    if (note) reasons.push('자세 연습 · ' + note.title + ' — ' + note.text)
    if (!reasons.length) reasons.push((lower.has(x.mode) ? '하체' : '상체') + ' 동작을 연습하는 기본 제안')
    pool.set(x.title, {
      ...x,
      mode:
        video?.live && Object.hasOwn(liveModes, video.live.mode) && video.live.mode !== 'auto'
          ? video.live.mode
          : summary && modeOf(summary) !== 'auto'
            ? modeOf(summary)
            : x.mode,
      sets: rounds,
      reps,
      rest: lighter ? 90 : 60,
      reason: reasons.join(' · '),
      priority:
        (favorites.includes(x.title) ? 32 : 0) +
        (aim === 'form' && note ? 20 : 0) +
        (tool !== '전체' && tool === x.equipment ? 8 : 0) +
        Math.min(history.length, 5)
    })
  }
  for (const title of [...new Set([...favorites, ...sets.map(x => x.title)])]) {
    const preset = library.find(x => x.title === title)
    const prev = sets.find(x => x.title === title)
    const sport = Object.keys(profiles).find(k => profiles[k][0] === title)
    const gear =
      prev?.equipment && prev.equipment !== '미지정' ? prev.equipment : preset?.equipment || '미지정'
    add({ title, mode: preset?.mode || modeOf({ exercise: sport }), equipment: gear })
  }
  library.forEach(add)
  const choices = [...pool.values()]
  const used = new Map()
  const schedule = Array.from({ length: days }, (_, i) => {
    const items = []
    const size = minutes === 10 ? 2 : minutes === 20 ? 3 : minutes === 30 ? 4 : 5
    for (let j = 0; j < size; j++) {
      const wantLower =
        area === 'all'
          ? items.filter(y => lower.has(y.mode)).length < Math.floor((j + 2 - (i % 2)) / 2)
          : area === 'lower'
            ? j % 3 !== 2
            : j % 3 === 2
      const score = x =>
        x.priority +
        (lower.has(x.mode) === wantLower ? 10 : 0) -
        (used.get(x.title) || 0) * 12 -
        (items.some(y => y.mode === x.mode) ? 6 : 0)
      const best = choices
        .filter(x => !items.some(y => y.title === x.title))
        .sort((a, b) => score(b) - score(a))[0]
      items.push({ ...best })
      used.set(best.title, (used.get(best.title) || 0) + 1)
    }
    return { date: shift(start, Math.floor((i * 7) / days)), items }
  })
  return { settings, schedule, choices, sample: sets.length, excluded: favorites.filter(t => !pool.has(t)) }
}
export function progressOf(schedule, sets, today = localDay()) {
  let done = 0,
    total = 0
  const counts = schedule.map(day =>
    day.items.map(item => {
      const n =
        day.date > today ? 0 : sets.filter(s => s.date === day.date && s.reps > 0 && matches(item, s)).length
      total += item.sets
      done += Math.min(n, item.sets)
      return n
    })
  )
  return { total, done, counts }
}
// 다음 주는 저장한 목표를 기준으로 매번 새로 계산한다. 일지나 현재 주차를 직접 변경하지 않는다.
export function adaptWeek(plan, entries, records, today = localDay()) {
  if (!validDate(today) || !validPlan(plan)) throw Error('계획 날짜를 확인하세요.')
  const from = plan.schedule[0].date
  const weeks = Math.max(1, Math.ceil((Date.parse(today) - Date.parse(from)) / 604800000))
  const start = shift(from, weeks * 7)
  if (!validDate(shift(start, 6))) throw Error('다음 주 날짜를 설정할 수 없습니다.')
  const recent = allSets(entries, records).filter(
    x => x.date <= today && x.date >= shift(today, -27) && x.reps > 0
  )
  const videos = new Map(records.map(x => [x.key, x]))
  const schedule = plan.schedule.map((day, index) => ({
    date: shift(start, Math.floor((index * 7) / plan.schedule.length)),
    items: day.items.map(x => {
      const performed = recent.filter(s => s.date === day.date && matches(x, s))
      const n = performed.length
      const hard = performed.some(s => s.rpe >= 9 || (s.rir != null && s.rir <= 1))
      const concern = performed.some(
        s =>
          s.live?.tip ||
          videos
            .get(s.video)
            ?.findings?.some(
              f => (f.level === 'warn' || f.practice) && !/보류|가림|촬영|확인 불가/.test(f.title)
            )
      )
      const easy =
        n >= x.sets &&
        performed.every(
          s =>
            s.reps >= x.reps &&
            (s.rpe != null || s.rir != null) &&
            (s.rpe == null || s.rpe <= 7) &&
            (s.rir == null || s.rir >= 3)
        )
      const short = performed.filter(s => s.reps < x.reps).length
      const item = { ...x }
      let reason
      if (!n)
        reason = day.date > today ? '아직 예정일 전입니다.' : '최근 28일 안에 해당 날짜의 기록이 없습니다.'
      else if (hard || concern) {
        if (item.sets > 1) item.sets--
        else item.reps = Math.max(1, x.reps - 1)
        item.rest = Math.max(90, x.rest)
        reason = hard
          ? '체감 강도가 높아 분량을 조절했습니다.'
          : '교정 항목을 다시 연습하도록 분량을 조절했습니다.'
      } else if (short >= 2 && short >= n / 2) {
        item.reps = Math.max(1, x.reps - 1)
        reason = '여러 세트가 목표 횟수에 못 미쳤습니다.'
      } else if (easy && plan.settings.aim === 'repeat' && x.reps < 30) {
        item.reps++
        reason = '모든 세트의 목표를 채웠고 기록한 여유가 있어 1회 더 제안합니다.'
      } else reason = '현재 목표를 유지합니다.'
      item.reason =
        day.date.slice(5) +
        ' · ' +
        n +
        '세트 기록. ' +
        reason +
        ' 이전 ' +
        x.sets +
        '세트 × ' +
        x.reps +
        '회 · 휴식 ' +
        x.rest +
        '초'
      return item
    })
  }))
  return {
    settings: { ...plan.settings, start },
    schedule,
    sample: recent.length,
    excluded: [],
    adapted: true
  }
}
export function todayPlan(plan, sets, today = localDay()) {
  if (!validPlan(plan)) return null
  const index = plan.schedule.findIndex(d => d.date >= today)
  if (index < 0)
    return { title: '다음 주 계획을 확인하세요', subtitle: '기록을 반영한 조정안 보기', done: 0, total: 0 }
  const day = plan.schedule[index]
  const { counts, done, total } = progressOf([day], sets, today)
  const next = day.items.find((x, i) => x.sets > counts[0][i])
  return {
    title: next ? next.title : '오늘 계획을 마쳤어요',
    subtitle:
      (day.date === today ? '오늘' : day.date.slice(5).replace('-', '/')) +
      ' · ' +
      done +
      ' / ' +
      total +
      '세트',
    done,
    total,
    next
  }
}
const $ = id => document.getElementById(id)
const picker = (name, label, map, value) =>
  '<label>' + label + '<select name="' + name + '">' + options(map, String(value)) + '</select></label>'
const values = (list, unit = '') => Object.fromEntries(list.map(x => [x, x + unit]))
export function validPlan(p) {
  const s = p?.settings
  const inRange = (n, max) => Number.isInteger(n) && n >= 1 && n <= max
  return !!(
    s &&
    Object.hasOwn(aims, s.aim) &&
    Object.hasOwn(focus, s.focus) &&
    inRange(s.days, 5) &&
    [10, 20, 30, 45].includes(s.minutes) &&
    tools.includes(s.tool) &&
    typeof s.preferred === 'string' &&
    validDate(s.start) &&
    Array.isArray(p.excluded) &&
    Number.isSafeInteger(p.sample) &&
    Array.isArray(p.schedule) &&
    p.schedule.length === s.days &&
    p.schedule.every(
      d =>
        validDate(d?.date) &&
        Array.isArray(d.items) &&
        inRange(d.items.length, 5) &&
        d.items.every(
          x =>
            typeof x?.title === 'string' &&
            Object.hasOwn(liveModes, x.mode) &&
            inRange(x.sets, 5) &&
            inRange(x.reps, 30) &&
            inRange(x.rest, 3600) &&
            equipment.includes(x.equipment)
        )
    )
  )
}
export function openPlan({ open, modal, journal, records }) {
  let current = validPlan(journal.plan()) ? journal.plan() : null
  function setup(preset) {
    const s = preset || current?.settings || defaults
    const routines = journal.routines()
    open(
      '나의 운동 계획',
      `<form class="journal" id="planForm">
 <div class="coachIntro"><b>내 일정에 맞는 7일 루틴</b><small>최근 28일 일지와 영상 피드백을 참고합니다. 기록이 없으면 선택한 조건으로 시작합니다.</small></div>
 <div class="twoCoach">${picker('aim', '운동 목표', aims, s.aim)}${picker('focus', '집중 부위', focus, s.focus)}
 ${picker('days', '주당 운동일', values([1, 2, 3, 4, 5], '일'), s.days)}${picker('minutes', '한 번에', values([10, 20, 30, 45], '분'), s.minutes)}
 ${picker('tool', '사용 기구', values(tools), s.tool)}<label>시작일<input type="date" required name="start" value="${esc(preset?.start || localDay())}"></label></div>
 <small>기구를 고르면 맨몸 운동도 함께 추천합니다. 기구가 불분명한 운동은 ‘전체’에서만 제안합니다.</small>
 ${routines.length ? picker('preset', '내 루틴에서 불러오기', { '': '직접 입력', ...Object.fromEntries(routines.map((r, i) => [i, r.name])) }, '') : ''}
 <label>선호 운동 (선택, 쉼표로 구분)<textarea name="preferred" rows="2" placeholder="하이로우 머신, 덤벨 로우">${esc(s.preferred)}</textarea></label>
 <span class="fail" id="logError" role="alert"></span><button class="cta">주간 루틴 추천받기</button>${current ? '<button type="button" id="savedPlan">저장된 계획 보기</button>' : ''}</form>`
    )
    const f = $('planForm')
    if (routines.length)
      f.elements.preset.onchange = e => {
        if (e.target.value !== '') f.elements.preferred.value = routines[e.target.value].names.join(', ')
      }
    if (current) $('savedPlan').onclick = () => show(current, true)
    f.onsubmit = e => {
      e.preventDefault()
      const data = Object.fromEntries(new FormData(f))
      try {
        const { choices, ...plan } = recommend(
          { ...data, days: +data.days, minutes: +data.minutes },
          journal.manual(),
          records()
        )
        show(plan, false, choices)
      } catch (err) {
        $('logError').textContent = err.message
      }
    }
  }
  function show(plan, saved, choices = [], selected) {
    const { schedule, settings: s } = plan,
      today = localDay()
    const { total, done, counts } = progressOf(schedule, allSets(journal.manual(), records()), today)
    let index = selected ?? schedule.findIndex(d => d.date >= today)
    if (index < 0) index = schedule.length - 1
    const day = schedule[index]
    open(
      saved ? '나의 운동 계획' : plan.adapted ? '다음 주 조정안' : '추천 미리보기',
      `<section class="journal" id="myPlan">
 <div class="coachIntro"><small>${esc(aims[s.aim])} · ${esc(focus[s.focus])} · 주 ${s.days}일 × 약 ${s.minutes}분</small>
 <strong>${done} / ${total}세트</strong><progress value="${done}" max="${total}"></progress>
 <small>${esc(schedule[0].date)} 시작 · ${plan.sample ? '생성 시점 최근 28일 ' + plan.sample + '세트 반영' : '기록 없이 시작한 기본 제안'} · 예정일에 같은 이름으로 기록한 세트를 셉니다. 기구를 지정했다면 같은 기구만 셉니다.</small></div>
 <div class="dayTabs">${schedule.map((d, i) => '<button data-day="' + i + '" aria-pressed="' + (i === index) + '">' + esc(d.date.slice(5).replace('-', '/')) + '<br>' + '일월화수목금토'[new Date(d.date + 'T12:00:00').getDay()] + '</button>').join('')}</div>
 ${plan.excluded.length ? '<small>기구 조건으로 제외 · ' + esc(plan.excluded.join(', ')) + '</small>' : ''}
 <div class="twoCoach">${saved ? '<button class="cta" id="saveRoutine">이날 루틴 추가</button>' : '<button class="cta" id="savePlan">계획 저장</button>'}<button id="planEdit">조건 변경</button></div>
 ${saved ? '<button class="adaptAction" id="adaptNext">기록으로 다음 주 조정하기</button>' : plan.adapted ? '<small>기존 계획은 저장할 때까지 유지됩니다. 강도가 높거나 교정이 필요하면 분량을 줄이고, 반복 수 연습에서 충분한 여유가 기록된 경우만 1회를 더합니다. 중량은 조절하지 않습니다.</small><button id="backWeek">현재 계획으로 돌아가기</button>' : ''}
 <span class="fail" id="logError" role="alert"></span>
 <small>${saved ? '이 기기에만 저장됨 · ' : '저장 전에 각 날짜의 운동과 횟수를 바꿀 수 있습니다. '}중량은 지난 기록이며 운동량과 휴식은 조절하세요.</small>
 ${day.items
   .map(
     (x, i) => `<article class="coachIntro planItem">
 <div class="between"><b>${esc(x.title)}</b><span>${counts[index][i] >= x.sets ? '완료' : counts[index][i] + ' / ' + x.sets + '세트'}</span></div>
 <span>${esc(x.equipment)} · ${x.sets}세트 × ${x.reps}회 · 휴식 ${x.rest}초</span>
 <small>${esc(x.reason)}</small>
 ${
   saved
     ? `<div class="twoCoach"><button data-live="${i}">실시간 코치</button><button data-log="${i}" ${day.date > today ? 'disabled' : ''}>${day.date > today ? '예정일에 기록' : '세트 기록'}</button></div>`
     : `<details><summary>운동 · 횟수 조정</summary>
 ${picker(
   'swap',
   '운동 교체',
   Object.fromEntries(
     choices
       .map((y, n) => [n, y.title])
       .filter(([n]) => !day.items.some((a, j) => i !== j && a.title === choices[n].title))
   ),
   choices.findIndex(y => y.title === x.title)
 )}
 ${picker('mode', '실시간 분석 유형', liveModes, x.mode)}
 <div class="twoCoach">${picker('sets', '세트', values([1, 2, 3, 4, 5]), x.sets)}${picker('reps', '횟수', values(Array.from({ length: 30 }, (_, k) => k + 1)), x.reps)}</div></details>`
 }
 </article>`
   )
   .join('')}
 ${saved && validPlan(journal.previousPlan()) ? '<button id="restoreWeek">이전 계획으로 되돌리기</button>' : ''}
 ${saved ? '<button id="dropPlan">계획 삭제</button>' : ''}</section>`
    )
    const redraw = () => show(plan, saved, choices, index)
    $('myPlan')
      .querySelectorAll('[data-day]')
      .forEach(b => (b.onclick = () => show(plan, saved, choices, +b.dataset.day)))
    $('planEdit').onclick = () => {
      if (saved || confirm('미리보기를 닫고 조건을 바꿀까요?')) setup(plan.settings)
    }
    if ($('backWeek')) $('backWeek').onclick = () => show(current, true)
    if (saved) {
      $('adaptNext').onclick = () => {
        try {
          const next = adaptWeek(plan, journal.manual(), records())
          const { choices } = recommend(next.settings, journal.manual(), records())
          const byName = new Map(choices.map(x => [x.title, x]))
          for (const d of next.schedule) for (const x of d.items) byName.set(x.title, x)
          show(next, false, [...byName.values()], 0)
        } catch (e) {
          $('logError').textContent = e.message
        }
      }
      if ($('restoreWeek'))
        $('restoreWeek').onclick = () => {
          const previous = journal.previousPlan()
          if (
            confirm('이전 계획으로 바꿀까요? 일지와 루틴은 그대로 유지됩니다.') &&
            journal.savePlan(previous)
          ) {
            current = previous
            show(current, true)
          }
        }
    }
    if (!saved) {
      $('myPlan')
        .querySelectorAll('details')
        .forEach(
          (el, i) =>
            (el.onchange = e => {
              const { name, value } = e.target
              if (name === 'swap') day.items[i] = { ...choices[+value] }
              else day.items[i][name] = name === 'mode' ? value : +value
              redraw()
              const section = $('myPlan').querySelectorAll('details')[i]
              section.open = true
              section.querySelector('[name="' + name + '"]').focus()
            })
        )
      $('savePlan').onclick = () => {
        if (current && !confirm('기존 계획을 교체할까요? 일지와 루틴은 유지됩니다.')) return
        if (journal.savePlan(plan)) {
          current = plan
          show(plan, true, [], index)
        }
      }
    } else {
      $('saveRoutine').onclick = () => {
        const name = day.date + ' ' + aims[s.aim]
        const names = day.items.map(x => x.title)
        if (journal.routines().some(r => r.name === name && r.names.join('\n') === names.join('\n'))) {
          $('logError').textContent = '이미 일지에 추가한 루틴입니다.'
          return
        }
        if (journal.addRoutine(name, names)) $('saveRoutine').textContent = '루틴 추가 완료'
      }
      $('dropPlan').onclick = () => {
        if (
          confirm('현재 계획과 되돌리기용 이전 계획을 삭제할까요? 일지와 루틴은 유지됩니다.') &&
          journal.savePlan(null)
        ) {
          current = null
          setup()
        }
      }
      $('myPlan')
        .querySelectorAll('[data-live]')
        .forEach(
          b =>
            (b.onclick = () => {
              const x = day.items[+b.dataset.live]
              openLive({ open, modal, journal, ...x, goal: x.reps, back: redraw })
            })
        )
      $('myPlan')
        .querySelectorAll('[data-log]')
        .forEach(b => (b.onclick = () => journal.form({ ...day.items[+b.dataset.log], date: day.date })))
    }
  }
  if (current) show(current, true)
  else setup()
}
