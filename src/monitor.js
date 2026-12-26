import { Scraper } from "xactions/client";
import fs from "node:fs";
import path from "node:path";

const WINDOW_HOURS = Number(process.env.WINDOW_HOURS || 48);
const MAX_RESULTS = Number(process.env.MAX_RESULTS_PER_QUERY || 50);
const REPORT_PATH = process.env.REPORT_PATH || "report.md";
const OUT_JSON = "data/latest.json";
const queries = [
  '("NYE" OR "New Years Eve") ("sold out" OR "soldout") (NYC OR "New York" OR Brooklyn OR Miami OR LA OR "Los Angeles" OR Chicago OR Vegas OR "Las Vegas" OR SF OR "San Francisco" OR Austin OR London OR Manchester OR Bristol OR Leeds OR Glasgow OR Liverpool OR Birmingham)',
  '("ISO" OR "in search of" OR "looking for tickets" OR "need tickets") ("NYE" OR "New Years Eve") (NYC OR Brooklyn OR Miami OR LA OR Chicago OR Vegas OR London OR Manchester OR Bristol OR Glasgow)',
  '("ISO" OR "in search of" OR "looking for tickets" OR "need tickets") ("NYE" OR "New Years Eve") (Bristol OR Leeds OR Liverpool OR Birmingham OR "San Francisco" OR Austin)'
];
const promoters = ["dicefm","residentadvisor","posh_vip","shotgun_live","skiddle","fatsoma"];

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
function isWithinWindow(p) {
  const d=dateOf(p);
  return d && (Date.now()-d.getTime()) <= WINDOW_HOURS*3600000 && d.getTime() <= Date.now()+300000;
}
function isLikelySpam(p) {
  const t=textOf(p).toLowerCase();
  const spamTerms=["crypto giveaway","telegram me","dm me for tickets","scalper","promo code"];
  return spamTerms.some(x=>t.includes(x)) || t.length < 12;
}
function isoSignals(t) {
  const s=t.toLowerCase();
  const buyer=/\b(iso|in search of|looking for tickets|need tickets|anyone selling|any tickets available|want tickets|trying to get)\b/.test(s);
  const event=/\b(nye|new years eve|new year's eve)\b/.test(s);
  const qty=(s.match(/\b([1-4])\s*(?:tickets?|tix|pax)\b/)||[])[1];
  const ticketType=/\b(vip|ga|general admission|backstage|early entry|late entry)\b/i.exec(t)?.[0]||"unspecified";
  const price=(s.match(/(?:[$£]\s?\d{1,4}|\d{1,4}\s?(?:usd|gbp|dollars|pounds))\b/i)||[])[0]||"not mentioned";
  return {buyer:buyer&&event, quantity:qty?Number(qty):1, ticketType, price};
}
function eventKey(t) {
  const cities=["NYC","New York","Brooklyn","Miami","Los Angeles","LA","Chicago","Las Vegas","Vegas","San Francisco","SF","Austin","London","Manchester","Bristol","Leeds","Glasgow","Liverpool","Birmingham"];
  const city=cities.find(c=>t.toLowerCase().includes(c.toLowerCase())) || "US/UK (city unclear)";
  // Extract event-like named phrase conservatively; fallback to city + NYE.
  const venue=(t.match(/\b(?:at|@)\s+([A-Z][\w'&.-]*(?:\s+[A-Z][\w'&.-]*){0,4})/)||[])[1] || "Venue not identified";
  return `${city} — ${venue}`;
}
function score(group) {
  const unique=group.buyers.size, qty=group.ticketCount;
  const fresh=group.last24;
  const score=unique*1.0 + qty*0.25 + fresh*0.35 + group.specific*0.2;
  return Math.round(score*10)/10;
}
async function main() {
  const scraper = new Scraper();
  const cookie=process.env.X_COOKIE;
  const csrf=process.env.X_CSRF_TOKEN;
  if (cookie && csrf) await scraper.setCookies(`auth_token=${cookie}; ct0=${csrf}`);
  const all=new Map();
  for (const q of queries) {
    try {
      // Search requires an authenticated X session in the current XActions no-key lane.
      for await (const p of scraper.searchTweets(q, MAX_RESULTS)) {
        const id=idOf(p); if (!id || !isWithinWindow(p)) continue;
        all.set(id,p);
      }
    } catch (e) {
      console.error(`Search failed for query: ${q}\n${e?.code || ""} ${e?.message || e}`);
    }
  }
  const groups=new Map();
  const buyerRows=[];
  for (const p of all.values()) {
    const t=textOf(p), user=userOf(p);
    if (isLikelySpam(p)) continue;
    const signal=isoSignals(t);
    if (!signal.buyer) continue;
    const key=eventKey(t);
    if (!groups.has(key)) groups.set(key,{key,buyers:new Set(),ticketCount:0,last24:0,specific:0,requests:[],links:[]});
    const g=groups.get(key);
    g.buyers.add(user);
    g.ticketCount += signal.quantity;
    if (dateOf(p) && Date.now()-dateOf(p).getTime()<=24*3600000) g.last24++;
    if (signal.ticketType!=="unspecified" || signal.price!=="not mentioned") g.specific++;
    const request={username:user,text:t,quantity:signal.quantity,ticketType:signal.ticketType,price:signal.price,date:dateOf(p)?.toISOString()||"",url:urlOf(p)};
    g.requests.push(request); g.links.push(urlOf(p)); buyerRows.push(request);
  }
  const ranked=[...groups.values()].map(g=>({...g,buyers:[...g.buyers],uniqueBuyers:g.buyers.size,score:score(g)}))
    .sort((a,b)=>b.score-a.score).slice(0,10);
  fs.mkdirSync("data",{recursive:true});
  fs.writeFileSync(OUT_JSON,JSON.stringify({generatedAt:new Date().toISOString(),windowHours:WINDOW_HOURS,uniquePosts:all.size,ranked,buyerRows},null,2));
  let md=`# NYE Ticket Demand Intelligence\n\nGenerated: ${new Date().toISOString()} · Window: last ${WINDOW_HOURS}h\n\n**Data caveat:** this report only reflects posts the collector successfully retrieved. Scores are heuristics, not verified ticket demand. The system currently groups by detected city/venue phrase, so manual review is needed.\n\n`;
  if (!ranked.length) md+="No matching buyer requests were retrieved. Check X login/session and collector logs; zero results does not prove zero demand.\n";
  ranked.forEach((g,i)=>{
    md+=`## ${i+1}. ${g.key}\n\n- Demand score: **${g.score}**\n- Unique ISO accounts: **${g.uniqueBuyers}**\n- Estimated tickets requested: **${g.ticketCount}**\n- Buyer request posts: ${g.requests.length}\n- Direct X links: ${[...new Set(g.links)].filter(Boolean).slice(0,10).join(" · ")||"Unavailable"}\n\n`;
    g.requests.slice(0,12).forEach(r=>md+=`- @${r.username}: ${r.quantity} ticket(s); ${r.ticketType}; price ${r.price}. [Post](${r.url}) — ${r.text.replace(/\n/g," ")}\n`);
    md+="\n";
  });
  fs.writeFileSync(REPORT_PATH,md);
  console.log(md);
}
main().catch(e=>{console.error(e);process.exit(1);});
