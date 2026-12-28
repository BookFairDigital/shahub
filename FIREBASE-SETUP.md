# SHA HUB — Firebase backend setup (owner guide)

> **STATUS: CONNECTED 2026-12-28.** Project `bookfair-digital` (existing
> BookFair Digital project — account had reached the new-project limit),
> Email/Password auth enabled, Firestore created (production mode,
> asia-southeast1), security rules published with admin email
> n.imethdm@gmail.com, web config filled into `firebase-config.js`.
> Remaining owner step: on the live site, Account → Create account with
> n.imethdm@gmail.com through the normal sign-in (no special form);
> the "Open admin panel" button then appears in Account. Then place
> a test order and confirm it appears in the admin panel. The original
> steps below are kept for reference.

The website code is already ready. Until this setup is done, the site keeps
working as it does today: accounts and orders are saved on each customer's own
device only. After this setup, accounts, orders, products and settings are
saved online (Firestore), so the owner can see every order from any phone or
computer, and customers keep their account, coupon, points and orders on any
device.

Everything below is done with normal web forms in the browser. No terminal,
no coding. It takes about 10 minutes. The free **Spark** plan is enough to
start — do not add a credit card.

> **Safety:** the config values in Step 3 are **not secret** — they only name
> the project, and security comes from the rules in Step 6. It is safe to send
> those values to Muse to paste in for you. **Never** share your Google
> password, a service-account key, or a private key with anyone.

---

## Step 1 — Create the Firebase project

1. Go to <https://console.firebase.google.com> and sign in with the shop's
   Google account.
2. Click **Create a project** (or **Add project**).
3. Project name: `sha-hub` → **Continue**.
4. Google Analytics: you can turn it **off** (not needed) → **Create project**.
5. Wait for it to finish, then **Continue**.

## Step 2 — Add a Web app

1. On the project home page, click the **Web** icon (`</>`).
2. App nickname: `SHA HUB website`. Do **not** tick Firebase Hosting.
3. Click **Register app**.
4. Firebase shows a code block with `const firebaseConfig = { ... }`.
   Keep this page open — you need those values in the next step.

## Step 3 — Put the config values into the website

The values look like this (yours will be different):

```js
apiKey: "AIza....",
authDomain: "sha-hub.firebaseapp.com",
projectId: "sha-hub",
storageBucket: "sha-hub.appspot.com",
messagingSenderId: "1234567890",
appId: "1:1234567890:web:abcdef"
```

**Easiest:** copy the whole `firebaseConfig` block and send it to Muse —
Muse will paste the values into `firebase-config.js`, add your admin email,
and publish the site. These values are not secret (see the safety note above).

**Or do it yourself:** open `firebase-config.js` in the GitHub repo
(`BookFairDigital/shahub`), click the pencil (edit) icon, paste each value
between the matching empty quotes, and also put your sign-in email in
`SHA_ADMIN_EMAILS`, for example `["owner@gmail.com"]`. Then **Commit changes**.

## Step 4 — Turn on email/password sign-in

1. In the Firebase Console left menu: **Build → Authentication**.
2. Click **Get started**.
3. Under **Sign-in providers**, click **Email/Password**.
4. Turn on the first switch (**Enable**) → **Save**.
   (Leave "Email link" off.)

## Step 5 — Create the Firestore database

1. Left menu: **Build → Firestore Database** → **Create database**.
2. Choose **Start in production mode** → **Next**.
3. Location: pick the nearest one offered, e.g. **asia-southeast1**
   (Singapore). This cannot be changed later — that is fine.
4. Click **Enable** and wait a minute.

## Step 6 — Publish the security rules

1. Open the file `firestore.rules` in the GitHub repo and copy all of it.
2. **Important:** in the copied text, replace `owner@example.com` with the
   owner's real sign-in email (the email you will use on the website).
3. In Firebase Console: **Firestore Database → Rules** tab.
4. Delete what is there, paste the copied rules, click **Publish**.

These rules mean: anyone can see products/prices and place an order, customers
can only see their own account and orders, and only the admin email can see
all orders/customers and change prices or order status.

## Step 7 — Add the admin email (belt and braces)

The rules already recognise the email from Step 6. For extra safety you can
also add an admin record:

1. **Firestore Database → Data** tab → **Start collection**.
2. Collection ID: `admins` → **Next**.
3. Document ID: type the owner's email exactly (e.g. `owner@gmail.com`).
4. Add one field: name `role`, type `string`, value `admin` → **Save**.

## Step 8 — Test it

1. Open the website, go to **Account**, and create the owner account
   (normal sign-in with the admin email; admin is recognised by email).
   Use the same email as in Steps 6–7.
2. Open **Admin** — at the top it should say
   **"Backend: Firebase connected (sha-hub)"**.
   If it says "local (not connected)", the config values are not in
   `firebase-config.js` yet, or the phone is showing an old cached copy —
   close and reopen the site.
3. Place a small test order as a guest (different browser or after signing
   out). It should appear in **Admin → Orders** when you sign in as owner,
   even on a different phone.
4. In Firebase Console → **Firestore Database → Data**, you should see
   `users`, `orders`, and (after you save any admin setting) `config`
   collections appear by themselves. Nothing needs to be created by hand.

## Notes

- **Cost:** the free Spark plan covers far more orders/customers than the
  shop will have at the start. No card is needed. If usage ever grows near
  the free limits, Firebase shows it in the Console under **Usage and
  billing** — check there before ever upgrading.
- **Old device accounts:** accounts created before this setup exist only on
  that device. Those customers simply create the account again with the same
  email; their old coupon/points on that device stay visible locally.
- **Order numbers:** once connected, new order numbers look like
  `SHA-XXXXXX` (unique across devices). Old numbers keep working for tracking
  on the device that placed them.
- **Guest tracking:** a guest can track an order on the device they ordered
  from. Signed-in customers see their orders on any device. The owner sees
  every order in Admin.
- **Never share:** Google password, service-account keys, private keys.
  The Step 3 config values are the only thing Muse needs.
