// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
// 운동명과 독립적인 측정 설정. sign은 해당 동작을 수행할 때 값이 변하는 방향이다.
// 첫 구간이 수행인지 복귀인지는 실제 좌표에서 정한다.
export const checks = {
  auto: '유형별 기본값',
  shin: '정강이 기울기 유지',
  rise: '상승 초반 몸통 기울기',
  torso: '몸통 각도 유지',
  upperArm: '위팔 위치 유지',
  bend: '팔꿈치 굽힘 유지',
  knee: '무릎 굽힘 유지',
  hip: '고관절 각도 유지',
  level: '양손 높이 차이',
  pelvis: '골반 좌우 이동',
  shoulderLine: '양어깨 기울기',
  none: '주동작만 확인'
}
const entry = (label, signal, sign, action, end, focus, view, example, cue, fix) => ({
  label,
  signal,
  sign,
  action,
  end,
  focus,
  view,
  example,
  cue,
  fix
})
const arm = '측면 또는 대각선 · 어깨부터 손목까지',
  legs = '측면 · 어깨, 골반, 무릎, 발목',
  face = '정면 또는 후면 · 양어깨와 골반이 보이게'
export const patterns = {
  press: entry(
    '앞으로 밀기',
    'elbow',
    1,
    '밀기',
    '밀기 끝',
    'torso',
    arm,
    '체스트프레스 · 케이블 프레스',
    '손잡이를 밀고 팔꿈치를 굽혀 처음 위치로 돌아옵니다.',
    '몸통을 앞으로 보내는 대신 팔꿈치가 펴지는 지점을 첫 반복과 비교하세요.'
  ),
  overhead: entry(
    '위로 밀기',
    'wristY',
    -1,
    '밀기',
    '가장 높을 때',
    'torso',
    arm,
    '숄더프레스 · 랜드마인 프레스',
    '손목이 올라가는 높이와 몸통 각도를 함께 확인합니다.',
    '몸통을 뒤로 기울여 높이를 더하고 있는지 보고 같은 출발 높이에서 밀어 보세요.'
  ),
  row: entry(
    '몸 쪽으로 당기기',
    'elbow',
    -1,
    '당기기',
    '당김 끝',
    'torso',
    arm,
    '시티드 로우 · 원암 로우',
    '팔꿈치를 굽혀 손잡이를 몸으로 당긴 뒤 출발점까지 돌려보냅니다.',
    '몸통을 뒤로 젖히기 전에 팔꿈치가 어디까지 이동했는지 첫 당김과 비교하세요.'
  ),
  pulldown: entry(
    '위에서 아래로 당기기',
    'elbow',
    -1,
    '내려 당기기',
    '당김 끝',
    'torso',
    arm,
    '케이블 풀다운 · 어시스트 풀업',
    '팔꿈치가 몸통 쪽으로 내려오는 장면과 다시 펴지는 장면을 비교합니다.',
    '어깨와 귀 사이를 확인하고 몸통 각도를 유지한 채 팔꿈치를 아래로 보내 보세요.'
  ),
  fly: entry(
    '두 팔 모으기',
    'handGap',
    -1,
    '모으기',
    '가장 모일 때',
    'level',
    face,
    '펙덱 플라이 · 케이블 크로스오버',
    '양손 간격이 줄어드는 동안 팔꿈치 굽힘을 비슷하게 유지합니다.',
    '팔을 더 펴서 두 손을 붙이기보다 같은 팔꿈치 각도에서 양팔이 그리는 호를 비교하세요.'
  ),
  open: entry(
    '두 팔 벌리기',
    'handGap',
    1,
    '벌리기',
    '가장 벌어질 때',
    'level',
    face,
    '리버스 플라이 · 밴드 풀어파트',
    '양손이 벌어지는 동안 팔꿈치 각도의 변화를 확인합니다.',
    '팔꿈치를 더 굽혀 당기는지 확인하고 양손을 양옆으로 벌리는 경로를 반복하세요.'
  ),
  raise: entry(
    '팔 들어 올리기',
    'shoulder',
    1,
    '들기',
    '들기 끝',
    'bend',
    '팔이 움직이는 면에서 · 어깨와 팔꿈치가 보이게',
    '프런트 레이즈 · 레터럴 레이즈',
    '몸통과 위팔 사이 각도를 기준으로 든 높이를 비교합니다.',
    '손목 높이만 맞추지 말고 위팔이 몸통에서 벌어진 각도를 첫 반복과 비교하세요.'
  ),
  curl: entry(
    '팔꿈치 굽히기',
    'elbow',
    -1,
    '굽히기',
    '굽힘 끝',
    'upperArm',
    arm,
    '해머 컬 · 케이블 컬',
    '위팔 위치를 유지하며 팔꿈치를 굽혔다 폅니다.',
    '팔꿈치가 앞으로 따라 나오는지 확인하고 같은 자리에서 아래팔만 접어 보세요.'
  ),
  extend: entry(
    '팔꿈치 펴기',
    'elbow',
    1,
    '펴기',
    '펴기 끝',
    'upperArm',
    arm,
    '푸시다운 · 킥백',
    '위팔을 기준으로 팔꿈치를 펴고 굽히는 구간을 나눕니다.',
    '팔 전체를 휘두르는지 확인하고 위팔 위치를 유지한 채 팔꿈치를 펴 보세요.'
  ),
  squat: entry(
    '무릎 중심 앉기',
    'knee',
    -1,
    '내려가기',
    '무릎 굽힘 끝',
    'rise',
    legs,
    '핵 스쿼트 · 스플릿 스쿼트',
    '한쪽 다리를 기준으로 무릎이 굽혀지는 정도와 복귀를 비교합니다.',
    '발 위치를 그대로 두고 내려가는 깊이가 달라진 지점을 첫 반복과 비교하세요.'
  ),
  hinge: entry(
    '고관절 접기',
    'hip',
    -1,
    '접기',
    '가장 접힐 때',
    'knee',
    legs,
    '루마니안 데드리프트 · 굿모닝',
    '무릎 굽힘을 비슷하게 두고 골반을 뒤로 보내며 상체를 기울입니다.',
    '앉는 동작으로 바뀌는지 보고 무릎 위치를 유지하며 골반을 뒤로 보내 보세요.'
  ),
  bridge: entry(
    '고관절 펴기',
    'hip',
    1,
    '펴기',
    '펴기 끝',
    'shin',
    legs,
    '힙 스러스트 · 브리지',
    '어깨와 골반, 무릎이 이루는 각도로 고관절이 펴지는 지점을 봅니다.',
    '발 위치를 확인하고 골반을 올린 지점의 어깨·골반·무릎 선을 비교하세요.'
  ),
  kneeExt: entry(
    '무릎 펴기',
    'knee',
    1,
    '펴기',
    '펴기 끝',
    'hip',
    legs,
    '레그 익스텐션',
    '허벅지 위치를 유지하며 무릎이 펴지는 지점을 비교합니다.',
    '허벅지가 따라 올라오는지 확인하고 아래다리가 펴지는 구간을 천천히 반복하세요.'
  ),
  legCurl: entry(
    '무릎 굽히기',
    'knee',
    -1,
    '굽히기',
    '굽힘 끝',
    'hip',
    legs,
    '시티드 레그 컬 · 라잉 컬',
    '골반 위치를 고정한 상태로 뒤꿈치가 몸 쪽으로 오는 범위를 봅니다.',
    '골반이 같이 이동하는지 보고 허벅지 위치를 유지하며 무릎을 굽혀 보세요.'
  ),
  outward: entry(
    '두 다리 벌리기',
    'legGap',
    1,
    '벌리기',
    '가장 벌어질 때',
    'pelvis',
    face + ' · 양 무릎 포함',
    '힙 어브덕션',
    '양쪽 무릎의 가로 간격과 골반 중심의 이동을 함께 봅니다.',
    '한쪽으로 체중을 옮기는지 보고 두 무릎이 함께 벌어지는 범위를 확인하세요.'
  ),
  inward: entry(
    '두 다리 모으기',
    'legGap',
    -1,
    '모으기',
    '가장 모일 때',
    'pelvis',
    face + ' · 양 무릎 포함',
    '힙 어덕션',
    '양쪽 무릎이 가까워질 때 골반 중심의 이동을 비교합니다.',
    '골반 중심을 유지하며 두 무릎이 나란히 돌아오는지 확인하세요.'
  ),
  calf: entry(
    '발뒤꿈치 들기',
    'footY',
    -1,
    '들기',
    '가장 높을 때',
    'knee',
    legs + '과 발끝',
    '카프 레이즈',
    '발끝이 고정된 영상에서 발목의 세로 위치로 높이 변화를 봅니다.',
    '무릎을 펴는 힘으로 올라가는지 확인하고 발목 높이 변화를 비교하세요.'
  ),
  sidebend: entry(
    '몸통 옆으로 기울이기',
    'trunk',
    1,
    '기울이기',
    '기울임 끝',
    'pelvis',
    face,
    '사이드 벤드',
    '한 방향씩 나누고 몸통 기울기와 골반 위치를 비교합니다.',
    '골반을 옆으로 밀지 않았는지 확인하고 같은 출발 자세에서 기울여 보세요.'
  ),
  turn: entry(
    '몸통 돌리기 · 손 경로',
    'cross',
    1,
    '이동',
    '이동 끝',
    'pelvis',
    face + ' · 양손 포함',
    '케이블 우드촙 · 트위스트',
    '골반 중심을 기준으로 두 손의 가로 이동을 비교합니다. 회전 각도는 측정하지 않습니다.',
    '골반과 양손의 상대 위치를 확인하고 같은 출발점과 도착점을 사용해 보세요.'
  )
}
export const patternOf = s =>
  s?.exercise === 'custom' && typeof s.pattern === 'string' && Object.hasOwn(patterns, s.pattern)
    ? patterns[s.pattern]
    : null
export const patternConfig = id => ({
  pattern: id,
  signal: patterns[id]?.signal ?? 'auto',
  direction: 0,
  focus: 'auto',
  autoSide: true
})
// 주동작으로 움직이는 관절을 동시에 고정하라고 안내하지 않는다.
export function allowedFocus(key, focus) {
  if (!Object.hasOwn(checks, focus)) return false
  if (['none', 'auto'].includes(focus)) return true
  if (key === 'manual') return false
  if (focus === 'rise') return key === 'knee' || key === 'auto'
  return { trunk: 'torso', hip: 'hip', knee: 'knee', elbow: 'bend', shoulder: 'upperArm' }[key] !== focus
}
export function focusOf(s, key = s.signal) {
  const focus = s.focus && s.focus !== 'auto' ? s.focus : patternOf(s)?.focus || 'none'
  return allowedFocus(key, focus) ? focus : 'none'
}
export function patternGuide(id) {
  const p = patterns[id]
  return {
    view: p.view,
    points: [p.cue, '준비 자세부터 돌아오는 장면까지 같은 방향에서 촬영하세요.', p.fix],
    mistakes: ['반복마다 달라지는 범위', '시작 위치로 돌아오기 전 다음 동작 시작']
  }
}
// 측정한 주관절에서 가능한 선택지만 제시한다. 종목·중량·저항 방향은 추측하지 않는다.
export function choicesFor(key, rows = [], torso = 0) {
  // 손목 이동이 커도 무릎과 골반이 함께 내려가는 영상일 수 있다.
  // 양쪽 꼬리 10%를 제외하고 믿을 만한 관절만 후보에 쓴다.
  if (rows.length) {
    const cache = new Map()
    function span(k) {
      if (cache.has(k)) return cache.get(k)
      const a = rows
        .map(r => r[k])
        .filter(Number.isFinite)
        .sort((a, b) => a - b)
      const size =
        a.length >= Math.max(5, rows.length * 0.6)
          ? a[Math.floor(a.length * 0.9)] - a[Math.floor(a.length * 0.1)]
          : 0
      cache.set(k, size)
      return size
    }
    const relative = k => (torso ? span(k) / torso : 0)
    const knee = span('knee'),
      hip = span('hip'),
      arm = span('shoulder'),
      elbow = span('elbow'),
      lean = span('trunk')
    const vertical = relative('wristY'),
      pelvis = relative('y')
    const matches = []
    if (relative('legGap') > 0.28) matches.push('outward', 'inward')
    if (relative('cross') > 0.55 && knee < 20 && arm > 25 && elbow < 20 && vertical < 0.18)
      matches.push('turn')
    if (knee > 25 && pelvis > 0.2 && knee > hip * 0.7) matches.push('squat')
    if (hip > 28 && lean > 14) matches.push(...(pelvis > 0.3 ? ['bridge', 'hinge'] : ['hinge', 'bridge']))
    if (knee > 22 && pelvis < 0.22) matches.push('kneeExt', 'legCurl')
    if (relative('footY') > 0.08 && pelvis > 0.08 && knee < 20) matches.push('calf')
    if (relative('handGap') > 0.4 && vertical < 0.65) matches.push('fly', 'open')
    if (lean > 12 && knee < 25) matches.push('sidebend')
    if (elbow > 22 && arm < Math.max(20, elbow * 0.4)) matches.push('curl', 'extend')
    if (vertical > 0.4 && arm > 30 && elbow > 25) {
      const hand = rows.map(r => r.wristY).filter(Number.isFinite)
      const start = hand.slice(0, 3).sort((a, b) => a - b)[1]
      const middle = hand.sort((a, b) => a - b)[Math.floor(hand.length / 2)]
      matches.push(...(start < middle ? ['pulldown', 'overhead'] : ['overhead', 'pulldown']))
    }
    if (elbow > 22) matches.push('press', 'row')
    if (arm > 25) matches.push('raise')
    if (relative('cross') > 0.35 && !matches.includes('turn')) matches.push('turn')
    if (matches.length) {
      // 같은 지표를 쓰는 반대 동작만 첫 진행 방향에 맞춰 정렬한다.
      const ordered = matches.slice(0, 4)
      const first = patterns[ordered[0]],
        second = patterns[ordered[1]]
      if (second && first.signal === second.signal && first.sign !== second.sign) {
        const a = rows.map(r => r[first.signal]).filter(Number.isFinite)
        const sorted = a.slice().sort((x, y) => x - y)
        const start = a.slice(0, 3).sort((x, y) => x - y)[1]
        const mid = (sorted[Math.floor(sorted.length * 0.1)] + sorted[Math.floor(sorted.length * 0.9)]) / 2
        if ((mid - start) * first.sign < 0) [ordered[0], ordered[1]] = [ordered[1], ordered[0]]
      }
      return ordered
    }
    if (
      span(key) <
      (['elbow', 'hip', 'shoulder', 'trunk', 'knee'].includes(key) ? 14 : Math.max(2, torso * 0.05))
    )
      return []
  }

  const compatible = {
    wristX: ['press', 'row', 'fly', 'open', 'turn'],
    wristY: ['overhead', 'pulldown', 'curl', 'extend', 'raise'],
    chest: ['squat', 'hinge', 'calf'],
    y: ['squat', 'bridge', 'hinge', 'calf'],
    footX: ['legCurl', 'kneeExt', 'outward', 'inward'],
    footY: ['calf', 'legCurl', 'kneeExt'],
    trunk: ['hinge', 'sidebend', 'turn']
  }
  return compatible[key] || Object.keys(patterns).filter(k => patterns[k].signal === key)
}
