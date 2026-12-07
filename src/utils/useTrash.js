import { useEffect, useRef } from 'react';
import SFX from './sfx';

/* Undo-safe removal for any list of items with an `id`.
   Revokes object URLs only when the undo window truly expires. */
export function useTrash(items, setItems, notify, dismissToast, restoredMsg = 'Restored to the tray.') {
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const stashRef = useRef(null);
  const undoId = useRef(null);

  const purgeSpecific = (stash) => {
    if (stashRef.current === stash) stashRef.current = null;
    stash.items.forEach(({ item }) => { if (item.url) URL.revokeObjectURL(item.url); });
  };

  const remove = (ids, label) => {
    const idSet = new Set(ids);
    const removed = [];
    itemsRef.current.forEach((item, index) => {
      if (idSet.has(item.id)) removed.push({ item, index });
    });
    if (!removed.length) return [];

    if (undoId.current) { dismissToast(undoId.current); undoId.current = null; }
    if (stashRef.current) purgeSpecific(stashRef.current);

    const stash = { items: removed };
    stashRef.current = stash;
    setItems((prev) => prev.filter((im) => !idSet.has(im.id)));
    SFX.remove();

    undoId.current = notify('info', label, {
      action: {
        label: 'Undo',
        onClick: () => {
          if (stashRef.current !== stash) return;
          stashRef.current = null;
          undoId.current = null;
          setItems((prev) => {
            const arr = [...prev];
            stash.items.forEach(({ item, index }) => arr.splice(Math.min(index, arr.length), 0, item));
            return arr;
          });
          SFX.drop();
          notify('success', restoredMsg);
        },
        onExpire: () => purgeSpecific(stash)
      }
    });
    return removed;
  };

  useEffect(() => () => { if (stashRef.current) purgeSpecific(stashRef.current); }, []);

  return { remove };
}