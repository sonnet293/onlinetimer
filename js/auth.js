// js/auth.js — index.html (로그인 전용) 로직
import { auth, signInWithEmailAndPassword, onAuthStateChanged } from "./firebase.js";

const form = document.getElementById("login-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const errorText = document.getElementById("login-error");
const loginBtn = document.getElementById("login-btn");

// 이미 로그인되어 있으면 바로 메인으로 이동
onAuthStateChanged(auth, (user) => {
  if (user) {
    window.location.replace("main.html");
  }
});

function mapAuthError(code) {
  switch (code) {
    case "auth/invalid-email":
      return "이메일 형식이 올바르지 않습니다.";
    case "auth/user-disabled":
      return "비활성화된 계정입니다.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "이메일 또는 비밀번호가 올바르지 않습니다.";
    case "auth/too-many-requests":
      return "시도가 너무 많습니다. 잠시 후 다시 시도해주세요.";
    default:
      return "로그인에 실패했습니다. 다시 시도해주세요.";
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errorText.textContent = "";
  loginBtn.disabled = true;
  loginBtn.textContent = "로그인 중...";

  try {
    await signInWithEmailAndPassword(auth, emailInput.value.trim(), passwordInput.value);
    window.location.replace("main.html");
  } catch (err) {
    errorText.textContent = mapAuthError(err.code);
    loginBtn.disabled = false;
    loginBtn.textContent = "로그인";
  }
});
