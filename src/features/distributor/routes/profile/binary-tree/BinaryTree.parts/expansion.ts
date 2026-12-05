import type {
  ExpandDistributorGenealogyResponse,
  GenealogyMember,
} from "@/lib/redux/api/distributor/distributorGenealogyApi";
import type { GenealogyTreeNode } from "./support";

export const EXPANSION_DEPTH = 5;
// Avoid unbounded requests/rendering for very large networks.
export const MAX_EXPANSIONS_PER_ACTION = 30;

export function canRequestExpansion(member: GenealogyMember): boolean {
  return member.can_expand === true && Boolean(member.expansion_token?.trim());
}

export function needsExpansion(node: GenealogyTreeNode): boolean {
  if (!canRequestExpansion(node.member)) return false;
  return (
    (!node.left && !node.right) ||
    (!node.left &&
      (node.member.far_left_id != null ||
        Boolean(node.member.far_left_ba_id))) ||
    (!node.right &&
      (node.member.far_right_id != null ||
        Boolean(node.member.far_right_ba_id)))
  );
}

export function findExpansionTargets(
  root: GenealogyTreeNode | null | undefined,
  completed: ReadonlySet<string>,
): GenealogyMember[] {
  if (!root) return [];
  const queue = [root];
  const result: GenealogyMember[] = [];
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i];
    if (needsExpansion(node) && !completed.has(node.member.ba_id)) {
      result.push(node.member);
    }
    if (node.left) queue.push(node.left);
    if (node.right) queue.push(node.right);
  }
  return result;
}

/** Merge only the requested subtree, preserving the original root placement.
 * Expansion levels may restart at zero; derive levels from parent links.
 */
export function mergeExpansion(
  current: ReadonlyMap<string, GenealogyMember>,
  target: GenealogyMember,
  result: ExpandDistributorGenealogyResponse,
): Map<string, GenealogyMember> {
  if (!result.success)
    throw new Error(result.message || "Unable to load this branch.");
  if (!Array.isArray(result.data?.rows)) {
    throw new Error("Invalid expansion response: data.rows is missing.");
  }
  const incoming = new Map<string, GenealogyMember>();
  for (const row of result.data.rows) {
    if (!row?.ba_id)
      throw new Error("Expansion returned a node without a BA ID.");
    incoming.set(row.ba_id, row);
  }
  if (result.data.root) {
    if (result.data.root.ba_id !== target.ba_id) {
      throw new Error("Expansion returned a different branch root.");
    }
    incoming.set(target.ba_id, {
      ...incoming.get(target.ba_id),
      ...result.data.root,
    });
  }
  const branchRoot = incoming.get(target.ba_id);
  const merged = new Map(current);
  merged.set(target.ba_id, {
    ...target,
    ...branchRoot,
    member_id: target.member_id,
    ba_id: target.ba_id,
    binary_parent_id: target.binary_parent_id,
    binary_parent_ba_id: target.binary_parent_ba_id,
    binary_side: target.binary_side,
    unilevel_parent_id: target.unilevel_parent_id,
    unilevel_parent_ba_id: target.unilevel_parent_ba_id,
    level: target.level,
    global_level: target.global_level ?? target.level,
  });
  incoming.delete(target.ba_id);
  // Expand response rows can be unordered. Attach in parent-first order.
  const byParent = new Map<string, GenealogyMember[]>();
  const baByMemberId = new Map<number, string>([
    [target.member_id, target.ba_id],
  ]);
  for (const row of incoming.values())
    baByMemberId.set(row.member_id, row.ba_id);
  for (const row of incoming.values()) {
    const parent =
      row.binary_parent_ba_id ||
      (row.binary_parent_id == null
        ? undefined
        : baByMemberId.get(row.binary_parent_id));
    if (!parent)
      throw new Error("Expansion returned a node without a binary parent.");
    const children = byParent.get(parent) ?? [];
    children.push(row);
    byParent.set(parent, children);
  }
  const queue = [merged.get(target.ba_id)!];
  const visited = new Set<string>([target.ba_id]);
  for (let i = 0; i < queue.length; i++) {
    const parent = queue[i];
    const sides = new Set<number>();
    for (const row of byParent.get(parent.ba_id) ?? []) {
      const side = Number(row.binary_side);
      if (
        (side !== 1 && side !== 2) ||
        sides.has(side) ||
        visited.has(row.ba_id)
      ) {
        throw new Error("Expansion returned conflicting binary positions.");
      }
      sides.add(side);
      visited.add(row.ba_id);
      const member: GenealogyMember = {
        ...merged.get(row.ba_id),
        ...row,
        binary_parent_ba_id: parent.ba_id,
        binary_parent_id: parent.member_id,
        level: Number(parent.level) + 1,
        global_level: Number(parent.global_level ?? parent.level) + 1,
      };
      merged.set(member.ba_id, member);
      queue.push(member);
    }
  }
  if (visited.size !== incoming.size + 1) {
    throw new Error(
      "Expansion returned nodes disconnected from the requested branch.",
    );
  }
  // A new row must not silently compete with an existing row for a slot.
  const occupied = new Map<string, string>();
  for (const row of merged.values()) {
    if (!row.binary_parent_ba_id || !visited.has(row.binary_parent_ba_id))
      continue;
    const slot = `${row.binary_parent_ba_id}:${Number(row.binary_side)}`;
    const previous = occupied.get(slot);
    if (previous && previous !== row.ba_id) {
      throw new Error(
        "Expansion conflicts with an existing binary position. Refresh the tree.",
      );
    }
    occupied.set(slot, row.ba_id);
  }
  // Do not mark an advertised branch as loaded if it returns no descendants.
  if (incoming.size === 0 && merged.get(target.ba_id)?.can_expand === true) {
    throw new Error(
      "The API says this branch can expand but returned no descendants. Refresh and retry.",
    );
  }
  return merged;
}

export function expansionErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object") {
    const e = error as {
      data?: { message?: unknown };
      error?: unknown;
      status?: unknown;
    };
    if (typeof e.data?.message === "string") return e.data.message;
    if (e.status === 401 || e.status === 403)
      return "Branch access expired or denied. Refresh the tree or sign in again.";
    if (typeof e.error === "string") return e.error;
  }
  return "Unable to expand this branch. Please retry.";
}
