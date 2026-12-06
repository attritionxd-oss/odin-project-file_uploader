import { describe, expect, it, jest } from "@jest/globals";
import {
  buildCollisionSafeKey,
  buildUserBucketName,
  SupabaseStorageAdapter,
} from "./storage.service";

describe("storage.service", () => {
  it("should build deterministic user bucket names and collision-safe keys", () => {
    const bucket = buildUserBucketName("User-123");
    const keyA = buildCollisionSafeKey({
      directoryId: "d1",
      originalname: "../../report.pdf",
    });
    const keyB = buildCollisionSafeKey({
      directoryId: "d1",
      originalname: "../../report.pdf",
    });

    expect(bucket).toBe("user-user-123");
    expect(keyA).not.toBe(keyB);
    expect(keyA).toMatch(/^dir-d1\/[0-9a-f-]+-report\.pdf$/);
    expect(keyA).not.toContain("..");
  });

  it("should delegate upload, download, and delete to Supabase client", async () => {
    const uploadMock = jest
      .fn()
      .mockResolvedValue({ data: { path: "k1" }, error: null });
    const downloadMock = jest.fn().mockResolvedValue({
      data: {
        type: "text/plain",
        // eslint-disable-next-line require-await
        arrayBuffer: async () => new TextEncoder().encode("hello").buffer,
      },
      error: null,
    });
    const removeMock = jest.fn().mockResolvedValue({ data: [], error: null });
    const getBucketMock = jest
      .fn()
      .mockResolvedValue({ data: { id: "user-1" }, error: null });

    const mockClient = {
      storage: {
        getBucket: getBucketMock,
        from: jest.fn(() => ({
          upload: uploadMock,
          download: downloadMock,
          remove: removeMock,
        })),
      },
    };

    const adapter = new SupabaseStorageAdapter({ client: mockClient });
    await adapter.ensureBucket({ bucket: "user-1", isPublic: false });
    await adapter.uploadObject({
      bucket: "user-1",
      key: "k1",
      buffer: Buffer.from("hello"),
      contentType: "text/plain",
    });

    const downloaded = await adapter.downloadObject({
      bucket: "user-1",
      key: "k1",
    });

    await adapter.deleteObject({ bucket: "user-1", key: "k1" });

    expect(downloaded.buffer.toString()).toBe("hello");
    expect(uploadMock).toHaveBeenCalledTimes(1);
    expect(removeMock).toHaveBeenCalledWith(["k1"]);
  });
});
