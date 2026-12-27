// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { validRep, clamp } from './engine.js'
const keys = ['a', 'b', 'c', 'd', 'e']
export function checkpointOf(history, state, selected) {
  history.push(
    JSON.stringify({
      selected,
      frames: state.frames,
      reps: state.reps,
      side: state.side,
      exercise: state.exercise,
      camera: state.camera,
      pattern: state.pattern,
      focus: state.focus,
      signal: state.signal,
      direction: state.direction,
      autoSide: state.autoSide,
      customName: state.customName
    })
  )
  while (history.length > 1 && (history.length > 15 || history.reduce((n, s) => n + s.length, 0) > 16000000))
    history.shift()
}

// 복사본을 먼저 검증하므로 겹친 수정은 현재 기록과 실행 취소 목록을 건드리지 않는다.
export function revise(state, i, n, parts) {
  if (i < 0 || n < 0 || i + n > state.reps.length) return null
  const reps = state.reps.slice()
  reps.splice(i, n, ...parts)
  reps.sort((x, y) => x.a - y.a)
  if (reps.length > 400 || reps.some((r, j) => !validRep(r, reps[j - 1]?.e ?? state.lo, state.hi)))
    return null
  return { reps, index: parts.length ? reps.indexOf(parts[0]) : clamp(i, 0, Math.max(reps.length - 1, 0)) }
}
export function makeSpan(a, e, rows, key, direction) {
  const range = rows.filter(r => r.t >= a && r.t <= e && Number.isFinite(r[key]))
  const candidates = range.filter(r => r.t > a && r.t < e)
  // 자동 방향은 시작값에서 가장 멀리 떨어진 시각을 사용한다.
  const score = r => (direction ? r[key] * direction : Math.abs(r[key] - range[0][key]))
  const best = candidates.reduce((best, r) => (!best || score(r) > score(best) ? r : best), null)
  const c = best?.t ?? (a + e) / 2
  return { a, b: c, c, d: c, e }
}
export function createEditor({ getState, signal, clock, pause, jump, toast, open, modal, apply }) {
  function span(a, e) {
    const { rows, key } = signal()
    return makeSpan(a, e, rows, key, getState().direction)
  }
  function commit(i, n, parts) {
    const result = revise(getState(), i, n, parts)
    if (!result) return false
    apply(result.reps, result.index)
    return true
  }
  function bind(i) {
    const { reps } = getState(),
      r = reps[i]
    const $ = id => document.getElementById(id)
    $('modify').onclick = () => edit(i)
    $('remove').onclick = () => commit(i, 1, [])
    $('merge').disabled = i >= reps.length - 1
    $('merge').onclick = () => commit(i, 2, [span(r.a, reps[i + 1].e)])
    $('split').onclick = () => {
      const t = clock.time
      if (t <= r.a + 0.15 || t >= r.e - 0.15)
        return toast('선택한 반복 안에서 두 동작 사이로 이동한 후 분할하세요.')
      if (!commit(i, 1, [span(r.a, t), span(t, r.e)])) toast('반복은 400회까지 표시할 수 있습니다.')
    }
  }
  function edit(i) {
    pause()
    const state = getState(),
      { key } = signal()
    const squat = () => state.exercise === 'squat'
    const $ = id => document.getElementById(id),
      click = (id, fn) => ($(id).onclick = fn)
    const put = (id, text) => ($(id).textContent = text)
    if (key === 'manual') {
      const r = state.reps[i] || { a: Math.min(state.hi - 0.1, Math.max(clock.time, state.lo)), e: state.hi }
      open(
        '구간 표시',
        '<p>원하는 동작의 시작과 끝을 초 단위로 입력하세요. 두 구간을 비교할 때는 각 구간의 가운데 장면을 사용합니다.</p><div class="row"><label>시작 <input id="ra" type="number" step="any" value="' +
          r.a +
          '"></label><label>끝 <input id="re" type="number" step="any" value="' +
          r.e +
          '"></label></div><p class="fail" id="bad"></p><button class="cta wide" id="apply">적용</button>'
      )
      click('apply', () => {
        const a = $('ra').valueAsNumber,
          e = $('re').valueAsNumber,
          c = (a + e) / 2
        if (!commit(i < 0 ? state.reps.length : i, i < 0 ? 0 : 1, [{ a, b: c, c, d: c, e }]))
          return put('bad', '구간이 겹치는지, 시간 순서가 맞는지 확인하세요.')
        modal.close()
        jump(c)
      })
      return
    }
    const r =
      state.reps[i] ||
      span(
        clamp(clock.time, state.lo, Math.max(state.lo, state.hi - 0.5)),
        Math.min(state.hi, Math.max(state.lo, clock.time) + 2)
      )
    open(
      i < 0 ? '반복 추가' : '반복 경계 수정',
      '<p>영상의 초 단위 시각을 입력하세요. 정지 없이 방향을 바꾸면 가운데 세 시각을 같게 맞추세요.</p><div class="form">' +
        keys
          .map(
            (k, j) =>
              '<label>' +
              (squat()
                ? ['하강 시작', '정지 시작', '최저점', '상승 시작', '기립 완료']
                : ['시작', '전환 시작', '기준점', '전환 끝', '종료'])[j] +
              '<input type="number" id="r' +
              k +
              '" value="' +
              Math.round(r[k] * 1000) / 1000 +
              '" step="any"></label>'
          )
          .join('') +
        '</div><p class="fail" id="bad"></p><button class="cta wide" id="apply">적용</button>'
    )
    click('apply', () => {
      const item = Object.fromEntries(
        keys.map(k => [
          k,
          Math.round(r[k] * 1000) / 1000 === $('r' + k).valueAsNumber ? r[k] : $('r' + k).valueAsNumber
        ])
      )
      if (!commit(i < 0 ? state.reps.length : i, i < 0 ? 0 : 1, [item]))
        return put('bad', '분석 구간 안에서 겹치지 않게 시간 순서를 확인하세요.')
      modal.close()
      jump(item.c)
    })
  }

  return { bind, edit }
}
