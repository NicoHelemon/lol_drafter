import { useState } from "react";
import { champions, byId } from "../data/provider";
export const names = Object.fromEntries(champions.map((c) => [c.id, c.name]));
export function Portrait({ id }: { id: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <span aria-hidden="true" className="portrait fallback">
      {(names[id] ?? "?").slice(0, 2)}
    </span>
  ) : (
    <img
      className="portrait"
      alt=""
      src={byId[id]?.portrait}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
