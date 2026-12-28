export type BattleInvitePreview = {
  id: string;
  name: string;
  mode: string;
  durationS: number;
  targetReps: number;
};
export function canConfirmBattleInvite(
  preview: BattleInvitePreview | null,
  settings: { id: string; mode: string; durationS: number; targetReps: number },
  friends: readonly { id: string }[],
  sent: readonly { recipientId: string; status: string }[],
): boolean {
  return (
    !!preview &&
    preview.id === settings.id &&
    preview.mode === settings.mode &&
    preview.durationS === settings.durationS &&
    preview.targetReps === settings.targetReps &&
    friends.some((friend) => friend.id === settings.id) &&
    !sent.some((item) => item.recipientId === settings.id && item.status === "pending")
  );
}
