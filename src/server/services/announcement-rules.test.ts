import { describe, expect, it, vi } from "vitest";
import {
  assertFuturePublishTime,
  buildAnnouncementRegistrationFilter,
  escapeHtml,
  getUniqueRecipientIds,
} from "./announcement-rules";

const fixedNow = new Date("2027-01-16T16:17:00.000Z");

describe("announcement rules", () => {
  it("rejects a scheduled publication at or before now", () => {
    expect(() =>
      assertFuturePublishTime(new Date("2027-01-16T16:16:59.999Z"), fixedNow),
    ).toThrow("Waktu tayang harus berada di masa depan.");
    expect(() => assertFuturePublishTime(fixedNow, fixedNow)).toThrow(
      "Waktu tayang harus berada di masa depan.",
    );
  });

  it("accepts a future publication time", () => {
    expect(() =>
      assertFuturePublishTime(new Date("2027-01-17T03:00:00.000Z"), fixedNow),
    ).not.toThrow();
  });

  it("deduplicates recipient user IDs", () => {
    expect(
      getUniqueRecipientIds([
        { applicant: { userId: "student-1" } },
        { applicant: { userId: "student-1" } },
        { applicant: { userId: "student-2" } },
      ]),
    ).toEqual(["student-1", "student-2"]);
  });

  it("builds recipient filters for each supported target", () => {
    expect(
      buildAnnouncementRegistrationFilter(
        { type: "ALL", value: null },
        "wave-1",
      ),
    ).toEqual({ waveId: "wave-1" });
    expect(
      buildAnnouncementRegistrationFilter({ type: "WAVE", value: "wave-1" }),
    ).toEqual({ waveId: "wave-1" });
    expect(
      buildAnnouncementRegistrationFilter({ type: "MAJOR", value: "RPL" }),
    ).toEqual({ primaryMajor: { code: "RPL" } });
    expect(
      buildAnnouncementRegistrationFilter(
        { type: "MAJOR", value: "RPL" },
        "wave-1",
      ),
    ).toEqual({ waveId: "wave-1", primaryMajor: { code: "RPL" } });
    expect(
      buildAnnouncementRegistrationFilter({
        type: "STATUS",
        value: "APPROVED",
      }),
    ).toEqual({ status: "APPROVED" });
    expect(
      buildAnnouncementRegistrationFilter(
        { type: "STATUS", value: "APPROVED" },
        "wave-1",
      ),
    ).toEqual({ waveId: "wave-1", status: "APPROVED" });
    expect(() =>
      buildAnnouncementRegistrationFilter({ type: "STATUS", value: "ADMIN" }),
    ).toThrow("Status penerima tidak valid.");
  });

  it("escapes markup before rendering announcement email content", () => {
    expect(escapeHtml(`<script>alert("x") & 'y'</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;) &amp; &#39;y&#39;&lt;/script&gt;",
    );
  });
});

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  notificationUpdateMany: vi.fn(),
  auditCreate: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/server/db", () => ({
  prisma: {
    $transaction: mocks.transaction,
  },
}));

import { markAnnouncementAsRead } from "./announcements";

describe("markAnnouncementAsRead", () => {
  it("updates a receipt only on the first read", async () => {
    mocks.findUnique
      .mockResolvedValueOnce({
        id: "receipt-1",
        readAt: null,
        notificationId: "notification-1",
      })
      .mockResolvedValueOnce({
        id: "receipt-1",
        readAt: new Date("2027-01-15T03:12:00.000Z"),
        notificationId: "notification-1",
      });
    mocks.updateMany.mockResolvedValue({ count: 1 });
    mocks.notificationUpdateMany.mockResolvedValue({ count: 1 });
    mocks.auditCreate.mockResolvedValue({});
    mocks.transaction.mockImplementation(async (callback) =>
      callback({
        announcementRecipient: {
          findUnique: mocks.findUnique,
          updateMany: mocks.updateMany,
        },
        notification: { updateMany: mocks.notificationUpdateMany },
        auditLog: { create: mocks.auditCreate },
      }),
    );

    await expect(
      markAnnouncementAsRead("announcement-1", "student-1"),
    ).resolves.toBe(true);
    await expect(
      markAnnouncementAsRead("announcement-1", "student-1"),
    ).resolves.toBe(false);
    expect(mocks.updateMany).toHaveBeenCalledTimes(1);
    expect(mocks.notificationUpdateMany).toHaveBeenCalledTimes(1);
  });
});
