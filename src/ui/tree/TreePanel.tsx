import { childNodes } from '../../compiler/parser/childNodes';
import type { AstNode, Program } from '../../compiler/shared/types';

export function TreePanel({ program }: { program: Program }) {
  return (
    <ul className="tree">
      <TreeNode node={program} />
    </ul>
  );
}

function TreeNode({ node }: { node: AstNode }) {
  const children = childNodes(node);
  const detail = nodeDetail(node);
  return (
    <li>
      {node.kind} {detail !== null && <code>{detail}</code>}
      {children.length > 0 && (
        <ul>
          {children.map((child) => (
            <TreeNode key={child.id} node={child} />
          ))}
        </ul>
      )}
    </li>
  );
}

function nodeDetail(node: AstNode): string | null {
  if (node.kind === 'Binary') return node.operator;
  if (node.kind === 'IntLit') return String(node.value);
  return null;
}
