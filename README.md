# SHA HUB — SHA Printers & Book Shop online store

Live: https://bookfairdigital.github.io/shahub/
(custom domain shahub.lk is registered; DNS records are queued at the LK
registry — the CNAME file is added only after DNS publishes, so the
github.io address keeps working in the meantime.)

Single-page store (index.html, black/gold, SH brand): shop, grade packs,
book-list quotes, printing, B2B, cart with guest or account checkout,
welcome coupon, loyalty points, wishlist, owner admin panel, policy pages,
PWA offline cache (sw.js).

## Backend

Accounts/orders/admin currently run device-local (localStorage).
A ready-to-connect Firebase backend is built in:

- `firebase-config.js` — paste the Firebase web config values here.
  While empty, the site runs in local mode with no external requests.
- `firebase-backend.js` — when config is filled: Firebase Auth accounts,
  Firestore `users/{uid}` profiles, `orders` (guest + account),
  `config/settings` + `config/products` for admin settings/products.
  localStorage stays as offline cache/fallback.
- `firestore.rules` — publish in Firebase Console (replace the placeholder
  admin email first). `storage.rules` is a locked placeholder, not needed yet.
- `FIREBASE-SETUP.md` — step-by-step owner guide (web forms only).

Admin panel shows the backend status at the top once signed in as owner.

## Before real launch

Replace placeholder products/prices with the real price list and photos,
confirm the WhatsApp number and business email, set delivery areas/fees,
and connect the Firebase backend above. Online card payment wording is
added only after a payment gateway account is approved.
