import type { TestPlan } from "./test-plan";
export type TestList = {
  id: string;
  name: string;
  wordIds: string[];
  updatedAt: string;
  deleted?: boolean;
  plan?: TestPlan;
};
export type TestListChange = { id: string; list: TestList };
export type TestListStore = { lists: TestList[]; pending: TestListChange[] };

export function mergeTestLists(...groups: TestList[][]): TestList[] {
  const lists = new Map<string, TestList>();
  for (const list of groups.flat()) {
    const previous = lists.get(list.id);
    if (!previous || list.updatedAt > previous.updatedAt ||
      (list.updatedAt === previous.updatedAt && JSON.stringify(list) > JSON.stringify(previous))) {
      lists.set(list.id, list);
    }
  }
  return [...lists.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
}

export function moveWord(ids: string[], index: number, direction: -1 | 1): string[] {
  const next = [...ids];
  const target = index + direction;
  if (index < 0 || index >= next.length || target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
