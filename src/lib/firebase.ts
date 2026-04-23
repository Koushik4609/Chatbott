import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence } from "firebase/auth";
import { getFirestore, initializeFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain: "chatbot-3dd23.firebaseapp.com",
  projectId: "chatbot-3dd23",
  storageBucket: "chatbot-3dd23.firebasestorage.app",
  messagingSenderId: "687040303755",
  appId: "1:687040303755:web:4248657bcb03980b9afa8e",
  measurementId: "G-QYXED4EN2X"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// Use experimentalAutoDetectLongPolling to bypass Brave/Adblocker websocket blocking
const db = initializeFirestore(app, {
  experimentalAutoDetectLongPolling: true
});

// Explicitly force unlimited local persistence to survive all reloads & tab closes
setPersistence(auth, browserLocalPersistence).catch((error) => {
  console.error("Auth persistence error:", error);
});

const googleProvider = new GoogleAuthProvider();

export { 
    auth, 
    db,
    googleProvider, 
    signInWithPopup, 
    createUserWithEmailAndPassword, 
    signInWithEmailAndPassword, 
    signOut,
    onAuthStateChanged,
    setPersistence,
    browserLocalPersistence
};
