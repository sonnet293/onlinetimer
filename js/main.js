// js/main.js — main.html (프로필/친구관리/룸 입장) 로직
import {
  auth,
  db,
  onAuthStateChanged,
  signOut,
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  collection,
  serverTimestamp,
  deleteDoc,
} from "./firebase.js";
import { uploadAvatar } from "./supabase.js";
import { DEFAULT_AVATAR } from "./constants.js";

let currentUser = null;
let currentUserData = null;
let ownerUid = null;
let cropper = null;

const myAvatarEls = [document.getElementById("my-avatar"), document.getElementById("my-avatar-lg")];
const myNicknameEl = document.getElementById("my-nickname");
const myEmailEl = document.getElementById("my-email");

const settingsBackdrop = document.getElementById("settings-modal-backdrop");
const previewAvatarEl = document.getElementById("preview-avatar");
const avatarFileInput = document.getElementById("avatar-file-input");
const cropArea = document.getElementById("crop-area");
const cropImage = document.getElementById("crop-image");
const nicknameInput = document.getElementById("nickname-input");
const mutedToggle = document.getElementById("muted-toggle");
const settingsError = document.getElementById("settings-error");

const participantsListEl = document.getElementById("participants-list");
const friendsAdminCard = document.getElementById("friends-admin-card");
const friendsListEl = document.getElementById("friends-list");
const addFriendForm = document.getElementById("add-friend-form");
const friendUidInput = document.getElementById("friend-uid-input");
const friendError = document.getElementById("friend-error");

function renderMyProfile() {
  const photo = currentUserData?.photoURL || DEFAULT_AVATAR;
  myAvatarEls.forEach((el) => (el.src = photo));
  myNicknameEl.textContent = currentUserData?.nickname || "닉네임 설정 필요";
  myEmailEl.textContent = currentUser?.email || "";
}

async function ensureUserDoc(user) {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const defaults = {
      email: user.email,
      nickname: user.email.split("@")[0],
      photoURL: "",
      muted: false,
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, defaults);
    return defaults;
  }
  return snap.data();
}

function openSettingsModal() {
  nicknameInput.value = currentUserData?.nickname || "";
  mutedToggle.checked = !!currentUserData?.muted;
  previewAvatarEl.src = currentUserData?.photoURL || DEFAULT_AVATAR;
  avatarFileInput.value = "";
  cropArea.classList.add("hidden");
  settingsError.textContent = "";
  if (cropper) {
    cropper.destroy();
    cropper = null;
  }
  settingsBackdrop.hidden = false;
}

function closeSettingsModal() {
  settingsBackdrop.hidden = true;
  if (cropper) {
    cropper.destroy();
    cropper = null;
  }
}

avatarFileInput.addEventListener("change", () => {
  const file = avatarFileInput.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    cropImage.src = reader.result;
    cropArea.classList.remove("hidden");
    if (cropper) cropper.destroy();
    cropper = new Cropper(cropImage, {
      aspectRatio: 1,
      viewMode: 1,
      autoCropArea: 1,
      background: false,
    });
  };
  reader.readAsDataURL(file);
});

function getCroppedBlob() {
  return new Promise((resolve, reject) => {
    if (!cropper) return resolve(null);
    const canvas = cropper.getCroppedCanvas({ width: 256, height: 256 });
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("이미지 변환 실패"))),
      "image/jpeg",
      0.9
    );
  });
}

document.getElementById("edit-profile-btn").addEventListener("click", openSettingsModal);
document.getElementById("open-settings-btn").addEventListener("click", openSettingsModal);
document.getElementById("settings-cancel-btn").addEventListener("click", closeSettingsModal);

document.getElementById("settings-save-btn").addEventListener("click", async () => {
  const nickname = nicknameInput.value.trim();
  if (!nickname) {
    settingsError.textContent = "닉네임을 입력해주세요.";
    return;
  }
  settingsError.textContent = "";
  const saveBtn = document.getElementById("settings-save-btn");
  saveBtn.disabled = true;
  saveBtn.textContent = "저장 중...";

  try {
    let photoURL = currentUserData?.photoURL || "";
    if (cropper) {
      const blob = await getCroppedBlob();
      if (blob) photoURL = await uploadAvatar(currentUser.uid, blob);
    }
    const updated = {
      email: currentUser.email,
      nickname,
      photoURL,
      muted: mutedToggle.checked,
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, "users", currentUser.uid), updated, { merge: true });
    currentUserData = { ...currentUserData, ...updated };
    renderMyProfile();
    closeSettingsModal();
  } catch (err) {
    console.error(err);
    settingsError.textContent = "저장에 실패했습니다: " + (err.message || err);
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = "저장";
  }
});

document.getElementById("enter-room-btn").addEventListener("click", () => {
  window.location.href = "room.html";
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  await signOut(auth);
  window.location.replace("index.html");
});

// ---------- 현재 룸 참여자 미리보기 ----------
function renderParticipants(items) {
  participantsListEl.innerHTML = "";
  if (items.length === 0) {
    participantsListEl.innerHTML = `<li class="empty-hint">현재 룸에 아무도 없습니다.</li>`;
    return;
  }
  for (const p of items) {
    const li = document.createElement("li");

    const dot = document.createElement("span");
    dot.className = "status-dot" + (p.online ? " online" : "");

    const img = document.createElement("img");
    img.className = "avatar avatar-sm";
    img.src = p.photoURL || DEFAULT_AVATAR;
    img.alt = "";

    const name = document.createElement("span");
    name.textContent = p.nickname || "이름없음";

    li.append(dot, img, name);
    participantsListEl.appendChild(li);
  }
}

function watchParticipants() {
  const ref = collection(db, "room", "main", "participants");
  onSnapshot(
    ref,
    async (snap) => {
      const now = Date.now();
      const rows = [];
      for (const d of snap.docs) {
        const data = d.data();
        const lastSeenMs = data.lastSeen?.toMillis ? data.lastSeen.toMillis() : 0;
        const isOnline = !!data.online && now - lastSeenMs < 20000;
        if (!data.online && now - lastSeenMs > 5 * 60 * 1000) continue; // 오래된 기록은 목록에서 제외
        let profile = {};
        try {
          const uSnap = await getDoc(doc(db, "users", d.id));
          if (uSnap.exists()) profile = uSnap.data();
        } catch (e) {
          /* 권한 없으면 무시 */
        }
        rows.push({ uid: d.id, online: isOnline, nickname: profile.nickname, photoURL: profile.photoURL });
      }
      renderParticipants(rows);
    },
    (err) => {
      console.error(err);
      participantsListEl.innerHTML = `<li class="empty-hint">참여자 정보를 불러올 수 없습니다. (권한 없음)</li>`;
    }
  );
}

// ---------- 친구 관리 (owner 전용) ----------
function renderFriends(items) {
  friendsListEl.innerHTML = "";
  if (items.length === 0) {
    friendsListEl.innerHTML = `<li class="empty-hint">등록된 친구가 없습니다.</li>`;
    return;
  }
  for (const uid of items) {
    const li = document.createElement("li");
    li.innerHTML = `
      <span class="grow" style="font-family:monospace;font-size:0.85rem;">${uid}</span>
      <button class="btn btn-danger" data-uid="${uid}" style="padding:6px 10px;">삭제</button>
    `;
    li.querySelector("button").addEventListener("click", async (e) => {
      const uidToRemove = e.currentTarget.dataset.uid;
      if (!confirm("이 친구를 목록에서 삭제할까요?")) return;
      await deleteDoc(doc(db, "friends", uidToRemove));
    });
    friendsListEl.appendChild(li);
  }
}

function watchFriendsAdmin() {
  friendsAdminCard.classList.remove("hidden");
  onSnapshot(
    collection(db, "friends"),
    (snap) => renderFriends(snap.docs.map((d) => d.id)),
    (err) => console.error(err)
  );
}

addFriendForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const uid = friendUidInput.value.trim();
  friendError.textContent = "";
  if (!uid) return;
  try {
    await setDoc(doc(db, "friends", uid), { addedAt: serverTimestamp() });
    friendUidInput.value = "";
  } catch (err) {
    console.error(err);
    friendError.textContent = "추가 실패: " + (err.message || err);
  }
});

async function checkOwnerAndInit() {
  try {
    const configSnap = await getDoc(doc(db, "config", "app"));
    ownerUid = configSnap.exists() ? configSnap.data().ownerUid : null;
  } catch (e) {
    ownerUid = null;
  }
  if (ownerUid && currentUser.uid === ownerUid) {
    watchFriendsAdmin();
  }
}

// ---------- 인증 가드 ----------
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.replace("index.html");
    return;
  }
  currentUser = user;
  currentUserData = await ensureUserDoc(user);
  renderMyProfile();
  watchParticipants();
  checkOwnerAndInit();
});
