import { getMyLedger } from './api';
import { AdminLedger } from './AdminLedger';
import { Hero } from './Chrome';
import { useLoad } from './hooks';
import { Loaded } from './Loaded';
import { MyLedger, Unlinked } from './MyLedger';

export function Ledger({ email, topBarSlot }: { email: string; topBarSlot?: HTMLElement | null }) {
  const { load, reload, refresh } = useLoad(getMyLedger);

  if (load.status === 'ready' && load.data.admin) {
    return <AdminLedger mine={load.data.member} refreshMine={refresh} topBarSlot={topBarSlot} />;
  }

  return (
    <>
      <Hero />
      <Loaded load={load} onRetry={reload}>
        {(ledger) => ledger.member ? <MyLedger mine={ledger.member} /> : <Unlinked email={email} />}
      </Loaded>
    </>
  );
}
