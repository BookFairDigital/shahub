# SHA HUB file storage setup (print uploads)

Print files can be stored three ways. Switch any time in
**Admin → Settings → File storage** — the order flow does not change.

| Provider | How the file reaches the shop |
|---|---|
| **WhatsApp attach** (default, active now) | Customer attaches the file in the WhatsApp chat after ordering. Nothing to set up. |
| **Google Drive** | File uploads straight to a folder in the shop's Google Drive; admin queue shows an "Open file" link. |
| **Firebase Storage** | Planned later; selecting it today falls back to WhatsApp attach. |

## Google Drive setup (owner, ~5 minutes, web forms only)

1. Go to **script.google.com** signed in with the shop Google account
   (the one whose Drive should hold print files).
2. **New project**, delete the sample code, paste the whole contents of
   `google-drive-upload.gs` from this repo.
3. In the pasted code, change `UPLOAD_TOKEN` to a long random word
   (e.g. 20+ characters). Keep it private.
4. **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Deploy, approve the permissions Google asks for.
5. Copy the **Web app URL** (ends in `/exec`).
6. In SHA HUB **Admin → Settings → File storage**:
   - Storage provider: **Google Drive**
   - Google Drive upload endpoint URL: paste the URL
   - Drive folder name: `SHA HUB Print Orders` (created automatically)
   - Upload token: the same word from step 3
   - **Save settings**
7. Place a test print order on the site. The success screen should say
   the file was uploaded, and Admin → Printing should show
   **Open file (Drive)**.

## Safety notes

- The endpoint URL is **not a password** — anyone with it can try to
  upload. The token, 20 MB limit and file-type check in the script stop
  casual misuse; do not publish the token.
- Uploaded files are shared as "anyone with the link can view" so the
  admin queue link opens without sign-in. Print files can be personal —
  delete old files from the Drive folder regularly.
- If Drive upload fails for any reason, the order is still created and
  the customer is asked to attach the file on WhatsApp instead.
