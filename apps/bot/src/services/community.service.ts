import { getPrisma } from "@m-bot/database";
import { userRepository } from "../repositories/index.js";
import { MentorRequestError } from "./mentor.service.js";

async function owner(discordId:string){
  const user=await userRepository.findByDiscordId(discordId);
  if(!user?.isActive||!user.profile?.onboardingCompleted)throw new MentorRequestError("Complete onboarding with /start.");
  return user.id;
}
type Ranking = { username:string; reported:bigint; confirmed:bigint };
export const communityService={
  async join(discordId:string,guildId:string){
    const userId=await owner(discordId);
    await getPrisma().communityMember.createMany({data:[{userId,guildId}],skipDuplicates:true});
  },
  async leave(discordId:string,guildId:string){
    const userId=await owner(discordId),p=getPrisma();
    await p.$transaction([
      p.challengeEntry.deleteMany({where:{userId,challenge:{guildId}}}),
      p.communityMember.deleteMany({where:{userId,guildId}})
    ]);
  },
  async create(guildId:string,title:string,days:number){
    return getPrisma().communityChallenge.create({data:{guildId,title:title.trim()||"Coding challenge",endsAt:new Date(Date.now()+days*86400000)}});
  },
  async list(guildId:string){
    return getPrisma().communityChallenge.findMany({where:{guildId,endsAt:{gt:new Date()}},orderBy:{endsAt:"asc"},take:10});
  },
  async enter(discordId:string,guildId:string,id:string){
    const userId=await owner(discordId),p=getPrisma();
    const [member,challenge]=await Promise.all([
      p.communityMember.findUnique({where:{guildId_userId:{guildId,userId}}}),
      p.communityChallenge.findFirst({where:{id,guildId,endsAt:{gt:new Date()}}})
    ]);
    if(!member||!challenge)throw new MentorRequestError("Opt in with /community join and select an active server challenge.");
    await p.challengeEntry.createMany({data:[{userId,challengeId:id}],skipDuplicates:true});
  },
  async ranking(guildId:string,challengeId?:string){
    const p=getPrisma();
    // The only shared data is an opted-in user's public username and counts; no code or provider credentials.
    if(challengeId){
      const challenge=await p.communityChallenge.findFirst({where:{guildId,id:challengeId}});
      if(!challenge)throw new MentorRequestError("Challenge not found in this server.");
      const results=await p.$queryRaw<Ranking[]>`
        SELECT u."username", COUNT(ps."id") FILTER (WHERE ps."verified"=false) AS reported,
          COUNT(ps."id") FILTER (WHERE ps."verified"=true) AS confirmed
        FROM "ChallengeEntry" ce JOIN "CommunityMember" cm ON cm."userId"=ce."userId" AND cm."guildId"=${guildId}
        JOIN "User" u ON u."id"=ce."userId" AND u."isActive"=true
        LEFT JOIN "ProblemSolve" ps ON ps."userId"=u."id" AND ps."solvedAt">=GREATEST(ce."joinedAt",${challenge.startsAt})
          AND ps."solvedAt"<${challenge.endsAt} AND ps."reportedAt"<${challenge.endsAt}
        WHERE ce."challengeId"=${challengeId} GROUP BY u."id",u."username" ORDER BY (COUNT(ps."id") FILTER (WHERE ps."verified"=true)*10+COUNT(ps."id") FILTER (WHERE ps."verified"=false)*5) DESC,u."id" LIMIT 10`;
      return { title:challenge.title, results };
    }
    const results=await p.$queryRaw<Ranking[]>`
      SELECT u."username", COUNT(ps."id") FILTER (WHERE ps."verified"=false) AS reported,
        COUNT(ps."id") FILTER (WHERE ps."verified"=true) AS confirmed
      FROM "CommunityMember" cm JOIN "User" u ON u."id"=cm."userId" AND u."isActive"=true
      LEFT JOIN "ProblemSolve" ps ON ps."userId"=u."id" WHERE cm."guildId"=${guildId}
      GROUP BY u."id",u."username" ORDER BY (COUNT(ps."id") FILTER (WHERE ps."verified"=true)*10+COUNT(ps."id") FILTER (WHERE ps."verified"=false)*5) DESC,u."id" LIMIT 10`;
    return {title:"Server coding leaderboard",results};
  }
};
