import { Scraper } from "xactions/client";
import fs from "node:fs";

const WINDOW_HOURS = Number(process.env.WINDOW_HOURS || 48);
const MAX_POSTS_PER_ACCOUNT = Number(process.env.MAX_POSTS_PER_ACCOUNT || 40);
const REPORT_PATH = process.env.REPORT_PATH || "report.md";
const OUT_JSON = "data/latest.json";

// Public accounts only. Public timelines are supported by XActions' guest tier.
const SOURCES = [
  "dicefm", "residentadvisor", "posh_vip", "shotgun_live", "skiddle", "fatsoma"
];

function textOf(p) { return String(p?.text || p?.fullText || p?.content || ""); }
function idOf(p) { return String(p?.id || p?.tweetId || p?.rest_id || ""); }
function userOf(p) { return String(p?.username || p?.user?.username || p?.author?.username || p?.screenName || "unknown").toLowerCase(); }
function urlOf(p) {
  if (p?.url) return p.url;
  const id=idOf(p), user=userOf(p);
  return id ? `https://x.com/${user}/status/${id}` : "";
}
function dateOf(p) {
  const raw=p?.createdAt || p?.created_at || p?.timestamp;
  if (!raw) return null;
  const d=typeof raw==="number" ? new Date(raw < 1e12 ? raw*1000 : raw) : new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}
function withinWindow(p) {
  const d=dateOf(p);
  return d && Date.now()-d.getTime()<=WINDOW_HOURS*3600000 && d.getTime()<=Date.now()+300000;
}
function buyerSignals(t) {
  const s=t.toLowerCase();
  const buyer=/\b(iso|in search of|looking for tickets|need tickets|anyone selling|any tickets available|want tickets|trying to get)\b/.test(s);
  const event=/\b(nye|new years eve|new year's eve)\b/.test(s);
  const qty=(s.match(/\b([1-4])\s*(?:tickets?|tix|pax)\b/)||[])[1];
  const ticketType=/\b(vip|ga|general admission|backstage|early entry|late entry)\b/i.exec(t)?.[0]||"unspecified";
  const price=(s.match(/(?:[$£]\s?\d{1,4}|\d{1,4}\s?(?:usd|gbp|dollars|pounds))\b/i)||[])[0]||"not mentioned";
  return {buyer:buyer&&event,quantity:qty?Number(qty):1,ticketType,price};
}
function eventKey(t) {
  const cities=["NYC","New York","Brooklyn","Miami","Los Angeles","LA","Chicago","Las Vegas","Vegas","San Francisco","SF","Austin","London","Manchester","Bristol","Leeds","Glasgow","Liverpool","Birmingham"];
  const city=cities.find(c=>t.toLowerCase().includes(c.toLowerCase()))||"City unclear";
  const venue=(t.match(/\b(?:at|@)\s+([A-Z][\w'&.-]*(?:\s+[A-Z][\w'&.-]*){0,4})/)||[])[1]||"Venue unclear";
  return `${city} — ${venue}`;
}
function score(g) {
  return Math.round((g.buyers.size+g.ticketCount*0.25+g.last24*0.35+g.specific*0.2)*10)/10;
}

async function main() {
  const scraper=new Scraper(); // no cookies/session credentials
  const all=new Map();
  for (const username of SOURCES) {
    try {
      let count=0;
      for await (const p of scraper.getTweets(username,MAX_POSTS_PER_ACCOUNT)) {
        const id=idOf(p);
        if (!id || !withinWindow(p)) continue;
        all.set(id,{...p,sourceAccount:username});
        if (++count>=MAX_POSTS_PER_ACCOUNT) break;
      }
      console.log(`Collected public timeline for @${username}: ${count} recent posts`);
    } catch(e) {
      console.warn(`Public timeline unavailable for @${username}: ${e?.message||e}`);
    }
    await new Promise(r=>setTimeout(r,1500)); // be conservative with requests
  }
  const groups=new Map(), buyerRows=[];
  for (const p of all.values()) {
    const t=textOf(p), signal=buyerSignals(t);
    if (!signal.buyer) continue;
    const key=eventKey(t);
    if (!groups.has(key)) groups.set(key,{key,buyers:new Set(),ticketCount:0,last24:0,specific:0,requests:[],links:[]});
    const g=groups.get(key), user=userOf(p), d=dateOf(p);
    g.buyers.add(user); g.ticketCount+=signal.quantity;
    if (d && Date.now()-d.getTime()<=24*3600000) g.last24++;
    if (signal.ticketType!=="unspecified"||signal.price!=="not mentioned") g.specific++;
    const request={username:user,text:t,quantity:signal.quantity,ticketType:signal.ticketType,price:signal.price,date:d?.toISOString()||"",url:urlOf(p),sourceAccount:p.sourceAccount};
    g.requests.push(request);g.links.push(urlOf(p));buyerRows.push(request);
  }
  const ranked=[...groups.values()].map(g=>({...g,buyers:[...g.buyers],uniqueBuyers:g.buyers.size,score:score(g)})).sort((a,b)=>b.score-a.score).slice(0,10);
  fs.mkdirSync("data",{recursive:true});
  fs.writeFileSync(OUT_JSON,JSON.stringify({generatedAt:new Date().toISOString(),windowHours:WINDOW_HOURS,sourceAccounts:SOURCES,uniquePosts:all.size,ranked,buyerRows},null,2));
  let md=`# NYE Ticket Demand Intelligence\n\nGenerated: ${new Date().toISOString()} · Window: ${WINDOW_HOURS}h\n\n**Collection mode:** X guest access, public timelines only; no personal cookies or API key. Sources: ${SOURCES.map(x=>"@"+x).join(", ")}.\n\n**Critical limitation:** this only sees posts made by these source accounts. It does not search all X posts or automatically collect replies/comments. Therefore it is a source-feed monitor, not comprehensive market-wide demand discovery. Scores are heuristic and need manual validation.\n\n`;
  if(!ranked.length) md+="No buyer-request signals found in the public source timelines during this window. This does not imply zero demand.\n";
  ranked.forEach((g,i)=>{
    md+=`## ${i+1}. ${g.key}\n\n- Demand score: **${g.score}**\n- Unique accounts: **${g.uniqueBuyers}**\n- Estimated ticket count: **${g.ticketCount}**\n\n`;
    g.requests.slice(0,10).forEach(r=>md+=`- @${r.username} (on @${r.sourceAccount} feed): ${r.quantity} ticket(s), ${r.ticketType}, price ${r.price}. [Post](${r.url}) — ${r.text.replace(/\n/g," ")}\n`);
    md+="\n";
  });
  fs.writeFileSync(REPORT_PATH,md);console.log(md);
}
main().catch(e=>{console.error(e);process.exit(1);});
