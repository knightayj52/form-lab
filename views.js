// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
// 자세 안내·피드백·누적 기록 화면의 HTML을 만든다. 데이터만 받아 문자열을 돌려주고 상태는 갖지 않는다.
import { patternGuide, patternOf, checks, focusOf } from './patterns.js'
import { guides, headline } from './coach.js'
import { profiles, signals, cameraOf, views } from './profiles.js'

// 파일 이름처럼 사용자가 정한 글자를 HTML에 넣을 때 반드시 거친다.
export const esc = text =>
  String(text ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  )

const marks = { good: '✓', warn: '!', info: 'i' }
const levelNames = { good: '좋아요', warn: '고칠 점', info: '참고' }
const day = when =>
  new Date(when).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })

/** 운동별 올바른 자세 안내. */
export function guideHtml(exercise, pattern = 'auto') {
  const guide = patternOf({ exercise, pattern }) ? patternGuide(pattern) : guides[exercise] || guides.custom
  return (
    '<p class="shoot">촬영 방향 · <b>' +
    guide.view +
    '</b></p><ol class="points">' +
    guide.points.map(p => '<li>' + p + '</li>').join('') +
    '</ol><p class="mistakes">자주 나오는 실수 · ' +
    guide.mistakes.join(' · ') +
    '</p>'
  )
}

/** 피드백 목록. 각 항목은 data-f에 순번을 담은 버튼이며, 누르면 해당 장면으로 이동한다. */
export function findingsHtml(report) {
  if (!report.findings.length) return ''
  return (
    '<small>' +
    headline(report.counts) +
    '</small><div class="findings">' +
    report.findings
      .map(
        (f, i) =>
          '<button class="finding ' +
          f.level +
          '" data-f="' +
          i +
          '"><i aria-hidden="true">' +
          marks[f.level] +
          '</i><span><b>' +
          esc(f.title) +
          '<em>' +
          levelNames[f.level] +
          '</em></b>' +
          esc(f.text) +
          '</span></button>'
      )
      .join('') +
    '</div>' +
    (report.note ? '<p class="mistakes">' + report.note + '</p>' : '')
  )
}

const romText = s =>
  ['°', '%'].includes(s.unit) && Number.isFinite(s.avgRom) ? Math.round(s.avgRom) + s.unit : ''
const metricLabel = s => (s.unit === '%' ? '평균 이동 폭' : '평균 가동범위')
const sessionTitle = s => s.title || profiles[s.exercise]?.[0] || '운동'
// 직접 입력한 운동 이름과 실제로 측정한 관절이 다르면 별도로 묶는다.
export const groupKey = s =>
  JSON.stringify([
    s.exercise,
    ['custom', 'hold'].includes(s.exercise) ? sessionTitle(s).trim() : '',
    s.signal,
    cameraOf(s),
    ...(s.exercise === 'custom' ? [s.pattern || 'auto', focusOf(s)] : [])
  ])
export function trendText(previous, current) {
  if (!previous || groupKey(previous) !== groupKey(current) || !previous.reps || !current.reps) return ''
  const parts = ['반복 ' + previous.reps + ' → ' + current.reps + '회']
  if (hasFeedback(previous) && hasFeedback(current))
    parts.push('고칠 점 ' + previous.counts.warn + ' → ' + current.counts.warn + '개')
  if (romText(previous) && romText(current) && previous.unit === current.unit)
    parts.push(metricLabel(current) + ' ' + romText(previous) + ' → ' + romText(current))
  return '지난 기록(' + day(previous.when) + ') 대비 ' + parts.join(', ') + '입니다.'
}
const hasFeedback = s => s.counts.good + s.counts.warn > 0
export function seriesFor(sessions, selected) {
  const list = sessions
    .filter(s => groupKey(s) === groupKey(selected))
    .sort((a, b) => a.when - b.when || String(a.saved).localeCompare(String(b.saved)))
    .slice(-10)
  const unit = list.find(s => romText(s))?.unit
  return {
    list,
    unit,
    series: [
      ['반복 수', '회', list.map(s => s.reps)],
      [
        unit === '%' ? '이동 폭' : '가동범위',
        unit,
        list.map(s => (romText(s) && s.unit === unit ? s.avgRom : null))
      ],
      ['고칠 점', '개', list.map(s => (hasFeedback(s) ? s.counts.warn : null))]
    ].filter(([, u, values]) => u && values.some(Number.isFinite))
  }
}

function spark([name, unit, values]) {
  const max = Math.max(1, ...values.filter(Number.isFinite))
  const x = i => 10 + (values.length === 1 ? 80 : (i * 160) / (values.length - 1))
  const y = v => 47 - (v / max) * 38
  const dots = values
    .map((v, i) => {
      if (!Number.isFinite(v)) return ''
      const line = Number.isFinite(values[i - 1])
        ? '<line x1="' + x(i - 1) + '" y1="' + y(values[i - 1]) + '" x2="' + x(i) + '" y2="' + y(v) + '"/>'
        : ''
      return line + '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="3.5"/>'
    })
    .join('')
  const value = v => (Number.isFinite(v) ? Math.round(v) + unit : '—')
  const label = values.map(value).join(', ')
  return (
    '<div class="series"><span>' +
    name +
    '<b>' +
    value(values.at(-1)) +
    '</b></span><svg viewBox="0 0 180 56" role="img" aria-label="' +
    name +
    ' ' +
    label +
    '"><path d="M10 47H170 M10 9H170" stroke="#41444a"/>' +
    dots +
    '</svg></div>'
  )
}
export function trendHtml(sessions, selected) {
  if (!selected) return ''
  const { list, unit, series } = seriesFor(sessions, selected)
  if (list.length < 2) return '<p>운동·촬영 방향·측정 기준이 같은 기록이 2개부터 그래프로 표시됩니다.</p>'
  const short = s => new Date(s.when).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })
  return (
    '<section class="progressChart"><small>최근 ' +
    list.length +
    '개 기록 · 왼쪽 수치는 최신값</small>' +
    series.map(spark).join('') +
    '<div class="chartDates"><span>' +
    short(list[0]) +
    '</span><span>' +
    short(list.at(-1)) +
    '</span></div><small>기록 순서대로 표시합니다. 빈칸은 측정 불가입니다.' +
    (unit === '%' ? ' 이동 폭은 몸통 길이를 100%로 봅니다.' : '') +
    (cameraOf(selected) === 'unknown' ? ' 촬영 방향이 같은지 확인하세요.' : '') +
    '</small></section>'
  )
}

function viewLabel(s) {
  if (s.exercise === 'custom')
    return (
      ' · ' +
      esc(patternOf(s)?.label || '자유 분석') +
      ' · ' +
      esc(checks[focusOf(s)]) +
      ' · ' +
      views[cameraOf(s)]
    )
  return ['squat', 'frontSquat'].includes(s.exercise)
    ? ''
    : ' · ' + (cameraOf(s) === 'unknown' ? '방향 미지정' : views[cameraOf(s)])
}
export const historyGroups = sessions => [...new Map(sessions.map(s => [groupKey(s), s])).values()]
export function historyPanel(sessions, selected) {
  if (!sessions.length) return historyHtml(sessions)
  const groups = historyGroups(sessions)
  const chosen = groups.find(s => groupKey(s) === selected)
  const options = groups
    .map(
      (s, i) =>
        '<option value="' +
        i +
        '"' +
        (chosen === s ? ' selected' : '') +
        '>' +
        esc(sessionTitle(s)) +
        ' · ' +
        esc(s.signal === 'pull' ? '손목 세로' : signals[s.signal] || s.signal) +
        viewLabel(s) +
        '</option>'
    )
    .join('')
  const list = chosen ? sessions.filter(s => groupKey(s) === selected) : sessions
  return (
    '<label class="trendFilter">운동별 변화<select id="trendFilter"><option value="-1">전체 기록</option>' +
    options +
    '</select></label>' +
    '<div id="history">' +
    (chosen ? trendHtml(sessions, chosen) : '<small>운동을 선택하면 기록별 변화를 볼 수 있습니다.</small>') +
    historyHtml(list) +
    '</div>'
  )
}
/** 이 기기에 쌓인 기록 목록. */
export function historyHtml(sessions) {
  if (!sessions.length)
    return '<p>아직 저장된 기록이 없습니다. 영상을 분석하면 결과가 이 기기에 자동으로 쌓입니다.</p>'
  return sessions
    .map(s => {
      const label = profiles[s.exercise]?.[0] || '운동'
      return (
        '<details class="session"><summary><b>' +
        day(s.when) +
        ' · ' +
        esc(s.title || label) +
        viewLabel(s) +
        '</b><small>' +
        s.reps +
        '회' +
        (romText(s) ? ' · ' + metricLabel(s) + ' ' + romText(s) : '') +
        ' · ' +
        headline(s.counts) +
        '</small></summary><small>' +
        esc(s.name) +
        ' · ' +
        esc(s.method || '') +
        '</small>' +
        (s.findings.length
          ? '<ul>' +
            s.findings
              .map(
                f => '<li class="' + esc(f.level) + '"><b>' + esc(f.title) + '</b> ' + esc(f.text) + '</li>'
              )
              .join('') +
            '</ul>'
          : '<p>판정한 항목이 없습니다.</p>') +
        '<button class="wide" data-vs="' +
        esc(s.key) +
        '">다른 영상과 비교</button><div class="row"><button data-backup="' +
        esc(s.key) +
        '">이 기록 내보내기</button><button data-del="' +
        esc(s.key) +
        '">이 기록 삭제</button></div></details>'
      )
    })
    .join('')
}
