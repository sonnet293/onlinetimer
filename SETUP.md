# 설정 가이드

이 앱은 Firebase(로그인/DB) + Supabase(프로필 사진 저장)를 사용합니다. 아래 순서대로 1회만 설정하면 됩니다.

## 1. Firebase 콘솔 설정

프로젝트: `timer-bfa52` (이미 `js/firebase.js`에 설정값 반영됨)

1. **Authentication 활성화**
   - Firebase 콘솔 → Authentication → Sign-in method → "이메일/비밀번호" 활성화.
   - Authentication → Users 탭 → "사용자 추가"로 본인(관리자) 계정을 이메일/비밀번호로 직접 생성.
   - 이후 친구를 추가할 때도 이 화면에서 이메일/비밀번호 계정을 만들어 전달합니다. (앱 내 회원가입 기능은 없음)
   - 생성된 계정을 클릭하면 **UID**를 확인할 수 있습니다. 이 UID를 기억해두세요.

2. **Firestore 데이터베이스 생성**
   - Firebase 콘솔 → Firestore Database → 데이터베이스 만들기 (프로덕션 모드로 생성해도 무방, 규칙은 아래에서 직접 배포).

3. **보안 규칙 배포**
   - Firestore Database → 규칙(Rules) 탭 → 이 저장소의 `firestore.rules` 내용을 그대로 붙여넣고 게시.
   - (Firebase CLI가 있다면 `firebase deploy --only firestore:rules` 로도 배포 가능)

4. **관리자(owner) 지정 — 콘솔에서 수동 1회**
   - Firestore Database → 데이터 탭 → `config`라는 컬렉션 생성 → 문서 ID `app` 생성.
   - 필드 추가: `ownerUid` (string) = 위에서 확인한 본인 계정의 UID.
   - 이 값을 가진 계정만 "친구 관리(UID 추가)" 권한을 갖습니다.

5. **본인도 friends에 등록**
   - owner 본인은 `isOwner()`로 자동 인정되어 별도 등록 없이도 룸에 접근 가능합니다. (규칙의 `isFriend()`가 owner를 포함)

## 1-1. Realtime Database 설정 (온라인 상태 표시용)

접속 여부(온라인/오프라인)는 Firestore가 아니라 Realtime Database로 관리합니다. 연결이 끊기면
서버가 자동으로 offline을 기록해주는 `onDisconnect` 기능을 쓰기 위함이며, 주기적인 폴링(하트비트)
쓰기가 없어 Firestore 무료 한도(특히 읽기 팬아웃)를 아낄 수 있습니다.

1. Firebase 콘솔 → **Realtime Database** → 데이터베이스 만들기.
   - 위치(리전)를 선택하면 상단에 `https://프로젝트ID-default-rtdb.리전.firebasedatabase.app` 형태의 URL이 표시됩니다. 이 URL을 복사해두세요.
2. `js/firebase.js`의 `firebaseConfig.databaseURL` 값을 방금 복사한 URL로 교체합니다.
   ```js
   databaseURL: "https://timer-bfa52-default-rtdb.REGION.firebasedatabase.app",
   ```
3. **보안 규칙 배포**: Realtime Database → 규칙(Rules) 탭 → 이 저장소의 `database.rules.json` 내용을 그대로 붙여넣고 게시.
   - Firestore의 `friends` 목록까지는 RTDB 규칙에서 직접 검사할 수 없어서, 규칙은 "로그인한 계정이면 읽기 가능 / 본인 uid 경로에만 쓰기 가능"으로 단순화했습니다. 이 앱은 가입 자체가 콘솔에서 owner가 직접 만들어준 계정만 가능하므로(=사실상 친구만 로그인 가능), 온라인/오프라인이라는 민감하지 않은 정보에 한해 허용 가능한 트레이드오프입니다.

> 참고: 룸(`room.html`)에 입장할 때만 `status/{uid}` 경로에 온라인 상태가 기록되고, 나가거나 연결이 끊기면 자동으로 offline 처리됩니다. 룸의 과제/타이머 데이터는 그대로 Firestore에 남아 있습니다.

## 2. 친구 추가하는 방법 (운영 중)

1. Firebase 콘솔 → Authentication → Users에서 친구용 이메일/비밀번호 계정을 만들어 전달.
2. 해당 계정의 **UID**를 복사.
3. 본인 계정(owner)으로 앱에 로그인 → `main.html`의 "친구 관리" 카드에서 UID를 입력 후 "추가".
4. 이제 그 친구는 로그인 시 룸/프로필 데이터에 접근할 수 있습니다.

> 참고: 이메일/비밀번호 계정 자체는 Firebase Authentication에 등록만 되어 있으면 누구나 로그인은 시도할 수 있지만, `friends` 컬렉션에 UID가 없으면 Firestore 규칙에 의해 어떤 데이터도 읽고 쓸 수 없습니다. 따라서 "친구 등록 = 실질적 접근 권한"입니다.

## 3. Supabase 설정 (프로필 사진 저장)

1. [supabase.com](https://supabase.com) 에서 새 프로젝트 생성 (무료 플랜으로 충분).
2. 프로젝트 생성 후 **Settings → API**에서 `Project URL`과 `anon public` key를 복사.
3. `js/supabase.js` 파일을 열어 아래 두 값을 교체:
   ```js
   const SUPABASE_URL = "https://YOUR-PROJECT-REF.supabase.co";
   const SUPABASE_ANON_KEY = "YOUR-ANON-PUBLIC-KEY";
   ```
4. **Storage 버킷 생성**
   - Supabase 콘솔 → Storage → New bucket → 이름 `avatars` → **Public bucket** 체크 후 생성.
5. **업로드 정책 추가** (Public 버킷은 기본적으로 읽기는 누구나 가능하지만, 쓰기는 정책이 필요합니다)
   - Storage → `avatars` 버킷 → Policies → New policy → "For full customization" 선택 후 아래처럼 생성:
     - INSERT 허용: `true` (anon, authenticated 역할 모두)
     - UPDATE 허용: `true`
   - ⚠️ 참고: 이 앱은 Supabase Auth가 아닌 Firebase Auth를 쓰기 때문에, Supabase 쪽에서 "이 UID 파일은 본인만 덮어쓸 수 있다"는 것을 강제하기 어렵습니다. 지인 소규모 그룹용 MVP로는 허용 가능한 트레이드오프이며, 추후 Vercel 서버리스 함수로 업로드를 프록시하면 더 안전하게 개선할 수 있습니다.

## 4. 로컬 실행

빌드 도구가 필요 없는 정적 사이트입니다. 아래 중 편한 방법으로 로컬 서버를 띄우세요 (파일을 `file://`로 직접 열면 ES 모듈 import가 막히므로 반드시 서버로 실행해야 합니다).

```bash
npx serve .
# 또는 VSCode의 "Live Server" 확장 사용
```

이후 브라우저에서 `index.html`에 접속 → 로그인 → `main.html`에서 프로필/친구 관리 → "룸 입장"으로 `room.html` 이동.

## 5. 이후 (Vercel)

지금은 정적 파일 그대로 로컬에서 동작합니다. Vercel에 배포할 때는 별도 빌드 설정 없이 루트 디렉터리를 그대로 정적 사이트로 배포하면 됩니다. 추후 서버 로직(예: 안전한 이미지 업로드 프록시, 초대 코드 발급 등)이 필요해지면 `api/` 폴더에 Vercel Serverless Function을 추가하는 방식으로 확장할 수 있습니다.
