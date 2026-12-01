import { describe, expect, it } from "@jest/globals";
import { createSupabaseClient } from "#config/supabase.js";

describe("Live Supabase connection confirmation", () => {
  it("should connect to Supabase and lists storage buckets", async () => {
    expect(process.env.SUPABASE_URL).toBeTruthy();
    expect(process.env.SUPABASE_SERVICE_ROLE_KEY).toBeTruthy();

    const supabase = createSupabaseClient();
    const { data, error } = await supabase.storage.listBuckets();

    expect(error).toBeNull();
    expect(Array.isArray(data)).toBe(true);
  });
});
