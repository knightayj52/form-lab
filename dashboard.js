// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { esc, groupKey, historyGroups, trendHtml } from './views.js'
import { icon } from './draw.js'
import { exampleFrame } from './examples.js'
import { patterns } from './patterns.js'
import { views, cameraOf, signals } from './profiles.js'

const dayKey = d => [d.getFullYear(), d.getMonth(), d.getDate()].join('-')
const short = d => d.getMonth() + 1 + '.' + d.getDate()
export function weekData(records, now = new Date(), rolling = false) {
  const start = rolling ? 6 : (now.getDay() + 6) % 7
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i - start)
    const list = records.filter(s => dayKey(new Date(s.when)) === dayKey(date))
    return { date, today: i === start, count: list.length, reps: list.reduce((n, s) => n + s.reps, 0) }
  })
}
function calendar(days) {
  return days
    .map(
      ({ date, count, today }) =>
        '<div class="' +
        (today ? 'today ' : '') +
        (count ? 'done' : '') +
        '"><small>' +
        '일월화수목금토'[date.getDay()] +
        '</small><b aria-label="' +
        short(date) +
        ' 운동 ' +
        count +
        '건">' +
        date.getDate() +
        '</b></div>'
    )
    .join('')
}
function stats(days) {
  return [
    days.filter(d => d.count).length,
    days.reduce((s, d) => s + d.count, 0),
    days.reduce((s, d) => s + d.reps, 0)
  ]
}
export function summaryCards(records, now = new Date()) {
  const week = weekData(records, now),
    rolling = weekData(records, now, true)
  const sum = stats(week)
  const maximum = Math.max(1, ...rolling.map(d => d.count))
  return {
    week:
      '<div class="calendar">' +
      calendar(week) +
      '</div><div class="weekFoot">운동 <b>' +
      sum[0] +
      '일</b> <span></span> 분석 <b>' +
      sum[1] +
      '건</b> <span></span> 반복 <b>' +
      sum[2] +
      '회</b></div>',
    recentList: records.length
      ? records
          .slice(0, 3)
          .map(
            (s, i) =>
              '<button data-recent="' +
              i +
              '"><i>' +
              icon('bar') +
              '</i><span><b>' +
              esc(s.title) +
              '</b><small>' +
              short(new Date(s.when)) +
              ' · ' +
              s.reps +
              '회 · ' +
              esc(views[cameraOf(s)]) +
              '</small></span>' +
              icon('arrow') +
              '</button>'
          )
          .join('')
      : '<button id="firstSet"><i>' +
        icon('scan') +
        '</i><span><b>첫 운동을 분석해 보세요</b><small>분석한 운동이 여기에 쌓여요.</small></span>' +
        icon('arrow') +
        '</button>',
    totals: stats(rolling)
      .map(
        (n, i) =>
          '<div><small>' +
          ['운동일', '분석', '반복'][i] +
          '</small><b>' +
          n +
          '<em>' +
          ['일', '건', '회'][i] +
          '</em></b></div>'
      )
      .join(''),
    period: short(rolling[0].date) + ' – ' + short(rolling[6].date),
    days: rolling
      .map(
        d =>
          '<div class="' +
          (d.today ? 'today' : '') +
          '"><small>' +
          d.count +
          '</small><i style="height:' +
          Math.max(3, (d.count / maximum) * 75) +
          'px"></i><small>' +
          short(d.date) +
          '</small></div>'
      )
      .join('')
  }
}
export function trends(records, selected = records[0]) {
  const groups = historyGroups(records)
  if (!groups.length)
    return '<p>영상 분석을 마치면 반복 수와 움직임 범위 변화를 볼 수 있어요.</p><button class="wide" id="growthStart">첫 분석 시작</button>'
  const key = groupKey(selected)
  return (
    '<select id="growthFilter" aria-label="성장 기록 선택">' +
    groups
      .map(
        (s, i) =>
          '<option value="' +
          i +
          '" ' +
          (groupKey(s) === key ? 'selected' : '') +
          '>' +
          esc(
            [s.title, patterns[s.pattern]?.label, signals[s.signal], views[cameraOf(s)]]
              .filter(Boolean)
              .join(' · ')
          ) +
          '</option>'
      )
      .join('') +
    '</select>' +
    trendHtml(records, selected)
  )
}
// 예시에도 분석과 동일한 관절점으로 작은 동작 그림을 만든다.
export function samples() {
  return [
    ['row', '당기기'],
    ['overhead', '위로 밀기'],
    ['hinge', '고관절 접기'],
    ['curl', '팔 굽히기'],
    ['squat', '앉기'],
    ['fly', '팔 모으기']
  ]
    .map(([id, name]) => {
      const figure = (t, color) => {
        const { p } = exampleFrame(t, id)
        const path = ids => '<polyline points="' + ids.map(k => p[k].x + ',' + p[k].y).join(' ') + '"/>'
        const head = p[0]
        return (
          '<g stroke="' +
          color +
          '" stroke-width="23" stroke-linecap="round" stroke-linejoin="round" fill="none">' +
          path([27, 25, 23, 11, 13, 15]) +
          path([28, 26, 24, 12, 14, 16]) +
          path([11, 12]) +
          path([23, 24]) +
          '<circle fill="' +
          color +
          '" cx="' +
          head.x +
          '" cy="' +
          head.y +
          '" r="21"/></g>'
        )
      }
      return (
        '<button data-sample="' +
        id +
        '"><svg viewBox="172 -15 610 525" aria-hidden="true">' +
        figure(0.5, '#47505c') +
        figure(1.85, '#bdff32') +
        '</svg>' +
        name +
        '</button>'
      )
    })
    .join('')
}
