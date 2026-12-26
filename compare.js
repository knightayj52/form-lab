// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
import { nearest } from './engine.js'
import { seekVideo } from './media.js'
import { render } from './draw.js'

export function comparisonFrame(frames, t) {
  if (!frames.length) return null
  const f = frames[nearest(frames, t)]
  return Math.abs(f.t - t) < 0.135 ? f : null
}

export function openComparison({
  first,
  last,
  stats,
  frames,
  url,
  isSquat,
  isRow,
  open,
  options,
  active,
  details,
  coaching,
  play
}) {
  const $ = id => document.getElementById(id),
    put = (id, text) => ($(id).textContent = text)
  open(
    isSquat ? '최저점 비교' : '기준 장면 비교',
    [0, 1]
      .map(
        n =>
          '<div><select aria-label="비교 반복 ' +
          (n + 1) +
          '" id="sel' +
          n +
          '">' +
          stats.map((_, i) => '<option value="' + i + '">' + (i + 1) + '회</option>').join('') +
          '</select><canvas id="shot' +
          n +
          '" width="400" height="340"></canvas><div id="detail' +
          n +
          '"></div><button id="see' +
          n +
          '">구간 재생</button></div>'
      )
      .join('') + '<p id="diff"></p>',
    true
  )
  $('sel0').value = first
  $('sel1').value = last
  function update(n) {
    const i = +$('sel' + n).value,
      r = stats[i],
      f = comparisonFrame(frames, r.c),
      canvas = $('shot' + n)
    const current = () => canvas.isConnected && i === +$('sel' + n).value
    const fail = () => {
      if (current()) put('diff', '장면을 열지 못했습니다. 구간 재생으로 확인하세요.')
    }
    const paint = src => {
      if (current())
        render(canvas, src, f, frames, {
          ...options(),
          side: active(r.c).side,
          joint: isRow ? 15 + active(r.c).side : options().joint,
          anchor: null,
          overlay: true,
          zoom: false,
          lines: true
        })
    }
    if (url) {
      const video = document.createElement('video')
      video.muted = true
      video.playsInline = true
      video.onloadeddata = async () => {
        video.onloadeddata = null
        try {
          await seekVideo(video, r.c)
          paint(video)
        } catch {
          fail()
        }
      }
      video.onerror = fail
      video.src = url
      video.load()
    } else paint(null)
    $('detail' + n).innerHTML = details(r)
    $('see' + n).onclick = () => play(i)
    put('diff', coaching(+$('sel0').value, +$('sel1').value))
  }
  for (const n of [0, 1]) {
    $('sel' + n).onchange = () => update(n)
    update(n)
  }
}
