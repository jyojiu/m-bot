import { getPrisma } from "@m-bot/database";
import { userRepository } from "../repositories/index.js";
import { MentorRequestError } from "./mentor.service.js";
import { SHEET_CATALOG, preloadedProblems } from "../data/sheet-catalog.js";
import { problemIdentity, acceptedCodeforces, solvePoints } from "../utils/problem-identity.utils.js";

async function owner(discordId: string) {
  const user = await userRepository.findByDiscordId(discordId);
  if (!user?.isActive || !user.profile?.onboardingCompleted) throw new MentorRequestError("Complete onboarding using /start.");
  return user.id;
}
function identity(url: string) {
  try { return problemIdentity(url); } catch { throw new MentorRequestError("Enter a direct HTTPS problem URL."); }
}
export const codingTracker = {
  async log(discordId: string, url: string) {
    const userId = await owner(discordId), problem = identity(url);
    // A canonical problem can earn points once, even if present in many sheets.
    const created = await getPrisma().problemSolve.createMany({ data: [{ userId, ...problem }], skipDuplicates: true });
    return created.count === 1;
  },
  async bulkLog(discordId: string, input:string) {
    const userId=await owner(discordId),urls=input.trim().split(/\s+/).filter(Boolean);
    if(!urls.length||urls.length>50)throw new MentorRequestError("Provide 1–50 direct problem URLs.");
    const data=urls.map(url=>({userId,...identity(url)}));
    return (await getPrisma().problemSolve.createMany({data,skipDuplicates:true})).count;
  },
  async points(discordId: string) {
    const userId = await owner(discordId), p = getPrisma();
    const [confirmed, reported] = await p.$transaction([
      p.problemSolve.count({ where: { userId, verified: true } }),
      p.problemSolve.count({ where: { userId, verified: false } })
    ]);
    return { confirmed, reported, points: solvePoints(confirmed, reported) };
  },
  async link(discordId: string, platform: string, handle: string) {
    const userId = await owner(discordId);
    if (!["codeforces","leetcode"].includes(platform) || !/^[a-zA-Z0-9_.-]{2,50}$/.test(handle))
      throw new MentorRequestError("Invalid public handle.");
    const p = getPrisma();
    const current = await p.codingPlatformAccount.findUnique({ where: { userId_platform: { userId, platform } } });
    if (current?.handleKey === handle.toLowerCase()) return;
    if (current) throw new MentorRequestError("A handle is already linked. Contact an admin for a correction; relinking cannot farm points.");
    const inserted = await p.codingPlatformAccount.createMany({ data: [{ userId, platform, handle, handleKey: handle.toLowerCase() }], skipDuplicates: true });
    if (!inserted.count) throw new MentorRequestError("This handle is already associated with a TARS account.");
  },
  async accounts(discordId: string) {
    return getPrisma().codingPlatformAccount.findMany({ where: { userId: await owner(discordId) } });
  },
  async syncCodeforces(discordId: string, page: number) {
    const userId = await owner(discordId), p = getPrisma();
    const account = await p.codingPlatformAccount.findUnique({ where: { userId_platform: { userId, platform: "codeforces" } } });
    if (!account) throw new MentorRequestError("Link your Codeforces handle first.");
    const now = new Date();
    const claim = await p.codingPlatformAccount.updateMany({ where: { id: account.id, userId, OR: [{ syncedAt: null }, { syncedAt: { lte: new Date(now.getTime()-60_000) } }] }, data: { syncedAt: now } });
    if (!claim.count) throw new MentorRequestError("Wait one minute between sync requests.");
    const url = new URL("https://codeforces.com/api/user.status");
    url.searchParams.set("handle", account.handle);
    url.searchParams.set("from", String((page-1)*100+1)); url.searchParams.set("count", "100");
    const response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: "error" });
    if (!response.ok) throw new MentorRequestError("Codeforces is temporarily unavailable.");
    const accepted = acceptedCodeforces(await response.json());
    await p.$transaction(accepted.map(({solvedAt,...problem}) => p.problemSolve.upsert({
      where: { userId_problemKey: { userId, problemKey: problem.problemKey }},
      create: { ...problem, userId, solvedAt, verified: true },
      update: { verified: true, solvedAt }
    })));
    return accepted.length;
  },
  async follow(discordId: string, catalogId: string) {
    const userId = await owner(discordId), p = getPrisma();
    const catalog = SHEET_CATALOG.find(sheet => sheet.id === catalogId);
    if (!catalog && catalogId !== "tars-starter") throw new MentorRequestError("Unknown sheet. Use /sheet explore.");
    const data = catalog ? { title: catalog.title, sourceUrl: catalog.url } : { title: "TARS Foundations", sourceUrl: null };
    const sheet=await p.followedSheet.upsert({ where: { userId_catalogId: { userId, catalogId }},
      create: { userId, catalogId, ...data }, update: {} });
    const problems=preloadedProblems(catalogId).map((url,index)=>{const {problemKey,url:canonical}=identity(url);return {sheetId:sheet.id,problemKey,url:canonical,position:index+1};});
    if(problems.length)await p.sheetProblem.createMany({data:problems,skipDuplicates:true});
    return sheet;
  },
  async custom(discordId: string, title: string) {
    return getPrisma().followedSheet.create({ data: { userId: await owner(discordId), title: title.trim() || "My sheet" } });
  },
  async importProblems(discordId: string, sheetId: string, input: string) {
    const userId = await owner(discordId), p = getPrisma();
    const sheet = await p.followedSheet.findFirst({ where: { id: sheetId, userId } });
    if (!sheet) throw new MentorRequestError("Sheet not found.");
    const urls = input.trim().split(/\s+/).filter(Boolean);
    if (!urls.length || urls.length > 50) throw new MentorRequestError("Import 1–50 problem URLs per request.");
    const max=await p.sheetProblem.aggregate({where:{sheetId},_max:{position:true}});
    const data = urls.map((url,index) => { const problem = identity(url); return { sheetId, problemKey: problem.problemKey, url: problem.url, position:(max._max.position??0)+index+1 }; });
    return (await p.sheetProblem.createMany({ data, skipDuplicates: true })).count;
  },
  async list(discordId: string) {
    return getPrisma().followedSheet.findMany({ where: { userId: await owner(discordId) }, take: 10, orderBy: { createdAt: "desc" }, include: { _count: { select: { problems: true } } } });
  },
  async view(discordId: string, sheetId: string, page: number) {
    const userId = await owner(discordId), p = getPrisma();
    const sheet = await p.followedSheet.findFirst({ where: { id: sheetId, userId }, include: { _count: { select: { problems: true } } } });
    if (!sheet) throw new MentorRequestError("Sheet not found.");
    const [items, completed] = await p.$transaction([
      p.sheetProblem.findMany({ where: { sheetId }, orderBy: [{ position: "asc" },{id:"asc"}], skip: (page-1)*5, take: 5 }),
      // Count distinct canonical problems via the join; avoid unbounded IN lists.
      p.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*) AS count FROM "SheetProblem" sp JOIN "ProblemSolve" ps ON ps."problemKey"=sp."problemKey" AND ps."userId"=${userId} WHERE sp."sheetId"=${sheetId}`
    ]);
    const solved = await p.problemSolve.findMany({ where: { userId, problemKey: { in: items.map(item => item.problemKey) } }, select: { problemKey: true } });
    const keys = new Set(solved.map(item => item.problemKey));
    return { sheet, completed: Number(completed[0]?.count ?? 0), items: items.map(item => ({ ...item, solved: keys.has(item.problemKey) })) };
  }
};
