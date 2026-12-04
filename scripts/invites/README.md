# Badminton invitations

The backend (`com.superapp.invites`) decides who gets a mail today and builds it. `send-invites.gs` runs in Google Apps
Script and sends it from your own Gmail (free accounts: about 100 recipients a day). The backend never talks to a mail server.

From the send day until the play day, each switched-on member who has not answered gets one mail a day.

## Setup, once

1. Make a key of at least 32 characters (PowerShell):

   ```powershell
   $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
   ```

2. Render dashboard, service environment: add `INVITE_SECRET` with that key. Links point at the Vercel address; set
   `INVITE_PUBLIC_URL` only if that changes.
3. https://script.google.com, new project: paste `send-invites.gs`.
4. Project settings, Script properties:
   - `APP_URL`: `https://my-superapp-ashy.vercel.app`
   - `INVITE_KEY`: the same key
   - `SENDER_NAME` (optional): the name friends see
5. In the app: give members an email, open **Badminton**, fill in the schedule, switch members on.
6. In Apps Script run `sendTestToMe` and authorise it. Check the mail on a phone.
7. When it looks right, switch invites on in the app and run `installDailyTrigger` once. It sends every day around 08:00
   (Vietnam time).

Changing the key breaks the links in mails already sent. So does moving the play day, for that week's mails. Correcting a
member's email does not revoke a link already sent to the wrong address; changing the key does. To stop sending, switch
invites off in the app.

## Mail template

Files in `backend/src/main/resources/invites/`. A change takes effect when the backend is deployed.

- `email.html`: the mail. `email.txt`: the plain-text copy; keep both in step.
- `images/*.png`: attached to the mail. Refer to `images/banner.png` as `<img src="cid:banner">`.
- `images/letter-1.png`, `letter-2.png`, ...: alternatives. `<img src="cid:letter">` shows one at random in each mail.
- Placeholders: `{{name}}` `{{weekday}}` (Thứ Bảy) `{{date}}` (05/12) `{{time}}` (19:00–21:00) `{{startTime}}` `{{endTime}}`
  `{{venue}}` `{{mapUrl}}` `{{yesUrl}}` `{{noUrl}}`
- The subject is set in `InviteMail.java`: `🏸 {name} ơi, nhận kèo cầu thứ Bảy?`

Gmail removes much of what browsers allow:

- Table layout and inline `style` attributes only. No `transform`, `position`, flex, grid, web fonts, SVG or scripts.
- Tilted or cut-out lettering and drawn art must be PNG images, with `width` set and `alt` text that says the same thing.
- The play day is a setting. Text that depends on it must use `{{weekday}}`, not be drawn into an image.
- Keep the HTML under 100 KB (Gmail clips longer mail) and each image around 200 KB or less.
- Original art only: the repository is public and game assets must never be committed.
