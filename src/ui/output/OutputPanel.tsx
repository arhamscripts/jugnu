/** `output` is null until the current code has run. */
export function OutputPanel({ output }: { output: string | null }) {
  if (output === null) return <p className="note">Program chalane ke liye Run dabayein.</p>;
  if (output === '') return <p className="note">Program chala, lekin kuch print nahi kiya.</p>;
  return <pre>{output}</pre>;
}
