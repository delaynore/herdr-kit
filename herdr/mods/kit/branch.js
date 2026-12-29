/** The visible chat polls only its own checkout. Opening or reconnecting supersedes a pending read. */
export function refreshBranch(page, engine, changed, force = false) {
  const now = Date.now();
  if (!force && (page.branchRead || now < page.nextBranchRead)) return;
  const read = page.branchRead = {};
  page.nextBranchRead = now + 5000;
  return engine.call("git.trees", { root: page.cwd, branchOnly: true }, true).then(r => {
    if (read !== page.branchRead || page.branch === r.branch) return;
    page.branch = r.branch;
    changed();
  }, () => {
    // Keep the last known name until the next check.
  }).finally(() => { if (read === page.branchRead) page.branchRead = null; });
}
