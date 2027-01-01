import { useEffect, useState } from 'react';

/**
 * Balon angka "ada yang baru" di menu. ids null = data belum dimuat dari server.
 * Saat pertama kali, semua yang ada dianggap sudah dilihat.
 */
export function useNewBadges<T extends string>(token: string, lists: Record<T, string[] | null | undefined>) {
  const [, setVersion] = useState(0);
  const key = (tab: string) => `rbe_seen_${token}_${tab}`;
  const seenOf = (tab: string): string[] | null => JSON.parse(localStorage.getItem(key(tab)) || 'null');
  const tabs = Object.keys(lists) as T[];
  const signature = JSON.stringify(lists);

  const save = (tab: T) => {
    const ids = lists[tab];
    if (!ids) return;
    localStorage.setItem(key(tab), JSON.stringify(ids));
    setVersion((v) => v + 1);
  };

  useEffect(() => {
    tabs.forEach((tab) => {
      if (lists[tab] && !seenOf(tab)) save(tab);
    });
  }, [token, signature]);

  const counts = {} as Record<T, number>;
  tabs.forEach((tab) => {
    const seen = seenOf(tab);
    counts[tab] = seen ? (lists[tab] || []).filter((id) => !seen.includes(id)).length : 0;
  });

  return { counts, markSeen: (tab: string) => tabs.includes(tab as T) && save(tab as T) };
}
