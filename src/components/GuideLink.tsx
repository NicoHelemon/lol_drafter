import { Icon } from './Visual';
import ExternalArrow from './ExternalArrow';
export default function GuideLink({article}: {article?: string}) {
  return (
    <a
      className="guide-link"
      href={article ? '/guide#' + article : '/guide'}
      target="_blank"
      rel="noopener noreferrer"
      data-hint="Open the visual user guide in a new tab"
    >
      <Icon name="guide" />
      <span className="guide-label">
        User guide <ExternalArrow />
      </span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
