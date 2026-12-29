/** Keep the catalog order and show newly installed agents by default. */
export const shortcuts = (team, hidden) => team.filter(a => !hidden?.includes(a.id));
