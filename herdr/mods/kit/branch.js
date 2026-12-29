/** A slow reply must not undo a later switch or reconnect. */
export async function refreshBranch(page, engine, changed) {
  const read = page.branchRead = {};
  let result;
  try {
    result = await engine.call("git.trees", { root: page.cwd, branchOnly: true }, true);
  } catch {
    return; // Keep the last known name while disconnected.
  }
  if (read !== page.branchRead || page.branch === result.branch) return;
  page.branch = result.branch;
  changed();
}
