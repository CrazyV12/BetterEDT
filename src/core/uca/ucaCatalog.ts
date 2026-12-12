import rawCatalog from '../../data/ucaCatalog.json';
import { canonicalizeGroupKey } from '../ics/normalizer';

/** Compact tuple stored in ucaCatalog.json: [id, parentId, label, selectable (0|1)] */
type RawCatalogTuple = [number, number, string, number];

export interface UcaCatalogNode {
  id: number;
  parentId: number;
  label: string;
  selectable: boolean;
  hasChildren: boolean;
  childCount: number;
  searchKey: string;
}

export interface UcaSearchResult {
  node: UcaCatalogNode;
  pathLabel: string;
}

export interface UcaCatalogIndex {
  byId: Map<number, UcaCatalogNode>;
  childrenByParent: Map<number, UcaCatalogNode[]>;
  roots: UcaCatalogNode[];
  allNodes: UcaCatalogNode[];
}

let cachedIndex: UcaCatalogIndex | null = null;

/**
 * Builds the UCA resource tree lazily (only when the picker is opened) so app cold startup
 * stays under a few milliseconds.
 */
export function getUcaCatalogIndex(): UcaCatalogIndex {
  if (cachedIndex) {
    return cachedIndex;
  }

  const tuples = rawCatalog as unknown as RawCatalogTuple[];
  const byId = new Map<number, UcaCatalogNode>();
  const childrenByParent = new Map<number, UcaCatalogNode[]>();
  const allNodes: UcaCatalogNode[] = new Array(tuples.length);

  for (let i = 0; i < tuples.length; i += 1) {
    const [id, parentId, label, selectableNum] = tuples[i]!;
    const node: UcaCatalogNode = {
      id,
      parentId,
      label,
      selectable: selectableNum === 1,
      hasChildren: false,
      childCount: 0,
      searchKey: canonicalizeGroupKey(label),
    };
    byId.set(id, node);
    allNodes[i] = node;

    let siblings = childrenByParent.get(parentId);
    if (!siblings) {
      siblings = [];
      childrenByParent.set(parentId, siblings);
    }
    siblings.push(node);
  }

  for (const node of allNodes) {
    const children = childrenByParent.get(node.id);
    if (children && children.length > 0) {
      node.hasChildren = true;
      node.childCount = children.length;
    }
  }

  const roots = childrenByParent.get(0) ?? [];
  cachedIndex = { byId, childrenByParent, roots, allNodes };
  return cachedIndex;
}

export function getUcaChildren(parentId: number): UcaCatalogNode[] {
  const index = getUcaCatalogIndex();
  return index.childrenByParent.get(parentId) ?? [];
}

export function getUcaBreadcrumb(nodeId: number): UcaCatalogNode[] {
  const index = getUcaCatalogIndex();
  const chain: UcaCatalogNode[] = [];
  let current = index.byId.get(nodeId);
  let guard = 0;
  while (current && guard < 15) {
    chain.push(current);
    current =
      current.parentId !== 0 ? index.byId.get(current.parentId) : undefined;
    guard += 1;
  }
  return chain.reverse();
}

export function getUcaParentPathLabel(nodeId: number): string {
  const chain = getUcaBreadcrumb(nodeId);
  if (chain.length <= 1) return '';
  return chain
    .slice(0, -1)
    .map((n) => n.label)
    .join(' › ');
}

export function getUcaNodeById(nodeId: number): UcaCatalogNode | undefined {
  return getUcaCatalogIndex().byId.get(nodeId);
}

/**
 * Fast accent-insensitive multi-token search across selectable UCA nodes.
 * Matches tokens against both node label and parent folder path (e.g. "l2 info prep isima").
 */
export function searchUcaCatalog(
  query: string,
  limit = 60,
): UcaSearchResult[] {
  const normalized = canonicalizeGroupKey(query);
  if (!normalized) return [];

  const tokens = normalized.split(' ').filter((t) => t.length > 0);
  if (tokens.length === 0) return [];

  const index = getUcaCatalogIndex();
  const exactMatches: UcaSearchResult[] = [];
  const labelMatches: UcaSearchResult[] = [];
  const pathMatches: UcaSearchResult[] = [];

  for (let i = 0; i < index.allNodes.length; i += 1) {
    const node = index.allNodes[i]!;
    if (!node.selectable) continue;

    // Fast path: all tokens present in node.searchKey directly
    let allInLabel = true;
    for (let t = 0; t < tokens.length; t += 1) {
      if (!node.searchKey.includes(tokens[t]!)) {
        allInLabel = false;
        break;
      }
    }

    if (allInLabel) {
      const pathLabel = getUcaParentPathLabel(node.id);
      const item: UcaSearchResult = { node, pathLabel };
      if (node.searchKey === normalized || node.searchKey.startsWith(normalized)) {
        exactMatches.push(item);
      } else {
        labelMatches.push(item);
      }
      if (exactMatches.length + labelMatches.length >= limit * 2) {
        break;
      }
      continue;
    }

    // Secondary path: at least one token matches node label, check full path for remaining tokens
    if (tokens.length > 1 && tokens.some((tok) => node.searchKey.includes(tok))) {
      const pathLabel = getUcaParentPathLabel(node.id);
      const fullKey = `${canonicalizeGroupKey(pathLabel)} ${node.searchKey}`;
      let allInFull = true;
      for (let t = 0; t < tokens.length; t += 1) {
        if (!fullKey.includes(tokens[t]!)) {
          allInFull = false;
          break;
        }
      }
      if (allInFull) {
        pathMatches.push({ node, pathLabel });
      }
    }
  }

  return [...exactMatches, ...labelMatches, ...pathMatches].slice(0, limit);
}
