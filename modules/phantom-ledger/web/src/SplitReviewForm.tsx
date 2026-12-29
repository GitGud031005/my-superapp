import { Button } from '@superapp/p5r-ds';
import { useCallback, type ComponentProps } from 'react';
import { ApiError, getSplitReview } from './api';
import { GroupDebtForm } from './GroupDebtForm';
import { useLoad } from './hooks';
import { useT } from './i18nContext';
import { Loaded } from './Loaded';

type Props = Pick<ComponentProps<typeof GroupDebtForm>, 'members' | 'onSaved' | 'onCancel'> & { date?: string };

export function SplitReviewForm({ date, ...props }: Props) {
  const t = useT();
  const { load, reload } = useLoad(useCallback(() => getSplitReview(date), [date]));
  const status = load.status === 'error' && load.error instanceof ApiError ? load.error.status : null;
  if (status === 409 || status === 404 || (load.status === 'ready' && load.data.recorded)) {
    return (
      <div className="phantom-ledger__stack">
        <p role="status">{status === 409 ? t.split.early : status === 404 ? t.split.missing : t.split.recorded}</p>
        <div><Button variant="light" onClick={props.onCancel}>{t.close}</Button></div>
      </div>
    );
  }
  return <Loaded load={load} onRetry={reload}>{(split) => <GroupDebtForm {...props} split={split} />}</Loaded>;
}
