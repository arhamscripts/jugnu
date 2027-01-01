import type { AstNode } from '../shared/types';

/** The direct children of a node, in source order. */
export function childNodes(node: AstNode): AstNode[] {
  switch (node.kind) {
    case 'Program':
      return node.items;
    case 'FuncDecl':
      return [...node.params, ...present(node.returnType), node.body];
    case 'Param':
      return [node.type];
    case 'VarDecl':
      return [...present(node.declaredType), node.init];
    case 'Assign':
      return [node.target, node.value];
    case 'If':
      return [node.cond, node.then, ...present(node.else)];
    case 'While':
      return [node.cond, node.body];
    case 'For':
      return [node.init, node.cond, node.update, node.body];
    case 'Return':
      return present(node.value);
    case 'Block':
      return node.body;
    case 'CallStmt':
      return [node.call];
    case 'Print':
    case 'Call':
      return node.args;
    case 'ArrayLit':
      return node.elements;
    case 'Index':
      return [node.array, node.index];
    case 'Unary':
      return [node.operand];
    case 'Binary':
    case 'Logical':
      return [node.left, node.right];
    case 'Cast':
      return [node.value];
    case 'TypeNode':
    case 'Break':
    case 'Continue':
    case 'IntLit':
    case 'DecimalLit':
    case 'StringLit':
    case 'BoolLit':
    case 'Name':
      return [];
  }
}

/** A node and everything below it, parents first. */
export function allNodes(node: AstNode): AstNode[] {
  return [node, ...childNodes(node).flatMap(allNodes)];
}

function present<Node>(node: Node | null): Node[] {
  return node === null ? [] : [node];
}
