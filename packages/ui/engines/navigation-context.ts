export type ConsumerDestination = {
  id: string;
  label: string;
  href: string;
};

/** ENG-007: resolve the conventional destination that owns the current route. */
export function getActiveDestination(pathname: string, destinations: readonly ConsumerDestination[]) {
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  return destinations
    .filter(({ href }) => href === "/" ? normalizedPath === "/" : normalizedPath === href || normalizedPath.startsWith(`${href}/`))
    .sort((left, right) => right.href.length - left.href.length)[0];
}
