import { collection, addDoc, getDocs, query, orderBy } from "firebase/firestore";
import { db, auth } from "../lib/firebase";

// SAVE CHAT FUNCTION
export async function saveChat(message: string, reply: string) {
  const user = auth.currentUser;
  if (!user) return;

  await addDoc(collection(db, "users", user.uid, "chats"), {
    message,
    reply,
    createdAt: new Date()
  });
}

// LOAD CHAT HISTORY
export async function loadChats() {
  const user = auth.currentUser;
  if (!user) return [];

  const chatsQuery = query(
    collection(db, "users", user.uid, "chats"),
    orderBy("createdAt", "asc")
  );
  
  const snapshot = await getDocs(chatsQuery);

  const chats: any[] = [];
  snapshot.forEach(doc => chats.push({ id: doc.id, ...doc.data() }));

  return chats;
}
