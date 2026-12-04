/**
 * Google Apps Script that sends the badminton invitations from your own Gmail. See README.md in this folder.
 *
 * Script properties (Project settings): APP_URL, INVITE_KEY, and optionally SENDER_NAME.
 * Never write the key into this file.
 */

function sendInvites() {
  const outbox = call_('get', '/api/invites/outbox');
  let failed = 0;
  outbox.mails.forEach((mail) => {
    try {
      send_(mail, outbox.images);
      call_('post', '/api/invites/outbox/sent', { memberId: mail.memberId, playDate: outbox.playDate });
    } catch (error) {
      failed += 1;
      console.error(`Member ${mail.memberId}: ${error.message}`);
    }
  });
  console.log(`Sent ${outbox.mails.length - failed} of ${outbox.mails.length}`);
  // A failed run makes Apps Script mail you about it.
  if (failed) throw new Error(`${failed} invitation(s) failed`);
}

/** Sends one mail to you only, and records nothing. */
function sendTestToMe() {
  const outbox = call_('post', '/api/invites/preview', { email: Session.getEffectiveUser().getEmail() });
  outbox.mails.forEach((mail) => send_(mail, outbox.images));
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
