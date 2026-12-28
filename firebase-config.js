/* ============================================================
   SHA HUB — Firebase configuration
   ------------------------------------------------------------
   CONNECTED 2026-12-28 to Firebase project "bookfair-digital"
   (existing BookFair Digital project). Original steps:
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
  apiKey: "AIzaSyDRbywr7YOpP5bNiIb53ONdHsEgDZa1wn8",
  authDomain: "bookfair-digital.firebaseapp.com",
  projectId: "bookfair-digital",
  storageBucket: "bookfair-digital.firebasestorage.app",
  messagingSenderId: "979143731510",
  appId: "1:979143731510:web:eaa539ddfb860ffbd06b97"
};

/* Shop owner / admin email addresses (the email used to sign in
   on the website). Example: ["owner@gmail.com"]
   Also add the same email in firestore.rules (see FIREBASE-SETUP.md).
   Signing in on the site with one of these emails shows the
   admin panel button in Account. No special form or PIN. */
window.SHA_ADMIN_EMAILS = ["n.imethdm@gmail.com"];
