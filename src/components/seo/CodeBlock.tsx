export function CodeBlock({ language, code }: { language: string; code: string }) {
  const tokens = code.split(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\n]*|#[^\n]*|\b(?:const|let|if|throw|new|await|import|from|with|as|true|false|return|function)\b|\b\d+(?:\.\d+)?\b)/g);
  return (
    <figure className="overflow-hidden rounded-lg border border-[#283344] bg-[#101827] text-[#e5edf7]">
      <figcaption className="border-b border-[#283344] px-4 py-2 text-xs font-semibold text-[#a8bacd]">{language}</figcaption>
      <pre className="overflow-x-auto p-4 text-sm leading-6"><code>{tokens.map((token, index) => {
        const color = /^["']/.test(token) ? "text-emerald-300" : /^(\/\/|#)/.test(token) ? "text-slate-400"
          : /^(const|let|if|throw|new|await|import|from|with|as|true|false|return|function)$/.test(token) ? "text-sky-300"
          : /^\d/.test(token) ? "text-amber-300" : undefined;
        return <span key={index} className={color}>{token}</span>;
      })}</code></pre>
    </figure>
  );
}
