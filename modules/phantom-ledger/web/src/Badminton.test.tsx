import { fireEvent, render, screen, within } from '@testing-library/react';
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
    window.history.replaceState(null, '', `/ledger/rsvp${hash}`);
    localStorage.setItem(LANG_STORAGE_KEY, 'en');
    render(<PhantomLedgerModule />);
  }

  it('records nothing until a button is pressed, and never asks to sign in', async () => {
    const fetchMock = stubApi({
      'POST /api/invites/rsvp/lookup': respond(200, invite),
      'POST /api/invites/rsvp': respond(200, { ...invite, going: true }),
    });
    open('#t=abc.def&a=yes');

    const yes = await screen.findByRole('button', { name: "I'm going" });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/invites/rsvp/lookup']);

    fireEvent.click(yes);

    expect(await screen.findByText(/Saved: you are going/)).toBeInTheDocument();
    expect(bodyOf(fetchMock, '/api/invites/rsvp')).toEqual({ token: 'abc.def', going: true });
  });

  it('highlights the choice clicked in the mail even when it differs from the stored answer', async () => {
    stubApi({ 'POST /api/invites/rsvp/lookup': respond(200, { ...invite, going: false }) });
    open('#t=abc.def&a=yes');

    expect(await screen.findByRole('button', { name: "I'm going" })).toHaveClass('p5r-btn--primary');
    expect(screen.getByRole('button', { name: "I'm not going" })).toHaveAttribute('aria-pressed', 'true');
  });

  it('explains a link that no longer works', async () => {
    stubApi({ 'POST /api/invites/rsvp/lookup': respond(410, { error: 'passed' }) });
    open('#t=abc.def&a=yes');

    expect(await screen.findByText(/This session has passed or been moved/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "I'm going" })).not.toBeInTheDocument();
  });
});
