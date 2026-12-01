import { describe, expect, it } from "vitest";

import {
  appFailure,
  isOutcomeUncertain,
  isRequestError,
  requestError,
  userFacingDetail,
} from "./errors.ts";

describe("userFacingDetail", () => {
  it("keeps sentences and replaces internal labels with the fallback", () => {
    expect(
      userFacingDetail("A skill with that name exists.", "Fallback."),
    ).toBe("A skill with that name exists.");
    for (const label of [
      "REQUEST_FAILED",
      "LIVE_SOCKET_CLOSED:4004",
      "unauthenticated",
      "",
      "  ",
      undefined,
      null,
    ]) {
      expect(userFacingDetail(label, "Fallback.")).toBe("Fallback.");
    }
  });
});

describe("appFailure", () => {
  it("uses the server's sentence and request id", () => {
    expect(
      appFailure(
        requestError(409, "TAKEN", "That name is taken.", "req-1"),
        "Fallback.",
      ),
    ).toEqual({
      detail: "That name is taken.",
      requestId: "req-1",
    });
  });

  it("falls back for codes, empty details and anything that isn't a request error", () => {
    expect(
      appFailure(requestError(500, "BOOM", "INTERNAL"), "Fallback.").detail,
    ).toBe("Fallback.");
    expect(appFailure(new Error("socket hang up"), "Fallback.")).toEqual({
      detail: "Fallback.",
      requestId: null,
    });
    expect(appFailure({ message: "Rejected" }, "Fallback.").detail).toBe(
      "Fallback.",
    );
  });

  it("recognises request errors by shape", () => {
    expect(isRequestError(requestError(0, "NETWORK"))).toBe(true);
    expect(isRequestError({ status: 1 })).toBe(false);
  });
});

describe("isOutcomeUncertain", () => {
  it("is true when the work may have happened without the client hearing", () => {
    expect(isOutcomeUncertain(requestError(0, "NETWORK"))).toBe(true);
    expect(isOutcomeUncertain(requestError(504, "HTTP_504"))).toBe(true);
    expect(isOutcomeUncertain(requestError(500, "internal_error"))).toBe(true);
    expect(isOutcomeUncertain(requestError(408, "HTTP_408"))).toBe(true);
    expect(isOutcomeUncertain(requestError(201, "INVALID_RESPONSE"))).toBe(
      true,
    );
    expect(isOutcomeUncertain(requestError(200, "EMPTY_RESPONSE"))).toBe(true);
  });

  it("is false for a 4xx refusal the app sent, a cancelled request or anything else", () => {
    expect(isOutcomeUncertain(requestError(409, "revision_conflict"))).toBe(
      false,
    );
    expect(isOutcomeUncertain(requestError(0, "ABORTED"))).toBe(false);
    expect(isOutcomeUncertain(requestError(401, "UNAUTHENTICATED"))).toBe(
      false,
    );
    expect(isOutcomeUncertain(new Error("boom"))).toBe(false);
  });
});
