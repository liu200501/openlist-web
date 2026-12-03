/**
 * Optional Markdown extras (Mermaid diagrams and KaTeX math), loaded on demand only when the document actually uses
 * them. Neither library is in the entry chunk: the checks are cheap string scans over text the viewer already has.
 */

type KatexLib = { renderToString(src: string, o?: object): string }
type MermaidLib = { render(id: string, src: string): Promise<{ svg: string }>; initialize(o: object): void }

let mermaidPromise: Promise<{ default: MermaidLib }> | null = null
let katexPromise: Promise<{ default: KatexLib }> | null = null

export function hasMermaid(src: string): boolean {
  return /```\s*mermaid\b/i.test(src)
}

export function hasMath(src: string): boolean {
  // Display `$$...$$`, \(...\) / \[...\] are unambiguous. Inline `$...$` must not look like currency: the opening `$`
  // is not preceded by a digit and is followed by a non-space, and the closing `$` is not followed by a digit.
  if (/\$\$[\s\S]+?\$\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]/.test(src)) return true
  return /(?<!\d)\$[^\s$][^\n$]*\$(?!\d)/.test(src)
}

/** Renders every Mermaid fence; the caller replaces the fenced code blocks with the returned SVG strings. */
export async function renderMermaidBlocks(
  src: string,
): Promise<Array<{ fence: string; svg: string }>> {
  const re = /```\s*mermaid\b([\s\S]*?)```/gi
  const blocks: Array<{ fence: string; svg: string }> = []
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) blocks.push({ fence: m[0], svg: '' })
  if (!blocks.length) return blocks
  mermaidPromise ??= import('mermaid')
  try {
    const mod = await mermaidPromise
    mod.default.initialize({ startOnLoad: false, securityLevel: 'strict' })
    for (const b of blocks) {
      const code = b.fence.replace(/^```\s*mermaid\b[^\n]*\n?/i, '').replace(/```$/, '')
      try {
        const out = await mod.default.render('olw-mermaid-' + Math.random().toString(36).slice(2), code)
        b.svg = out.svg
      } catch {
        b.svg = ''
      }
    }
  } catch {
    // Leave svg empty; the caller keeps the original fenced block.
  }
  return blocks
}

/** Loads KaTeX on demand and returns a function that turns math in HTML into KaTeX markup. */
export async function loadMathRenderer(): Promise<((html: string) => string) | null> {
  try {
    katexPromise ??= import('katex')
    const mod = await katexPromise
    const katex = mod.default
    const render = (s: string, display: boolean) =>
      katex.renderToString(s, { displayMode: display, throwOnError: false, trust: false })
    return (html: string) =>
      html
        .replace(/\$\$([\s\S]+?)\$\$/g, (_m, s) => render(s, true))
        .replace(/\\\(([\s\S]+?)\\\)/g, (_m, s) => render(s, false))
        .replace(/\\\[([\s\S]+?)\\\]/g, (_m, s) => render(s, true))
        .replace(/\$([^$\n]+)\$/g, (_m, s) => render(s, false))
  } catch {
    return null
  }
}
