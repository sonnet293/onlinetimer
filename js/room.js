// js/room.js — room.html (타이머/과제/프레즌스) 로직
import {
  auth,
  db,
  rtdb,
  onAuthStateChanged,
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  collection,
  Timestamp,
  runTransaction,
  dbRef,
  dbSet,
  onValue,
  onDisconnect,
  rtdbServerTimestamp,
} from "./firebase.js";
import { formatSeconds, remainingSeconds, isFinished } from "./timer.js";
import { DEFAULT_AVATAR } from "./constants.js";

let currentUser = null;
let myUserData = null;
let hasAccess = false;

let groupTimerState = null; // room/main.groupTimer
let myParticipant = null; // room/main/participants/{uid}
let taskPromptShown = false; // 세션당 자동 과제 입력 모달은 1회만
const othersData = new Map(); // uid -> { presence, timer, tasks }
const profileCache = new Map(); // uid -> { nickname, photoURL }
const playedEndTimes = new Set(); // 중복 알람 방지

const accessErrorEl = document.getElementById("access-error");
const roomGrid = document.querySelector(".room-grid");
const myAvatarEl = document.getElementById("my-avatar");
const muteBtn = document.getElementById("mute-toggle-btn");

const groupDisplay = document.getElementById("group-timer-display");
const groupSub = document.getElementById("group-timer-sub");
const groupHoursInput = document.getElementById("group-hours-input");
const groupMinutesInput = document.getElementById("group-minutes-input");
const groupSecondsInput = document.getElementById("group-seconds-input");

const personalDisplay = document.getElementById("personal-timer-display");
const personalSub = document.getElementById("personal-timer-sub");
const personalHoursInput = document.getElementById("personal-hours-input");
const personalMinutesInput = document.getElementById("personal-minutes-input");
const personalSecondsInput = document.getElementById("personal-seconds-input");

const myTaskListEl = document.getElementById("my-task-list");
const othersListEl = document.getElementById("others-list");

const taskModalBackdrop = document.getElementById("task-modal-backdrop");
const taskForm = document.getElementById("task-form");
const taskInput = document.getElementById("task-input");
const taskSkipBtn = document.getElementById("task-skip-btn");

const alarmAudio = document.getElementById("alarm-audio");

function participantRef(uid) {
  return doc(db, "room", "main", "participants", uid);
}

// 시/분/초 입력 3개를 합쳐 총 초로 변환 (최소 1초 보장)
function readHmsSeconds(hoursEl, minutesEl, secondsEl) {
  const h = Math.max(0, parseInt(hoursEl.value, 10) || 0);
  const m = Math.max(0, Math.min(59, parseInt(minutesEl.value, 10) || 0));
  const s = Math.max(0, Math.min(59, parseInt(secondsEl.value, 10) || 0));
  return Math.max(1, h * 3600 + m * 60 + s);
}

// ---------- 프로필 캐시 ----------
async function getProfile(uid) {
  if (profileCache.has(uid)) return profileCache.get(uid);
  try {
    const snap = await getDoc(doc(db, "users", uid));
    const data = snap.exists() ? snap.data() : {};
    profileCache.set(uid, data);
    return data;
  } catch (e) {
    return {};
  }
}

// ---------- 프레즌스 (Realtime Database) ----------
// Firestore 하트비트 폴링 대신 RTDB의 onDisconnect를 사용: 연결이 끊기면
// 서버가 자동으로 offline을 기록해주므로 주기적인 쓰기가 필요 없다.
function myStatusRef() {
  return dbRef(rtdb, `status/${currentUser.uid}`);
}

function markOnline() {
  return dbSet(myStatusRef(), { online: true, lastSeen: rtdbServerTimestamp() });
}

function markOffline() {
  return dbSet(myStatusRef(), { online: false, lastSeen: rtdbServerTimestamp() }).catch(() => {});
}

function setupPresence() {
  onValue(dbRef(rtdb, ".info/connected"), (snap) => {
    if (snap.val() !== true) return;
    // 연결될 때마다 "끊기면 offline"을 서버에 등록한 뒤 온라인으로 표시한다.
    onDisconnect(myStatusRef())
      .set({ online: false, lastSeen: rtdbServerTimestamp() })
      .then(() => markOnline());
  });
}

function subscribePresence() {
  onValue(dbRef(rtdb, "status"), (snap) => {
    const all = snap.val() || {};
    for (const uid of Object.keys(all)) {
      if (uid === currentUser.uid) continue;
      const { online, lastSeen } = all[uid];
      const prev = othersData.get(uid) || {};
      othersData.set(uid, { ...prev, online, lastSeen });
      getProfile(uid);
    }
    renderOthers();
  });
}

document.addEventListener("visibilitychange", () => {
  if (!hasAccess) return;
  if (document.visibilityState === "hidden") markOffline();
  else markOnline();
});

// ---------- 그룹 타이머 ----------
function renderGroupTimer() {
  const remaining = remainingSeconds(groupTimerState, Date.now());
  groupDisplay.textContent = formatSeconds(remaining);
  const running = !!groupTimerState?.running;
  const done = isFinished(groupTimerState);
  groupDisplay.classList.toggle("running", running && !done);
  groupDisplay.classList.toggle("done", done);
  groupSub.textContent = done ? "종료!" : running ? "진행 중" : "대기 중";

  if (done && groupTimerState?.endTime) {
    const key = "g-" + groupTimerState.endTime.toMillis();
    triggerAlarmOnce(key);
  }
}

async function writeGroupTimer(patch) {
  await setDoc(doc(db, "room", "main"), { groupTimer: patch }, { merge: true });
}

document.getElementById("group-start-btn").addEventListener("click", () => {
  const inputSeconds = readHmsSeconds(groupHoursInput, groupMinutesInput, groupSecondsInput);
  const duration = remainingSeconds(groupTimerState) > 0 ? remainingSeconds(groupTimerState) : inputSeconds;
  const endTime = Timestamp.fromMillis(Date.now() + duration * 1000);
  writeGroupTimer({ running: true, endTime, duration, startedBy: currentUser.uid });
});
document.getElementById("group-pause-btn").addEventListener("click", () => {
  const remaining = remainingSeconds(groupTimerState);
  writeGroupTimer({ running: false, endTime: null, duration: remaining, startedBy: currentUser.uid });
});
document.getElementById("group-reset-btn").addEventListener("click", () => {
  const inputSeconds = readHmsSeconds(groupHoursInput, groupMinutesInput, groupSecondsInput);
  writeGroupTimer({ running: false, endTime: null, duration: inputSeconds, startedBy: currentUser.uid });
});

// ---------- 개인 타이머 ----------
function renderPersonalTimer() {
  const state = myParticipant?.personalTimer;
  const remaining = remainingSeconds(state, Date.now());
  personalDisplay.textContent = formatSeconds(remaining);
  const running = !!state?.running;
  const done = isFinished(state);
  personalDisplay.classList.toggle("running", running && !done);
  personalDisplay.classList.toggle("done", done);
  personalSub.textContent = done ? "종료!" : running ? "진행 중" : "대기 중";

  if (done && state?.endTime) {
    const key = "p-" + currentUser.uid + "-" + state.endTime.toMillis();
    triggerAlarmOnce(key);
  }
}

async function writePersonalTimer(patch) {
  await setDoc(participantRef(currentUser.uid), { personalTimer: patch }, { merge: true });
}

document.getElementById("personal-start-btn").addEventListener("click", () => {
  const inputSeconds = readHmsSeconds(personalHoursInput, personalMinutesInput, personalSecondsInput);
  const existing = myParticipant?.personalTimer;
  const duration = remainingSeconds(existing) > 0 ? remainingSeconds(existing) : inputSeconds;
  const endTime = Timestamp.fromMillis(Date.now() + duration * 1000);
  writePersonalTimer({ running: true, endTime, duration });
});
document.getElementById("personal-pause-btn").addEventListener("click", () => {
  const remaining = remainingSeconds(myParticipant?.personalTimer);
  writePersonalTimer({ running: false, endTime: null, duration: remaining });
});
document.getElementById("personal-reset-btn").addEventListener("click", () => {
  const inputSeconds = readHmsSeconds(personalHoursInput, personalMinutesInput, personalSecondsInput);
  writePersonalTimer({ running: false, endTime: null, duration: inputSeconds });
});

// ---------- 알람 ----------
function triggerAlarmOnce(key) {
  if (playedEndTimes.has(key)) return;
  playedEndTimes.add(key);
  if (!myUserData?.muted) {
    alarmAudio.currentTime = 0;
    alarmAudio.play().catch(() => {});
  }
}

muteBtn.addEventListener("click", async () => {
  const nextMuted = !myUserData?.muted;
  myUserData = { ...myUserData, muted: nextMuted };
  muteBtn.textContent = nextMuted ? "🔕 무음 모드" : "🔔 알림 켜짐";
  muteBtn.classList.toggle("muted", nextMuted);
  await setDoc(doc(db, "users", currentUser.uid), { muted: nextMuted }, { merge: true });
});

// ---------- 과제(내 것) ----------
function renderMyTasks() {
  const tasks = myParticipant?.tasks || [];
  myTaskListEl.innerHTML = "";
  if (tasks.length === 0) {
    myTaskListEl.innerHTML = `<li class="empty-hint">과제가 없습니다.</li>`;
    return;
  }
  for (const t of tasks) {
    const li = document.createElement("li");
    li.className = "task-item" + (t.done ? " done" : "");
    li.innerHTML = `<input type="checkbox" ${t.done ? "checked" : ""} /><span>${escapeHtml(t.text)}</span>`;
    li.querySelector("input").addEventListener("change", () => toggleTask(t.id));
    myTaskListEl.appendChild(li);
  }
}

async function addTask(text) {
  const ref = participantRef(currentUser.uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const tasks = snap.exists() ? snap.data().tasks || [] : [];
    tasks.push({ id: crypto.randomUUID(), text, done: false });
    tx.set(ref, { tasks }, { merge: true });
  });
}

async function toggleTask(taskId) {
  const ref = participantRef(currentUser.uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const tasks = (snap.data().tasks || []).map((t) => (t.id === taskId ? { ...t, done: !t.done } : t));
    tx.set(ref, { tasks }, { merge: true });
  });
}

function openTaskModal() {
  taskInput.value = "";
  taskModalBackdrop.hidden = false;
  taskInput.focus();
}
function closeTaskModal() {
  taskModalBackdrop.hidden = true;
}

document.getElementById("add-task-btn").addEventListener("click", openTaskModal);
taskSkipBtn.addEventListener("click", closeTaskModal);
taskForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = taskInput.value.trim();
  if (!text) return;
  await addTask(text);
  closeTaskModal();
});

// ---------- 다른 참여자 목록 ----------
function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function renderOthers() {
  const uids = [...othersData.keys()].filter((uid) => uid !== currentUser.uid);
  if (uids.length === 0) {
    othersListEl.innerHTML = `<p class="empty-hint">다른 참여자가 없습니다.</p>`;
    return;
  }
  othersListEl.innerHTML = "";
  for (const uid of uids) {
    const entry = othersData.get(uid);
    const profile = profileCache.get(uid) || {};
    const online = !!entry.online;

    const wrap = document.createElement("div");
    wrap.className = "task-group";
    wrap.style.marginBottom = "14px";

    const ownerRow = document.createElement("div");
    ownerRow.className = "task-group-owner";

    const dot = document.createElement("span");
    dot.className = "status-dot" + (online ? " online" : "");

    const img = document.createElement("img");
    img.className = "avatar avatar-sm";
    img.src = profile.photoURL || DEFAULT_AVATAR;
    img.alt = "";

    const nameSpan = document.createElement("span");
    nameSpan.className = "nickname";
    nameSpan.textContent = profile.nickname || "이름없음";

    const spacer = document.createElement("span");
    spacer.className = "grow";

    const timerSpan = document.createElement("span");
    timerSpan.dataset.timerFor = uid;
    timerSpan.style.fontVariantNumeric = "tabular-nums";

    ownerRow.append(dot, img, nameSpan, spacer, timerSpan);

    const ul = document.createElement("ul");
    ul.className = "task-list";
    const tasks = entry.tasks || [];
    if (tasks.length === 0) {
      const li = document.createElement("li");
      li.className = "empty-hint";
      li.style.padding = "4px 0";
      li.textContent = "등록된 과제 없음";
      ul.appendChild(li);
    } else {
      for (const t of tasks) {
        const li = document.createElement("li");
        li.className = "task-item" + (t.done ? " done" : "");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.disabled = true;
        checkbox.checked = !!t.done;
        const span = document.createElement("span");
        span.textContent = t.text;
        li.append(checkbox, span);
        ul.appendChild(li);
      }
    }

    wrap.append(ownerRow, ul);
    othersListEl.appendChild(wrap);
  }
  updateOthersTimers();
}

function updateOthersTimers() {
  for (const uid of othersData.keys()) {
    if (uid === currentUser.uid) continue;
    const entry = othersData.get(uid);
    const el = othersListEl.querySelector(`[data-timer-for="${uid}"]`);
    if (!el) continue;
    const remaining = remainingSeconds(entry.timer, Date.now());
    el.textContent = entry.timer?.running ? formatSeconds(remaining) : "";
  }
}

// ---------- Firestore 구독 ----------
function subscribeRoom() {
  onSnapshot(
    doc(db, "room", "main"),
    (snap) => {
      hasAccess = true;
      roomGrid.classList.remove("hidden");
      accessErrorEl.textContent = "";
      groupTimerState = snap.exists() ? snap.data().groupTimer : null;
      renderGroupTimer();
    },
    (err) => {
      console.error(err);
      handleAccessDenied();
    }
  );

  onSnapshot(
    collection(db, "room", "main", "participants"),
    async (snap) => {
      for (const d of snap.docs) {
        const data = d.data();
        if (d.id === currentUser.uid) {
          myParticipant = data;
          renderPersonalTimer();
          renderMyTasks();
          if (!taskPromptShown && !(data.tasks && data.tasks.length > 0)) {
            taskPromptShown = true;
            openTaskModal();
          }
        } else {
          const prev = othersData.get(d.id) || {};
          othersData.set(d.id, { ...prev, timer: data.personalTimer, tasks: data.tasks });
          await getProfile(d.id);
        }
      }
      renderOthers();
    },
    (err) => {
      console.error(err);
      handleAccessDenied();
    }
  );
}

function handleAccessDenied() {
  hasAccess = false;
  roomGrid.classList.add("hidden");
  accessErrorEl.textContent = "이 룸에 접근할 권한이 없습니다. 관리자에게 친구 등록을 요청하세요.";
}

// ---------- 초기화 ----------
document.getElementById("leave-room-btn").addEventListener("click", async () => {
  await markOffline();
  window.location.href = "main.html";
});

setInterval(() => {
  if (!hasAccess) return;
  renderGroupTimer();
  renderPersonalTimer();
  updateOthersTimers();
}, 1000);

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.replace("index.html");
    return;
  }
  currentUser = user;
  const uSnap = await getDoc(doc(db, "users", user.uid));
  myUserData = uSnap.exists() ? uSnap.data() : { muted: false };
  myAvatarEl.src = myUserData.photoURL || DEFAULT_AVATAR;
  muteBtn.textContent = myUserData.muted ? "🔕 무음 모드" : "🔔 알림 켜짐";
  muteBtn.classList.toggle("muted", !!myUserData.muted);

  setupPresence();
  subscribePresence();
  subscribeRoom();
});
