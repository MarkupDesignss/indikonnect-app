"use client";

import { Loader2, Plus } from "lucide-react";
import {
  EmptyBranch,
  GenealogyTreeNode,
  LINE,
  TreeSide,
} from "@/features/distributor/routes/profile/binary-tree/BinaryTree.parts/support";
import { MemberNodeCard } from "@/features/distributor/routes/profile/binary-tree/BinaryTree.parts/MemberNodeCard";
import { needsExpansion } from "./expansion";

interface TreeNodeViewProps {
  node: GenealogyTreeNode;
  side: TreeSide;
  collapsed: boolean;
  inverted: boolean;
  onOpenBranch: (baId: string) => void;
  onLoadMore: (baId: string) => void;
  completedExpansions: ReadonlySet<string>;
  expandingId: string | null;
  expansionDisabled: boolean;
}

export function TreeNodeView({
  node,
  side,
  collapsed,
  inverted,
  onOpenBranch,
  onLoadMore,
  completedExpansions,
  expandingId,
  expansionDisabled,
}: TreeNodeViewProps) {
  const hasChildren = Boolean(node.left || node.right);
  const showLoadMore =
    needsExpansion(node) && !completedExpansions.has(node.member.ba_id);
  const loading = expandingId === node.member.ba_id;
  const sharedProps = {
    collapsed,
    inverted,
    onOpenBranch,
    onLoadMore,
    completedExpansions,
    expandingId,
    expansionDisabled,
  };

  return (
    <div className="flex shrink-0 flex-col items-center">
      <MemberNodeCard
        member={node.member}
        side={side}
        inverted={inverted}
        onOpenBranch={onOpenBranch}
      />

      {showLoadMore && (
        <button
          type="button"
          disabled={expansionDisabled}
          onClick={(event) => {
            event.stopPropagation();
            onLoadMore(node.member.ba_id);
          }}
          onDoubleClick={(event) => event.stopPropagation()}
          style={{ transform: inverted ? "scaleY(-1)" : undefined }}
          className="mt-2 flex items-center gap-1.5 rounded-lg border border-[#C7D7EB] bg-[#EDF5FF] px-3 py-2 text-[12px] font-bold text-[#245BB0] hover:bg-[#E4EEFC] disabled:opacity-50"
        >
          {loading ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Plus size={14} />
          )}
          {loading ? "Loading..." : "Load more levels"}
        </button>
      )}

      {!collapsed && hasChildren && (
        <>
          <div className="h-8 w-px" style={{ backgroundColor: LINE }} />
          <div className="flex items-start justify-center">
            {(["left", "right"] as const).map((branchSide) => {
              const child = node[branchSide];
              const isLeft = branchSide === "left";
              // A missing advertised position is not an available position yet.
              const mayBeUnloaded =
                showLoadMore &&
                (isLeft
                  ? node.member.far_left_id != null ||
                    Boolean(node.member.far_left_ba_id)
                  : node.member.far_right_id != null ||
                    Boolean(node.member.far_right_ba_id));
              return (
                <div
                  key={branchSide}
                  className="relative flex flex-col items-center px-4 pt-8 sm:px-5"
                >
                  <div
                    className={`absolute top-0 h-px ${isLeft ? "left-1/2 right-0" : "left-0 right-1/2"}`}
                    style={{ backgroundColor: LINE }}
                  />
                  <div
                    className="absolute left-1/2 top-0 h-8 w-px -translate-x-1/2"
                    style={{ backgroundColor: LINE }}
                  />
                  {child ? (
                    <TreeNodeView
                      node={child}
                      side={branchSide}
                      {...sharedProps}
                    />
                  ) : mayBeUnloaded ? (
                    <div
                      style={{ transform: inverted ? "scaleY(-1)" : undefined }}
                      className="flex min-h-[125px] w-[272px] shrink-0 flex-col items-center justify-center rounded-[17px] border-2 border-dashed border-[#D8E4F1] bg-[#F9FBFE] px-4 py-5 sm:w-[296px]"
                    >
                      <p className="text-[12px] font-semibold text-[#64748b]">
                        Branch not loaded
                      </p>
                      <p className="mt-1 text-[11px] text-[#8493A8]">
                        Use Load more levels
                      </p>
                    </div>
                  ) : (
                    <EmptyBranch side={branchSide} inverted={inverted} />
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
