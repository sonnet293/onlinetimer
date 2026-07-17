// js/firebase.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  collection,
  serverTimestamp,
  Timestamp,
  runTransaction,
  deleteDoc,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import {
  getDatabase,
  ref as dbRef,
  set as dbSet,
  onValue,
  onDisconnect,
  serverTimestamp as rtdbServerTimestamp,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyC5xePxmMnWPQrzwxrnwDVyq7HnmPoMvek",
  authDomain: "timer-bfa52.firebaseapp.com",
  projectId: "timer-bfa52",
  storageBucket: "timer-bfa52.firebasestorage.app",
  messagingSenderId: "302006049348",
  appId: "1:302006049348:web:98e7b4eb053590a237fa11",
  measurementId: "G-P4N50K7335",
  // 주소창 URL이 아니라, Realtime Database 데이터 탭 상단에 표시되는 DB 자체 URL을 넣어야 합니다.
  // 예: https://timer-bfa52-default-rtdb.asia-southeast1.firebasedatabase.app
  databaseURL: "https://timer-bfa52-default-rtdb.firebaseio.com/",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const rtdb = getDatabase(app);

export {
  app,
  auth,
  db,
  rtdb,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  collection,
  serverTimestamp,
  Timestamp,
  runTransaction,
  deleteDoc,
  dbRef,
  dbSet,
  onValue,
  onDisconnect,
  rtdbServerTimestamp,
};
