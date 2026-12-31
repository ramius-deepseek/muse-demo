# 우주 탐사대 대작전 — Android 앱 (Capacitor)

웹 게임(`project-2/`, 40레벨)을 Capacitor로 포장한 안드로이드 앱 프로젝트.
Play Store 출시가 목표이며, `ramius-deepseek/muse-demo` 저장소의 `app/` 폴더에서
GitHub Actions(저장소 루트 `.github/workflows/android-debug.yml`)로 디버그 APK를 빌드한다.
(별도 저장소 `space-expedition-app`는 GitHub App 쓰기 권한이 반영되지 않아
2026-12-31 muse-demo 안에 넣기로 결정했다.)

## 구성

- `www/` — 게임 파일 복사본 + 앱 전용 분기(`native.js`, `native.css`)
  - 앱에서는 가로 화면 플레이 허용, 세로 안내 오버레이 숨김, 푸터 숨김, 뒤로가기 → 일시정지
  - 서비스 워커는 앱에서 비활성 (업데이트는 스토어 배포로)
- `scripts/sync-www.mjs` — 게임 소스를 `www/`로 복사하고 앱 분기를 적용. 게임 업데이트 후 `npm run sync-www` 실행
- `android/` — Capacitor Android 프로젝트
  - `sensorLandscape` 가로 고정, 전체화면(시스템 바 숨김), 런처 아이콘·스플래시 적용
  - INTERNET 권한 제거 (오프라인 게임, 개인정보 수집 없음)
  - minSdk 24 / compile·targetSdk 36 (Play 요구사항 충족), Capacitor 8.7.2
- `store/` — Play Store 등록 정보·개인정보처리방침·체크리스트 초안
- 저장소 루트 `.github/workflows/android-debug.yml` — GitHub Actions 디버그 APK 빌드 (working-directory: app)

## 빌드

이 VM에서는 Gradle 데몬 통신이 막혀 로컬 빌드가 되지 않는다(2026-12-31 확인).
빌드는 아래 중 하나로 한다.

1. **GitHub Actions** (권장): main에 푸시하면 "Android Debug APK" 워크플로가
   자동 실행되고, 완료 후 아티팩트 `space-expedition-debug-apk`를 내려받으면 된다.
   Actions 탭에서 수동 실행(workflow_dispatch)도 가능하다.
   아이콘·스플래시·gradle-wrapper.jar 등 바이너리는 커넥터 업로드 제한 때문에
   `scripts/restore-binaries.mjs`에 base64로 내장돼 빌드 시 복원된다.
2. **Android Studio**: 이 폴더를 열고 `android/`를 동기화한 뒤 실행/빌드.
   JDK 21, Android SDK 36 필요.

로컬 환경(참고): `~/workspace/tools/`에 Temurin JDK 21, Android SDK(platform 36,
build-tools 36.1.0), Gradle 8.14.3을 설치해 두었다. Node 24 사용 가능.

## 남은 결정 사항 (사용자)

1. ~~앱 ID~~: `com.ramiuss.spaceexpedition` 확정 (2026-12-31).
2. ~~저장소 위치~~: muse-demo 저장소 `app/` 폴더 (2026-12-31).
   게임 업데이트 시 빌드 워크플로가 project-2에서 www로 자동 동기화한다.
3. **릴리스 서명 키(keystore)**: 비밀번호가 필요해 아직 만들지 않았다.
   Play App Signing 사용 시 업로드 키를 만들어 GitHub Secrets 또는 로컬에 보관한다.
   키를 잃으면 업데이트가 어려워지므로 백업 필수.
4. **Play 개발자 계정**: 25달러 1회 등록 + 신원 확인. 개인 계정은
   비공개 테스트 12명·14일 규칙이 있어 출시까지 최소 3~5주 예상.
   자세한 내용은 `store/play-console-checklist.md` 참고.
5. **스토어 그래픽**: 피처 그래픽 1024×500, 스크린샷(실제 플레이 화면) 제작 필요.
   아이콘 512×512는 `resources/icon-512.png` 준비됨.

## 버전

- versionName 1.0 / versionCode 1 (android/app/build.gradle)
- 업데이트 시 versionCode를 올리고, 게임 변경은 sync-www로 반영한다.
