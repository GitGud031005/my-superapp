/**
 * Google Apps Script that sends the badminton invitations from your own Gmail. See README.md in this folder.
 *
 * Script properties (Project settings): APP_URL, INVITE_KEY, and optionally SENDER_NAME.
 * Never write the key into this file.
 */

function sendInvites() {
  const pending = call_('get', '/api/invites/outbox');
  // A failed private reminder must not prevent the regular invitations from going out.
  let reminderFailed = false;
  try {
    prepareSplitReview_(pending.splitReminder);
  } catch (error) {
    reminderFailed = true;
    console.error(error.message);
  }
  let sent = 0;
  let failed = 0;
  for (const memberId of pending.memberIds) {
    try {
      const outbox = call_('get', `/api/invites/outbox/${encodeURIComponent(memberId)}`);
      const mail = outbox.mails[0];
      if (!mail) continue;
      send_(mail, outbox.images);
      call_('post', '/api/invites/outbox/sent', { memberId: mail.memberId, playDate: outbox.playDate });
      sent += 1;
    } catch (error) {
      failed += 1;
      console.error(`Member ${memberId}: ${error.message}`);
    }
  }
  console.log(`Sent ${sent} of ${pending.memberIds.length}`);
  // A failed run makes Apps Script mail you about it.
  if (failed) throw new Error(`${failed} invitation(s) failed`);
  if (reminderFailed) throw new Error('Could not schedule the private split review.');
}

/** Also safe to run manually after changing today's end time. Never calls the guest sender. */
function scheduleSplitReview() {
  prepareSplitReview_(call_('get', '/api/invites/outbox').splitReminder);
}

// One wake-up per session, in addition to the existing morning trigger. No polling the database.
function prepareSplitReview_(review) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const properties = PropertiesService.getScriptProperties();
    const triggers = ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'sendSplitReview');
    const sent = properties.getProperty('SPLIT_SENT_DATE');
    const pending = review && sent !== review.playDate;
    const key = pending ? `${review.playDate}/${review.sendAt}` : '';
    if (pending && review.sendAt > Date.now() && properties.getProperty('SPLIT_TIMER') === key && triggers.length) return;
    triggers.forEach((trigger) => ScriptApp.deleteTrigger(trigger));
    properties.deleteProperty('SPLIT_TIMER');
    if (!pending) return;
    if (review.sendAt > Date.now()) {
      ScriptApp.newTrigger('sendSplitReview').timeBased().at(new Date(review.sendAt)).create();
      properties.setProperty('SPLIT_TIMER', key);
      return;
    }
    const to = Session.getEffectiveUser().getEmail();
    if (!to) throw new Error('Cannot identify the owner of the trigger.');
    const url = properties.getProperty('APP_URL').replace(/\/+$/, '') + '/ledger?split=' + review.playDate;
    const date = review.playDate.split('-').reverse().join('/');
    const subject = 'Chia tiền cầu lông · ' + date;
    const body = 'Tiền sân 240.000đ + 6 quả cầu × 25.000đ = 390.000đ.\n'
      + 'Đã chọn sẵn người nhận lời và một phần của bạn. Kiểm tra trước khi ghi nợ.\n' + url;
    const htmlBody = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:638px;background:#000;color:white;font-family:Arial,sans-serif">'
      + '<tr><td style="background:#e3001b;padding:18px 24px;font-size:22px;font-weight:900">CHIA TIỀN CẦU LÔNG · ' + date + '</td></tr>'
      + '<tr><td style="padding:24px"><strong style="font-size:32px;color:#ffdf00">390.000đ</strong>'
      + '<p>Tiền sân 240.000đ + 6 quả cầu × 25.000đ</p>'
      + '<p>Đã chọn sẵn người nhận lời và một phần của bạn. Kiểm tra trước khi ghi nợ.</p>'
      + '<a style="display:inline-block;background:#fff;color:#000;padding:12px 18px;font-weight:bold;text-decoration:none" href="'
      + url + '">Duyệt trong Ledger →</a></td></tr></table>';
    MailApp.sendEmail({ to, subject, body, htmlBody });
    properties.setProperty('SPLIT_SENT_DATE', review.playDate);
  } finally {
    lock.releaseLock();
  }
}

function sendSplitReview() {
  // Re-read the schedule: a session may have moved, been switched off or already been charged.
  scheduleSplitReview();
}

/** Sends one mail to you only, and records nothing. */
function sendTestToMe() {
  const outbox = call_('post', '/api/invites/preview', { email: Session.getEffectiveUser().getEmail() });
  outbox.mails.forEach((mail) => send_(mail, outbox.images));
}

/** Preview the day-before notice without changing attendance or the daily outbox. */
function sendReminderTestToMe() {
  const email = Session.getEffectiveUser().getEmail();
  const outbox = call_('post', '/api/invites/preview', { email, reminder: true });
  const mail = outbox.mails[0];
  if (outbox.mails.length !== 1 || mail.to.toLowerCase() !== email.toLowerCase() || mail.subject !== 'Thư xác nhận') {
    throw new Error('Chưa nhận đúng mẫu Thư xác nhận. Chưa gửi email.');
  }
  send_(mail, outbox.images);
}

/** Run once. Replaces any earlier trigger, so running it again is safe. */
function installDailyTrigger() {
  ScriptApp.getProjectTriggers()
    .filter((trigger) => trigger.getHandlerFunction() === 'sendInvites')
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger('sendInvites').timeBased().everyDays(1).atHour(8).inTimezone('Asia/Ho_Chi_Minh').create();
}

function send_(mail, images) {
  const inlineImages = {};
  Object.keys(mail.inline).forEach((contentId) => {
    const bytes = Utilities.base64Decode(images[mail.inline[contentId]]);
    inlineImages[contentId] = Utilities.newBlob(bytes, 'image/png', `${contentId}.png`);
  });
  const message = { to: mail.to, subject: mail.subject, body: mail.text, htmlBody: mail.html, inlineImages };
  const name = PropertiesService.getScriptProperties().getProperty('SENDER_NAME');
  if (name) message.name = name;
  MailApp.sendEmail(message);
}

// The free server may be asleep, so a timeout or a 5xx is worth retrying. Every endpoint here is safe to repeat.
function call_(method, path, body) {
  const properties = PropertiesService.getScriptProperties();
  const options = { method, headers: { 'X-Invite-Key': properties.getProperty('INVITE_KEY') }, muteHttpExceptions: true };
  if (body) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(body);
  }
  const url = properties.getProperty('APP_URL').replace(/\/+$/, '') + path;
  let problem = '';
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    if (attempt > 1) Utilities.sleep(30000);
    let response;
    try {
      response = UrlFetchApp.fetch(url, options);
    } catch (error) {
      problem = error.message;
      continue;
    }
    const status = response.getResponseCode();
    if (status < 300) return status === 204 ? null : JSON.parse(response.getContentText());
    problem = `status ${status}`;
    if (status < 500) break;
  }
  throw new Error(`${method} ${path} failed: ${problem}`);
}
