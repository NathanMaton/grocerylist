export function groceryListAccess(list: { ownerId?: string; sharedWith?: readonly string[] }, uid: string) {
  if (list.ownerId === uid) return 'owner';
  if (list.sharedWith?.includes(uid)) return 'recipient';
}
