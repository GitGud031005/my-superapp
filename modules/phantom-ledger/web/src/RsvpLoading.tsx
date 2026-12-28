import './letter/loading.css';

// Keep the shell fallback independent of the lazy Ledger bundle and its language provider.
export function RsvpFallback() {
  return (
    <div className="phantom-ledger__rsvp" lang="vi">
      <RsvpLoading message="Đang mở thư…" />
    </div>
  );
}

// Session, lookup and submission mount separately. Keep the envelope on the same
// point of its motion cycle when one request gives way to the next.
function syncEnvelope(node: HTMLDivElement | null) {
  if (!node?.getAnimations) return;
  for (const animation of node.getAnimations({ subtree: true })) {
    animation.startTime = 0;
  }
}

export function RsvpLoading({ message }: { message: string }) {
  return (
    <div className="phantom-ledger__opening" ref={syncEnvelope} role="status">
      <span className="phantom-ledger__envelope" aria-hidden="true" />
      {message}
    </div>
  );
}
