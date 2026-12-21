import { useState } from 'react';
import type { Role, RoleCatalogue } from '../../domain/types';
import { roleName } from '../../domain/roles';
import ChampionCatalogue, { CatalogueDialog } from '../ChampionCatalogue';
import { Icon, RolePic } from './UI';

export default function Catalogue({
  catalogue,
  initial,
  blocked,
  role,
  side,
  close,
  apply,
}: {
  catalogue?: RoleCatalogue;
  initial: string[];
  blocked: Set<string>;
  role?: Role;
  side?: string;
  close: () => void;
  apply: (ids: string[]) => void;
}) {
  const [draft, set] = useState(initial);
  const toggle = (id: string) =>
    set((ids) => (ids.includes(id) ? ids.filter((c) => c !== id) : [...ids, id]));
  return (
    <CatalogueDialog
      title={
        role ? (
          <>
            <RolePic role={role} />
            {side === 'ally' ? 'Ally' : 'Enemy'} {roleName(role)} candidates
          </>
        ) : (
          <>
            <Icon name="ban" />
            Choose bans
          </>
        )
      }
      label={role ? 'Choose ' + side + ' candidate' : 'Choose analysis ban'}
      close={close}
      dismiss={role ? 'Close candidate selector' : 'Close champion selector'}
      footer={
        <>
          <small>
            {role ? 'Click a portrait on the board to select a pick.' : 'Bans apply to both teams.'}
          </small>
          <button onClick={close}>Cancel</button>
          <button
            className="cc-apply"
            onClick={() => {
              apply(draft);
              close();
            }}
          >
            Apply
          </button>
        </>
      }
    >
      <ChampionCatalogue
        catalogue={catalogue}
        initialRole={role}
        selected={draft}
        blocked={blocked}
        selectionLabel={role ? 'Candidates' : 'Bans'}
        limit={role ? undefined : 10}
        onChoose={toggle}
        onRemove={toggle}
      />
    </CatalogueDialog>
  );
}
