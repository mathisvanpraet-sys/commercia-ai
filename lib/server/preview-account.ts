import type { Account } from "@/lib/account";
import { isPreviewAiSpendLocked } from "@/lib/ai/runtime";

/** Server-only flag. The browser must not invent Preview simulation. */
export function withPreviewSimulation(account: Account): Account {
  return {
    ...account,
    previewSimulation: isPreviewAiSpendLocked(),
  };
}
