/* ============================================================
   SHA HUB — Firebase configuration
   ------------------------------------------------------------
   HOW TO CONNECT (see FIREBASE-SETUP.md for full steps):
   1. Create a Firebase project at https://console.firebase.google.com
   2. Add a Web app (</> icon) to the project.
   3. Firebase will show a config block like:
        const firebaseConfig = { apiKey: "...", authDomain: "...", ... };
   4. Copy each value into the matching empty quotes below.
   5. Save this file and publish the site again.

   Until the values are filled in, the website works exactly as
   before: accounts and orders are saved on the customer's own
   device only (local mode). Nothing breaks.

   NOTE: These config values are NOT secret. They only identify
   the project; security comes from firestore.rules. It is safe
   to send them to Muse. NEVER share a service-account key,
   a private key, or your Google password with anyone.
   ============================================================ */
window.SHA_FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

/* Shop owner / admin email addresses (the email used to sign in
   on the website). Example: ["owner@gmail.com"]
   Also add the same email in firestore.rules (see FIREBASE-SETUP.md).
   Leave empty if not set yet — the local owner + PIN sign-in
   keeps working either way. */
window.SHA_ADMIN_EMAILS = [];
