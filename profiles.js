// © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
// Presets select an observable signal, with a manual option for holds and one-off movements.
export const profiles = {
  squat: ['스쿼트 · 측면', 'knee', -1],
  highrow: ['하이로우 머신', 'pull', 1],
  frontSquat: ['스쿼트 · 정면', 'y', 1],
  custom: ['모든 운동 · 직접 입력', 'auto', 0],
  hold: ['정적 자세 · 자유 동작', 'manual', 0],
  deadlift: ['데드리프트', 'hip', 1],
  bench: ['벤치프레스', 'elbow', -1],
  overhead: ['오버헤드프레스', 'wristY', -1],
  row: ['바벨로우', 'elbow', -1],
  pullup: ['턱걸이', 'elbow', -1],
  pushup: ['푸시업', 'elbow', -1],
  lunge: ['런지', 'knee', -1],
  curl: ['덤벨컬', 'elbow', -1],
  lateral: ['사이드 레터럴 레이즈', 'shoulder', 1],
  legpress: ['레그프레스', 'knee', -1],
  lat: ['랫풀다운', 'wristY', 1]
}
export const signals = {
  auto: '자동 선택',
  elbow: '팔꿈치 각도',
  shoulder: '어깨 각도',
  knee: '무릎 각도',
  hip: '고관절 각도',
  trunk: '몸통 기울기',
  wristX: '손목 가로',
  wristY: '손목 세로',
  y: '골반 세로',
  footY: '발목 세로',
  footX: '발목 가로',
  chest: '어깨 세로',
  handGap: '양손 가로 간격',
  legGap: '무릎 가로 간격',
  cross: '골반 대비 손 위치',
  manual: '구간 직접 표시'
}

// 촬영 방향은 사용자가 선택한 값만 쓴다. 정면·측면 스쿼트는 종목 자체가 방향을 지정한다.
export const views = { unknown: '미지정', front: '정면', side: '측면', diagonal: '대각선', back: '후면' }
export function cameraOf({ exercise, camera }) {
  if (exercise === 'frontSquat') return 'front'
  if (exercise === 'squat') return 'side'
  return typeof camera === 'string' && Object.hasOwn(views, camera) ? camera : 'unknown'
}
