import {localOffer} from '../domain/swapActions';
import { useEffect, useState } from 'react';
import type { Picker } from '../App';
import RoomCatalogue from '../components/RoomCatalogue';
import DraftPage from '../pages/DraftPage';
import { selectLobbyMode } from '../domain/progression';
import { initialState } from '../data/provider';
import { ROLES, type Room, type State, type Role } from '../domain/types';
import { setRolePool, rolePool, reconcileRolePools } from '../domain/rolePools';
import { moveDraftPick } from '../domain/pickSwaps';
import { exchangeLiveRoles } from '../domain/roleSwaps';
import { copyDraftState } from '../domain/stateCopy';
import { controlLocalDraft, trackDraft } from '../domain/draftHistory';
import { Icon } from './Icon';

const uid = 'practice';
const initialSupport = ['412', '89', '117', '40', '201'];
function example(): Room {
  const state = selectLobbyMode(initialState(uid, 'You'), 'open');
  state.phase = 'live';
  state.lineups = { enemy: { Support: { id: 'support', name: 'Iris', rank: null, main_role: 'Support' } } };
  state.picks.ally = ['58', '64', '103', '202', '117'].map((championId, i) => ({
    championId,
    role: ROLES[i],
  }));
  state.picks.enemy = ['122', '59', '84', '51'].map((championId, i) => ({ championId, role: ROLES[i] }));
  state.rolePools = {
    ally: { Top: ['58', '164', '126'], Mid: ['103', '61', '127'], Support: ['117', '40', '89'] },
    enemy: {
      Top: ['122', '24', '86'],
      Jungle: ['59', '104', '254'],
      Mid: ['84', '517', '238'],
      ADC: ['51', '222', '42'],
      Support: [...initialSupport],
    },
  };
  return { id: uid, slug: uid, name: 'Practice', host_id: uid, version: 0, state };
}

// Keep all writes, preference changes and history in this mount. No Room client or saved account.
export default function Practice() {
  const [room, setRoom] = useState(example),
    [picker, setPicker] = useState<Picker | null>(null),
    [error, fail] = useState(''),
    [round, reset] = useState(0);
  const s = room.state;
  const picked = s.picks.enemy.some((p) => p.role === 'Support' && p.championId === '897');
  const pool = rolePool(s, 'enemy', 'Support');
  const unchanged = pool.length === initialSupport.length && initialSupport.every((id) => pool.includes(id));
  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') {
        location.hash = 'pick';
        return;
      }
      if (!e.ctrlKey && !e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      e.preventDefault();
      const redo = key === 'y' || e.shiftKey;
      if (redo ? room.redo_count : room.undo_count) setRoom(controlLocalDraft(room, redo ? 'redo' : 'undo'));
    }
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  }, [room]);
  async function commit(write: () => Promise<Room>) {
    try {
      setRoom(await write());
      fail('');
      return true;
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Could not update practice board.');
      return false;
    }
  }
  async function change(edit: (state: State) => State) {
    await commit(async () => trackDraft(room, edit(copyDraftState(s))));
  }
  function join(role: Role | null) {
    void change((next) => {
      next.players[0].pool = role ? [...rolePool(s, 'ally', role)] : [];
      next.players[0].role = role;
      return reconcileRolePools(s, next);
    });
  }
  return (
    <div className="app compact practice">
      <header>
        <strong>Practice</strong>
        <span>Fictional data</span>
        <span className="practice-prompt" role="status">
          {picked ? (
            unchanged ? (
              <>
                <Icon name="check" /> K’Sante picked. Support pool unchanged.
              </>
            ) : (
              'K’Sante picked. Support pool edited.'
            )
          ) : (
            'Try K’Sante as enemy Support'
          )}
        </span>
        <button
          onClick={() => {
            setRoom(example());
            fail('');
            reset(round + 1);
          }}
        >
          Reset
        </button>
        <a href="#pick">Exit practice</a>
      </header>
      {error && !picker && <div role="alert">{error}</div>}
      <main>
        <DraftPage
          key={round}
          persistPreferences={false}
          version={room.version}
          state={s}
          uid={uid}
          hostId={uid}
          host
          busy={false}
          tools={null}
          screenshot={null}
          change={change}
          setPicker={setPicker}
          onHistory={(action) => setRoom(controlLocalDraft(room, action))}
          undoCount={room.undo_count ?? 0}
          redoCount={room.redo_count ?? 0}
          onOffer={offer=>setRoom(localOffer(room,uid,offer))}
          onMove={(team, from, to) => change((next) => moveDraftPick(next, team, from, to))}
          onRoleMove={(to) => change((next) => exchangeLiveRoles(next, next.players[0].role!, to))}
          onObserve={() => join(null)}
          claimRole={join}
        />
      </main>
      {picker && (
        <RoomCatalogue
          picker={picker}
          room={room}
          uid={uid}
          pendingRoles={new Set()}
          busy={false}
          error={error}
          setPicker={setPicker}
          commit={commit}
          saveRoom={async (before, next) => trackDraft(before, next)}
          setCandidates={async (before, team, role, pool) =>
            trackDraft(before, setRolePool(before.state, team, role, pool))
          }
        />
      )}
    </div>
  );
}
