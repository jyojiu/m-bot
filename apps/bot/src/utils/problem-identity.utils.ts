export interface ProblemIdentity { problemKey: string; platform: string; url: string; }

/** Canonicalize only problem URLs; never make network requests to user-provided URLs. */
export function problemIdentity(value: string): ProblemIdentity {
  const url = new URL(value.trim());
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.href.length > 500)
    throw new Error("Use a valid HTTPS problem URL.");
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const path = url.pathname.replace(/\/+$/, "");
  const lc = /^\/problems\/([a-z0-9-]+)(?:\/.*)?$/i.exec(path);
  if (host === "leetcode.com" && lc?.[1]) {
    const slug = lc[1].toLowerCase();
    return { platform: "leetcode", problemKey: `leetcode:${slug}`, url: `https://leetcode.com/problems/${slug}/` };
  }
  const cf = /^\/(?:problemset\/problem\/(\d+)\/([a-z0-9]+)|contest\/(\d+)\/problem\/([a-z0-9]+))$/i.exec(path);
  if (host === "codeforces.com" && cf) {
    const contest = cf[1] ?? cf[3], index = (cf[2] ?? cf[4])!.toUpperCase();
    return { platform: "codeforces", problemKey: `codeforces:${contest}:${index}`, url: `https://codeforces.com/problemset/problem/${contest}/${index}` };
  }
  if (host === "leetcode.com" || host === "codeforces.com") throw new Error("Use a direct problem link, not a profile or contest.");
  if (!path || path === "/" || !host.includes(".") || host === "localhost") throw new Error("Use a direct public problem URL.");
  // Other platforms remain self-reported; preserve non-tracking query parameters used as question IDs.
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) if (/^utm_|^(ref|source|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
  url.searchParams.sort();
  return { platform: host, problemKey: `${host}:${path}${url.search}`, url: `https://${host}${path}${url.search}` };
}
export function solvePoints(confirmed: number, reported: number) { return confirmed * 10 + reported * 5; }

export function acceptedCodeforces(payload: unknown): (ProblemIdentity & { solvedAt: Date })[] {
  if (!payload || typeof payload !== "object" || !("status" in payload) || payload.status !== "OK" ||
      !("result" in payload) || !Array.isArray(payload.result)) throw new Error("Invalid Codeforces API response.");
  const result = new Map<string, ProblemIdentity & { solvedAt: Date }>();
  for (const entry of payload.result) {
    if (entry?.verdict !== "OK" || !Number.isInteger(entry.problem?.contestId) ||
        typeof entry.problem?.index !== "string" || !/^[A-Za-z0-9]+$/.test(entry.problem.index) ||
        !Number.isSafeInteger(entry.creationTimeSeconds) || entry.creationTimeSeconds <= 0) continue;
    const problem = problemIdentity(`https://codeforces.com/problemset/problem/${entry.problem.contestId}/${entry.problem.index}`);
    const solvedAt = new Date(entry.creationTimeSeconds * 1000);
    if (!Number.isFinite(solvedAt.getTime()) || solvedAt.getTime() > Date.now()) continue;
    const prior = result.get(problem.problemKey);
    if (!prior || solvedAt < prior.solvedAt) result.set(problem.problemKey, { ...problem, solvedAt });
  }
  return [...result.values()];
}
