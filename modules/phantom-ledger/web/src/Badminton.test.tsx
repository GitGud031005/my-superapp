import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Invites, Rsvp } from './api';
import { BadmintonInvites } from './BadmintonInvites';
import { en } from './i18n';
import { LANG_STORAGE_KEY } from './I18nProvider';
import PhantomLedgerModule from './index';
import { respond, stubApi } from './testApi';
import { renderIn, stubResizeObserver } from './testUtils';

const startGoogleSignIn = vi.hoisted(() => vi.fn());

vi.mock('./auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./auth')>()),
  startGoogleSignIn,
}));

beforeEach(stubResizeObserver);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

const invites: Invites = {
  configured: true,
  schedule: { enabled: false, playDay: 6, startTime: '19:00', endTime: '21:00', venue: '', courtNumber: '', mapUrl: '', sendDay: 4 },
  playDate: '2026-12-05',
  members: [
    { id: 'm-anna', name: 'Anna', email: 'anna@example.com', receives: true, going: true, lastSentOn: '2026-12-03' },
    { id: 'm-ben', name: 'Ben', email: 'ben@example.com', receives: true, going: null, lastSentOn: null },
    { id: 'm-cara', name: 'Cara', email: null, receives: false, going: null, lastSentOn: null },
  ],
};

const invite: Rsvp = {
  name: 'Anna',
  playDate: '2026-12-05',
  startTime: '19:00',
  endTime: '21:00',
  venue: 'Court A',
  mapUrl: '',
  going: null,
};

function bodyOf(fetchMock: ReturnType<typeof stubApi>, url: string) {
  const init = fetchMock.mock.calls.find(([called, options]) => called === url && options?.body !== undefined)?.[1] as RequestInit;
  return JSON.parse(init.body as string) as Record<string, unknown>;
}

describe('badminton invites', () => {
  it('lists who answered and offers the mail switch only to members with an email', async () => {
    const fetchMock = stubApi({
      'GET /api/ledger/admin/badminton': respond(200, invites),
      'PUT /api/ledger/admin/badminton/members/m-ben': respond(200, invites),
    });
    renderIn(<BadmintonInvites />);

    fireEvent.click(await screen.findByRole('tab', { name: 'Attendance' }));
    const answers = screen.getByRole('region', { name: /Answers for/ });
    expect(within(answers).getByRole('heading', { name: 'Going 1' }).nextSibling).toHaveTextContent('Anna');
    expect(within(answers).getByRole('heading', { name: 'No answer yet 1' }).nextSibling).toHaveTextContent('Ben');

    fireEvent.click(screen.getByRole('tab', { name: 'Recipients' }));
    expect(screen.queryByRole('region', { name: /Answers for/ })).not.toBeInTheDocument();
    expect(screen.getByText('anna@example.com')).toBeInTheDocument();
    expect(screen.getByText('No email yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gets mail: Cara' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Gets mail: Ben' }));

    await vi.waitFor(() => expect(bodyOf(fetchMock, '/api/ledger/admin/badminton/members/m-ben')).toEqual({ receives: false }));
  });

  it('keeps unsaved schedule edits while another tab is open', async () => {
    stubApi({ 'GET /api/ledger/admin/badminton': respond(200, invites) });
    renderIn(<BadmintonInvites />);

    fireEvent.change(await screen.findByLabelText('Court'), { target: { value: 'Court B' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Recipients' }));
    expect(screen.queryByRole('button', { name: 'Save schedule' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Schedule' }));

    expect(screen.getByLabelText('Court')).toHaveValue('Court B');
  });

  it('asks for the court before turning invites on, then saves the schedule', async () => {
    const fetchMock = stubApi({
      'GET /api/ledger/admin/badminton': respond(200, invites),
      'PUT /api/ledger/admin/badminton/schedule': respond(200, invites),
    });
    renderIn(<BadmintonInvites />);

    fireEvent.click(await screen.findByRole('button', { name: 'Send invites automatically' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save schedule' }));
    expect(screen.getByText(/Write where you play/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Google Maps link'), { target: { value: 'maps.example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save schedule' }));
    expect(screen.getByText(/must start with https/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Google Maps link'), { target: { value: '' } });

    fireEvent.change(screen.getByLabelText('Court'), { target: { value: ' Court A ' } });
    fireEvent.change(screen.getByLabelText('Court number'), { target: { value: ' 5 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save schedule' }));

    expect(await screen.findByText('Schedule saved')).toBeInTheDocument();
    expect(bodyOf(fetchMock, '/api/ledger/admin/badminton/schedule')).toEqual({
      ...invites.schedule, enabled: true, venue: 'Court A', courtNumber: '5',
    });
  });
});

describe('invitation link', () => {
  const me = { id: 'u1', email: 'anna@example.com', name: 'Anna', pictureUrl: null, restricted: true };

  function open(hash: string, lang = 'en') {
    window.history.replaceState({ from: 'mail' }, '', `/ledger/rsvp${hash}`);
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    render(<StrictMode><PhantomLedgerModule /></StrictMode>);
  }

  function sentChoices(fetchMock: ReturnType<typeof stubApi>) {
    return fetchMock.mock.calls
      .filter(([url, options]) => url === '/api/invites/rsvp' && options?.method === 'POST')
      .map(([, options]) => JSON.parse(options?.body as string));
  }

  beforeEach(() => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  });

  afterEach(() => {
    sessionStorage.clear();
    startGoogleSignIn.mockReset();
    document.cookie = 'rsvp_login=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it('needs a Google sign-in first and keeps the link across it', async () => {
    const fetchMock = stubApi({ 'GET /api/me': respond(401, { error: 'unauthenticated' }) });
    open('#t=abc.def&a=yes');

    fireEvent.click(await screen.findByRole('button', { name: 'Sign in with Google' }));

    expect(document.cookie).toContain('rsvp_login=1');
    expect(startGoogleSignIn).toHaveBeenCalledOnce();
    expect(new URLSearchParams(sessionStorage.getItem('phantom-ledger.rsvp') ?? '').get('a')).toBe('yes');
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/invites/rsvp/lookup')).toBe(false);
  });

  it('picks the link up from the tab after signing in', async () => {
    sessionStorage.setItem('phantom-ledger.rsvp', 't=abc.def&a=no');
    const fetchMock = stubApi({
      'GET /api/me': respond(200, me),
      'POST /api/invites/rsvp/lookup': respond(200, invite),
      'POST /api/invites/rsvp': respond(200, { ...invite, going: false }),
    });
    open('');

    expect(await screen.findByText(en.rsvp.recordedNo)).toBeInTheDocument();
    expect(sentChoices(fetchMock)).toEqual([{ token: 'abc.def', going: false, onlyIfUnanswered: true }]);
    expect(sessionStorage.getItem('phantom-ledger.rsvp')).toBeNull();
  });

  it('refuses another Google account and offers to sign out', async () => {
    const fetchMock = stubApi({
      'GET /api/me': respond(200, { ...me, email: 'ben@example.com' }),
      'POST /api/invites/rsvp/lookup': respond(403, { error: 'This invitation belongs to another Google account.' }),
      'POST /api/logout': respond(204),
    });
    open('#t=abc.def&a=yes');

    expect(await screen.findByRole('heading', { name: 'Wrong account' })).toBeInTheDocument();
    expect(screen.getByText(/ben@example.com/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Use another account' }));

    expect(await screen.findByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument();
    expect(sentChoices(fetchMock)).toEqual([]);
  });

  it('locks every other page for a session that came from the mail link', async () => {
    window.history.replaceState(null, '', '/ledger');
    localStorage.setItem(LANG_STORAGE_KEY, 'en');
    const fetchMock = stubApi({ 'GET /api/me': respond(200, me) });
    render(<PhantomLedgerModule />);

    expect(await screen.findByRole('heading', { name: 'This sign-in is only for the invitation' })).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/me']);
  });

  it.each([
    { choice: 'yes', going: true, confirmation: en.rsvp.recordedYes },
    { choice: 'no', going: false, confirmation: en.rsvp.recordedNo },
  ])('automatically records $choice once and removes the mail choice', async ({ choice, going, confirmation }) => {
    const fetchMock = stubApi({
      'GET /api/me': respond(200, me),
      'POST /api/invites/rsvp/lookup': respond(200, { ...invite, mapUrl: 'https://example.com/court' }),
      'POST /api/invites/rsvp': respond(200, { ...invite, going }),
    });
    open(`#t=abc.def&a=${choice}&source=mail`);

    expect(await screen.findByText(confirmation)).toHaveAttribute('role', 'status');
    expect(document.body).not.toHaveTextContent(invite.name);
    expect(screen.getByRole('heading', { name: going ? 'Challenge accepted!' : 'Until next time!' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change my answer' })).toBeInTheDocument();
    expect(screen.getByText(/19:00–21:00/)).toBeInTheDocument();
    expect(screen.getByText(/Court A/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Google Maps' })).toHaveAttribute('href', 'https://example.com/court');
    expect(window.location.hash).toBe('#t=abc.def&source=mail');
    expect(window.history.state).toEqual({ from: 'mail' });

    fireEvent(document, new Event('visibilitychange'));
    expect(sentChoices(fetchMock)).toEqual([{ token: 'abc.def', going, onlyIfUnanswered: true }]);
  });

  it.each([
    { going: true, sentence: 'Quân tử nhất ngôn, hẹn cùng các hạ quyết chiến tại lôi đài.' },
    { going: false, sentence: 'Giang hồ còn dài, hẹn ngày tái ngộ luận anh hùng.' },
  ])('keeps the schedule separate from the short Vietnamese reply for going=$going', async ({ going, sentence }) => {
    stubApi({
      'GET /api/me': respond(200, me),
      'POST /api/invites/rsvp/lookup': respond(200, { ...invite, going, venue: 'Sân Đầm Sen' }),
    });
    open('#t=abc.def', 'vi');

    const change = await screen.findByRole('button', { name: 'Đổi ý' });
    expect(screen.getByRole('status').textContent).toBe(sentence);
    expect(screen.queryByText(/^Gửi /)).not.toBeInTheDocument();
    expect(screen.getByText('Phantom Troupe')).toBeInTheDocument();
    expect(screen.getByText('Sân Đầm Sen')).toBeInTheDocument();
    expect(screen.getByRole('time')).toHaveAttribute('datetime', invite.playDate);
    expect(screen.getByText('19:00–21:00')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    fireEvent.click(change);
    const question = screen.getByRole('group', { name: going ? 'Các hạ muốn cáo lui?' : 'Các hạ muốn tiếp chiêu?' });
    expect(within(question).getByRole('button', { name: 'Có' })).toBeInTheDocument();
    expect(within(question).getByRole('button', { name: 'Không' })).toBeInTheDocument();
    expect(screen.getByText('19:00–21:00')).toBeInTheDocument();
  });

  it('waits for a visible page and for the response before confirming', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    visibility.mockReturnValue('hidden');
    let resolveResponse!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { resolveResponse = resolve; });
    const fetchMock = stubApi({
      'GET /api/me': respond(200, me),
      'POST /api/invites/rsvp/lookup': respond(200, invite),
      'POST /api/invites/rsvp': () => pending,
    });
    open('#t=abc.def&a=yes');

    expect(await screen.findByText(/when this page is visible/)).toBeInTheDocument();
    fireEvent(document, new Event('visibilitychange'));
    expect(sentChoices(fetchMock)).toEqual([]);

    visibility.mockReturnValue('visible');
    fireEvent(document, new Event('visibilitychange'));
    fireEvent(document, new Event('visibilitychange'));
    expect(await screen.findByText('Recording your answer…')).toBeInTheDocument();
    expect(screen.queryByText(en.rsvp.recordedYes)).not.toBeInTheDocument();
    expect(window.location.hash).toBe('#t=abc.def&a=yes');
    expect(sentChoices(fetchMock)).toEqual([{ token: 'abc.def', going: true, onlyIfUnanswered: true }]);

    await act(async () => { resolveResponse(respond(200, { ...invite, going: true })); });
    expect(screen.getByText(en.rsvp.recordedYes)).toBeInTheDocument();
    expect(window.location.hash).toBe('#t=abc.def');
  });

  it.each([
    { choice: 'yes', going: true },
    { choice: 'yes', going: false },
    { choice: 'no', going: true },
    { choice: 'no', going: false },
  ])('opens the saved answer ($going) from a $choice link without reposting', async ({ choice, going }) => {
    const fetchMock = stubApi({
      'GET /api/me': respond(200, me),
      'POST /api/invites/rsvp/lookup': respond(200, { ...invite, going }),
    });
    open(`#t=abc.def&a=${choice}`);

    expect(await screen.findByText(going ? en.rsvp.recordedYes : en.rsvp.recordedNo)).toBeInTheDocument();
    await waitFor(() => expect(window.location.hash).toBe('#t=abc.def'));
    expect(sentChoices(fetchMock)).toEqual([]);
  });

  it('shows the opening status until lookup finishes and respects a reply from another tab', async () => {
    let resolveLookup!: () => void;
    const pending = new Promise<void>((resolve) => { resolveLookup = resolve; });
    const fetchMock = stubApi({
      'GET /api/me': respond(200, me),
      'POST /api/invites/rsvp/lookup': async () => { await pending; return respond(200, invite); },
      'POST /api/invites/rsvp': respond(200, { ...invite, going: false }),
    });
    open('#t=abc.def&a=yes', 'vi');
    expect(screen.getByRole('status')).toHaveTextContent('Đang mở thư…');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/invites/rsvp/lookup', expect.anything()));
    expect(screen.getByRole('status')).toHaveTextContent('Đang mở thư…');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    await act(async () => { resolveLookup(); });
    expect(await screen.findByRole('heading', { name: 'Hậu hội hữu kỳ' })).toBeInTheDocument();
    expect(sentChoices(fetchMock)).toEqual([{ token: 'abc.def', going: true, onlyIfUnanswered: true }]);
  });

  it('reports a failed submission and only retries the same choice on request', async () => {
    const submit = vi.fn()
      .mockImplementationOnce(() => respond(500, { error: 'Try when the court opens' }))
      .mockImplementationOnce(() => respond(200, { ...invite, going: false }));
    const fetchMock = stubApi({
      'GET /api/me': respond(200, me),
      'POST /api/invites/rsvp/lookup': respond(200, invite),
      'POST /api/invites/rsvp': submit,
    });
    open('#t=abc.def&a=no');

    expect(await screen.findByRole('alert')).toHaveTextContent('Try when the court opens');
    expect(screen.queryByText(en.rsvp.recordedNo)).not.toBeInTheDocument();
    expect(window.location.hash).toBe('#t=abc.def&a=no');
    fireEvent(document, new Event('visibilitychange'));
    expect(sentChoices(fetchMock)).toEqual([{ token: 'abc.def', going: false, onlyIfUnanswered: true }]);

    fireEvent.click(screen.getByRole('button', { name: 'Retry: not going' }));
    expect(await screen.findByText(en.rsvp.recordedNo)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(window.location.hash).toBe('#t=abc.def');
    expect(sentChoices(fetchMock)).toEqual([
      { token: 'abc.def', going: false, onlyIfUnanswered: true },
      { token: 'abc.def', going: false, onlyIfUnanswered: true },
    ]);
  });

  it.each([
    { going: true, recorded: en.rsvp.recordedYes },
    { going: false, recorded: en.rsvp.recordedNo },
  ])('changes a stored $going answer only after confirming the opposite choice', async ({ going, recorded }) => {
    const fetchMock = stubApi({
      'GET /api/me': respond(200, me),
      'POST /api/invites/rsvp/lookup': respond(200, { ...invite, going }),
      'POST /api/invites/rsvp': respond(200, { ...invite, going: !going }),
    });
    open('#t=abc.def');

    expect(await screen.findByText(recorded)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Change my answer' }));
    expect(screen.getByText(recorded)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: going ? en.rsvp.acceptedTitle : en.rsvp.declinedTitle })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change my answer' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: going ? en.rsvp.switchToNo : en.rsvp.switchToYes })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(screen.getByText(recorded)).toBeInTheDocument();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(sentChoices(fetchMock)).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Change my answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(await screen.findByRole('heading', { name: going ? 'Until next time!' : 'Challenge accepted!' })).toBeInTheDocument();
    expect(screen.getByText(going ? en.rsvp.recordedNo : en.rsvp.recordedYes)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change my answer' })).toBeInTheDocument();
    expect(sentChoices(fetchMock)).toEqual([{ token: 'abc.def', going: !going, onlyIfUnanswered: false }]);
  });

  it('keeps the saved reply visible if a change fails and switches after retrying', async () => {
    const submit = vi.fn()
      .mockImplementationOnce(() => respond(500, { error: 'Try later' }))
      .mockImplementationOnce(() => respond(200, { ...invite, going: false }));
    const fetchMock = stubApi({
      'GET /api/me': respond(200, me),
      'POST /api/invites/rsvp/lookup': respond(200, { ...invite, going: true }),
      'POST /api/invites/rsvp': submit,
    });
    open('#t=abc.def');

    fireEvent.click(await screen.findByRole('button', { name: 'Change my answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Try later');
    expect(screen.getByText(en.rsvp.recordedYes)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry: not going' }));
    expect(await screen.findByText(en.rsvp.recordedNo)).toBeInTheDocument();
    expect(sentChoices(fetchMock).map(({ going }) => going)).toEqual([false, false]);
  });

  it('shows both choices without a mail choice or a stored answer', async () => {
    const fetchMock = stubApi({
      'GET /api/me': respond(200, me),
      'POST /api/invites/rsvp/lookup': respond(200, invite),
    });
    open('#t=abc.def');

    expect(await screen.findByRole('button', { name: "I'm going" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "I'm not going" })).toBeInTheDocument();
    expect(screen.getByText(en.rsvp.confirm)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(invite.name);
    expect(sentChoices(fetchMock)).toEqual([]);
  });

  it('has no top bar', async () => {
    stubApi({ 'GET /api/me': respond(200, me), 'POST /api/invites/rsvp/lookup': respond(200, invite) });
    open('#t=abc.def');

    await screen.findByRole('button', { name: "I'm going" });
    expect(screen.queryByRole('link', { name: /Home/ })).not.toBeInTheDocument();
  });

  it.each([
    [404, 'This invitation link does not work. Open it from the latest mail.'],
    [410, 'This session has passed or been moved. Open the link in the latest mail.'],
  ])('explains a link that returns %i', async (status, message) => {
    const fetchMock = stubApi({
      'GET /api/me': respond(200, me),
      'POST /api/invites/rsvp/lookup': respond(status, { error: 'link no longer works' }),
    });
    open('#t=abc.def&a=yes');

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "I'm going" })).not.toBeInTheDocument();
    expect(sentChoices(fetchMock)).toEqual([]);
  });
});
