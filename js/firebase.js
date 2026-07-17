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

const firebaseConfig = {
  apiKey: "AIzaSyC5xePxmMnWPQrzwxrnwDVyq7HnmPoMvek",
  authDomain: "timer-bfa52.firebaseapp.com",
  projectId: "timer-bfa52",
  storageBucket: "timer-bfa52.firebasestorage.app",
  messagingSenderId: "302006049348",
  appId: "1:302006049348:web:98e7b4eb053590a237fa11",
  measurementId: "G-P4N50K7335",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export {
  app,
  auth,
  db,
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
};
