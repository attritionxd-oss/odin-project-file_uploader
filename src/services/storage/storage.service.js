import { createClient } from "@supabase/supabase-js";

export function buildUserBucketName(userId) {
  return `user-${userId.toLowerCase().replace(/[^a-z0-9-]/g, "-")}`;
}

export function sanitizeFileName(fileName) {
  return pathSafeName(fileName);
}

function pathSafeName(fileName) {
  const base = String(fileName || "file")
    .split(/[/\\]/)
    .pop()
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_{2,}/g, "_");

  return base.slice(0, 120) || "file";
}

export function buildCollisionSafeKey({ directoryId = "root", originalName }) {
  const safeName = pathSafeName(originalName);
  const folder = directoryId ? `dir-${directoryId}` : "root";
  return `${folder}/${crypto.randomUUID()}-${safeName}`;
}

export class SupabaseStorageAdapter {
  constructor({ url, serviceRoleKey, client } = {}) {
    const supabaseUrl = url ?? process.env.SUPABASE_URL;
    const supabaseKey = serviceRoleKey ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

    this.client =
      client ??
      createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
  }

  async ensureBucket({ bucket, isPublic = false }) {
    const { data: existing, error: getError } =
      await this.client.storage.getBucket(bucket);

    if (existing && !getError) {
      return existing;
    }

    const { data, error } = await this.client.storage.createBucket(bucket, {
      public: isPublic,
      fileSizeLimit: 1024 * 1024,
    });

    if (error) {
      throw new Error(
        `Failed to ensure Supabase bucket "${bucket}: ${error.message}`,
      );
      // !todo:current_error:
      // Failed to ensure Supabase bucket "user-3606c3f9-8123-4e4b-b932-2893e1cd3bc8: Invalid Compact JWS
    }

    return data;
  }

  async uploadObject({ bucket, key, buffer, contentType }) {
    const { data, error } = await this.client.storage
      .from(bucket)
      .upload(key, buffer, {
        contentType,
        upsert: false,
      });

    if (error) {
      throw new Error(
        `Supabase upload failed for key "${key}": ${error.message}`,
      );
    }

    return data;
  }

  async downloadObject({ bucket, key }) {
    const { data, error } = await this.client.storage
      .from(bucket)
      .download(key);

    if (error || !data) {
      throw new Error(
        `Supabase download failed for key "${key}": ${error?.message ?? "Not found"}`,
      );
    }

    const arrayBuffer = await data.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: data.type || "application/octet-stream",
    };
  }

  async deleteObject({ bucket, key }) {
    const { error } = await this.client.storage.from(bucket).remove([key]);
    if (error) {
      throw new Error(
        `Supabase delete failed for key "${key}": ${error.message}`,
      );
    }
  }
}

export function createStorageAdapter(overrideAdapter) {
  if (overrideAdapter) return overrideAdapter;
  return new SupabaseStorageAdapter();
}
