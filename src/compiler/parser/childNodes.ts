import { notBuiltYet } from '../shared/bug';
import type { AstNode } from '../shared/types';

/** The direct children of a node, in source order. Used by the panels that show the tree. */
export function childNodes(node: AstNode): AstNode[] {
  switch (node.kind) {
    case 'Program':
      return node.items;
    case 'Print':
      return node.args;
    case 'Binary':
      return [node.left, node.right];
    case 'IntLit':
      return [];
    case 'FuncDecl':
    case 'Param':
    case 'TypeNode':
    case 'VarDecl':
    case 'Assign':
    case 'If':
    case 'While':
    case 'For':
    case 'Return':
    case 'Break':
    case 'Continue':
    case 'Block':
    case 'CallStmt':
    case 'DecimalLit':
    case 'StringLit':
    case 'BoolLit':
    case 'Name':
    case 'Call':
    case 'Cast':
    case 'ArrayLit':
    case 'Index':
    case 'Unary':
    case 'Logical':
      return notBuiltYet(node.kind);
  }
}
