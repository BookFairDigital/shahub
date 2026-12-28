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

CONNECTED 2026-12-28 to Firebase project `bookfair-digital`
(Email/Password auth + Firestore, asia-southeast1, rules published).
Accounts/orders/admin sync online; localStorage is offline cache/fallback:

- `firebase-config.js` — filled with the bookfair-digital web config
  and admin email. Emptying it returns the site to local mode.
- `firebase-backend.js` — when config is filled: Firebase Auth accounts,
  Firestore `users/{uid}` profiles, `orders` (guest + account),
  `config/settings` + `config/products` for admin settings/products.
  localStorage stays as offline cache/fallback.
- `firestore.rules` — as published in Firebase Console (admin email set).
  `storage.rules` is a locked placeholder, not needed yet.
- `FIREBASE-SETUP.md` — step-by-step owner guide (web forms only).

Admin panel shows the backend status at the top once signed in as owner.

## Before real launch

Replace placeholder products/prices with the real price list and photos,
confirm the WhatsApp number and business email, set delivery areas/fees,
Firebase backend is connected; owner must create the owner account
on the site (normal sign-in with the admin email; the admin panel button then appears in Account) and place a test order. Online card payment wording is
added only after a payment gateway account is approved.
