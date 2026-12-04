import { Button, RansomTitle } from '@superapp/p5r-ds';
import { Scribble, Splatter, Star, Tape } from './Decor';
import { useT } from './i18nContext';
import { LangToggle } from './LangToggle';

export function Backdrop() {
  return (
    <div className="phantom-ledger__backdrop" aria-hidden="true">
      <div className="phantom-ledger__rings" />
      <div className="phantom-ledger__rays" />
      <Splatter className="phantom-ledger__corner phantom-ledger__corner--bottom-start" />
      <Star points={5} className="phantom-ledger__corner phantom-ledger__corner--top-end" />
      <Star points={4} className="phantom-ledger__corner phantom-ledger__corner--bottom-end" />
      <Scribble className="phantom-ledger__corner phantom-ledger__corner--mid-start" />
      <div className="phantom-ledger__side-motif phantom-ledger__side-motif--start">
        <Star points={4} className="phantom-ledger__side-spark" />
      </div>
      <div className="phantom-ledger__side-motif phantom-ledger__side-motif--end">
        <Star points={4} className="phantom-ledger__side-spark" />
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <header className="phantom-ledger__hero">
      <Splatter className="phantom-ledger__hero-splat" />
      <Star points={5} className="phantom-ledger__hero-star phantom-ledger__hero-star--a" />
      <Star points={4} className="phantom-ledger__hero-star phantom-ledger__hero-star--b" />
      <Star points={4} className="phantom-ledger__hero-star phantom-ledger__hero-star--c" />
      <div className="phantom-ledger__hero-slab">
        <div className="phantom-ledger__title">
          <RansomTitle as="h1" text="Phantom Ledger" skin="logo" fit maxSize={68} />
        </div>
      </div>
      <Tape className="phantom-ledger__tape phantom-ledger__tape--a" />
      <Tape className="phantom-ledger__tape phantom-ledger__tape--b" />
    </header>
  );
}

export function TopBar({ name, onSignOut, actionsRef }: { name?: string; onSignOut?: () => void; actionsRef?: (node: HTMLElement | null) => void }) {
  const t = useT();
  return (
    <div className="phantom-ledger__topbar">
      <div className="phantom-ledger__topbar-inner">
        <a className="phantom-ledger__back" href="/">
          <span>{t.backToHome}</span>
        </a>
        <div className="phantom-ledger__tools">
          <div className="phantom-ledger__topbar-actions" ref={actionsRef} />
          <LangToggle />
        </div>
        {name ? (
          <div className="phantom-ledger__account">
            <p className="phantom-ledger__signed-in">
              <span>{t.session.signedInAs}</span>
              <strong>{name}</strong>
            </p>
            <Button variant="dark" size="sm" className="phantom-ledger__sign-out" onClick={onSignOut}>
              {t.session.signOut}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
