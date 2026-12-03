export const ALLOWED_SHARE_DURATIONS = new Set([
  "1d",
  "7d",
  "10d",
  "30d",
  "3m",
  "6m",
  "1y",
]);

export function computeExpirationTimestamp(duration, fromDate = new Date()) {
  if (!ALLOWED_SHARE_DURATIONS.has(duration)) {
    throw new Error(`Invalid expiration duration: ${duration}`);
  }

  const expiresAt = new Date(fromDate.getTime());

  switch (duration) {
    case "1d":
      expiresAt.setUTCDate(expiresAt.getUTCDate() + 1);
      break;
    case "7d":
      expiresAt.setUTCDate(expiresAt.getUTCDate() + 7);
      break;
    case "10d":
      expiresAt.setUTCDate(expiresAt.getUTCDate() + 10);
      break;
    case "30d":
      expiresAt.setUTCDate(expiresAt.getUTCDate() + 30);
      break;
    case "3m":
      expiresAt.setUTCMonth(expiresAt.getUTCMonth() + 3);
      break;
    case "6m":
      expiresAt.setUTCMonth(expiresAt.getUTCMonth() + 6);
      break;
    case "1y":
      expiresAt.setUTCFullYear(expiresAt.getUTCFullYear() + 1);
      break;
  }

  return expiresAt;
}
