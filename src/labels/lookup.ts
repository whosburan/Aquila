import { findLabel } from "@/db/labels";
import type { LookupLabelResult } from "@/contracts/tools";
import type { Chain } from "@/contracts/types";

export function lookupLabel(input: { chain: Chain; address: string }): LookupLabelResult | null {
  return findLabel(input.chain, input.address.toLowerCase());
}
