# 우주 탐사대 대작전 — 업로드 서명 키 가이드

> 작성일: 2026-12-31
> **키 자체는 아직 만들지 않았습니다.** 비밀번호와 보관 장소를 먼저 결정한 뒤, 아래 절차로 직접 생성하세요.
> 키스토어 파일과 비밀번호는 **절대 GitHub 저장소에 커밋하지 마세요.** 공개 저장소에 올라가면 누구나 그 키로 앱을 서명할 수 있게 됩니다.

## 1. Play App Signing이란

- 신규 앱은 Play App Signing이 자동 적용됩니다. 실제 **앱 서명 키(app signing key)**는 Google이 보관·관리하고, 사용자에게 배포되는 APK는 그 키로 서명됩니다.
- 개발자는 **업로드 키(upload key)**로 서명한 AAB(.aab)를 Play Console에 올리고, Google이 이를 확인한 뒤 앱 서명 키로 다시 서명해 배포합니다.
- 그래서 업로드 키를 잃어버려도 앱 자체를 잃지는 않습니다. 아래 6번의 재설정 절차로 새 업로드 키를 등록할 수 있습니다. 그래도 재설정은 며칠이 걸릴 수 있어 백업이 중요합니다.
- 첫 AAB 업로드 시 사용한 업로드 키의 인증서가 기준이 되므로, 처음부터 아래 절차로 만든 키를 쓰세요. 디버그 키로 서명한 빌드는 Play에 올릴 수 없습니다.

## 2. 먼저 결정할 것

- [ ] **키스토어 비밀번호**와 **키 비밀번호**: 길고 다른 곳에서 쓰지 않는 비밀번호로 정하세요. 두 비밀번호를 같게 하면 관리가 단순해지고(PKCS12 형식은 사실상 같아야 하는 경우가 많습니다), 다르게 하면 입력할 값이 하나 늘어납니다. 처음이라면 같게 하는 쪽을 권합니다.
- [ ] **키 별칭(alias)**: 예) `upload` — 나중에 바꿀 수 없으니 단순하게 정하세요.
- [ ] **보관 장소 2곳**: 예) 비밀번호 관리자(1Password 등)에 비밀번호 저장 + 키스토어 파일은 암호화된 클라우드 폴더와 외장 저장장치에 각각 백업. 한 곳만 두면 그 기기가 고장 날 때 함께 잃습니다.
- [ ] 인증서 정보(이름/조직/도시/국가 등): keytool이 묻습니다. Play 스토어에 그대로 공개되는 정보는 아니지만, 개발자 이름과 어긋나지 않게 입력하세요. 국가 코드는 `KR`입니다.

## 3. 업로드 키 생성 (keytool)

JDK가 설치된 컴퓨터에서 실행합니다. 유효기간은 25년 이상(아래는 10,000일 ≈ 27년)으로 잡으세요.

```bash
keytool -genkeypair -v \
  -keystore upload-keystore.jks \
  -alias upload \
  -keyalg RSA -keysize 2048 \
  -validity 10000
```

- 실행하면 키스토어 비밀번호, 이름/조직/도시/국가 등을 차례로 묻습니다.
- 만들어진 `upload-keystore.jks`가 업로드 키입니다. 위 2번에서 정한 두 곳에 백업하세요.
- 확인: `keytool -list -v -keystore upload-keystore.jks -alias upload` 로 별칭과 유효기간을 볼 수 있습니다.

## 4. GitHub Secrets 등록 (출시 워크플로용)

출시 워크플로(`.github/workflows/android-release.yml`, 사본: `app/store/android-release-workflow.yml`)는 시크릿에서 키를 복원해 `bundleRelease`로 AAB를 만듭니다. 필요한 시크릿은 4개입니다.

| 시크릿 이름 | 값 |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | `upload-keystore.jks`를 base64로 인코딩한 문자열 (줄바꿈 없이) |
| `KEYSTORE_PASSWORD` | 키스토어 비밀번호 |
| `KEY_ALIAS` | 키 별칭 (예: `upload`) |
| `KEY_PASSWORD` | 키 비밀번호 |

### base64 인코딩 방법

- macOS/Linux: `base64 -w 0 upload-keystore.jks` (macOS는 `base64 -i upload-keystore.jks | tr -d '\n'`)
- Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("upload-keystore.jks"))`
- 출력된 긴 문자열 전체를 복사해 시크릿 값으로 붙여넣으세요. 줄바꿈이 섞이면 복원이 실패할 수 있습니다.

### 등록 위치

1. GitHub 저장소 `ramius-deepseek/muse-demo` → **Settings** → **Secrets and variables** → **Actions**
2. **New repository secret**으로 위 4개를 하나씩 등록합니다.
3. 등록한 값은 다시 볼 수 없습니다(덮어쓰기만 가능). 원본은 백업해 둔 키스토어와 비밀번호 기록이 기준입니다.

### 워크플로 파일 추가 (웹에서 1회)

현재 연결된 GitHub App에는 workflows 권한이 없어 워크플로 파일을 자동으로 푸시할 수 없습니다(403). 웹에서 한 번만 추가하면 됩니다.

1. 저장소에서 **Add file → Create new file**
2. 파일명에 `.github/workflows/android-release.yml` 입력
3. `app/store/android-release-workflow.yml` 내용을 그대로 붙여넣고 커밋
4. 이후 **Actions 탭 → Android Release AAB → Run workflow**로 수동 실행하면 서명된 AAB가 아티팩트로 올라옵니다.

디버그 워크플로(`android-debug.yml`)는 같은 방식으로 이미 웹에서 추가되어 main에 있습니다.

## 5. 로컬에서 서명 빌드 (선택)

환경변수 4개를 설정하면 `app/android/app/build.gradle`이 릴리스 서명을 적용합니다. 환경변수가 없으면 디버그 빌드에 영향이 없습니다.

```bash
cd app
npm run cap:sync
cd android
KEYSTORE_PATH=/절대/경로/upload-keystore.jks \
KEYSTORE_PASSWORD=... KEY_ALIAS=upload KEY_PASSWORD=... \
./gradlew bundleRelease
# 결과: app/build/outputs/bundle/release/app-release.aab
```

## 6. 키를 잃어버렸을 때 (업로드 키 재설정)

- Play App Signing을 쓰는 앱은 업로드 키 재설정을 신청할 수 있습니다. 앱 서명 키는 Google이 보관하므로, 기존 사용자의 업데이트 경로는 그대로 유지됩니다.
- 절차 개요: 새 업로드 키를 생성 → Play Console의 앱 무결성(App integrity) 설정에서 업로드 키 재설정 요청 → 새 키 인증서(.pem)를 제출 → Google 검토 후 적용. 계정 소유자 권한이 필요하고, 처리에 며칠이 걸릴 수 있습니다.
- 재설정 후에는 GitHub Secrets의 4개 값도 새 키 기준으로 교체하세요.
- 비밀번호만 잊고 파일이 있어도 복구할 수 없으니, 비밀번호 기록 백업이 파일 백업만큼 중요합니다.

## 7. 하지 말 것

- 키스토어 파일·비밀번호를 저장소, 이슈, 채팅에 올리지 않기
- 디버그 키(`~/.android/debug.keystore`)로 출시 빌드 서명하기
- 키를 한 곳에만 보관하기
