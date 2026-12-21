import type { Dataset } from '../domain/types';
import BoardPopover from './BoardPopover';
import { Icon } from './Visual';

export const dateFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Zurich',
});

export default function DatasetInfo({ dataset, days }: { dataset: Dataset; days?: number | string }) {
  const date = new Date(dataset.importedAt);
  const windowDays = days ?? dataset.context?.windowDays;
  const short = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/Zurich' });
  const scope = [
    dataset.tier,
    dataset.context?.region?.toString().replace(/^global$/i, 'Global'),
    windowDays ? windowDays + ' days' : dataset.patch,
  ].filter(Boolean);
  return (
    <BoardPopover
      className="snapshot-info"
      title="Dataset details"
      label={
        <>
          <span className="sr-only">Dataset details</span>
          <span className="snapshot-scope">
            {scope.map((text, i) => (
              <span key={i}>{text}</span>
            ))}
            <span>{short}</span>
          </span>
          <Icon name="info" size={14} />
        </>
      }
    >
      <strong>{dataset.source}</strong>
      <div>{scope.join(' / ')}</div>
      <div>
        Collected <time dateTime={dataset.importedAt}>{dateFormat.format(date)}</time> (Zurich time)
      </div>
    </BoardPopover>
  );
}
