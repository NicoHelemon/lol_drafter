import { useProjection, type View } from '../projection/useProjection';
import BanSuggestions, { useBanChoice } from './BanSuggestions';
import { useEffect } from 'react';
import type { Picker } from '../App';
import type { Room, Role } from '../domain/types';
import { directPick, rolePool } from '../domain/rolePools';
import { roleName } from '../domain/roles';
import { canSelectPick } from '../domain/pickPermissions';
import { canPick, canBan, chooseBan } from '../domain/progression';
import { record } from '../domain/state';
import type { saveRoom as save, setCandidates as setPool } from '../lib/rooms';
import { names } from './Champions';
import { Icon, roles } from './Visual';
import ChampionCatalogue, { CatalogueDialog } from './ChampionCatalogue';

// Unmounting the strip on search or a new action clears touch confirmation.
function CatalogueBans({
  view,
  replacing,
  disabled,
  onSelect,
}: {
  view?: View;
  replacing?: string;
  disabled: boolean;
  onSelect: (id: string) => void;
}) {
  const choice = useBanChoice(view, onSelect);
  return <BanSuggestions {...{ view, replacing, disabled, choice }} />;
}

export default function RoomCatalogue({
  picker: p,
  view,
  room,
  uid,
  pendingRoles,
  busy,
  error,
  setPicker,
  saveRoom,
  setCandidates,
  commit,
}: {
  picker: Picker;
  view?: View;
  room: Room;
  uid: string;
  pendingRoles: Set<Role>;
  busy: boolean;
  error: string;
  setPicker: (next: Picker | null) => void;
  saveRoom: typeof save;
  setCandidates: typeof setPool;
  commit: (write: () => Promise<Room>) => Promise<boolean>;
}) {
  const { state: s } = room,
    host = room.host_id === uid,
    team = p.team,
    side = team === 'ally' ? 'Ally' : 'Enemy';
  const role = 'role' in p ? p.role : undefined;
  const current = role ? s.picks[team].find((c) => c.role === role)?.championId : undefined;
  const picked = new Set([...s.picks.ally, ...s.picks.enemy].map((c) => c.championId));
  const rankedBans = p.kind === 'bans' && s.draftMode === 'ranked' && !s.openDraft;
  const banned = new Set(
    (rankedBans ? s.bans[team] : [...s.bans.ally, ...s.bans.enemy]).filter((c): c is string => !!c),
  );
  const blocked = new Set([...picked, ...banned]);
  const selected =
    p.kind === 'candidates'
      ? rolePool(s, team, p.role)
      : p.kind === 'pick'
        ? current
          ? [current]
          : []
        : p.kind === 'bans'
          ? s.bans[team].filter((c): c is string => !!c)
          : [];
  const pending = team === 'ally' && role !== undefined && pendingRoles.has(role);
  const changed = p.kind === 'pick' && (current ?? null) !== p.expected;
  const banChanged = p.kind === 'bans' && p.target && s.bans[team][p.target.slot] !== p.target.id;
  const slot =
    p.kind === 'ban' ? p.slot : p.kind === 'bans' ? (p.target?.slot ?? s.bans[team].indexOf(null)) : -1;
  const locked =
    p.kind === 'pick'
      ? s.phase !== 'live' || !canPick(s, team, current) || !canSelectPick(s, uid, host, team, p.role)
      : p.kind !== 'candidates' && !canBan(s, team, slot);
  const notice = banChanged
    ? 'This ban changed. Reopen the selector.'
    : changed
      ? 'This pick changed. Reopen the selector.'
      : pending
        ? 'Swap pending'
        : locked
          ? 'This turn is locked.'
          : error;
  const disabled = busy || pending || locked || changed || !!banChanged;
  const close = () => setPicker(null);
  const alliedBan = team === 'ally' && (p.kind === 'ban' || p.kind === 'bans');
  const replacing =
    alliedBan && p.kind === 'bans' && s.openDraft && !banChanged ? (p.target?.id ?? undefined) : undefined;
  // A replacement has a different reference, including when the current draft
  // is impossible. Keep the live board's projection and caches untouched.
  const replacement = useProjection(replacing ? s : undefined, replacing);
  useEffect(() => {
    // A successful first ban changes its target before the next free slot is selected.
    // Only close a continuous Open session once no free slots remain.
    if (!busy && s.openDraft && p.kind === 'bans' && !p.target && slot < 0) setPicker(null);
  }, [p, busy, s.openDraft, slot, setPicker]);

  async function choose(id: string) {
    if (disabled) return false;
    if (p.kind === 'candidates') {
      const next = selected.includes(id) ? selected.filter((c) => c !== id) : [...selected, id];
      return commit(() => setCandidates(room, team, p.role, next));
    }
    if (p.kind === 'pick') {
      if (current === id) {
        close();
        return true;
      }
      if (blocked.has(id)) return false;
      const ok = await commit(() =>
        saveRoom(room, directPick(s, team, p.role, id, uid, host, pending, p.expected)),
      );
      if (ok) close();
      return ok;
    }
    if (slot < 0 || blocked.has(id)) return false;
    const ok = await commit(() =>
      saveRoom(room, record(chooseBan(s, team, slot, id), 'Banned ' + names[id])),
    );
    if (ok) {
      if (p.kind === 'ban') close();
      else if (p.target) setPicker({ kind: 'bans', team });
    }
    return ok;
  }
  async function remove(id: string) {
    if (disabled) return;
    if (p.kind === 'candidates') return void choose(id);
    if (p.kind === 'bans') {
      const ok = await commit(() => saveRoom(room, chooseBan(s, team, s.bans[team].indexOf(id), null)));
      if (ok && p.target) setPicker({ kind: 'bans', team });
    }
  }
  const title =
    p.kind === 'candidates'
      ? side + ' ' + roleName(p.role) + ' candidates'
      : p.kind === 'pick'
        ? side + ' ' + roleName(p.role) + (current ? ' / Replace ' + names[current] : ' / Choose champion')
        : p.kind === 'ban'
          ? 'Choose ban'
          : p.target?.id
            ? 'Replace ' + names[p.target.id] + ' ban'
            : side + ' bans (' + selected.length + '/5)';
  const single = p.kind === 'pick' || p.kind === 'ban';
  if (p.kind === 'pick' && current) blocked.delete(current);
  return (
    <CatalogueDialog
      title={
        <>
          {role ? <img src={roles[role]} alt="" /> : <Icon name="ban" />}
          {title}
        </>
      }
      label={p.kind === 'candidates' ? 'Edit candidates' : p.kind === 'pick' ? title : 'Choose champion'}
      close={close}
      footer={
        <>
          {notice ? (
            <small role="alert">{notice}</small>
          ) : p.kind === 'pick' ? (
            <small>Pick immediately without adding to the pool.</small>
          ) : null}
          <button onClick={close}>{single ? 'Cancel' : 'Done'}</button>
        </>
      }
    >
      <ChampionCatalogue
        beforeGrid={
          alliedBan &&
          !locked &&
          !banChanged &&
          slot >= 0 && (
            <CatalogueBans
              key={[room.version, s.draftMode, s.draftStep, slot, replacing].join(':')}
              view={replacing ? replacement : view}
              replacing={replacing}
              disabled={disabled}
              onSelect={(id) => void choose(id)}
            />
          )
        }
        catalogue={s.roleCatalogue}
        initialRole={role}
        selected={selected}
        current={current}
        selectionLabel={
          p.kind === 'pick'
            ? 'Current pick'
            : p.kind === 'candidates'
              ? 'Pool'
              : p.kind === 'bans'
                ? 'Bans'
                : undefined
        }
        removeSuffix={p.kind === 'candidates' ? ' from pool' : ' from bans'}
        limit={p.kind === 'bans' && !p.target ? 5 : undefined}
        onRemove={single ? undefined : remove}
        single={single}
        disabled={disabled}
        blocked={p.kind === 'candidates' ? undefined : blocked}
        status={(id) => (banned.has(id) ? 'Banned' : picked.has(id) ? 'Picked' : undefined)}
        onChoose={choose}
      />
    </CatalogueDialog>
  );
}
