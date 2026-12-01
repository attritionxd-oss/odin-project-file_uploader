import {
  describe,
  expect,
  it,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import {
  createSupabaseClient,
  getSupabaseConfig,
  verifySupabaseConnection,
} from "./supabase";

describe("Supabase configuration and connection", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("should read valid SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from environment", () => {
    const config = getSupabaseConfig({
      SUPABASE_URL: "http://127.0.0.1:54321/",
      SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key",
    });

    expect(config).toEqual({
      url: "http://127.0.0.1:54321",
      serviceRoleKey: "test-service-role-key",
    });
  });

  it("should throw when SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing or invalid", () => {
    expect(() =>
      getSupabaseConfig({ SUPABASE_URL: "", SUPABASE_SERVICE_ROLE_KEY: "key" }),
    ).toThrow(/SUPABASE_URL/);

    expect(() =>
      getSupabaseConfig({
        SUPABASE_URL: "not-a-url",
        SUPABASE_SERVICE_ROLE_KEY: "key",
      }),
    ).toThrow(/Invalid SUPABASE_URL/);

    expect(() =>
      getSupabaseConfig({
        SUPABASE_URL: "ftp://127.0.0.1:54321",
        SUPABASE_SERVICE_ROLE_KEY: "key",
      }),
    ).toThrow(/http or https/);

    expect(() =>
      getSupabaseConfig({
        SUPABASE_URL: "http://127.0.0.1:54321",
        SUPABASE_SERVICE_ROLE_KEY: "",
      }),
    ).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it("should create a Supabase client instance from valid env vars", () => {
    process.env.SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";

    const client = createSupabaseClient();
    expect(client).toBeDefined();
    expect(client.storage).toBeDefined();
  });

  it("should verify connection using a mocked storage client", async () => {
    const mockClient = {
      storage: {
        listBuckets: jest.fn().mockResolvedValue({
          data: [{ id: "user-1", name: "user-1" }],
          error: null,
        }),
      },
    };

    const result = await verifySupabaseConnection(mockClient);
    expect(result.ok).toBe(true);
    expect(Array.isArray(result.buckets)).toBe(true);
    expect(mockClient.storage.listBuckets).toHaveBeenCalledTimes(1);
  });

  it("should connect to configured Supabase instance when env vars are set", async () => {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return;
    }

    const result = await verifySupabaseConnection();
    expect(result.ok).toBe(true);
    expect(Array.isArray(result.buckets)).toBe(true);
  });
});
