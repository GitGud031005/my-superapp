const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

function setup() {
  const messages = [];
  const properties = new Map([['APP_URL', 'https://example.org/']]);
  const triggers = [{ getHandlerFunction: () => 'sendInvites' }];
  const review = { playDate: '2027-01-03', sendAt: Date.parse('2027-01-03T21:00:00+07:00') };
  const outbox = { splitReminder: review, memberIds: [] };
  let now = review.sendAt - 3600000;
  const script = vm.createContext({
    Date: class extends Date { static now() { return now; } },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => properties.get(key),
      setProperty: (key, value) => properties.set(key, value),
      deleteProperty: key => properties.delete(key),
    }) },
    ScriptApp: {
      getProjectTriggers: () => triggers,
      deleteTrigger: trigger => triggers.splice(triggers.indexOf(trigger), 1),
      newTrigger: handler => ({
        timeBased: () => ({
          at: date => ({ create: () => triggers.push({ getHandlerFunction: () => handler, time: date.getTime() }) }),
        }),
      }),
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.org' }) },
    MailApp: { sendEmail: mail => messages.push(mail) },
  });
  vm.runInContext(readFileSync(join(__dirname, 'send-invites.gs'), 'utf8'), script);
  script.call_ = (method, path) => {
    assert.equal(method, 'get');
    assert.equal(path, '/api/invites/outbox');
    return outbox;
  };
  return { script, messages, triggers, review, outbox, setTime: time => { now = time; } };
}

test('the morning run schedules once, then sends only the owner a dated Ledger link', () => {
  const { script, messages, triggers, review, setTime } = setup();
  script.sendInvites();
  script.scheduleSplitReview();
  assert.equal(messages.length, 0);
  assert.equal(triggers.length, 2);
  assert.equal(triggers[1].time, review.sendAt);
  setTime(review.sendAt);
  script.sendSplitReview();
  script.sendSplitReview();
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to, 'owner@example.org');
  assert.ok(messages[0].htmlBody.includes('https://example.org/ledger?split=2027-01-03'));
  assert.ok(messages[0].body.includes('390.000đ'));
  assert.equal(triggers.length, 1);
  assert.equal(triggers[0].getHandlerFunction(), 'sendInvites');
});

test('a delayed finish moves the reminder and an already recorded session cancels it', () => {
  const { script, messages, triggers, review, outbox, setTime } = setup();
  script.scheduleSplitReview();
  setTime(review.sendAt);
  review.sendAt += 3600000;
  script.sendSplitReview();
  assert.equal(triggers.length, 2);
  assert.equal(triggers[1].time, review.sendAt);
  setTime(review.sendAt);
  outbox.splitReminder = null;
  script.sendSplitReview();
  assert.equal(messages.length, 0);
  assert.equal(triggers.length, 1);
});
