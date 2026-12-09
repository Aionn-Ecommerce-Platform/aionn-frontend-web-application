import type { ChatConversation } from "@/types";

type ConversationIdentity = Pick<ChatConversation, "buyerId" | "merchantId">;

/**
 * Resolve which participant id represents the signed-in viewer in a
 * conversation. The member inbox speaks as the user id, while the merchant
 * console speaks as the merchant id (participants and message sender ids use
 * the merchant id there). Support conversations always stay user-scoped.
 */
export function resolveSelfParticipantId(
  conversation: ConversationIdentity | null | undefined,
  userId: string | undefined,
  isConsole: boolean,
  supportPeerId = "AIONN_SUPPORT",
): string | undefined {
  if (
    isConsole &&
    conversation?.merchantId &&
    conversation.merchantId !== supportPeerId
  ) {
    return conversation.merchantId;
  }
  return userId;
}
