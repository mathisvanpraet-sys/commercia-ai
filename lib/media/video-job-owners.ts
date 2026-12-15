/**
 * In-process ownership map for video jobs (mock + openai remote ids).
 * Prevents authenticated users from polling/saving another user's jobId (IDOR).
 */

const owners = new Map<string, string>();

export function registerVideoJobOwner(jobId: string, userId: string) {
  const id = jobId.trim();
  const uid = userId.trim();
  if (!id || !uid) return;
  owners.set(id, uid);
}

export function assertVideoJobOwner(jobId: string, userId: string) {
  const owner = owners.get(jobId.trim());
  if (!owner) return false;
  return owner === userId.trim();
}

/** Test helper */
export function resetVideoJobOwners() {
  owners.clear();
}
