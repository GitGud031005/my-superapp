# Badminton invitations

The backend (`com.superapp.invites`) decides who gets a mail today and builds it. `send-invites.gs` runs in Google Apps
Script and sends it from your own Gmail.

From the send day until the play day, each switched-on member who has not answered gets one mail a day.
On the day before play (Vietnam time), members who are still going receive one **Thư xác nhận** instead.
It shows the date, time, venue and optional court number without reply buttons. The court number comes from the
weekly schedule. Clear it to hide it from the notice. It never changes attendance. Declined guests receive nothing.
The daily job checks replies again before rendering a message and skips anyone already sent a mail that day.

## Private split review

After deploying the Ledger update, replace the existing Apps Script file with `send-invites.gs` and save it.
Keep the existing daily trigger. Run `scheduleSplitReview` once as the Ledger owner to grant permissions
and pick up today's session, or run it again after changing today's end time. It never sends guest invitations.

With automatic invitations enabled, the morning job schedules one check for an hour after play ends
(20:00 finish → around 21:00 Vietnam time). It rechecks the schedule and the expense before sending a
single private reminder to the Google account that installed the trigger. Keep this script private.
If a review is overdue, running `scheduleSplitReview` can send that reminder immediately.

The link opens a review for that date after admin sign-in. The attendance tab also offers the latest session.
The form starts with 240,000 VND for the court and six shuttles at 25,000 VND each. Check the attendees
and adjust costs or shares before confirming. Ledger rounds each share up to 1,000 VND and excludes
your own share from debts. Opening or closing a review records nothing. Use expense history to correct
or reverse a confirmed split. A regular group expense entered separately does not mark a review complete.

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

The existing daily trigger also sends the new notice. To preview it on any day, update the script and run
`sendReminderTestToMe`. It uses the next scheduled session as sample data even if that session is more than a day away.
`sendTestToMe` still previews the original challenge.

## Mail design

The Phantom Troupe design lives in `com.superapp.badminton` under `backend/src/main/java/`. Edit
`BadmintonInvitationEmail.java` for the HTML and plain-text copy, `BadmintonInvitationArtwork.java` for the inline PNGs,
and `ChallengeCopy.java` for the challenge letter options. The poster follows the scheduled weekday. The member ID
and play date determine the letter, so retries and reminders for that session use the same copy.
The notice uses a single “CHỐT KÈO” banner. The schedule is live text, readable even when images are blocked.

Apps Script lists due members via `GET /api/invites/outbox`, then fetches one rendered message at a time via
`GET /api/invites/outbox/{memberId}`. It skips members who are no longer due, sends each message with its own inline
images, and records successful sends with `POST /api/invites/outbox/sent`.

## Limits

- The [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas) allow six minutes per
  execution and 100 email recipients per day on a consumer Gmail account.
- At an estimated 6–8 seconds per member, plan for roughly 40 members per run. Cold starts and retries can reduce that.
- The challenge PNG is about 290 KB, above the 200 KB per-image design guideline. A smaller render is an option if needed.
