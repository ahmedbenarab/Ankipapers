// Math in the card preview, drawn with the copy of MathJax that comes with
// Anki. It is loaded the first time a previewed card has math in it.
const MATH = /\\\((.+?)\\\)|\\\[([\s\S]+?)\\\]/g
let loading = null

const addScript = (src) => new Promise((resolve, reject) => {
  const el = document.createElement('script')
  el.src = src
  el.onload = resolve
  el.onerror = () => reject(new Error(`Could not load ${src}`))
  document.head.appendChild(el)
})

const loadMathJax = () => {
  loading ||= (async () => {
    await addScript('/_anki/js/mathjax.js')
    await addScript('/_anki/js/vendor/mathjax/tex-chtml-full.js')
    if (!window.MathJax?.startup) throw new Error('No MathJax')
    await window.MathJax.startup.promise
    return window.MathJax
  })()
  return loading
}

export const hasMath = (html) => String(html || '').search(MATH) >= 0

/** Draw the math inside `doc`'s body. Resolves to false when it can't be. */
export async function drawMath(doc, isStale) {
  let MathJax
  try { MathJax = await loadMathJax() } catch { return false }
  if (isStale()) return true
  const texts = []
  const walker = doc.createTreeWalker(doc.body, 4 /* text */)
  while (walker.nextNode()) if (hasMath(walker.currentNode.data)) texts.push(walker.currentNode)
  for (const node of texts) {
    const parts = []
    let end = 0
    for (const m of node.data.matchAll(MATH)) {
      const display = m[1] === undefined
      parts.push(node.data.slice(end, m.index), await MathJax.tex2chtmlPromise(display ? m[2] : m[1], { display }))
      end = m.index + m[0].length
    }
    if (isStale()) return true
    node.replaceWith(...parts, node.data.slice(end))
  }
  const style = doc.importNode(MathJax.chtmlStylesheet(), true)
  style.id = 'math'
  doc.getElementById('math')?.remove()
  doc.head.appendChild(style)
  return true
}
