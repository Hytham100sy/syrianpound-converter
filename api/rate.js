// Vercel serverless function: GET /api/rate
// Reads the Damascus USD rate (new Syrian pounds) from sp.today (الليرة اليوم)
// and returns the HIGHER of the buy / sell prices.
const URL_MAIN = "https://sp.today/currency/us-dollar/damascus";

function parse(html) {
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ");
  // Table row: "دولار - دمشق ($) | مبيع | شراء | التغير"
  const m = text.match(/دولار\s*-\s*دمشق[^0-9]{0,30}([0-9]+(?:\.[0-9]+)?)\s+([0-9]+(?:\.[0-9]+)?)/);
  if (!m) return null;
  const sell = parseFloat(m[1]), buy = parseFloat(m[2]);
  return { sell, buy };
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "s-maxage=600, stale-while-revalidate=3600");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const r = await fetch(URL_MAIN, {
      signal: ctrl.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; SYP-Converter/1.0)", "Accept-Language": "ar" }
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const p = parse(await r.text());
    if (!p) throw new Error("parse failed");
    const rate = Math.max(p.buy, p.sell);
    if (!(rate > 20 && rate < 1000)) throw new Error("out of range");
    res.statusCode = 200;
    res.end(JSON.stringify({
      rate, buy: p.buy, sell: p.sell,
      updated: new Date().toISOString().slice(0, 10),
      source: "sp.today"
    }));
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.statusCode = 502;
    res.end(JSON.stringify({ error: "unavailable" }));
  } finally {
    clearTimeout(timer);
  }
};
module.exports.parse = parse;
