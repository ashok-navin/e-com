/**
 * Which language style the shopping assistant should answer in, so a shopper who writes in Tamil
 * script gets Tamil, one who writes Tamil in English letters ("Tanglish") gets Tanglish, and
 * everyone else gets simple English. Pure and unit-tested.
 */
export type ReplyStyle = "tamil" | "tanglish" | "english";

const TAMIL_CHAR = /[஀-௿]/g;
const LATIN_CHAR = /[A-Za-z]/g;

/** Words that are almost never English: one is enough to tell Tanglish. */
const STRONG = new Set(
  (
    "enna ennaa yenna enaa epdi eppadi yeppadi venum venam vendum vendam irukka iruka irukku iruku irukanum irukkanum irundha irundhaa " +
    "pannu pannunga pannalaam pannalama pannanum pannren panren sollu sollunga solunga sollungo theriyuma theriyum theriyala theriyadhu " +
    "nalla nallaa nalladhu nallathu romba rombha konjam kammi evlo evvalavu evalavu enaku enakku ennaku ungaluku ungalukku unga ungal " +
    "avanga ivanga ennoda ennudaya madhiri mathiri maadhiri maari vaanga vanga vaangalaama vangalaama vaangalama kudunga kodunga " +
    "kudukkanum paarunga paarungo paathu pathu sari seri illa illai illaye aama aamaa podhum pothum mudiyuma mudiyum mudiyadhu " +
    "kottudhu kottuthu udhirudhu thalaimudi thalai mudi seepu seeppu edhu ethu edhuku ethuku yen yaen ippo ipo appo apram aprm " +
    "irukkaa irukkuma irukuma kidaikkuma kidaikuma kedaikuma anuppunga anupunga varuma varumaa vandhudum vanthudum aagum aaguma " +
    "nanri nandri vanakkam vanakam thambi akka anna amma paati thatha kozhandhai kuzhandhai pasanga ponnu paiyan"
  ).split(" ")
);

/** Common Tamil particles/suffix words that are short and could collide with English: need two. */
const WEAK = new Set("la le ku kku ah aa nu dhan than thaan dha da di pa ma ji sir madam bro ok na naa nan naan".split(" "));

function scoreTanglish(text: string): number {
  const words = text.toLowerCase().match(/[a-z]+/g) || [];
  let score = 0;
  for (const w of words) {
    if (STRONG.has(w)) score += 2;
    else if (WEAK.has(w) && !["sir", "madam", "bro", "ok"].includes(w)) score += 1;
  }
  return score;
}

/** Style of one message, or null when it is too short or neutral to tell (e.g. "ok", "₹99?", "👍"). */
export function detectMessageStyle(text: string): ReplyStyle | null {
  const tamil = (text.match(TAMIL_CHAR) || []).length;
  const latin = (text.match(LATIN_CHAR) || []).length;
  if (tamil === 0 && latin < 3) return null;
  if (tamil > 0 && tamil >= latin * 0.3) return "tamil";
  if (scoreTanglish(text) >= 2) return "tanglish";
  const words = (text.match(/[A-Za-z]+/g) || []).length;
  return words >= 3 ? "english" : null;
}

/**
 * Style to reply in: the latest message that clearly shows one, newest first, so "ok" or "99 ah?"
 * keeps the language the conversation is already in. Defaults to English.
 */
export function detectReplyStyle(userMessages: string[]): ReplyStyle {
  for (let i = userMessages.length - 1; i >= 0; i--) {
    const s = detectMessageStyle(userMessages[i]);
    if (s) return s;
  }
  return "english";
}
