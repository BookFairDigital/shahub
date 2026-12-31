/* ============================================================
   SHA HUB — Firebase backend (ready-to-connect)
   ------------------------------------------------------------
   If firebase-config.js is still empty, this file does nothing
   except show a small status line in the admin panel. The site
   keeps working in local (device-only) mode with no external
   requests.

   When the config is filled in, the Firebase SDKs are loaded
   from Google's CDN and:
     - accounts use Firebase Auth (email + password),
       profile saved in Firestore users/{uid}
     - every order/request is written to Firestore orders/
       (guest orders too), admin sees all orders,
       signed-in customers see their own orders
     - shop settings/products load from Firestore config/
       docs when present; admin saves write back there
   localStorage stays as the offline cache/fallback, so the
   cart and existing screens keep working unchanged.
   ============================================================ */
(function () {
  "use strict";
  var cfg = window.SHA_FIREBASE_CONFIG || {};
  var adminEmails = (window.SHA_ADMIN_EMAILS || []).map(function (e) {
    return String(e).trim().toLowerCase();
  });
  var configured = !!(cfg.apiKey && cfg.projectId && cfg.appId);
  var SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  var auth = null, db = null, connected = false, initError = "";
  var suppressUserSync = false, settingsTimer = null, userTimer = null;
  var currentUser = null, signingOut = false;
  window.__shaFirebaseUser = function () { return currentUser ? { email: currentUser.email || "" } : null; };

  window.SHA_BACKEND = {
    configured: configured,
    get connected() { return connected; },
    statusText: function () {
      if (connected) return "Backend: Firebase connected (" + cfg.projectId + ")";
      if (initError) return "Backend: Firebase error — " + initError + " (using local mode)";
      if (configured) return "Backend: connecting to Firebase…";
      return "Backend: local (not connected) — see FIREBASE-SETUP.md";
    }
  };

  /* ---- small status line, admin panel only ---- */
  if (typeof renderAdmin === "function") {
    var _renderAdminFb = renderAdmin;
    renderAdmin = function () {
      _renderAdminFb();
      try {
        var u = (typeof me === "function") ? me() : null;
        var pane = document.querySelector("#apane");
        var oldStatus = pane && pane.querySelector("#fbStatus"); if (oldStatus) oldStatus.remove();
        if (u && (u.role === "admin" || isAdminEmail(u.email)) && pane) {
          var d = document.createElement("p");
          d.id = "fbStatus";
          d.className = "muted";
          d.style.margin = "0 0 12px";
          var ver = (document.querySelector('meta[name="sha-hub-version"]') || {}).content || "";
          d.textContent = window.SHA_BACKEND.statusText() +
            (window.__shaSyncStatus ? " · " + window.__shaSyncStatus : "") +
            (ver ? " · build " + ver : "");
          pane.insertBefore(d, pane.firstChild);
        }
      } catch (e) { /* status line is optional */ }
    };
  }

  if (!configured) return; /* local mode: zero external requests */

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src; s.onload = resolve;
      s.onerror = function () { reject(new Error("Could not load " + src)); };
      document.head.appendChild(s);
    });
  }

  var ready = (async function () {
    await loadScript(SDK + "firebase-app-compat.js");
    await loadScript(SDK + "firebase-auth-compat.js");
    await loadScript(SDK + "firebase-firestore-compat.js");
    if (!firebase.apps.length) firebase.initializeApp(cfg);
    auth = firebase.auth();
    db = firebase.firestore();
    try { await db.enablePersistence({ synchronizeTabs: true }); } catch (e) { /* multi-tab/offline cache is optional */ }
    connected = true;
    auth.onAuthStateChanged(function (user) {
      currentUser = user || null;
      if (user && !signingOut) {
        syncFromCloud(user).catch(function (e) { console.warn("SHA backend sync:", e); });
      } else if (!user && signingOut) {
        signingOut = false;
        try {
          sessionStorage.removeItem("sha_guest");
          localStorage.removeItem(SKEY);
          localStorage.removeItem("sha_coupon");
        } catch (e) {}
        refreshScreens();
      } else if (!user) {
        /* Firebase session gone but a local session may remain:
           re-render so Account shows the correct state. */
        try { renderAccount(); } catch (e) {}
      }
    });
    loadShopConfig().catch(function (e) { console.warn("SHA backend config:", e); });
    if (typeof renderAdmin === "function") renderAdmin();
    return true;
  })().catch(function (e) {
    initError = (e && e.message) || "connection failed";
    console.warn("SHA backend:", e);
    return false;
  });
  window.SHA_BACKEND.ready = ready;

  /* ---- helpers ---- */
  function isAdminEmail(email) { return adminEmails.indexOf(String(email || "").toLowerCase()) >= 0; }
  function isStaffEmail(email) {
    return (typeof A !== "undefined" && (A.staffEmails || []).map(function (e) {
      return String(e).trim().toLowerCase(); }).indexOf(String(email || "").toLowerCase()) >= 0);
  }
  var PURGE_ORDERS = ["SHA-77THY5N2","SHA-78KGOJOQ","SHA-79I1XPTF","SHA-79K99D6G"]; /* one-time test-order cleanup */
  function isTombstoned(no) {
    if (PURGE_ORDERS.indexOf(no) >= 0) return true;
    if (typeof window.__shaIsTombstoned === "function") return window.__shaIsTombstoned(no);
    try {
      return JSON.parse(localStorage.getItem("sha_deleted_orders") || "[]").indexOf(no) >= 0;
    } catch (e) { return false; }
  }
  async function adminsDocExists(email) {
    try {
      var snap = await db.collection("admins").doc(String(email).toLowerCase()).get();
      return snap.exists;
    } catch (e) { return false; }
  }
  function mirrorUser(profile) {
    /* Keep the existing screens working: mirror the cloud profile
       into the local users list (no password stored locally). */
    suppressUserSync = true;
    try {
      var list = users();
      var i = list.findIndex(function (x) { return x.email === profile.email; });
      var merged = Object.assign({}, i >= 0 ? list[i] : {}, profile, { salt: "", pw: "" });
      if (i >= 0) list[i] = merged; else list.push(merged);
      saveUsers(list);
      return merged;
    } finally { suppressUserSync = false; }
  }
  function profileFromDoc(uid, data, email) {
    data = data || {};
    return {
      uid: uid,
      name: data.name || (email || "").split("@")[0],
      phone: data.phone || "",
      email: (data.email || email || "").toLowerCase(),
      role: data.role === "admin" ? "admin" : "customer",
      points: data.points || 0,
      addresses: data.addresses || (data.address ? [data.address] : []),
      wishlist: data.wishlist || [],
      coupons: data.coupons || [],
      cartSnapshot: data.cartSnapshot || null,
      usedPromos: data.usedPromos || [],
      created: data.created || new Date().toISOString()
    };
  }
  async function fetchProfile(user) {
    var snap = await db.collection("users").doc(user.uid).get();
    var profile = profileFromDoc(user.uid, snap.exists ? snap.data() : null, user.email);
    if (isAdminEmail(profile.email) || await adminsDocExists(profile.email)) profile.role = "admin";
    var local = users().find(function (x) { return x.email === profile.email; });
    if (local && local.role === "admin" && profile.role !== "admin") profile.role = "admin";
    return profile;
  }
  async function writeProfile(profile) {
    var data = {
      name: profile.name, phone: profile.phone, email: profile.email,
      address: (profile.addresses || [])[0] || "", addresses: profile.addresses || [],
      wishlist: profile.wishlist || [], points: profile.points || 0,
      coupons: profile.coupons || [], cartSnapshot: profile.cartSnapshot || null,
      usedPromos: profile.usedPromos || [], role: profile.role || "customer",
      created: profile.created || new Date().toISOString(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    try {
      await db.collection("users").doc(profile.uid).set(data, { merge: true });
    } catch (e) {
      /* Rules only allow role:"admin" for listed admin emails.
         Never lock the owner out: retry as customer in the cloud;
         admin access is still recognised by email on sign-in. */
      if (data.role === "admin") {
        data.role = "customer";
        await db.collection("users").doc(profile.uid).set(data, { merge: true });
      } else throw e;
    }
  }
  function refreshScreens() {
    try { renderAccount(); } catch (e) {}
    try { prefillCheckout(); } catch (e) {}
    try { renderCart(); } catch (e) {}
    try { renderAdmin(); } catch (e) {}
  }
  async function syncFromCloud(user) {
    var profile = await fetchProfile(user);
    if (signingOut || !auth.currentUser) return; /* signed out mid-sync */
    mirrorUser(profile);
    localStorage.setItem(SKEY, profile.email);
    await syncMyOrders(user);
    if (profile.role === "admin" || isStaffEmail(profile.email)) { await syncAllOrders(); await syncAllCustomers(); watchOrders(); }
    loadReviews().catch(function () {});
    refreshScreens();
  }
  async function syncMyOrders(user) {
    /* Firestore is the truth for this account: entries belonging
       to this uid/email that are no longer in Firestore (deleted)
       are dropped locally, never kept or re-uploaded. Other
       accounts' cached entries are dropped too, so a new account
       on this device never inherits someone else's orders. */
    var byUid = await db.collection("orders").where("uid", "==", user.uid).get();
    var docs = {};
    byUid.forEach(function (doc) { docs[doc.id] = doc; });
    try {
      var byEmail = await db.collection("orders")
        .where("email", "==", String(user.email || "").toLowerCase()).get();
      byEmail.forEach(function (doc) { docs[doc.id] = doc; });
    } catch (e) { /* uid query alone is enough */ }
    var cloud = Object.keys(docs).map(function (id) {
      var o = docs[id].data();
      return { no: o.no, phone: o.phone, total: o.total, summary: o.detail || "",
        items: o.items || {}, date: o.date || "", type: o.type || "Order",
        status: o.status || "", pin: o.pin || "", fileName: o.fileName || "",
        printStatus: o.printStatus || "", paymentStatus: o.paymentStatus || "",
        uid: o.uid || user.uid, email: String(o.email || user.email || "").toLowerCase(),
        _fid: id, _synced: true };
    }).filter(function (o) { return !isTombstoned(o.no); });
    var cloudNos = cloud.map(function (o) { return o.no; });
    var email = String(user.email || "").toLowerCase();
    var localOnly = load("sha_myorders", []).filter(function (o) {
      /* Keep only this account's genuinely unsynced local orders
         (placed offline, never reached Firestore). Synced entries
         missing from the cloud were deleted: drop them. */
      return o && !o._fid && !o._synced && !isTombstoned(o.no) &&
        cloudNos.indexOf(o.no) < 0 &&
        ((o.uid && o.uid === user.uid) ||
         (o.email && String(o.email).toLowerCase() === email));
    });
    try {
      localStorage.setItem("sha_myorders",
        JSON.stringify(cloud.concat(localOnly).slice(0, 30)));
    } catch (e) {}
  }
  async function syncAllOrders() {
    var snap = await db.collection("orders").orderBy("createdAt", "desc").limit(200).get();
    var cloud = [];
    snap.forEach(function (doc) {
      var o = doc.data();
      cloud.push({ no: o.no, type: o.type, customer: o.customer, phone: o.phone,
        total: o.total, detail: o.detail, status: o.status || "Received",
        date: o.date || "", createdAt: o.createdAt && o.createdAt.toDate ? o.createdAt.toDate().toISOString() : (o.date || ""),
        fulfil: o.fulfil || "", address: o.address || "", deliveryDate: o.deliveryDate || "",
        pay: o.pay || "", guest: !!o.guest, couponCode: o.couponCode || "",
        convertedFrom: o.convertedFrom || "", itemsDetail: o.itemsDetail || [], moneyBreak: o.moneyBreak || {},
        pin: o.pin || "", payMethod: o.payMethod || "", paymentStatus: o.paymentStatus || "",
        fileName: o.fileName || "", fileSize: o.fileSize || 0, pages: o.pages || 0,
        copies: o.copies || 0, colour: o.colour || "", sides: o.sides || "",
        paper: o.paper || "", binding: o.binding || "", printStatus: o.printStatus || "",
        storageProvider: o.storageProvider || "", driveFileId: o.driveFileId || "", driveUrl: o.driveUrl || "",
        uid: o.uid || "", email: String(o.email || "").toLowerCase(),
        _fid: doc.id, _synced: true });
    });
    cloud = cloud.filter(function (c) { return !isTombstoned(c.no); });
    /* Firestore is the source of truth: a local record that was
       ever synced (_fid/_synced) but is no longer in Firestore
       was deleted there — drop it, never re-upload it. Only
       genuinely unsynced local orders survive, and they upload
       once below. */
    var localOnly = records.filter(function (r) {
      return !r._fid && !r._synced && !isTombstoned(r.no) &&
        !cloud.some(function (c) { return c.no === r.no; });
    });
    records.length = 0;
    cloud.concat(localOnly).forEach(function (r) { records.push(r); });
    save();
    localOnly.forEach(function (r) {
      if (window.__shaOnRecord) window.__shaOnRecord(r);
    });
  }
  async function syncAllCustomers() {
    try {
      var snap = await db.collection("users").get();
      snap.forEach(function (doc) {
        var p = profileFromDoc(doc.id, doc.data(), doc.data().email);
        var local = users().find(function (x) { return x.email === p.email; });
        if (local && local.role === "admin") p.role = "admin";
        mirrorUser(p);
      });
    } catch (e) { console.warn("SHA backend customers:", e); }
  }
  async function loadShopConfig() {
    var settingsSnap = await db.collection("config").doc("settings").get();
    var productsSnap = await db.collection("config").doc("products").get();
    if (settingsSnap.exists) {
      var s = settingsSnap.data();
      delete s.updatedAt;
      delete s.images; /* pictures live on config/products items */
      var localImages = A.images || {};
      Object.assign(A, s);
      A.images = localImages;
    }
    if (productsSnap.exists) {
      var p = productsSnap.data();
      if (Array.isArray(p.items) && p.items.length) {
        P.length = 0;
        p.items.forEach(function (item) { P.push(item); });
        Object.keys(BASE).forEach(function (k) { delete BASE[k]; });
        P.forEach(function (item) { BASE[item.id] = item.price; });
      }
      if (Array.isArray(p.items)) {
        A.images = A.images || {};
        p.items.forEach(function (item) {
          if (item && item.id != null) A.images[item.id] = item.image || "";
        });
      }
      if (p.added) A.added = p.added;
      if (p.prices) A.prices = p.prices;
      if (p.hidden) A.hidden = p.hidden;
    }
    if (settingsSnap.exists || productsSnap.exists) {
      try { localStorage.setItem("sha_admin", JSON.stringify(A)); } catch (e) {}
      applyAdmin(); renderPromos(); renderShop(); renderCart(); renderAdmin();
      if (typeof renderTiles === "function") renderTiles();
      if (typeof renderPackCards === "function") renderPackCards();
      if (typeof renderPopular === "function") renderPopular();
    }
  }

  var watching = false;
  function watchOrders() {
    if (watching || !db) return; watching = true;
    try {
      db.collection("orders").orderBy("createdAt", "desc").limit(200)
        .onSnapshot(function (snap) {
          var changed = false;
          snap.docChanges().forEach(function (ch) {
            var o = ch.doc.data();
            if (ch.type === "removed" || isTombstoned(o.no)) {
              var before = records.length;
              for (var i = records.length - 1; i >= 0; i--) {
                if (records[i].no === o.no || records[i]._fid === ch.doc.id) records.splice(i, 1);
              }
              if (records.length !== before) changed = true;
              return;
            }
            if (ch.type === "modified") {
              var ex = records.find(function (r) { return r.no === o.no; });
              if (ex) {
                ex.status = o.status || ex.status;
                ex.printStatus = o.printStatus || ex.printStatus;
                ex.paymentStatus = o.paymentStatus || ex.paymentStatus;
                ex._fid = ch.doc.id; ex._synced = true; changed = true;
              }
              return;
            }
            if (ch.type !== "added") return;
            if (records.some(function (r) { return r.no === o.no; })) return;
            var rec = { no: o.no, type: o.type, customer: o.customer, phone: o.phone,
              total: o.total, detail: o.detail, status: o.status || "Received",
              date: o.date || "", fulfil: o.fulfil || "", address: o.address || "",
              deliveryDate: o.deliveryDate || "", pay: o.pay || "", guest: !!o.guest,
              itemsDetail: o.itemsDetail || [], uid: o.uid || "",
              email: String(o.email || "").toLowerCase(),
              _fid: ch.doc.id, _synced: true };
            records.unshift(rec); changed = true;
            if (typeof window.__shaNewOrder === "function") window.__shaNewOrder(rec);
          });
          if (changed) { save(); try { renderAdmin(); } catch (e) {} }
        }, function (e) { console.warn("SHA backend order watch:", e); });
    } catch (e) { console.warn("SHA backend order watch:", e); }
  }
  async function loadReviews() {
    var snap = await db.collection("reviews").get();
    var cloud = [];
    snap.forEach(function (doc) { var r = doc.data(); r._fid = doc.id; cloud.push(r); });
    var local = load("sha_reviews", []).filter(function (r) {
      return !cloud.some(function (c) { return c.id === r.id; }); });
    try { localStorage.setItem("sha_reviews", JSON.stringify(cloud.concat(local))); } catch (e) {}
    try { renderReviews(); renderAdmin(); } catch (e) {}
  }
  window.__shaOnReview = function (r) {
    ready.then(async function (ok) {
      if (!ok || !db) return;
      var doc = await db.collection("reviews").add({
        id: r.id, name: r.name, email: r.email, product: r.product || "",
        rating: r.rating || 5, text: r.text, status: "pending", date: r.date,
        uid: auth.currentUser ? auth.currentUser.uid : null,
        createdAt: firebase.firestore.FieldValue.serverTimestamp() });
      r._fid = doc.id;
      var list = load("sha_reviews", []).map(function (x) { return x.id === r.id ? r : x; });
      try { localStorage.setItem("sha_reviews", JSON.stringify(list)); } catch (e) {}
    }).catch(function (e) { console.warn("SHA backend review save:", e); });
  };
  window.__shaOnReviewStatus = function (r) {
    ready.then(async function (ok) {
      if (!ok || !db || !r) return;
      var ref = r._fid ? db.collection("reviews").doc(r._fid) : null;
      if (!ref) {
        var snap = await db.collection("reviews").where("id", "==", r.id).limit(1).get();
        if (!snap.empty) ref = snap.docs[0].ref;
      }
      if (ref) await ref.update({ status: r.status });
    }).catch(function (e) { console.warn("SHA backend review status:", e); });
  };

  /* ---- hooks called from index.html ---- */
  window.__shaPrepareRecord = function (r) {
    /* Unique order numbers across devices once the backend is on. */
    r.no = "SHA-" + Date.now().toString(36).toUpperCase().slice(-6) +
      Math.random().toString(36).slice(2, 4).toUpperCase();
  };
  window.__shaOnRecord = function (r) {
    if (!r || isTombstoned(r.no) || r._fid || r._synced) return;
    var itemsCopy = r.type === "Order" ? Object.assign({}, cart) : {};
    ready.then(async function (ok) {
      if (!ok || !db) return;
      var user = auth.currentUser;
      var u = (typeof me === "function") ? me() : null;
      var doc = await db.collection("orders").add({
        no: r.no, type: r.type, customer: r.customer, phone: r.phone,
        total: r.total || 0, detail: r.detail || "", status: r.status || "Received",
        date: r.date,
        guest: !(user && (!r.uid || r.uid === user.uid)),
        uid: (user && (!r.uid || r.uid === user.uid)) ? user.uid : null,
        email: String(r.email || (u ? u.email : "") || "").toLowerCase(),
        fulfil: r.fulfil || "", address: r.address || "",
        deliveryDate: r.deliveryDate || "", pay: r.pay || "",
        couponCode: r.couponCode || "", convertedFrom: r.convertedFrom || "",
        pin: r.pin || "", payMethod: r.payMethod || "", paymentStatus: r.paymentStatus || "",
        fileName: r.fileName || "", fileSize: r.fileSize || 0, pages: r.pages || 0,
        copies: r.copies || 0, colour: r.colour || "", sides: r.sides || "",
        paper: r.paper || "", binding: r.binding || "", printStatus: r.printStatus || "",
        storageProvider: r.storageProvider || "", driveFileId: r.driveFileId || "", driveUrl: r.driveUrl || "",
        itemsDetail: r.itemsDetail || [], moneyBreak: r.moneyBreak || {},
        items: itemsCopy,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      r._fid = doc.id; r._synced = true;
      if (user && !r.uid) r.uid = user.uid;
      if (!r.email && u) r.email = String(u.email || "").toLowerCase();
      save();
    }).catch(function (e) { console.warn("SHA backend order save:", e); });
  };
  /* Permanent delete (owner only in UI; rules enforce admin).
     Returns true when the cloud doc is gone / never existed. */
  window.__shaOnDeleteOrder = async function (r) {
    if (!r) return false;
    var ok = await ready;
    if (!ok || !db) return false;
    if (r._fid) {
      await db.collection("orders").doc(r._fid).delete();
      return true;
    }
    var snap = await db.collection("orders").where("no", "==", r.no).get();
    var jobs = [];
    snap.forEach(function (doc) { jobs.push(doc.ref.delete()); });
    await Promise.all(jobs);
    return true;
  };
  window.__shaOnStatus = function (r) {
    if (!r || isTombstoned(r.no)) return;
    ready.then(async function (ok) {
      if (!ok || !db) return;
      var ref = null;
      if (r._fid) ref = db.collection("orders").doc(r._fid);
      else {
        var snap = await db.collection("orders").where("no", "==", r.no).limit(1).get();
        if (!snap.empty) ref = snap.docs[0].ref;
      }
      if (ref) await ref.update({ status: r.status, convertedTo: r.convertedTo || "",
        printStatus: r.printStatus || "", paymentStatus: r.paymentStatus || "",
        storageProvider: r.storageProvider || "", driveFileId: r.driveFileId || "", driveUrl: r.driveUrl || "",
        updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    }).catch(function (e) { console.warn("SHA backend status:", e); });
  };
  function cleanForFirestore(v) {
    if (v === undefined || typeof v === "function") return undefined;
    if (Array.isArray(v)) return v.map(cleanForFirestore).filter(function (x) { return x !== undefined; });
    if (v && typeof v === "object") {
      if (v instanceof Date) return v;
      var out = {};
      Object.keys(v).forEach(function (k) {
        var c = cleanForFirestore(v[k]);
        if (c !== undefined) out[k] = c;
      });
      return out;
    }
    return v;
  }
  window.__shaOnSettings = function () {
    clearTimeout(settingsTimer);
    settingsTimer = setTimeout(function () {
      ready.then(async function (ok) {
        if (!ok || !db) { window.__shaSyncStatus = "catalogue not synced (backend offline)"; return; }
        if (!auth.currentUser) {
          window.__shaSyncStatus = "catalogue NOT synced — sign out and sign in again";
          try { toast("Not synced: please sign out and sign in again, then save again"); } catch (e) {}
          try { renderAdmin(); } catch (e) {}
          return;
        }
        var stamp = firebase.firestore.FieldValue.serverTimestamp();
        var settingsCopy = Object.assign({}, A);
        delete settingsCopy.images;
        settingsCopy = cleanForFirestore(settingsCopy);
        settingsCopy.updatedAt = stamp;
        var jobs = [
          db.collection("config").doc("products").set(cleanForFirestore({
            items: P, added: A.added, prices: A.prices, hidden: A.hidden
          }), { merge: true }).then(function () {
            return db.collection("config").doc("products").set({ updatedAt: stamp }, { merge: true });
          }),
          db.collection("config").doc("settings").set(settingsCopy, { merge: true })
        ];
        var results = await Promise.allSettled(jobs);
        var failed = results.filter(function (r) { return r.status === "rejected"; });
        if (failed.length) {
          var msg = (failed[0].reason && (failed[0].reason.code || failed[0].reason.message)) || "sync failed";
          window.__shaSyncStatus = "catalogue sync FAILED (" + msg + ") — changes are on this device only";
          console.warn("SHA backend settings save:", failed.map(function (f) { return f.reason; }));
          try { toast("Sync failed: " + msg); } catch (e) {}
        } else {
          window.__shaSyncStatus = "catalogue synced " + new Date().toLocaleTimeString();
        }
        try { renderAdmin(); } catch (e) {}
      }).catch(function (e) { console.warn("SHA backend settings save:", e); });
    }, 600);
  };
  window.__shaOnUsers = function () {
    if (suppressUserSync) return;
    clearTimeout(userTimer);
    userTimer = setTimeout(function () {
      ready.then(async function (ok) {
        if (!ok || !db || !auth.currentUser) return;
        var u = (typeof me === "function") ? me() : null;
        if (!u || u.email !== (auth.currentUser.email || "").toLowerCase()) return;
        await writeProfile(Object.assign({}, u, { uid: auth.currentUser.uid }));
      }).catch(function (e) { console.warn("SHA backend profile save:", e); });
    }, 600);
  };
  window.__shaOnSignOut = async function () {
    signingOut = true;
    try {
      var ok = await ready;
      if (ok && auth && auth.currentUser) await auth.signOut();
      currentUser = null;
    } catch (e) { /* local sign-out still proceeds in index.html */ }
    /* If onAuthStateChanged already fired it cleared the flag;
       otherwise clear it here so a later sign-in is not blocked. */
    signingOut = false;
  };

  function authErrorMessage(e) {
    var code = (e && e.code) || "";
    if (code.indexOf("email-already-in-use") >= 0) return "Account already exists — sign in";
    if (code.indexOf("weak-password") >= 0) return "Password must be at least 6 characters";
    if (code.indexOf("invalid-email") >= 0) return "Please enter a valid email address";
    if (code.indexOf("wrong-password") >= 0 || code.indexOf("invalid-credential") >= 0 ||
        code.indexOf("user-not-found") >= 0) return "Email or password is wrong";
    if (code.indexOf("too-many-requests") >= 0) return "Too many tries — wait a few minutes and try again";
    if (code.indexOf("network") >= 0) return "No internet connection — check and try again";
    return "Could not complete that — please try again";
  }

  /* Return true when Firebase handled the form (success or a
     shown error); false means "fall back to local mode". */
  window.__shaAuthCreate = async function (f) {
    if (!(await ready) || !auth) return false;
    var email = f.email.trim().toLowerCase();
    var cred;
    try {
      cred = await auth.createUserWithEmailAndPassword(email, f.pw);
    } catch (e) { toast(authErrorMessage(e)); return true; }
    var pct = (A.welcomeOn === false ? 0 : (A.welcomePct || 10));
    var profile = {
      uid: cred.user.uid, name: f.name.trim(), phone: f.phone.trim(), email: email,
      role: (isAdminEmail(email) || await adminsDocExists(email)) ? "admin" : "customer",
      points: 0, addresses: [], wishlist: [], created: new Date().toISOString(),
      coupons: pct ? [{ code: "SHAWELCOME" + pct, pct: pct, used: false, label: "Welcome coupon" }] : []
    };
    try { await writeProfile(profile); } catch (e) { console.warn("SHA backend profile:", e); }
    mirrorUser(profile);
    localStorage.setItem(SKEY, email);
    toast("Account created — welcome coupon SHAWELCOME" + pct + " added");
    refreshScreens();
    if (typeof afterAuthReturn === "function") afterAuthReturn();
    return true;
  };

  /* Password reset: return true on success, a friendly message
     string on a shown error, false to fall back to local mode.
     user-not-found is reported as success so the page never
     reveals whether an account exists for an email. */
  window.__shaAuthReset = async function (email) {
    if (!(await ready) || !auth) return false;
    try {
      await auth.sendPasswordResetEmail(String(email || "").trim().toLowerCase());
      return true;
    } catch (e) {
      var code = (e && e.code) || "";
      if (code.indexOf("user-not-found") >= 0) return true;
      if (code.indexOf("invalid-email") >= 0) return "Please enter a valid email address";
      if (code.indexOf("too-many-requests") >= 0) return "Too many tries — wait a few minutes and try again";
      if (code.indexOf("network") >= 0) return "No internet connection — check and try again";
      return "Could not send the reset email — please try again, or contact the shop on WhatsApp 076 606 0946.";
    }
  };

  window.__shaAuthSignIn = async function (f) {
    if (!(await ready) || !auth) return false;
    var email = f.email.trim().toLowerCase();
    var cred;
    try {
      cred = await auth.signInWithEmailAndPassword(email, f.pw);
    } catch (e) { toast(authErrorMessage(e)); return true; }
    var profile = await fetchProfile(cred.user);
    mirrorUser(profile);
    localStorage.setItem(SKEY, email);
    toast("Welcome back, " + profile.name.split(" ")[0]);
    await syncMyOrders(cred.user).catch(function () {});
    if (profile.role === "admin" || isStaffEmail(profile.email)) {
      await syncAllOrders().catch(function () {});
      await syncAllCustomers().catch(function () {});
      watchOrders();
    }
    loadReviews().catch(function () {});
    refreshScreens();
    if (typeof afterAuthReturn === "function") afterAuthReturn();
    return true;
  };
  /* Google / Facebook sign-in. Returns true on success, a friendly
     message string on error (incl. provider not enabled in the
     Firebase console), false when backend unavailable. */
  window.__shaSocial = async function (prov) {
    if (!(await ready) || !auth || !window.firebase) return false;
    var provider = prov === "Facebook"
      ? new firebase.auth.FacebookAuthProvider()
      : new firebase.auth.GoogleAuthProvider();
    var cred;
    try { cred = await auth.signInWithPopup(provider); }
    catch (e) {
      var code = (e && e.code) || "";
      if (code.indexOf("operation-not-allowed") >= 0)
        return prov + " login is not enabled yet — please use email sign in below.";
      if (code.indexOf("popup-closed") >= 0 || code.indexOf("cancelled") >= 0)
        return prov + " sign-in was cancelled.";
      if (code.indexOf("account-exists") >= 0)
        return "An account already exists with this email — sign in with email below.";
      if (code.indexOf("network") >= 0) return "No internet connection — check and try again";
      return "Could not sign in with " + prov + " — please use email sign in below.";
    }
    var user = cred.user, email = (user.email || "").toLowerCase();
    if (!email) return prov + " did not share an email — please use email sign in below.";
    var profile = await fetchProfile(user);
    if (!profile || !profile.name) {
      var pct = (A.welcomeOn === false ? 0 : (A.welcomePct || 10));
      profile = { uid: user.uid, name: user.displayName || email.split("@")[0], phone: "",
        email: email, role: (isAdminEmail(email) || await adminsDocExists(email)) ? "admin" : "customer",
        points: 0, addresses: [], wishlist: [], created: new Date().toISOString(),
        coupons: pct ? [{ code: "SHAWELCOME" + pct, pct: pct, used: false, label: "Welcome coupon" }] : [] };
      try { await writeProfile(profile); } catch (e) {}
    }
    mirrorUser(profile);
    localStorage.setItem(SKEY, email);
    toast("Welcome, " + profile.name.split(" ")[0]);
    await syncMyOrders(user).catch(function () {});
    refreshScreens();
    if (typeof afterAuthReturn === "function") afterAuthReturn();
    return true;
  };

})();
