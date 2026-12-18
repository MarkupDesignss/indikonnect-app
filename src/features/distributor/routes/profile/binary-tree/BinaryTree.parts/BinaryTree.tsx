"use client";

import {
  ChevronDown,
  RefreshCw,
  Minimize2,
  Maximize2,
  Fullscreen,
  Network,
  Loader2,
  AlertCircle,
  Search,
  X,
  ArrowLeft,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  useGetDistributorGenealogyTreeQuery,
  useExpandDistributorGenealogyTreeMutation,
  useSearchDistributorBinaryTreeQuery,
  type GenealogyMember,
  type DistributorGenealogyResponse,
} from "@/lib/redux/api/distributor/distributorGenealogyApi";
import {
  expansionErrorMessage,
  MAX_EXPANSIONS_PER_ACTION,
} from "@/features/distributor/routes/profile/binary-tree/BinaryTree.parts/expansion";

type ExpansionCache = {
  source: DistributorGenealogyResponse;
  rows: GenealogyMember[];
  completed: ReadonlySet<string>;
  // Search results can be deeper than the currently loaded tree.
  searchRootIds?: ReadonlySet<string>;
};
type ExpansionOperation = {
  source: DistributorGenealogyResponse;
  abort?: () => void;
};
const EMPTY_COMPLETED: ReadonlySet<string> = new Set<string>();
import {
  DEFAULT_ZOOM,
  DragState,
  GenealogyMemberWithMeta,
  TreeLoader,
  TreeSize,
  ZoomControl,
  buildGenealogyTree as buildLegacyGenealogyTree,
  clampZoom,
  deriveDisplayBaId,
  getMemberName,
  normalizeSearch,
} from "@/features/distributor/routes/profile/binary-tree/BinaryTree.parts/support";
import { TreeNodeView } from "@/features/distributor/routes/profile/binary-tree/BinaryTree.parts/TreeNodeView";

// The API deliberately masks external members' BA IDs. Never use ba_id
// or display_ba_id as an internal key, and never send a synthetic BA ID to Ignite.
const EXPANSION_DEPTH = 5;
const INITIAL_DEPTH = 5;
const SEARCH_DEBOUNCE_MS = 350;

function getBinarySearchErrorDetails(error: unknown): {
  message: string | undefined;
  status: number | undefined;
} {
  if (!error || typeof error !== "object") {
    return { message: undefined, status: undefined };
  }

  const status = "status" in error && typeof error.status === "number"
    ? error.status
    : undefined;
  const payload = "data" in error ? error.data : undefined;
  const message =
    payload && typeof payload === "object" &&
    "message" in payload && typeof payload.message === "string"
      ? payload.message.trim() || undefined
      : undefined;

  return { message, status };
}

type MemberTreeNode = {
  member: GenealogyMember;
  left: MemberTreeNode | null;
  right: MemberTreeNode | null;
};

const memberKey = (member: GenealogyMember): string =>
  String(member.member_id);

const isExternalMember = (member: GenealogyMember): boolean =>
  !member.ba_id?.trim();

const memberName = (member: GenealogyMember): string =>
  isExternalMember(member) ? "External Member" : getMemberName(member);

const canRequestExpansion = (member: GenealogyMember): boolean =>
  !isExternalMember(member) &&
  member.can_expand === true &&
  Boolean(member.expansion_token);

// Use the real binary topology, including all occupied masked nodes.
function buildGenealogyTree(
  root: GenealogyMember,
  rows: GenealogyMember[],
): MemberTreeNode {
  const byParent = new Map<string, { left?: GenealogyMember; right?: GenealogyMember }>();
  const unique = new Map(rows.map((row) => [memberKey(row), row]));
  unique.set(memberKey(root), root);
  for (const row of unique.values()) {
    if (row.binary_parent_id == null || memberKey(row) === memberKey(root)) continue;
    const side = Number(row.binary_side);
    if (side !== 1 && side !== 2) continue;
    const key = String(row.binary_parent_id);
    const children = byParent.get(key) ?? {};
    if (side === 1) children.left = row;
    else children.right = row;
    byParent.set(key, children);
  }
  const visited = new Set<string>();
  const visit = (member: GenealogyMember): MemberTreeNode | null => {
    const key = memberKey(member);
    if (visited.has(key)) return null;
    visited.add(key);
    const children = byParent.get(key);
    return {
      member,
      left: children?.left ? visit(children.left) : null,
      right: children?.right ? visit(children.right) : null,
    };
  };
  return visit(root)!;
}

// A missing advertised far-end is evidence that this branch is not fully loaded.
// Choose the deepest eligible known members first. If a masked frontier cannot
// be opened directly, a still-unrequested visible ancestor may load through it.
function inspectBranch(root: MemberTreeNode | null, completed: ReadonlySet<string>) {
  const targets: GenealogyMember[] = [];
  let hasExternal = false;
  let hasMissing = false;
  const visit = (node: MemberTreeNode): Set<string> => {
    const left = node.left ? visit(node.left) : new Set<string>();
    const right = node.right ? visit(node.right) : new Set<string>();
    const { member } = node;
    hasExternal ||= isExternalMember(member);
    const missing =
      (member.far_left_id != null && !left.has(String(member.far_left_id))) ||
      (member.far_right_id != null && !right.has(String(member.far_right_id)));
    hasMissing ||= missing;
    if (missing && canRequestExpansion(member) && !completed.has(memberKey(member))) {
      targets.push(member);
    }
    // Reuse the larger set to avoid quadratic copying on long single-leg trees.
    const larger = left.size >= right.size ? left : right;
    const smaller = larger === left ? right : left;
    for (const key of smaller) larger.add(key);
    larger.add(memberKey(member));
    return larger;
  };
  if (root) visit(root);
  return { targets, hasExternal, hasMissing };
}

const findExpansionTargets = (root: MemberTreeNode | null, completed: ReadonlySet<string>) =>
  inspectBranch(root, completed).targets;

// Merge only rows connected to the requested root. Keep existing branches and
// original global positions; local `level` is relative to each expansion call.
function mergeExpansion(
  members: Map<string, GenealogyMember>,
  target: GenealogyMember,
  result: { success?: boolean; data?: { root?: GenealogyMember; rows?: GenealogyMember[] } },
): Map<string, GenealogyMember> {
  const payload = result.data;
  if (result.success === false || !payload?.root || !Array.isArray(payload.rows)) {
    throw new Error("Invalid genealogy expansion response.");
  }
  const targetKey = memberKey(target);
  if (memberKey(payload.root) !== targetKey || payload.root.ba_id !== target.ba_id) {
    throw new Error("Expansion returned a different member. Please refresh your tree.");
  }
  const base = Number((target as GenealogyMemberWithMeta & { global_level?: number }).global_level ?? target.level ?? 0);
  const incoming = buildGenealogyTree(payload.root, payload.rows);
  const merged = new Map(members);
  const visit = (node: MemberTreeNode, offset: number) => {
    const row = node.member;
    const key = memberKey(row);
    const previous = members.get(key);
    const next = {
      ...previous,
      ...row,
      level: base + offset,
      global_level: base + offset,
      // The selected root stays connected to its original parent.
      ...(key === targetKey ? {
        binary_parent_id: target.binary_parent_id,
        binary_parent_ba_id: target.binary_parent_ba_id,
        binary_side: target.binary_side,
      } : {}),
    };
    // Keep the latest API masking and expansion token; never invent an identity.
    merged.set(key, next);
    if (node.left) visit(node.left, offset + 1);
    if (node.right) visit(node.right, offset + 1);
  };
  visit(incoming, 0);
  return merged;
}

// The existing TreeNodeView is retained for normal branches. For branches with
// masked members, this renderer guarantees that their children stay visible,
// without relying on an unprovided BA-ID-based renderer or fake BA IDs.
type MaskedTreeProps = {
  node: MemberTreeNode;
  side: "root" | "left" | "right";
  collapsed: boolean;
  inverted: boolean;
  onOpenBranch: (id: string) => void;
  onLoadMore: (id: string) => void;
  completed: ReadonlySet<string>;
  expandingId: string | null;
  disabled: boolean;
};

function MaskedTreeNodeView(props: MaskedTreeProps) {
  const { node, side, collapsed, inverted, onOpenBranch, onLoadMore, completed, expandingId, disabled } = props;
  const { member, left, right } = node;
  const id = memberKey(member);
  const external = isExternalMember(member);
  const meta = member as GenealogyMemberWithMeta;
  const canLoad = canRequestExpansion(member) && !completed.has(id);
  const accent = side === "root" ? "#3c78e9" : side === "left" ? "#17b963" : "#f97316";
  const flip = inverted ? { transform: "scaleY(-1)" } : undefined;
  const showChildren = !collapsed && Boolean(left || right || member.far_left_id != null || member.far_right_id != null);
  const legs = [
    { side: "left" as const, child: left, far: member.far_left_id },
    { side: "right" as const, child: right, far: member.far_right_id },
  ];
  return (
    <div className="flex w-max flex-col items-center">
      <div
        className={`relative w-[220px] rounded-xl border bg-white p-3 text-center shadow-sm ${external ? "border-dashed border-amber-400 bg-amber-50" : "border-[#D7E2F0]"}`}
        style={{ ...flip, borderTop: `4px solid ${external ? "#d97706" : accent}` }}
      >
        <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-[#667B96]">
          {side === "root" ? "Root" : `${side} leg`}{meta.tc_label ? ` · ${meta.tc_label}` : ""}
        </div>
        <button type="button" disabled={disabled} onClick={() => onOpenBranch(id)}
          className="w-full rounded-md text-[13px] font-extrabold text-[#1D3557] hover:bg-[#EDF5FF] disabled:cursor-default">
          {memberName(member)}
        </button>
        <div className="mt-1 break-all text-[11px] font-semibold text-[#3268C8]">
          {external ? "BA ID hidden by Ignite" : member.ba_id}
        </div>
        {external && <div className="mt-1 text-[10px] text-amber-800">Occupied · Member ID: {id}</div>}
        <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-[#F4F8FD] p-2 text-[10px] text-[#244269]">
          <div><div>Left CV (settled)</div><strong>{Number(member.cv_left ?? 0).toLocaleString("en-IN")}</strong></div>
          <div><div>Right CV (settled)</div><strong>{Number(member.cv_right ?? 0).toLocaleString("en-IN")}</strong></div>
          <div>Floating: {Number(member.floating_cv_left ?? 0).toLocaleString("en-IN")}</div>
          <div>Floating: {Number(member.floating_cv_right ?? 0).toLocaleString("en-IN")}</div>
        </div>
        {canLoad && (
          <button type="button" disabled={disabled} onClick={() => onLoadMore(id)}
            className="mt-2 inline-flex items-center gap-1 rounded-md border border-[#D7E2F0] px-3 py-1.5 text-[11px] font-bold text-[#244269] hover:bg-[#EAF2FC] disabled:opacity-50">
            {expandingId === id ? <><Loader2 size={12} className="animate-spin" /> Loading...</> : "+ Load more"}
          </button>
        )}
      </div>
      {showChildren && (
        <>
          <div className="h-5 w-px bg-[#9BAFC8]" />
          <div className="flex items-start">
            {legs.map((leg) => (
              <div key={leg.side} className="relative flex min-w-[124px] flex-col items-center px-2">
                <div aria-hidden="true" className={`absolute top-0 h-px w-1/2 bg-[#9BAFC8] ${leg.side === "left" ? "right-0" : "left-0"}`} />
                <div className="h-4 w-px bg-[#9BAFC8]" />
                {leg.child ? (
                  <MaskedTreeNodeView {...props} node={leg.child} side={leg.side} collapsed={false} />
                ) : (
                  <div style={flip} className="w-[108px] rounded-lg border border-dashed border-[#D7E2F0] bg-white p-2 text-center text-[10px] text-[#667B96]">
                    <div className="font-bold uppercase">{leg.side}</div>
                    {leg.far != null ? "More levels not loaded" : "No child"}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// --------------------------------------------------
// MAIN COMPONENT
// --------------------------------------------------

export const BinaryTree = () => {
  const {
    data: response,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useGetDistributorGenealogyTreeQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });

  const [expandTree] = useExpandDistributorGenealogyTreeMutation();
  const [expansionCache, setExpansionCache] = useState<ExpansionCache | null>(
    null,
  );
  const [expandingId, setExpandingId] = useState<string | null>(null);
  const [expansionStatus, setExpansionStatus] = useState("");
  const operationRef = useRef<ExpansionOperation | null>(null);
  const initialDepthAttemptRef = useRef<DistributorGenealogyResponse | null>(null);

  const [invertScroll, setInvertScroll] = useState(false);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [collapsed, setCollapsed] = useState(false);

  const [activeRootId, setActiveRootId] = useState<string | null>(null);
  const [branchHistory, setBranchHistory] = useState<string[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchError, setSearchError] = useState("");
  const pendingSearchExpansionRef = useRef<{
    source: DistributorGenealogyResponse;
    id: string;
  } | null>(null);

  const trimmedSearchQuery = searchQuery.trim();
  const searchReady = Boolean(
    searchOpen && trimmedSearchQuery && trimmedSearchQuery === debouncedSearchQuery,
  );

  // The same search endpoint accepts a member's full name or BA ID (including TC suffix).
  // Keep currentData rather than data so an older request cannot replace a newer query.
  const {
    currentData: binarySearchResponse,
    isFetching: isBinarySearching,
    isError: isBinarySearchError,
    error: binarySearchError,
    refetch: refetchBinarySearch,
  } = useSearchDistributorBinaryTreeQuery(
    { query: debouncedSearchQuery },
    { skip: !searchReady, refetchOnMountOrArgChange: true },
  );

  useEffect(() => {
    if (!searchOpen || !trimmedSearchQuery) {
      setDebouncedSearchQuery("");
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(trimmedSearchQuery);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [trimmedSearchQuery, searchOpen]);

  // TC dropdown state.
  const [rootDropdownOpen, setRootDropdownOpen] = useState(false);

  const [contentSize, setContentSize] = useState<TreeSize>({
    w: 0,
    h: 0,
  });

  const searchRef = useRef<HTMLDivElement>(null);
  const rootDropdownRef = useRef<HTMLDivElement>(null);
  const treeViewportRef = useRef<HTMLDivElement>(null);
  const treeContentRef = useRef<HTMLDivElement>(null);

  const invertScrollRef = useRef(invertScroll);

  const dragRef = useRef<DragState>({
    active: false,
    moved: false,
    x: 0,
    y: 0,
    left: 0,
    top: 0,
  });

  // Only use expansions belonging to this exact initial GET response.
  const currentCache =
    expansionCache?.source === response ? expansionCache : null;
  const completedExpansions = currentCache?.completed ?? EMPTY_COMPLETED;
  const data = useMemo(() => {
    if (!response?.data) return undefined;
    const original = response.data;
    if (!currentCache) return original;
    return {
      ...original,
      root:
        currentCache.rows.find(
          (member) => memberKey(member) === memberKey(original.root),
        ) ?? original.root,
      rows: currentCache.rows,
      total_nodes: currentCache.rows.length,
    };
  }, [response, currentCache]);

  // Ignore/abort expansion results from an obsolete GET response or unmounted page.
  useEffect(() => {
    setExpandingId(null);
    setExpansionStatus("");
    return () => {
      const operation = operationRef.current;
      if (operation && operation.source === response) {
        operationRef.current = null;
        operation.abort?.();
      }
    };
  }, [response]);

  useEffect(() => {
    invertScrollRef.current = invertScroll;
  }, [invertScroll]);

  // --------------------------------------------------
  // ROOT META + DISPLAY BA ID + TC OPTIONS
  // --------------------------------------------------

  const rootMeta = data?.root as GenealogyMemberWithMeta | undefined;

  const displayBaId =
    rootMeta?.display_ba_id?.trim() || deriveDisplayBaId(rootMeta?.ba_id);

  // The requested full_name is displayed where VIEW ROOT was shown.
  const rootDisplayName = rootMeta ? memberName(rootMeta) : "Unknown Member";

  /**
   * TC dropdown includes rows whose BA ID is either exactly the display BA ID
   * or starts with `${display_ba_id}-`. Only rows carrying a TC label are shown.
   */
  const rootTCOptions = useMemo(() => {
    if (!data || !displayBaId) return [];

    const rows: GenealogyMemberWithMeta[] = [
      ...((data.rows ?? []) as GenealogyMemberWithMeta[]),
    ];

    // Include root if the API does not also include it in rows.
    if (
      data.root &&
      !rows.some((member) => memberKey(member) === memberKey(data.root))
    ) {
      rows.unshift(data.root as GenealogyMemberWithMeta);
    }

    const matchingMembers = rows.filter((member) => {
      const baId = member.ba_id?.trim() || "";
      const tcLabel = member.tc_label?.trim();

      return (
        Boolean(tcLabel) &&
        (baId === displayBaId || baId.startsWith(`${displayBaId}-`))
      );
    });

    // Deduplicate by actual member ID.
    const uniqueMembers = Array.from(
      new Map(matchingMembers.map((member) => [memberKey(member), member])).values(),
    );

    return uniqueMembers.sort((a, b) => {
      const sequenceA = Number(a.tc_sequence ?? Number.MAX_SAFE_INTEGER);
      const sequenceB = Number(b.tc_sequence ?? Number.MAX_SAFE_INTEGER);

      if (sequenceA !== sequenceB) {
        return sequenceA - sequenceB;
      }

      return (a.tc_label || "").localeCompare(b.tc_label || "");
    });
  }, [data, displayBaId]);

  // --------------------------------------------------
  // BUILD TREE
  // --------------------------------------------------

  const tree = useMemo(() => {
    if (!data) return null;

    const rows = data.rows ?? [];
    const root =
      data.root ?? rows.find((member) => Number(member.level) === 0) ?? rows[0];

    if (!root) return null;

    return buildGenealogyTree(root, rows);
  }, [data]);

  // --------------------------------------------------
  // INDEX ALL LOADED MEMBERS
  // --------------------------------------------------

  const nodesById = useMemo(() => {
    const index = new Map<string, MemberTreeNode>();

    if (!tree) return index;

    const visit = (root: MemberTreeNode) => {
      const stack = [root];
      while (stack.length) {
        const node = stack.pop()!;
        const id = memberKey(node.member);
        if (index.has(id)) continue;
        index.set(id, node);
        if (node.right) stack.push(node.right);
        if (node.left) stack.push(node.left);
      }
    };

    visit(tree);

    // Index only genuine search-result roots returned by the authenticated API.
    // If the intervening ancestors are not loaded, render the result as a focused
    // branch without inventing parent records or changing the main tree topology.
    if (data && currentCache?.searchRootIds?.size) {
      const rows = data.rows ?? [];
      const byId = new Map(rows.map((member) => [memberKey(member), member]));
      for (const id of currentCache.searchRootIds) {
        const member = byId.get(id);
        if (member && !index.has(id)) visit(buildGenealogyTree(member, rows));
      }
    }
    return index;
  }, [tree, data, currentCache]);

  const currentRootId =
    activeRootId && nodesById.has(activeRootId)
      ? activeRootId
      : (tree ? memberKey(tree.member) : "");

  const displayedTree = nodesById.get(currentRootId) ?? tree;

  const branchInspection = useMemo(
    () => inspectBranch(displayedTree, completedExpansions),
    [displayedTree, completedExpansions],
  );
  const pendingTargets = branchInspection.targets;
  const nodesByBaId = useMemo(() => {
    const index = new Map<string, string>();
    for (const node of nodesById.values()) {
      if (node.member.ba_id) index.set(node.member.ba_id, memberKey(node.member));
    }
    return index;
  }, [nodesById]);
  // Keep the old renderer and its BA-ID callbacks for fully visible branches.
  const legacyTree = useMemo(() => {
    if (!displayedTree || !data || branchInspection.hasExternal) return null;
    const rows: GenealogyMember[] = [];
    const stack = [displayedTree];
    while (stack.length) {
      const node = stack.pop()!;
      rows.push(node.member);
      if (node.right) stack.push(node.right);
      if (node.left) stack.push(node.left);
    }
    return buildLegacyGenealogyTree(displayedTree.member, rows);
  }, [displayedTree, data, branchInspection.hasExternal]);
  const legacyCompleted = useMemo(() => {
    const ids = new Set<string>();
    for (const id of completedExpansions) {
      const baId = nodesById.get(id)?.member.ba_id;
      if (baId) ids.add(baId);
    }
    return ids;
  }, [completedExpansions, nodesById]);

  // Single branch: one request. Expand All: sequential requests for the
  // displayed branch, including new frontier nodes, up to the action limit.
  const runExpansion = useCallback(
    async (nodeId: string, all = false) => {
      if (!response?.data || !data || operationRef.current || isFetching)
        return;
      const initialNode = nodesById.get(nodeId);
      if (!initialNode) return;
      if (
        !all &&
        (!canRequestExpansion(initialNode.member) ||
          completedExpansions.has(nodeId))
      )
        return;

      const operation: ExpansionOperation = { source: response };
      operationRef.current = operation;
      setExpandingId(nodeId);
      setSearchError("");
      setExpansionStatus(
        all ? "Loading additional branches..." : "Loading member downline...",
      );

      let members = new Map<string, GenealogyMember>();
      for (const member of data.rows ?? []) members.set(memberKey(member), member);
      members.set(memberKey(data.root), data.root);
      const completed = new Set(completedExpansions);
      let requests = 0;
      let added = 0;

      try {
        while (
          operationRef.current === operation &&
          requests < MAX_EXPANSIONS_PER_ACTION
        ) {
          let target: GenealogyMember | undefined;
          if (all) {
            const root = members.get(nodeId);
            if (!root) break;
            const subtree = buildGenealogyTree(
              root,
              Array.from(members.values()),
            );
            target = findExpansionTargets(subtree, completed)[0];
          } else {
            if (requests > 0) break;
            target = members.get(nodeId);
          }
          if (
            !target ||
            !canRequestExpansion(target) ||
            completed.has(memberKey(target))
          )
            break;
          setExpandingId(memberKey(target));
          const request = expandTree({
            ba_id: target.ba_id!,
            depth: EXPANSION_DEPTH,
            expansion_token: target.expansion_token!,
          });
          operation.abort = () => request.abort();
          const result = await request.unwrap();
          if (operationRef.current !== operation) return;
          operation.abort = undefined;
          const previousSize = members.size;
          const merged = mergeExpansion(members, target, result);
          // An advertised far end may legitimately be beyond the five-level API
          // window. Save valid partial results before considering further requests.
          members = merged;
          completed.add(memberKey(target));
          requests += 1;
          added += members.size - previousSize;
          setExpansionCache({
            source: response,
            rows: Array.from(members.values()),
            completed: new Set(completed),
            searchRootIds: currentCache?.searchRootIds,
          });
        }
        if (operationRef.current !== operation) return;
        const branchRoot = members.get(nodeId);
        const inspection = inspectBranch(
          branchRoot ? buildGenealogyTree(branchRoot, Array.from(members.values())) : null,
          completed,
        );
        const remaining = inspection.targets.length;
        setExpansionStatus(
          `${added} additional nodes loaded.${remaining ? ` ${remaining} expandable positions remaining. Use Expand All or Load more.` : inspection.hasMissing ? " More downline exists, but no further authorized expansion is available from this view. Refresh or contact support." : " All advertised branches in this view are loaded."}`,
        );
      } catch (error) {
        if (operationRef.current !== operation) return;
        setSearchError(expansionErrorMessage(error));
        setExpansionStatus(
          requests
            ? `${added} additional nodes loaded before the error.`
            : "Branch loading failed. Please retry.",
        );
      } finally {
        if (operationRef.current === operation) {
          operationRef.current = null;
          setExpandingId(null);
        }
      }
    },
    [response, data, nodesById, completedExpansions, currentCache, expandTree, isFetching],
  );

  // The initial query currently has no argument. If the backend still defaults
  // to depth 3, use its authorized root token once to load depth 5 automatically.
  useEffect(() => {
    if (!response?.data || response.success === false || isFetching || isError || operationRef.current) return;
    if (initialDepthAttemptRef.current === response) return;
    const root = response.data.root;
    if (!root) return;
    initialDepthAttemptRef.current = response;
    if (Number(response.data.depth ?? 3) < INITIAL_DEPTH && canRequestExpansion(root)) {
      void runExpansion(memberKey(root));
    }
  }, [response, isFetching, isError, runExpansion]);

  const currentRootMember =
    nodesById.get(currentRootId)?.member ?? tree?.member;

  const currentRootTC =
    (currentRootMember as GenealogyMemberWithMeta | undefined)?.tc_label ||
    "Select TC";

  // --------------------------------------------------
  // SEARCH: NAME + BA ID
  // --------------------------------------------------

  const searchLoading = Boolean(
    searchOpen && trimmedSearchQuery && (!searchReady || isBinarySearching || (!binarySearchResponse && !isBinarySearchError)),
  );
  const searchFailed = Boolean(
    searchReady && !searchLoading && (isBinarySearchError || binarySearchResponse?.success === false),
  );

  const searchErrorDetails = getBinarySearchErrorDetails(binarySearchError);
  const searchBackendMessage = isBinarySearchError
    ? searchErrorDetails.message
    : binarySearchResponse?.success === false
      ? binarySearchResponse.message
      : undefined;

  const searchSuggestion = Boolean(
    searchFailed &&
    searchBackendMessage &&
    (
      searchErrorDetails.status === 400 ||
      searchErrorDetails.status === 422 ||
      /full name or BA ID|more specific search/i.test(searchBackendMessage)
    ),
  );

  const searchFailureMessage = searchBackendMessage || "Unable to search members. Please try again.";

  const searchResults = useMemo(() => {
    if (!searchReady || searchLoading || searchFailed || !binarySearchResponse?.success || !binarySearchResponse.found) return [];
    const query = normalizeSearch(trimmedSearchQuery);
    const members = Array.isArray(binarySearchResponse.data) ? binarySearchResponse.data : [];
    const unique = new Map<string, GenealogyMember>();
    for (const member of members) {
      // Retain server masking; do not make external identities searchable locally.
      if (member.member_id != null && !isExternalMember(member)) unique.set(memberKey(member), member);
    }
    const priority = (member: GenealogyMember) =>
      normalizeSearch(member.ba_id) === query ? 0 : normalizeSearch(memberName(member)) === query ? 1 : 2;
    return Array.from(unique.values()).sort((a, b) =>
      priority(a) - priority(b) || memberName(a).localeCompare(memberName(b)) || a.ba_id.localeCompare(b.ba_id),
    );
  }, [searchReady, searchLoading, searchFailed, binarySearchResponse, trimmedSearchQuery]);

  // --------------------------------------------------
  // CLOSE SEARCH DROPDOWN
  // --------------------------------------------------

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (
        searchRef.current &&
        !searchRef.current.contains(event.target as Node)
      ) {
        setSearchOpen(false);
      }
    };

    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  // --------------------------------------------------
  // CLOSE TC DROPDOWN
  // --------------------------------------------------

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        rootDropdownRef.current &&
        !rootDropdownRef.current.contains(event.target as Node)
      ) {
        setRootDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  // --------------------------------------------------
  // CENTER TREE
  // --------------------------------------------------

  const centerTreeInViewport = useCallback(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const viewport = treeViewportRef.current;
        if (!viewport) return;

        viewport.scrollLeft = Math.max(
          0,
          (viewport.scrollWidth - viewport.clientWidth) / 2,
        );

        viewport.scrollTop = invertScrollRef.current
          ? Math.max(0, viewport.scrollHeight - viewport.clientHeight)
          : 0;
      });
    });
  }, []);

  // --------------------------------------------------
  // OPEN MEMBER BRANCH
  // --------------------------------------------------

  const openBranch = useCallback(
    (nodeId: string) => {
      if (operationRef.current || isFetching) return;
      const target = nodesById.get(nodeId);

      if (!target) {
        setSearchError(
          "This member is not in the currently loaded genealogy tree.",
        );
        setRootDropdownOpen(false);
        return;
      }

      pendingSearchExpansionRef.current = null;
      setSearchError("");
      setSearchQuery("");
      setSearchOpen(false);
      setRootDropdownOpen(false);

      if (nodeId === currentRootId) {
        setCollapsed(false);
        centerTreeInViewport();
        void runExpansion(nodeId);
        return;
      }

      setBranchHistory((previous) => [...previous, currentRootId]);
      setActiveRootId(nodeId);
      setCollapsed(false);
      setZoom(DEFAULT_ZOOM);
      setContentSize({ w: 0, h: 0 });
      void runExpansion(nodeId);
    },
    [nodesById, currentRootId, centerTreeInViewport, runExpansion, isFetching],
  );

  // --------------------------------------------------
  // OPEN A BACKEND SEARCH RESULT (including unloaded deeper levels)
  // --------------------------------------------------

  const openSearchResult = useCallback((member: GenealogyMember) => {
    if (!response?.data || !data || operationRef.current || isFetching || isExternalMember(member)) return;
    const id = memberKey(member);
    const original = response.data;
    const previousMember = nodesById.get(id)?.member;
    const globalLevel = member.global_level ?? previousMember?.global_level ?? previousMember?.level ?? member.level;
    const selected: GenealogyMember = {
      ...previousMember,
      ...member,
      level: globalLevel,
      global_level: globalLevel,
    };

    setExpansionCache((previous) => {
      const cache = previous?.source === response ? previous : null;
      const members = new Map<string, GenealogyMember>();
      for (const row of cache?.rows ?? original.rows ?? []) members.set(memberKey(row), row);
      const rootId = memberKey(original.root);
      if (!members.has(rootId)) members.set(rootId, original.root);
      members.set(id, selected);
      const searchRootIds = new Set(cache?.searchRootIds ?? []);
      searchRootIds.add(id);
      return {
        source: response,
        rows: Array.from(members.values()),
        completed: cache?.completed ?? EMPTY_COMPLETED,
        searchRootIds,
      };
    });

    pendingSearchExpansionRef.current = { source: response, id };
    if (currentRootId && id !== currentRootId) {
      setBranchHistory((history) => [...history, currentRootId]);
    }
    setActiveRootId(id);
    setSearchError("");
    setExpansionStatus("");
    setSearchQuery("");
    setSearchOpen(false);
    setRootDropdownOpen(false);
    setCollapsed(false);
    setZoom(DEFAULT_ZOOM);
    setContentSize({ w: 0, h: 0 });
    centerTreeInViewport();
  }, [response, data, nodesById, currentRootId, isFetching, centerTreeInViewport]);

  // Wait until the real result has entered the index, then reuse the existing
  // token-based expansion handler. A leaf result needs no expansion request.
  useEffect(() => {
    const pending = pendingSearchExpansionRef.current;
    if (!pending) return;
    if (pending.source !== response) {
      pendingSearchExpansionRef.current = null;
      return;
    }
    if (currentRootId !== pending.id || isFetching || operationRef.current) return;
    const target = nodesById.get(pending.id);
    if (!target) return;
    pendingSearchExpansionRef.current = null;
    if (canRequestExpansion(target.member) && !completedExpansions.has(pending.id)) {
      void runExpansion(pending.id);
    }
  }, [response, currentRootId, nodesById, completedExpansions, isFetching, runExpansion]);

  // --------------------------------------------------
  // BACK NAVIGATION
  // --------------------------------------------------

  const goBackBranch = () => {
    pendingSearchExpansionRef.current = null;
    const previous = branchHistory[branchHistory.length - 1];
    if (!previous) return;

    setBranchHistory((history) => history.slice(0, -1));
    setActiveRootId(previous);
    setCollapsed(false);
    setZoom(DEFAULT_ZOOM);
    setContentSize({ w: 0, h: 0 });
  };

  // --------------------------------------------------
  // SHOW FULL TREE
  // --------------------------------------------------

  const showFullTree = () => {
    pendingSearchExpansionRef.current = null;
    setActiveRootId(null);
    setBranchHistory([]);
    setSearchQuery("");
    setSearchError("");
    setSearchOpen(false);
    setRootDropdownOpen(false);
    setCollapsed(false);
    setZoom(DEFAULT_ZOOM);
    setContentSize({ w: 0, h: 0 });
    centerTreeInViewport();
  };

  const refreshTree = () => {
    const operation = operationRef.current;
    operationRef.current = null;
    operation?.abort?.();
    initialDepthAttemptRef.current = null;
    setExpansionCache(null);
    setExpandingId(null);
    setExpansionStatus("");
    showFullTree();
    void refetch();
  };

  const expandAllBranches = () => {
    setCollapsed(false);
    if (currentRootId) void runExpansion(currentRootId, true);
  };

  // --------------------------------------------------
  // MEASURE TREE SIZE
  // --------------------------------------------------

  useEffect(() => {
    const element = treeContentRef.current;
    if (!element) return;

    const update = () => {
      const nextWidth = element.offsetWidth;
      const nextHeight = element.offsetHeight;

      setContentSize((previous) => {
        if (previous.w === nextWidth && previous.h === nextHeight) {
          return previous;
        }

        return {
          w: nextWidth,
          h: nextHeight,
        };
      });
    };

    update();

    const observer = new ResizeObserver(update);
    observer.observe(element);

    return () => observer.disconnect();
  }, [displayedTree, collapsed]);

  // --------------------------------------------------
  // WHEEL NAVIGATION
  // --------------------------------------------------

  useEffect(() => {
    const viewport = treeViewportRef.current;
    if (!viewport) return;

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) return;

      if (event.shiftKey && viewport.scrollWidth > viewport.clientWidth) {
        event.preventDefault();
        viewport.scrollLeft += event.deltaY || event.deltaX;
        return;
      }

      if (viewport.scrollHeight > viewport.clientHeight + 1) {
        return;
      }

      if (
        window.matchMedia("(min-width: 1024px)").matches &&
        Math.abs(event.deltaY) > Math.abs(event.deltaX) &&
        viewport.scrollWidth > viewport.clientWidth + 1
      ) {
        event.preventDefault();
        viewport.scrollLeft += event.deltaY;
      }
    };

    viewport.addEventListener("wheel", onWheel, {
      passive: false,
    });

    return () => viewport.removeEventListener("wheel", onWheel);
  }, [displayedTree]);

  // --------------------------------------------------
  // MOUSE DRAG PANNING
  // --------------------------------------------------

  const onTreePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0) {
      return;
    }

    const target = event.target as HTMLElement;

    if (target.closest("button, input, select, textarea, [role='button']")) {
      return;
    }

    const viewport = treeViewportRef.current;
    if (!viewport) return;

    dragRef.current = {
      active: true,
      moved: false,
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
  };

  const onTreePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const viewport = treeViewportRef.current;

    if (!drag.active || !viewport) return;

    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;

    if (!drag.moved && Math.abs(dx) + Math.abs(dy) <= 4) {
      return;
    }

    drag.moved = true;

    if (!viewport.hasPointerCapture(event.pointerId)) {
      viewport.setPointerCapture(event.pointerId);
    }

    viewport.scrollLeft = drag.left - dx;
    viewport.scrollTop = drag.top - dy;
  };

  const onTreePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    dragRef.current.active = false;

    const viewport = treeViewportRef.current;

    if (viewport?.hasPointerCapture(event.pointerId)) {
      viewport.releasePointerCapture(event.pointerId);
    }
  };

  // --------------------------------------------------
  // SCROLL DOWN
  // --------------------------------------------------

  const scrollHierarchyDown = () => {
    const viewport = treeViewportRef.current;
    if (!viewport) return;

    viewport.scrollBy({
      top: Math.max(240, viewport.clientHeight * 0.65),
      behavior: "smooth",
    });
  };

  // --------------------------------------------------
  // ZOOM
  // --------------------------------------------------

  const handleZoomIn = () => {
    setZoom((current) => clampZoom(current + 0.1));
  };

  const handleZoomOut = () => {
    setZoom((current) => clampZoom(current - 0.1));
  };

  // --------------------------------------------------
  // FIT TO VIEW
  // --------------------------------------------------

  const handleFitToView = () => {
    const viewport = treeViewportRef.current;
    const element = treeContentRef.current;

    if (!viewport || !element) return;

    const realWidth = Math.max(1, element.offsetWidth);
    const realHeight = Math.max(1, element.offsetHeight);

    const width = Math.max(1, viewport.clientWidth - 60);
    const height = Math.max(1, viewport.clientHeight - 60);

    const nextZoom = clampZoom(
      Math.min(1, width / realWidth, height / realHeight),
    );

    setZoom(nextZoom);
    centerTreeInViewport();
  };

  // --------------------------------------------------
  // INITIAL TREE POSITION
  // --------------------------------------------------

  useEffect(() => {
    if (!displayedTree) return;

    centerTreeInViewport();
  }, [
    displayedTree,
    zoom,
    invertScroll,
    collapsed,
    contentSize.w,
    contentSize.h,
    centerTreeInViewport,
  ]);

  // --------------------------------------------------
  // RESET
  // --------------------------------------------------

  const handleReset = () => {
    showFullTree();
    setInvertScroll(false);
    setCollapsed(false);
    setZoom(DEFAULT_ZOOM);
  };

  // --------------------------------------------------
  // FULLSCREEN
  // --------------------------------------------------

  const handleFullscreen = async () => {
    const viewport = treeViewportRef.current;
    if (!viewport) return;

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (viewport.requestFullscreen) {
        await viewport.requestFullscreen();
      }
    } catch (error) {
      console.error("Unable to toggle fullscreen:", error);
    }
  };

  // --------------------------------------------------
  // LOADING
  // --------------------------------------------------

  if (isLoading) {
    return <TreeLoader />;
  }

  // --------------------------------------------------
  // ERROR
  // --------------------------------------------------

  if (isError || response?.success === false) {
    return (
      <div className="flex min-h-[400px] w-full flex-col items-center justify-center rounded-[12px] border border-[#edf0f3] bg-white p-6 text-center">
        <AlertCircle className="h-9 w-9 text-[#dc3545]" />

        <h2 className="mt-3 text-[16px] font-bold text-[#1a2332]">
          Unable to load Binary Tree
        </h2>

        <p className="mt-1 max-w-md text-[13px] text-[#8a92a6]">
          The genealogy data could not be loaded. Please try again.
        </p>

        <button
          type="button"
          onClick={() => refetch()}
          className="mt-4 flex items-center gap-2 rounded-lg bg-[#1a2332] px-4 py-2.5 text-[12px] font-semibold text-white hover:bg-[#2c3a50]"
        >
          <RefreshCw size={14} />
          Retry
        </button>
      </div>
    );
  }

  // --------------------------------------------------
  // EMPTY RESPONSE
  // --------------------------------------------------

  if (!data || !tree) {
    return (
      <div className="flex min-h-[400px] w-full flex-col items-center justify-center rounded-[12px] border border-[#edf0f3] bg-white p-6 text-center">
        <Network size={32} className="text-[#98a2b3]" />

        <p className="mt-3 text-[14px] font-semibold text-[#1a2332]">
          No genealogy data found
        </p>

        <button
          type="button"
          onClick={() => refetch()}
          className="mt-4 rounded-lg border border-[#e5e9ef] px-4 py-2 text-[12px] font-semibold text-[#1a2332] hover:bg-[#f7f8fa]"
        >
          Refresh
        </button>
      </div>
    );
  }

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <div className="w-full min-w-0 rounded-[24px] border border-[#E0E8F3] bg-white p-3 shadow-[0_12px_40px_-22px_rgba(23,43,77,.24)] sm:p-5">
      {/* HEADER */}
      <div className="relative mb-5 overflow-hidden rounded-[23px] bg-gradient-to-br from-[#172C4D] via-[#244C89] to-[#3673CE] px-5 py-6 text-white shadow-[0_16px_36px_-22px_rgba(23,44,77,.7)] sm:px-7 sm:py-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full border-[35px] border-white/[.06]"
        />

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[15px] border border-white/20 bg-white/15">
              <Network className="h-6 w-6 text-white" />
            </div>

            <div className="min-w-0">
              <p className="mb-1 text-[10px] font-extrabold uppercase tracking-[.17em] text-[#C6DEFF]">
                Network workspace
              </p>

              <h1 className="text-[23px] font-extrabold tracking-[-.035em] sm:text-[28px]">
                Your Binary Team Tree
              </h1>

              <p className="mt-1 max-w-2xl text-[12px] leading-5 text-[#DDEAFF] sm:text-[13px]">
                Explore your team, search for a member or open any member to
                load more levels of their downline.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* SEARCH AND FILTERS */}
      <div className="flex flex-col gap-4 rounded-[19px] border border-[#DEE7F3] bg-[#F8FAFD] p-4 sm:p-5 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex items-center gap-2 text-[12px] font-extrabold text-[#1F3C65]">
            <Search size={15} />
            Find a member or branch
          </div>

          <p className="mb-3 text-[12px] leading-5 text-[#667B96]">
            Search your network by member name or BA ID, including deeper levels.
            Select a result to open their branch.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* ROOT FULL NAME + TC DROPDOWN */}
            <div className="flex min-w-0 flex-wrap items-center gap-2.5">
              <span
                title={rootDisplayName}
                className="max-w-[190px] truncate text-[12px] font-bold text-[#1a3559]"
              >
                {rootDisplayName}
              </span>

              <div ref={rootDropdownRef} className="relative">
                <button
                  type="button"
                  onClick={() => setRootDropdownOpen((previous) => !previous)}
                  aria-haspopup="listbox"
                  aria-expanded={rootDropdownOpen}
                  title="Select a TC member"
                  className="flex h-[44px] min-w-[145px] items-center justify-between gap-3 rounded-[12px] border border-[#C9D8EB] bg-[#EDF4FF] px-4 text-left transition-all hover:border-[#8CAFE6] hover:bg-[#E5EFFF] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#3268C8]/10"
                >
                  <span className="text-[13px] font-extrabold tracking-[-.01em] text-[#1D3557]">
                    {currentRootTC}
                  </span>

                  <ChevronDown
                    size={16}
                    className={`shrink-0 text-[#8394AC] transition-transform duration-200 ${
                      rootDropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {rootDropdownOpen && (
                  <div
                    role="listbox"
                    aria-label="Select TC member"
                    className="absolute left-0 top-[52px] z-[120] w-[280px] max-w-[calc(100vw-40px)] overflow-hidden rounded-[15px] border border-[#D9E6F5] bg-white shadow-[0_20px_50px_rgba(18,43,83,.18)]"
                  >
                    <div className="border-b border-[#EDF1F6] bg-[#F7FAFF] px-4 py-3">
                      <p className="text-[12px] font-extrabold text-[#1D3557]">
                        Select TC
                      </p>
                      <p className="mt-1 text-[10px] text-[#8493A8]">
                        Choose a member to view their branch
                      </p>
                    </div>

                    <div className="max-h-[300px] overflow-y-auto overscroll-contain p-2">
                      {rootTCOptions.length > 0 ? (
                        <div className="space-y-1">
                          {rootTCOptions.map((member) => {
                            const isActive = memberKey(member) === currentRootId;
                            const tcLabel = member.tc_label || "N/A";

                            return (
                              <button
                                key={memberKey(member)}
                                type="button"
                                role="option"
                                aria-selected={isActive}
                                onClick={() => openBranch(memberKey(member))}
                                className={`flex w-full items-center justify-between gap-3 rounded-[10px] border px-3 py-3 text-left transition-colors ${
                                  isActive
                                    ? "border-[#C9DDFB] bg-[#EEF5FF]"
                                    : "border-transparent hover:bg-[#F3F7FD]"
                                }`}
                              >
                                <span className="min-w-0 flex-1">
                                  <span
                                    className={`block text-[13px] font-extrabold ${
                                      isActive
                                        ? "text-[#245BB0]"
                                        : "text-[#1D3557]"
                                    }`}
                                  >
                                    {tcLabel}
                                  </span>

                                  <span
                                    className="mt-1 block truncate text-[10px] font-medium text-[#8291A7]"
                                    title={member.ba_id}
                                  >
                                    {member.ba_id}
                                  </span>
                                </span>

                                {isActive && (
                                  <span className="shrink-0 rounded-full bg-[#DCEBFF] px-2 py-1 text-[9px] font-bold text-[#285DAE]">
                                    Selected
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="px-3 py-6 text-center">
                          <Network
                            size={22}
                            className="mx-auto text-[#A0AEC0]"
                          />
                          <p className="mt-2 text-[12px] font-semibold text-[#475569]">
                            No TC members found
                          </p>
                          <p className="mt-1 text-[10px] text-[#94A3B8]">
                            No matching TC records are available.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* SEARCH DROPDOWN */}
            <div
              ref={searchRef}
              className="relative w-full min-w-[220px] sm:w-[310px]"
            >
              <div className="flex h-[54px] items-center gap-2.5 rounded-[13px] border border-[#C7D7EB] bg-white px-3 focus-within:border-[#3268C8] focus-within:ring-4 focus-within:ring-[#3268C8]/10">
                <Search size={18} className="shrink-0 text-[#64748b]" />

                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => {
                    setSearchQuery(event.target.value);
                    setSearchOpen(true);
                    setSearchError("");
                  }}
                  onFocus={() => setSearchOpen(true)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      if (!trimmedSearchQuery) return;
                      setSearchOpen(true);
                      setDebouncedSearchQuery(trimmedSearchQuery);
                      if (!searchReady || searchLoading || searchFailed) return;
                      const query = normalizeSearch(trimmedSearchQuery);
                      const exactBAId = searchResults.find((member) => normalizeSearch(member.ba_id) === query);
                      const exactNames = searchResults.filter((member) => normalizeSearch(memberName(member)) === query);
                      const match = exactBAId || (exactNames.length === 1 ? exactNames[0] : undefined) || (searchResults.length === 1 ? searchResults[0] : undefined);
                      if (match) openSearchResult(match);
                    }

                    if (event.key === "Escape") {
                      setSearchOpen(false);
                    }
                  }}
                  autoComplete="off"
                  aria-expanded={searchOpen && Boolean(trimmedSearchQuery)}
                  placeholder="Search member name or BA ID..."
                  aria-label="Search member name or BA ID across all levels"
                  className="w-full min-w-0 bg-transparent text-[13px] font-semibold text-[#1D3557] outline-none placeholder:font-normal placeholder:text-[#8FA0B7]"
                />

                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSearchOpen(false);
                      setSearchError("");
                    }}
                    aria-label="Clear search"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#64748b] hover:bg-[#EFF4FA] hover:text-[#1D3557]"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              {searchOpen && trimmedSearchQuery && (
                <div className="absolute left-0 right-0 top-[62px] z-[100] max-h-[420px] overflow-y-auto overscroll-contain rounded-[16px] border border-[#D9E6F5] bg-white p-2 shadow-[0_20px_50px_rgba(18,43,83,.18)]">
                  {searchLoading ? (
                    <div role="status" className="flex items-center justify-center gap-2 px-3 py-6 text-[12px] font-semibold text-[#3268C8]">
                      <Loader2 size={17} className="animate-spin" /> Searching members...
                    </div>
                  ) : searchSuggestion ? (
                    <div role="status" className="flex items-start gap-2.5 rounded-[10px] bg-[#EFF5FF] px-3 py-3.5">
                      <Search size={17} className="mt-0.5 shrink-0 text-[#3268C8]" />
                      <p className="text-[12px] font-medium leading-5 text-[#244269]">
                        {searchFailureMessage}
                      </p>
                    </div>
                  ) : searchFailed ? (
                    <div role="alert" className="px-3 py-5 text-center">
                      <AlertCircle size={20} className="mx-auto text-red-500" />
                      <p className="mt-2 text-[12px] font-semibold text-[#475569]">{searchFailureMessage}</p>
                      <button type="button" onClick={() => void refetchBinarySearch()} className="mt-3 rounded-lg border border-[#D9E6F5] px-3 py-1.5 text-[12px] font-bold text-[#3268C8] hover:bg-[#EFF5FF]">Retry</button>
                    </div>
                  ) : searchResults.length > 0 ? (
                    <>
                      <div className="mb-1 border-b border-[#EDF1F6] px-3 py-2 text-[11px] font-semibold text-[#64748b]" role="status">
                        {searchResults.length} {searchResults.length === 1 ? "member" : "members"} found
                      </div>
                      <div className="space-y-1">
                        {searchResults.map((member) => {
                          const displayName = memberName(member);
                          const memberBAId = member.ba_id;
                          const globalLevel = member.global_level ?? (searchResults.length === 1 ? binarySearchResponse?.global_level : null);
                          return (
                            <button
                              key={memberKey(member)}
                              type="button"
                              disabled={Boolean(expandingId) || isFetching}
                              onClick={() => openSearchResult(member)}
                              className="flex w-full items-center justify-between gap-2 rounded-[10px] px-3 py-3 text-left transition-colors hover:bg-[#EFF5FF] active:bg-[#E4EEFC] disabled:cursor-wait disabled:opacity-50"
                            >
                              <span className="min-w-0 flex-1">
                                <span className="block break-words text-[13px] font-bold leading-5 text-[#172C4D]" title={displayName}>
                                  {displayName}
                                </span>
                                <span className="mt-1 block break-all text-[11px] font-semibold tracking-[.02em] text-[#3268C8]" title={memberBAId}>
                                  BA ID: {memberBAId}
                                </span>
                                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[#64748b]">
                                  {member.tc_label && <span className="rounded bg-[#E8F0FC] px-1.5 py-0.5 font-semibold text-[#244269]">{member.tc_label}</span>}
                                  {globalLevel != null && <span>Level {globalLevel}</span>}
                                </span>
                              </span>
                              <Network size={15} className="shrink-0 text-[#3268C8]" />
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div className="px-3 py-5 text-center" role="status">
                      <Search size={20} className="mx-auto text-[#A0AEC0]" />
                      <p className="mt-2 text-[12px] font-semibold text-[#475569]">
                        {binarySearchResponse?.search_complete === false ? "No match in the current search results" : "No matching member found"}
                      </p>
                      <p className="mt-1 text-[11px] text-[#64748b]">Try searching with another name or BA ID.</p>
                    </div>
                  )}

                  {!searchLoading && !searchFailed && (binarySearchResponse?.next_cursor || binarySearchResponse?.search_complete === false || (binarySearchResponse?.total ?? 0) > searchResults.length) && (
                    <div className="mt-1 border-t border-[#EDF1F6] px-3 py-2.5 text-center text-[11px] text-[#64748b]">
                      More results may be available. Enter a more specific name or BA ID.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* REFRESH */}
            <button
              type="button"
              onClick={refreshTree}
              disabled={isFetching}
              className="flex h-[44px] items-center gap-2 rounded-[11px] border border-[#D8E3F1] bg-white px-4 text-[12px] font-bold text-[#2A476F] hover:bg-[#EDF4FD] disabled:opacity-50"
            >
              <RefreshCw
                size={15}
                className={isFetching ? "animate-spin" : ""}
              />
              Refresh
            </button>

            {/* REVERSE TREE */}
            <button
              type="button"
              onClick={() => setInvertScroll((value) => !value)}
              aria-pressed={invertScroll}
              aria-label={
                invertScroll
                  ? "Restore root at top"
                  : "Invert hierarchy vertically with root at bottom"
              }
              title={
                invertScroll
                  ? "Root at bottom, descendants above. Click to restore."
                  : "Flip the tree top-to-bottom while keeping left and right legs unchanged."
              }
              className="flex h-[44px] items-center gap-2 rounded-[11px] border border-[#D8E3F1] bg-white px-4 transition-colors hover:bg-[#EDF4FD]"
            >
              <span
                className={`relative h-5 w-9 rounded-full transition-colors ${
                  invertScroll ? "bg-[#1a2332]" : "bg-[#e5e9ef]"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all ${
                    invertScroll ? "left-[18px]" : "left-0.5"
                  }`}
                />
              </span>

              <span className="whitespace-nowrap text-[11px] font-medium text-[#1a2332]">
                Reverse tree direction
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* MAIN CONTENT */}
      <div className="mt-5 w-full min-w-0">
        <div className="w-full min-w-0">
          {/* TOOLBAR */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-t-[18px] border border-[#DCE6F2] bg-[#F4F8FD] px-4 py-4 sm:px-5">
            <div className="min-w-0">
              <h3 className="text-[17px] font-extrabold text-[#1A3559]">
                Team Hierarchy
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={scrollHierarchyDown}
                className="inline-flex h-[36px] items-center gap-1.5 rounded-md border border-[#e5e9ef] bg-white px-3 text-[11px] font-semibold text-[#1a2332] hover:bg-[#f5f6fa] lg:hidden"
                aria-label="Scroll down the team hierarchy"
              >
                <ChevronDown size={15} />
                Scroll Down
              </button>

              {branchHistory.length > 0 && (
                <button
                  type="button"
                  onClick={goBackBranch}
                  className="inline-flex h-[42px] items-center gap-1.5 rounded-[11px] border border-[#D7E2F0] bg-white px-3.5 text-[12px] font-bold text-[#244269] hover:bg-[#EAF2FC]"
                >
                  <ArrowLeft size={14} />
                </button>
              )}

              {currentRootId !== memberKey(tree.member) && (
                <button
                  type="button"
                  onClick={showFullTree}
                  className="inline-flex h-[42px] items-center gap-1.5 rounded-[11px] border border-[#D7E2F0] bg-white px-3.5 text-[12px] font-bold text-[#244269] hover:bg-[#EAF2FC]"
                >
                  <Network size={14} />
                  Full Tree
                </button>
              )}

              <ZoomControl
                zoom={zoom}
                onZoomIn={handleZoomIn}
                onZoomOut={handleZoomOut}
              />

              <span className="hidden h-6 w-px bg-[#e5e9ef] sm:block" />

              <button
                type="button"
                onClick={expandAllBranches}
                disabled={
                  Boolean(expandingId) ||
                  isFetching ||
                  (!collapsed && pendingTargets.length === 0)
                }
                className="flex h-[42px] items-center gap-1.5 rounded-[11px] border border-[#D7E2F0] bg-white px-3.5 text-[12px] font-bold text-[#244269] hover:bg-[#EAF2FC] disabled:opacity-40"
              >
                <Maximize2 size={14} />
                Expand All
              </button>

              <button
                type="button"
                onClick={() => setCollapsed(true)}
                disabled={collapsed}
                className="flex h-[42px] items-center gap-1.5 rounded-[11px] border border-[#D7E2F0] bg-white px-3.5 text-[12px] font-bold text-[#244269] hover:bg-[#EAF2FC] disabled:opacity-40"
              >
                <Minimize2 size={14} />
                Collapse All
              </button>

              <button
                type="button"
                onClick={handleFitToView}
                className="flex h-[42px] items-center gap-1.5 rounded-[11px] border border-[#D7E2F0] bg-white px-3.5 text-[12px] font-bold text-[#244269] hover:bg-[#EAF2FC]"
              >
                <Fullscreen size={14} />
                Fit to View
              </button>

              <button
                type="button"
                onClick={handleFullscreen}
                title="Open tree in fullscreen"
                aria-label="Toggle fullscreen"
                className="flex h-[42px] items-center gap-1.5 rounded-[11px] border border-[#D7E2F0] bg-white px-3.5 text-[12px] font-bold text-[#244269] hover:bg-[#EAF2FC]"
              >
                <Maximize2 size={14} />
                <span className="hidden sm:inline">Fullscreen</span>
              </button>
            </div>
          </div>

          {/* TREE INSTRUCTIONS */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-x border-[#DCE6F2] bg-[#EDF5FF] px-4 py-3 text-[12px] sm:px-5">
            <span className="text-[#64748b]">
              Open a member to view their branch, or use Load more on
              expandable nodes. External members remain connected with hidden identities.
            </span>
            <span className="font-semibold text-[#244269]">
              {nodesById.size} loaded nodes · {pendingTargets.length} expandable
              positions in this view
            </span>
            {branchInspection.hasMissing && pendingTargets.length === 0 && (
              <span className="w-full text-amber-800">More downline exists, but the current API does not provide an authorized expansion from this view.</span>
            )}
          </div>
          {expansionStatus && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 border-x border-[#DCE6F2] bg-white px-4 py-2 text-[12px] text-[#244269]"
            >
              {expandingId && <Loader2 size={14} className="animate-spin" />}
              {expansionStatus}
            </div>
          )}

          {searchError && (
            <p
              role="alert"
              className="border-x border-[#edf0f3] px-4 py-2 text-[11px] text-red-600"
            >
              {searchError}
            </p>
          )}

          {/* TREE VIEWPORT */}
          <div
            ref={treeViewportRef}
            onPointerDown={onTreePointerDown}
            onPointerMove={onTreePointerMove}
            onPointerUp={onTreePointerUp}
            onPointerCancel={onTreePointerUp}
            title="Open a member card to view its branch"
            className="w-full max-w-full overflow-auto overscroll-contain rounded-b-[18px] border-x border-b border-[#DCE6F2] bg-white p-4 sm:p-8"
            style={{
              height: "clamp(540px, 75vh, 950px)",
              minHeight: "540px",
              WebkitOverflowScrolling: "touch",
              touchAction: "pan-x pan-y",
              backgroundImage: "radial-gradient(#D9E5F4 1px, transparent 1px)",
              backgroundSize: "18px 18px",
            }}
          >
            <div
              className="relative mx-auto"
              style={{
                width: contentSize.w ? contentSize.w * zoom : undefined,
                height: contentSize.h ? contentSize.h * zoom : undefined,
                transform: invertScroll ? "scaleY(-1)" : undefined,
              }}
            >
              <div
                ref={treeContentRef}
                className="w-max pb-2"
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: "top left",
                }}
              >
                {legacyTree ? (
                  <TreeNodeView
                    node={legacyTree}
                    side="root"
                    collapsed={collapsed}
                    inverted={invertScroll}
                    onOpenBranch={(baId) => {
                      const id = nodesByBaId.get(baId);
                      if (id) openBranch(id);
                    }}
                    onLoadMore={(baId) => {
                      const id = nodesByBaId.get(baId);
                      if (id) void runExpansion(id);
                    }}
                    completedExpansions={legacyCompleted}
                    expandingId={expandingId ? nodesById.get(expandingId)?.member.ba_id ?? null : null}
                    expansionDisabled={Boolean(expandingId) || isFetching}
                  />
                ) : displayedTree ? (
                  <MaskedTreeNodeView
                    node={displayedTree}
                    side="root"
                    collapsed={collapsed}
                    inverted={invertScroll}
                    onOpenBranch={openBranch}
                    onLoadMore={(id) => { void runExpansion(id); }}
                    completed={completedExpansions}
                    expandingId={expandingId}
                    disabled={Boolean(expandingId) || isFetching}
                  />
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* LEGEND */}
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[12px] border border-[#edf0f3] bg-[#fafcff] p-4">
        <span className="text-[12px] font-bold text-[#1a2332]">LEGEND</span>

        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-[#3c78e9]" />
          <span className="text-[11px] text-[#5a6276]">Root member</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-[#17b963]" />
          <span className="text-[11px] text-[#5a6276]">Left leg</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-[#f97316]" />
          <span className="text-[11px] text-[#5a6276]">Right leg</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-amber-500" />
          <span className="text-[11px] text-[#5a6276]">External member (occupied)</span>
        </div>

        <div className="ml-auto">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-2 rounded-md border border-[#e5e9ef] bg-white px-3 py-2 text-[11px] font-semibold text-[#1a2332] hover:bg-[#f5f6fa]"
          >
            <RefreshCw size={13} />
            Reset View
          </button>
        </div>
      </div>

      {/* API REFRESH STATUS */}
      {isFetching && (
        <div className="mt-3 flex items-center justify-end gap-2 text-[11px] font-medium text-[#8a92a6]">
          <Loader2 size={13} className="animate-spin" />
          Updating genealogy tree...
        </div>
      )}
    </div>
  );
};
