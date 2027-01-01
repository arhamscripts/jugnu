import { childNodes } from '../../compiler/parser/childNodes';
import { formatType } from '../../compiler/semantic/formatType';
import type { AstNode, NodeId, Program } from '../../compiler/shared/types';
import { formatValue } from '../../runtime/value';

const MAX_TEXT = 60;

/** One visible node. The tree is drawn as a flat list, so that only part of it can be drawn. */
export interface TreeRow {
  node: AstNode;
  level: number; // 1 for the program, as screen readers count
  isOpen: boolean | null; // null for a node without children
}

/** The nodes to show, parents first. What is inside a closed node is left out. */
export function treeRows(program: Program, closed: ReadonlySet<NodeId>): TreeRow[] {
  const rows: TreeRow[] = [];
  const add = (node: AstNode, level: number) => {
    const children = childNodes(node);
    const isOpen = children.length === 0 ? null : !closed.has(node.id);
    rows.push({ node, level, isOpen });
    if (isOpen) for (const child of children) add(child, level + 1);
  };
  add(program, 1);
  return rows;
}

/** The nodes that must be open for a node to be visible: its parent, and so on up. */
export function nodesAround(program: Program, id: NodeId): NodeId[] {
  const path: NodeId[] = [];
  const find = (node: AstNode): boolean => {
    if (node.id === id) return true;
    path.push(node.id);
    if (childNodes(node).some(find)) return true;
    path.pop();
    return false;
  };
  return find(program) ? path : [];
}

/** The closed nodes after opening everything around a node, so that the node can be seen. */
export function openedTo(
  program: Program,
  closed: ReadonlySet<NodeId>,
  id: NodeId,
): ReadonlySet<NodeId> {
  const around = new Set(nodesAround(program, id));
  return new Set([...closed].filter((other) => !around.has(other)));
}

/** What the code says at this node, such as a name or a value. Null if the kind says it all. */
export function nodeDetail(node: AstNode): string | null {
  switch (node.kind) {
    case 'FuncDecl':
    case 'Param':
    case 'VarDecl':
    case 'Name':
      return node.name;
    case 'Call':
      return node.callee;
    case 'TypeNode': {
      const { base, isArray } = node;
      return formatType(isArray ? { kind: 'array', element: base } : { kind: 'base', name: base });
    }
    case 'Cast':
      return node.to;
    case 'Unary':
    case 'Binary':
    case 'Logical':
      return node.operator;
    case 'IntLit':
      return formatValue({ type: 'number', value: node.value });
    case 'DecimalLit':
      return formatValue({ type: 'decimal', value: node.value });
    case 'BoolLit':
      return formatValue({ type: 'yesno', value: node.value });
    case 'StringLit': {
      const { value } = node;
      // Quotes show where the text starts and ends, and tell "5" apart from 5.
      const isLong = value.length > MAX_TEXT;
      return `${JSON.stringify(value.slice(0, MAX_TEXT))}${isLong ? '…' : ''}`;
    }
    case 'Program':
    case 'Assign':
    case 'If':
    case 'While':
    case 'For':
    case 'Return':
    case 'Break':
    case 'Continue':
    case 'Print':
    case 'Block':
    case 'CallStmt':
    case 'ArrayLit':
    case 'Index':
      return null;
  }
}
