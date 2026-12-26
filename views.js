// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
// 자세 안내·피드백·누적 기록 화면의 HTML을 만든다. 데이터만 받아 문자열을 돌려주고 상태는 갖지 않는다.
import { guides, headline } from './coach.js'
import { profiles } from './profiles.js'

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
export function guideHtml(exercise) {
  const guide = guides[exercise] || guides.custom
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
          f.title +
          '<em>' +
          levelNames[f.level] +
          '</em></b>' +
          f.text +
          '</span></button>'
      )
      .join('') +
    '</div>' +
    (report.note ? '<p class="mistakes">' + report.note + '</p>' : '')
  )
}

const romText = s => (s.unit === '°' && Number.isFinite(s.avgRom) ? Math.round(s.avgRom) + '°' : '')

/** 같은 운동의 직전 기록과 비교한 한 문장. 비교할 기록이 없으면 빈 문자열. */
export function trendText(previous, current) {
  if (!previous) return ''
  const parts = ['반복 ' + previous.reps + ' → ' + current.reps + '회']
  parts.push('고칠 점 ' + previous.counts.warn + ' → ' + current.counts.warn + '개')
  if (romText(previous) && romText(current) && previous.signal === current.signal)
    parts.push('평균 가동범위 ' + romText(previous) + ' → ' + romText(current))
  return '지난 기록(' + day(previous.when) + ') 대비 ' + parts.join(', ') + '입니다.'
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
        '</b><small>' +
        s.reps +
        '회' +
        (romText(s) ? ' · 가동범위 ' + romText(s) : '') +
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
              .map(f => '<li class="' + f.level + '"><b>' + esc(f.title) + '</b> ' + esc(f.text) + '</li>')
              .join('') +
            '</ul>'
          : '<p>판정한 항목이 없습니다.</p>') +
        '<button data-del="' +
        esc(s.key) +
        '">이 기록 삭제</button></details>'
      )
    })
    .join('')
}
