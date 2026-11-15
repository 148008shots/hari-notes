const rawBase = import.meta.env.BASE_URL || "/";
const base = rawBase.endsWith("/") && rawBase !== "/" ? rawBase.slice(0, -1) : rawBase;

export function withBase(path = "/"): string {
  if (path === "/") return base === "/" ? "/" : `${base}/`;
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return base === "/" ? suffix : `${base}${suffix}`;
}
