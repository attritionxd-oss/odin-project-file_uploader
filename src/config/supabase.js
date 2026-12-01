import { createClient } from "@supabase/supabase-js";

export function getSupabaseConfig(env = process.env) {
  const url = env.SUPABASE_URL?.trim();
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url) {
    throw new Error("Missing required environment variable: SUPABASE_URL");
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error("Invalid SUPABASE_URL:", url);
  }

  if (!["http:", "https:"].includes(parsedUrl.protocol)) {
    throw new Error("SUPABASE_URL must use http or https:", url);
  }

  if (!serviceRoleKey) {
    throw new Error(
      "Missing required environment variable: SUPABASE_SERVICE_ROLE_KEY",
    );
  }

  return {
    url: parsedUrl.toString().replace(/\/$/, ""),
    serviceRoleKey,
  };
}

export function createSupabaseClient(env = process.env) {
  const { url, serviceRoleKey } = getSupabaseConfig(env);

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function verifySupabaseConnection(
  client = createSupabaseClient(),
) {
  const { data, error } = await client.storage.listBuckets();
  if (error) {
    throw new Error("Supabase connection failed:", error.message);
  }
  return {
    ok: true,
    buckets: data,
  };
}
