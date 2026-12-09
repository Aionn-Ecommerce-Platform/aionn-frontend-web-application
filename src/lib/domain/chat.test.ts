import { describe, expect, it } from "vitest";
import { resolveSelfParticipantId } from "./chat";

const conversation = { buyerId: "buyer-1", merchantId: "merchant-1" };

describe("resolveSelfParticipantId", () => {
  it("uses the signed-in user id in the member inbox", () => {
    expect(resolveSelfParticipantId(conversation, "user-1", false)).toBe(
      "user-1",
    );
  });

  it("uses the merchant id in the merchant console", () => {
    expect(resolveSelfParticipantId(conversation, "owner-1", true)).toBe(
      "merchant-1",
    );
  });

  it("falls back to the user id for support conversations", () => {
    expect(
      resolveSelfParticipantId(
        { buyerId: "buyer-1", merchantId: "AIONN_SUPPORT" },
        "owner-1",
        true,
      ),
    ).toBe("owner-1");
  });

  it("falls back to the user id when no conversation is active", () => {
    expect(resolveSelfParticipantId(null, "owner-1", true)).toBe("owner-1");
  });
});
