/** Imported Markdown, rendered safely: no raw HTML, no remote images, links only through the system browser. */
import { useRef, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { openUrl } from "@tauri-apps/plugin-opener";

function CodeBlock({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLPreElement>(null);
  const [label, setLabel] = useState("Copy");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText((ref.current?.textContent ?? "").replace(/\n$/, ""));
      setLabel("Copied");
    } catch {
      setLabel("Copy failed: select the text");
    }
    window.setTimeout(() => setLabel("Copy"), 2000);
  };
  return (
    <div className="code-block">
      <button type="button" className="btn small" onClick={copy} aria-live="polite">{label}</button>
      <pre ref={ref} tabIndex={0}>{children}</pre>
    </div>
  );
}

/** For a link that isn't a web address: what a click does, or undefined to show it as text. */
type Follow = (href: string) => (() => void) | undefined;

const componentsFor = (follow?: Follow): Components => ({
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  // A button, not an anchor: nothing can ever navigate the app window.
  a: ({ href, children }) => {
    if (href && /^(https?:|mailto:)/i.test(href)) {
      return <button type="button" className="link md-link" title={href} onClick={() => void openUrl(href)}>{children}</button>;
    }
    const go = href ? follow?.(href) : undefined;
    return go ? <button type="button" className="link md-link" onClick={go}>{children}</button> : <span>{children}</span>;
  },
  img: ({ alt }) => <span className="muted">[image{alt ? `: ${alt}` : ""}]</span>,
  table: ({ children }) => <div className="table-wrap"><table>{children}</table></div>,
});

const components = componentsFor();

export function Markdown({ text, follow }: { text: string; follow?: Follow }) {
  return (
    <div className="md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={follow ? componentsFor(follow) : components}>{text}</ReactMarkdown>
    </div>
  );
}

/** One line of inline Markdown (a step title): block syntax is shown as its text. */
export function InlineMarkdown({ text }: { text: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}
      allowedElements={["a", "code", "em", "strong", "del", "img"]} unwrapDisallowed>
      {text}
    </ReactMarkdown>
  );
}
