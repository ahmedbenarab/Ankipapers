// Selecting several papers in the sidebar. No React here:
//   node --test web_src/src/paperSelection.test.mjs

const foldersIn = (node) => (node?.children || []).filter((c) => c.type === 'folder')

/** The papers the tree shows, top to bottom: unfolded folders only, each with
 *  its sub-folders before its own papers. */
export function shownPapers(tree, papersByFolder, expanded) {
  const out = []
  const walk = (node, path) => {
    for (const f of foldersIn(node)) if (expanded.has(f.path)) walk(f, f.path)
    for (const p of papersByFolder[path] || []) out.push(p.id)
  }
  walk(tree, '')
  return out
}

/** Every paper in a folder and its sub-folders. */
export function papersUnder(papers, folder) {
  return papers.filter((p) => p.folder_path === folder || (p.folder_path || '').startsWith(`${folder}/`)).map((p) => p.id)
}

/** The papers from one to the other, both included; just `to` when `from`
 *  isn't on show. */
export function paperRange(shown, from, to) {
  const a = shown.indexOf(from)
  const b = shown.indexOf(to)
  return a < 0 || b < 0 ? [to] : shown.slice(Math.min(a, b), Math.max(a, b) + 1)
}

/** 'all', 'some' or 'none' of these papers are selected. */
export function selectedOf(ids, selected) {
  const n = ids.filter((id) => selected.has(id)).length
  return !n ? 'none' : n === ids.length ? 'all' : 'some'
}

/** Folder paths, for a list of places to move to. */
export function folderPaths(node) {
  return foldersIn(node).flatMap((f) => [f.path, ...folderPaths(f)])
}
