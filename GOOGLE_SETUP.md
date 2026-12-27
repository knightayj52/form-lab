<!-- © 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지 -->
# FORM LAB · Google 계정과 드라이브 연결

게스트로 촬영과 분석을 시작할 수 있습니다. 아래 설정은 **운영자가 Google Cloud에서 한 번** 진행합니다. 개인 사용자는 앱에서 공개 ID를 저장하면 코드 수정 없이 연결할 수 있습니다. 사용자가 여럿이면 아래의 공통 설정을 권장합니다.

## 1. Google Cloud 설정

1. [Google Cloud 콘솔](https://console.cloud.google.com/)에서 FORM LAB 전용 프로젝트를 만들거나 기존 전용 프로젝트를 선택합니다. 각 단계에서 상단의 프로젝트가 같은지 확인하세요.
2. [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com)를 열어 **사용**을 누릅니다.
3. [Google 인증 플랫폼](https://console.cloud.google.com/auth/branding)에서 앱 이름 FORM LAB, 사용자 지원 이메일, 연락처를 입력합니다. 개인 Gmail을 사용하면 대상은 **외부**로 지정합니다. 테스트 상태에서는 [대상](https://console.cloud.google.com/auth/audience)의 테스트 사용자에 실제 로그인할 이메일을 추가합니다.
4. [데이터 액세스](https://console.cloud.google.com/auth/scopes)에서 아래 범위를 확인하고 누락된 항목을 추가합니다. Drive 전체 권한은 필요 없습니다.
5. [클라이언트](https://console.cloud.google.com/auth/clients)에서 클라이언트 만들기 → **웹 애플리케이션**을 선택합니다. 승인된 자바스크립트 원본에 아래 한 줄을 입력합니다. 맨 뒤에 슬래시나 프로젝트 경로를 붙이지 마세요. 팝업 방식이므로 리디렉션 URI 입력은 필요 없습니다.

```text
https://knightayj52.github.io
```

6. 생성된 **클라이언트 ID** 중 `.apps.googleusercontent.com`으로 끝나는 값만 복사합니다. 클라이언트 보안 비밀번호, 인증 코드, 토큰, 다운로드한 인증 JSON은 앱·채팅·GitHub 어디에도 넣지 마세요.

| 요청 시점 | 권한 | 용도 |
| --- | --- | --- |
| Google 로그인 | `openid`, `https://www.googleapis.com/auth/userinfo.email`, `https://www.googleapis.com/auth/userinfo.profile` | 계정 구분과 이름·이메일 표시 |
| 기록 백업 연결 | `https://www.googleapis.com/auth/drive.appdata` | 앱 전용 숨김 공간의 분석 기록 |
| 영상 저장 연결 | `https://www.googleapis.com/auth/drive.file` | 사용자가 선택한 영상 파일을 내 드라이브에 생성 |

## 2. 앱에 연결

- **개인용** — Safari나 Chrome에서 [마이 열기](https://knightayj52.github.io/form-lab/#account) → Google 로그인 설정 → 웹 클라이언트 ID 붙여넣기 → ID 저장 → Google 계정으로 로그인. 설정은 해당 브라우저에만 남습니다. 설치한 앱과 다른 기기에는 같은 ID를 다시 입력해야 할 수 있습니다. 본인의 프로젝트에서 발급한 값만 사용하세요.
- **여러 사람이 쓰는 배포본** — 운영자가 [google-config.js](./google-config.js)의 빈 문자열에 전용 공개 ID를 넣고 [sw.js](./sw.js)의 캐시 버전을 올린 뒤 시험·배포합니다. 사용자는 ID 입력 없이 계정을 고릅니다. 외부 공개 전 Google 인증 플랫폼의 게시 상태, 앱 도메인 및 개인정보처리방침 등 필요한 심사 요건을 확인하세요. GitHub Pages의 같은 호스트에 있는 다른 프로젝트도 브라우저 원본을 공유하므로 배포 코드를 신뢰할 수 있는 전용 도메인을 권장합니다.
- 로그인은 현재 창에서 유지됩니다. 새로고침 후 게스트로 시작하며, 만료 시 마이에서 다시 연결합니다. 앱 로그아웃은 이 창의 연결을 종료합니다. Google 계정의 접근 권한은 [연결 관리](https://myaccount.google.com/connections)에서 해제할 수 있습니다.

## 3. 백업과 복원 순서

1. **먼저 로그인**하고 마이 → 기록 백업 연결에서 같은 계정을 선택합니다. 계정 전환 시 재생 화면이 닫힙니다. 기존 게스트 분석은 기기에 남으며 게스트 기록 복사를 눌러 현재 계정의 기기 공간에 복사할 수 있습니다.
2. **기록 백업**을 누릅니다. 이후에는 **변경한 기록 자동 백업**을 켜면 이번 로그인 중 변경한 분석을 기기에 저장하고 약 4초 후 전송합니다. 앱을 닫기 전에 마이에서 완료 여부를 확인하세요. 연결이 끊어지면 다시 연결한 뒤 기록 백업을 누릅니다.
3. 다른 기기에서 같은 Google 프로젝트와 계정을 사용하고 **기록 복원**을 누릅니다. 없는 기록을 추가하고 Drive 쪽이 더 최근이면 확인 후 교체합니다. 열어 둔 영상은 건너뜁니다. 기기와 Drive의 저장 시각을 비교하므로 여러 기기에서 같은 영상을 동시에 수정하지 마세요. 기기 저장 한도는 계정별 120건, Drive 백업은 기록당 16MB입니다.
4. 분석 기록에는 원본 식별 정보와 이름, 운동명, 관절 좌표, 반복 구간과 피드백이 포함됩니다. 영상은 포함되지 않습니다. 운동 기록에서 요약을 보고 같은 원본 파일을 열면 자세 표시가 다시 연결됩니다.
5. **영상 저장 연결**을 따로 허용하면 분석 화면의 원본 영상 Drive에 저장, 분석 영상 저장 완료 창의 분석 영상 Drive에 저장을 이용할 수 있습니다. 파일마다 확인을 거쳐 내 드라이브에 `FORM LAB ·`으로 시작하는 파일을 만듭니다. 원본 전체에는 소리와 주변 인물이 포함될 수 있습니다. 반복 저장하면 사본이 생깁니다.
6. **삭제**는 저장 위치마다 별개입니다. 운동 기록의 삭제는 기기 사본에만 적용합니다. Drive 앱 전용 데이터는 Drive 설정 → 앱 관리에서 관리합니다. 숨겨진 앱 데이터를 삭제하면 다른 기록도 함께 사라질 수 있으니 먼저 내보내세요. 영상은 내 드라이브에서 별도로 관리합니다.

## 연결 문제 확인

- `origin_mismatch` — 원본 주소, 웹 유형 클라이언트, 설정 반영 여부를 확인합니다. 로컬 개발에서는 실제 포트를 포함한 별도 로컬 원본을 등록합니다.
- `access_denied` 또는 차단 — 테스트 사용자, 학교·직장 계정의 관리자 정책, 권한 동의를 확인합니다. 인앱 브라우저 대신 Safari 또는 Chrome에서 팝업을 허용합니다.
- Drive 오류 — 같은 프로젝트의 API 활성화, 해당 기능의 권한, 계정 저장 공간을 확인합니다. 기기 기록은 그대로 남습니다.
- 이전 화면이 보이면 앱을 완전히 닫고 다시 엽니다. 기록이 남아 있는 브라우저의 사이트 데이터를 지우지 마세요.

[공식 웹 클라이언트 설정](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) · [동의 화면](https://developers.google.com/workspace/guides/configure-oauth-consent) · [토큰 방식](https://developers.google.com/identity/oauth2/web/guides/use-token-model) · [Drive 앱 데이터](https://developers.google.com/workspace/drive/api/guides/appdata) · [Drive 권한](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)

© 2026 영쌤클래스 · 교육용으로 제작 · 무단 복제·재배포 금지
