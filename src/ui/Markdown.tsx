import { createMemo, createResource, Show } from 'solid-js'
import { hasMath, hasMermaid, loadMathRenderer, renderMermaidBlocks } from '~/lib/markdown-extras'
import { Spinner } from './Feedback'

type Libs = { parse: (src: string) => string; sanitize: (html: string) => string }
let libs: Promise<Libs> | undefined

/**
 * Whoever can upload a .md writes its HTML. Nothing in it may restyle the app (`<style>`, `style=""`, the app's own
 * classes) or pass for part of it (a form with a password field over the page), and no link may navigate the app's own
 * tab (see `harden`); image maps go entirely. `.md` also contains paint, so fixed-position boxes stay inside it.
 * Nor may it start sound or video by itself, take focus or keys (tabindex, autofocus, accesskey, contenteditable), speak
 * for the app to screen readers (role, aria-*), or reuse the app's element ids (marked writes none of its own).
 */
const PURIFY = {
  FORBID_TAGS: ['style', 'form', 'input', 'button', 'select', 'textarea', 'map', 'area'],
  FORBID_ATTR: ['style', 'autoplay', 'tabindex', 'autofocus', 'accesskey', 'contenteditable', 'role', 'id'],
  ALLOW_ARIA_ATTR: false,
}
const XHTML = 'http://www.w3.org/1999/xhtml'
const XLINK = 'http://www.w3.org/1999/xlink'

/**
 * Each sanitized element: an HTML link opens a new tab; any other link (SVG `<a>`, MathML `href`) loses its target;
 * classes are kept only as code languages (`language-*`) and mermaid wrappers, so a document cannot dress up as an app
 * dialog in its box.
 */
function harden(el: Element): void {
  if (el.namespaceURI === XHTML && el.localName === 'a') {
    if (el.hasAttribute('href')) {
      el.setAttribute('target', '_blank')
      el.setAttribute('rel', 'noopener noreferrer')
    }
  } else {
    el.removeAttribute('href')
    el.removeAttributeNS(XLINK, 'href')
  }
  const cls = el.getAttribute('class')
  if (cls === null) return
  const keep = cls.split(/\s+/).filter((c) => /^language-\S+$/.test(c)).join(' ')
  if (keep) el.setAttribute('class', keep)
  else el.removeAttribute('class')
}

/** Each table goes in a box of its own that scrolls sideways (`.md-wide`). */
function wrapTables(root: Element): void {
  for (const table of root.querySelectorAll('table')) {
    const box = root.ownerDocument.createElement('div')
    box.className = 'md-wide'
    table.replaceWith(box)
    box.append(table)
  }
}

// marked and DOMPurify are loaded on first use so they stay out of the initial bundle.
function loadLibs(): Promise<Libs> {
  if (libs) return libs
  const p = (libs = Promise.all([import('marked'), import('dompurify')]).then(([{ Marked }, { default: DOMPurify }]) => {
    const md = new Marked({ renderer: { checkbox: ({ checked }) => (checked ? '☑ ' : '☐ ') } })
    DOMPurify.addHook('afterSanitizeAttributes', (node) => {
      if (node.nodeType === 1) harden(node as Element)
    })
    return {
      parse: (src) => md.parse(src, { async: false }) as string,
      sanitize: (html) => {
        const body = DOMPurify.sanitize(html, { ...PURIFY, RETURN_DOM: true })
        wrapTables(body)
        return body.innerHTML
      },
    }
  }))
  p.catch(() => {
    if (libs === p) libs = undefined
  })
  return p
}

/**
 * Renders sanitized Markdown with on-demand Mermaid/KaTeX. Diagrams and math libraries are loaded only for documents
 * that actually contain their syntax; the SVG and math markup still pass through DOMPurify before being mounted.
 */
export function Markdown(props: { source: string }) {
  const [lib] = createResource(loadLibs)
  const [extras] = createResource(async () => {
    const src = props.source
    const mermaid = hasMermaid(src) ? await renderMermaidBlocks(src) : []
    const math = hasMath(src) ? await loadMathRenderer() : null
    return { mermaid, math }
  })
  const html = createMemo(() => {
    const l = lib.state === 'ready' ? lib() : undefined
    if (!l) return ''
    let src = props.source
    const ex = extras.state === 'ready' ? extras() : undefined
    if (ex?.mermaid.length) {
      for (const b of ex.mermaid) if (b.svg) src = src.replace(b.fence, `\n<div class="md-mermaid">${b.svg}</div>\n`)
    }
    let out = l.sanitize(l.parse(src))
    if (ex?.math) out = ex.math(out)
    // Re-sanitize after adding generated SVG/math markup (DOMPurify is idempotent and keeps our harden hook).
    return ex?.mermaid.length || ex?.math ? l.sanitize(out) : out
  })
  const ready = () => lib.state === 'ready' && extras.state === 'ready'
  return (
    <Show when={!lib.error && !extras.error} fallback={<pre class="md">{props.source}</pre>}>
      <Show when={ready()} fallback={<Spinner />}>
        <div class="md" innerHTML={html()} />
      </Show>
    </Show>
  )
}
