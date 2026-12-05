import { FIREBASE_CONFIG } from "./config.js";

/**
 * PHASE 2 (Optional): Firebase Anonymous Auth + Firestore Sync Adapter.
 * Disabled by default via ENABLE_CLOUD_SYNC = false in js/config.js.
 * Uses exponential backoff retry and Firestore offline persistence.
 *
 * Note: When enabling this in production, also allow the Firebase CDN/API domains
 * in firebase.json Content-Security-Policy.
 */

const MAX_RETRIES = 4;

async function withBackoff(fn) {
  let delay = 500;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      if (attempt === MAX_RETRIES) throw err;
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay *= 2;
    }
  }
  return false;
}

export async function createFirebaseSyncAdapter() {
  if (!FIREBASE_CONFIG || !FIREBASE_CONFIG.apiKey || !FIREBASE_CONFIG.projectId) {
    throw new Error("Missing FIREBASE_CONFIG values in js/config.js");
  }

  const [{ initializeApp }, authMod, firestoreMod] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js"),
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js")
  ]);

  const app = initializeApp(FIREBASE_CONFIG);
  const auth = authMod.getAuth(app);
  const db = firestoreMod.initializeFirestore(app, {
    localCache: firestoreMod.persistentLocalCache()
  });

  if (!auth.currentUser) {
    await authMod.signInAnonymously(auth);
  }

  return {
    async push(sessionState) {
      const uid = auth.currentUser?.uid;
      if (!uid || !sessionState.sessionId) return false;

      const ref = firestoreMod.doc(db, "sessions", uid, "items", sessionState.sessionId);
      await withBackoff(() =>
        firestoreMod.setDoc(
          ref,
          {
            ...sessionState,
            updatedAt: firestoreMod.serverTimestamp()
          },
          { merge: true }
        )
      );
      return true;
    }
  };
}
