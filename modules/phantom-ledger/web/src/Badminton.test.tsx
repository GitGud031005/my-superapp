import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Invites, Rsvp } from './api';
import { BadmintonInvites } from './BadmintonInvites';
import { LANG_STORAGE_KEY } from './I18nProvider';
import PhantomLedgerModule from './index';
import { respond, stubApi } from './testApi';
import { renderIn, stubResizeObserver } from './testUtils';

beforeEach(stubResizeObserver);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

const invites: Invites = {
  configured: true,
  schedule: { enabled: false, playDay: 6, startTime: '19:00', endTime: '21:00', venue: '', mapUrl: '', sendDay: 4 },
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
    fireEvent.click(screen.getByRole('button', { name: 'Save schedule' }));

    expect(await screen.findByText('Schedule saved')).toBeInTheDocument();
    expect(bodyOf(fetchMock, '/api/ledger/admin/badminton/schedule')).toEqual({ ...invites.schedule, enabled: true, venue: 'Court A' });
  });
});

describe('invitation link', () => {
  function open(hash: string) {
    window.history.replaceState({ from: 'mail' }, '', `/ledger/rsvp${hash}`);
    localStorage.setItem(LANG_STORAGE_KEY, 'en');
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

  it.each([
    { choice: 'yes', going: true, confirmation: 'Recorded: going.', change: 'Switch to not going' },
    { choice: 'no', going: false, confirmation: 'Recorded: not going.', change: 'Switch to going' },
  ])('automatically records $choice once and removes the mail choice', async ({ choice, going, confirmation, change }) => {
    const fetchMock = stubApi({
      'POST /api/invites/rsvp/lookup': respond(200, { ...invite, going: !going, mapUrl: 'https://example.com/court' }),
      'POST /api/invites/rsvp': respond(200, { ...invite, going }),
    });
    open(`#t=abc.def&a=${choice}&source=mail`);

    expect(await screen.findByText(confirmation)).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('button', { name: "I'm going" })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "I'm not going" })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: change })).toHaveClass('p5r-btn--sm');
    expect(screen.getByText(/19:00–21:00/)).toBeInTheDocument();
    expect(screen.getByText(/Court A/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Google Maps' })).toHaveAttribute('href', 'https://example.com/court');
    expect(window.location.hash).toBe('#t=abc.def&source=mail');
    expect(window.history.state).toEqual({ from: 'mail' });

    fireEvent(document, new Event('visibilitychange'));
    expect(sentChoices(fetchMock)).toEqual([{ token: 'abc.def', going }]);
  });

  it('waits for a visible page and for the response before confirming', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    visibility.mockReturnValue('hidden');
    let resolveResponse!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { resolveResponse = resolve; });
    const fetchMock = stubApi({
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
    expect(screen.getByText('Recording your answer…')).toBeInTheDocument();
    expect(screen.queryByText('Recorded: going.')).not.toBeInTheDocument();
    expect(window.location.hash).toBe('#t=abc.def&a=yes');
    expect(sentChoices(fetchMock)).toEqual([{ token: 'abc.def', going: true }]);

    await act(async () => { resolveResponse(respond(200, { ...invite, going: true })); });
    expect(screen.getByText('Recorded: going.')).toBeInTheDocument();
    expect(window.location.hash).toBe('#t=abc.def');
  });

  it('confirms a matching stored answer without posting it again', async () => {
    const fetchMock = stubApi({ 'POST /api/invites/rsvp/lookup': respond(200, { ...invite, going: false }) });
    open('#t=abc.def&a=no');

    expect(await screen.findByText('Recorded: not going.')).toBeInTheDocument();
    expect(sentChoices(fetchMock)).toEqual([]);
    expect(window.location.hash).toBe('#t=abc.def');
  });

  it('reports a failed submission and only retries the same choice on request', async () => {
    const submit = vi.fn()
      .mockImplementationOnce(() => respond(500, { error: 'Try when the court opens' }))
      .mockImplementationOnce(() => respond(200, { ...invite, going: false }));
    const fetchMock = stubApi({
      'POST /api/invites/rsvp/lookup': respond(200, invite),
      'POST /api/invites/rsvp': submit,
    });
    open('#t=abc.def&a=no');

    expect(await screen.findByRole('alert')).toHaveTextContent('Try when the court opens');
    expect(screen.queryByText('Recorded: not going.')).not.toBeInTheDocument();
    expect(window.location.hash).toBe('#t=abc.def&a=no');
    fireEvent(document, new Event('visibilitychange'));
    expect(sentChoices(fetchMock)).toEqual([{ token: 'abc.def', going: false }]);

    fireEvent.click(screen.getByRole('button', { name: 'Retry: not going' }));
    expect(await screen.findByText('Recorded: not going.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(window.location.hash).toBe('#t=abc.def');
    expect(sentChoices(fetchMock)).toEqual([
      { token: 'abc.def', going: false },
      { token: 'abc.def', going: false },
    ]);
  });

  it.each([
    { going: true, recorded: 'Recorded: going.', switchTo: 'Switch to not going', changed: 'Recorded: not going.' },
    { going: false, recorded: 'Recorded: not going.', switchTo: 'Switch to going', changed: 'Recorded: going.' },
  ])('shows a stored $going without a mail choice and allows one switch', async ({ going, recorded, switchTo, changed }) => {
    const fetchMock = stubApi({
      'POST /api/invites/rsvp/lookup': respond(200, { ...invite, going }),
      'POST /api/invites/rsvp': respond(200, { ...invite, going: !going }),
    });
    open('#t=abc.def');

    expect(await screen.findByText(recorded)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "I'm going" })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "I'm not going" })).not.toBeInTheDocument();
    expect(sentChoices(fetchMock)).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: switchTo }));
    expect(await screen.findByText(changed)).toBeInTheDocument();
    expect(window.location.hash).toBe('#t=abc.def');
    expect(sentChoices(fetchMock)).toEqual([{ token: 'abc.def', going: !going }]);
  });

  it('shows both choices without a mail choice or a stored answer', async () => {
    const fetchMock = stubApi({ 'POST /api/invites/rsvp/lookup': respond(200, invite) });
    open('#t=abc.def');

    expect(await screen.findByRole('button', { name: "I'm going" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "I'm not going" })).toBeInTheDocument();
    expect(sentChoices(fetchMock)).toEqual([]);
  });

  it.each([
    [404, 'This invitation link does not work. Open it from the latest mail.'],
    [410, 'This session has passed or been moved. Open the link in the latest mail.'],
  ])('explains a link that returns %i', async (status, message) => {
    const fetchMock = stubApi({ 'POST /api/invites/rsvp/lookup': respond(status, { error: 'link no longer works' }) });
    open('#t=abc.def&a=yes');

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "I'm going" })).not.toBeInTheDocument();
    expect(sentChoices(fetchMock)).toEqual([]);
  });
});
