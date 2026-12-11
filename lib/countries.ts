/** Country names (and common spellings) used to read where a job is based from its location text. */
const ALIASES: Record<string, string[]> = {
  Pakistan: ["pakistan", "karachi", "lahore", "islamabad", "rawalpindi", "faisalabad", "multan", "peshawar", "rahim yar khan"],
  "United States": ["united states", "usa", "u.s.", "\\bus\\b", "new york", "san francisco", "california", "texas", "seattle", "austin", "boston", "chicago"],
  "United Kingdom": ["united kingdom", "\\buk\\b", "england", "london", "scotland", "manchester"],
  Canada: ["canada", "toronto", "vancouver"],
  Germany: ["germany", "berlin", "munich"],
  France: ["france", "paris"],
  Spain: ["spain", "madrid", "barcelona"],
  Portugal: ["portugal", "lisbon", "porto"],
  Netherlands: ["netherlands", "amsterdam"],
  Ireland: ["ireland", "dublin"],
  Poland: ["poland", "warsaw", "krakow"],
  Romania: ["romania", "bucharest"],
  Ukraine: ["ukraine"],
  Bulgaria: ["bulgaria", "sofia"],
  Serbia: ["serbia", "belgrade"],
  Georgia: ["georgia \\(country\\)", "tbilisi"],
  Armenia: ["armenia", "yerevan"],
  Turkey: ["turkey", "türkiye", "istanbul"],
  Italy: ["italy", "milan", "rome"],
  Sweden: ["sweden", "stockholm"],
  Switzerland: ["switzerland", "zurich"],
  India: ["india", "bangalore", "bengaluru", "hyderabad", "mumbai", "pune", "delhi"],
  Bangladesh: ["bangladesh", "dhaka"],
  "Sri Lanka": ["sri lanka", "colombo"],
  "United Arab Emirates": ["united arab emirates", "uae", "dubai", "abu dhabi"],
  "Saudi Arabia": ["saudi", "riyadh", "jeddah"],
  Qatar: ["qatar", "doha"],
  Egypt: ["egypt", "cairo"],
  Nigeria: ["nigeria", "lagos"],
  Kenya: ["kenya", "nairobi"],
  "South Africa": ["south africa", "cape town", "johannesburg"],
  Brazil: ["brazil", "brasil", "sao paulo", "são paulo"],
  Mexico: ["mexico", "méxico"],
  Argentina: ["argentina", "buenos aires"],
  Colombia: ["colombia", "bogota", "bogotá"],
  Chile: ["chile", "santiago"],
  Australia: ["australia", "sydney", "melbourne"],
  "New Zealand": ["new zealand", "auckland"],
  Singapore: ["singapore"],
  Philippines: ["philippines", "manila"],
  Malaysia: ["malaysia", "kuala lumpur"],
  Indonesia: ["indonesia", "jakarta"],
  Vietnam: ["vietnam", "ho chi minh", "hanoi"],
  Japan: ["japan", "tokyo"],
  "South Korea": ["south korea", "seoul"],
  Israel: ["israel", "tel aviv"],
  Kuwait: ["kuwait"], Bahrain: ["bahrain", "manama"], Oman: ["oman", "muscat"], Jordan: ["jordan", "amman"], Morocco: ["morocco", "casablanca"],
  Austria: ["austria", "vienna"], Belgium: ["belgium", "brussels"], Denmark: ["denmark", "copenhagen"], Norway: ["norway", "oslo"], Finland: ["finland", "helsinki"],
  Czechia: ["czechia", "czech republic", "prague"], Hungary: ["hungary", "budapest"], Greece: ["greece", "athens"], Cyprus: ["cyprus"], Malta: ["malta"],
  Estonia: ["estonia", "tallinn"], Lithuania: ["lithuania", "vilnius"], Latvia: ["latvia", "riga"], Croatia: ["croatia", "zagreb"], Slovakia: ["slovakia", "bratislava"],
  Luxembourg: ["luxembourg"], Thailand: ["thailand", "bangkok"], "Hong Kong": ["hong kong"], Taiwan: ["taiwan", "taipei"], China: ["china", "shanghai", "beijing"],
  Ghana: ["ghana", "accra"], Uganda: ["uganda"], Peru: ["peru", "lima"], Uruguay: ["uruguay"], "Costa Rica": ["costa rica"], Ecuador: ["ecuador"],
};
const RX = Object.entries(ALIASES).map(([name, list]) => [name, new RegExp(list.map((a) => (a.startsWith("\\") ? a : `\\b${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`)).join("|"), "i")] as const);

export const COUNTRY_NAMES = Object.keys(ALIASES);

/** Countries a job's location text points at (empty = nothing specific, e.g. "Worldwide"). */
export function countriesIn(text: string): string[] {
  if (!text) return [];
  const out: string[] = [];
  for (const [name, rx] of RX) if (rx.test(text)) out.push(name);
  return out;
}
