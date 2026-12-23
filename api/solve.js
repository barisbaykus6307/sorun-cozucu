export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Bu istek yöntemi desteklenmiyor." }); }
  const problem = typeof req.body?.problem === "string" ? req.body.problem.trim() : "";
  const mode = typeof req.body?.mode === "string" ? req.body.mode : "solve";
  const allowedModes = ["solve", "slogan", "poster", "afis"];
  if (!problem) return res.status(400).json({ error: "Lütfen bir konu yaz." });
  if (problem.length > 3000) return res.status(400).json({ error: "Konu en fazla 3000 karakter olabilir." });
  if (!allowedModes.includes(mode)) return res.status(400).json({ error: "Geçersiz işlem seçildi." });
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(503).json({ error: "Gemini henüz bağlanmadı. Vercel’de GEMINI_API_KEY ayarı eklenince aktif olacak." });
  const instructions = {
    solve: "Kullanıcının sorununu dikkatle analiz et. Sorunun ayrıntılarına özel, tekrara düşmeyen Türkçe yanıt ver. Önce doğrudan çözüm, ardından 3-5 uygulanabilir adım ve kısa ipucu yaz. Genel kalıpları tekrar etme.",
    slogan: "Konu için birbirinden belirgin biçimde farklı, kısa, yaratıcı ve akılda kalıcı 6 Türkçe slogan üret. Her slogan ayrı satırda olsun. Açıklama ekleme.",
    poster: "Konu için yaratıcı bir POSTER metni ve tasarım konsepti oluştur. Yalnızca geçerli JSON döndür; markdown kullanma. Şema: { kicker: kısa üst etiket, title: güçlü kısa başlık, subtitle: kısa mesaj, body: posterde yer alacak 2-4 kısa cümle, callToAction: harekete çağrı, footer: kısa kapanış, date: kullanıcı verdiyse tarih yoksa boş, place: kullanıcı verdiyse yer yoksa boş }. Bilinmeyen tarih veya yer uydurma.",
    afis: "Konu için DUYURU veya ETKİNLİK AFİŞİ oluştur. Poster modundan farklı olarak etkinlik/duyuru düzeni kullan. Yalnızca geçerli JSON döndür; markdown kullanma. Şema: { kicker: DUYURU veya ETKİNLİK gibi üst etiket, title: ana başlık, subtitle: etkinliğin kısa özeti, body: kim-ne-nerede-ne zaman hakkında kısa bilgi; bilinmeyenleri uydurma, callToAction: katılım veya bilgi çağrısı, footer: kısa not, date: kullanıcı verdiyse tarih yoksa boş, place: kullanıcı verdiyse yer yoksa boş }. Afiş metni net ve okunabilir olsun."
  };
  try {
    const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
    const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent";
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: "Sen Sorun Çözücü uygulamasının Türkçe yaratıcı ve yardımcı asistanısın. Nazik, anlaşılır ve yaşa uygun içerik üret. Tehlikeli veya zarar verici talimat verme; güvenli alternatif sun." }] },
        contents: [{ role: "user", parts: [{ text: instructions[mode] + "\n\nKULLANICININ KONUSU:\n" + problem }] }],
        generationConfig: { temperature: mode === "solve" ? 0.75 : 0.95, maxOutputTokens: mode === "solve" ? 1200 : 900 }
      })
    });
    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error("Gemini request failed:", upstream.status, payload?.error?.message || "");
      if ([400, 401, 403].includes(upstream.status)) return res.status(502).json({ error: "Gemini anahtarı veya model erişimiyle ilgili bir sorun var. Vercel ayarlarını kontrol etmek için bir yetişkinden yardım al." });
      if (upstream.status === 429) return res.status(429).json({ error: "Gemini ücretsiz kullanım sınırına ulaşıldı. Daha sonra tekrar deneyebilirsin; ödeme eklemene gerek yok." });
      return res.status(502).json({ error: "Gemini şu anda yanıt veremiyor. Biraz sonra tekrar dene." });
    }
    const answer = payload.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!answer) return res.status(502).json({ error: "Gemini boş yanıt verdi. Biraz sonra tekrar dene." });
    return res.status(200).json({ text: answer, model: payload.modelVersion || model });
  } catch (error) {
    console.error("Gemini solve error:", error.message);
    return res.status(502).json({ error: "Yanıt hazırlanırken bağlantı sorunu oluştu. Lütfen tekrar dene." });
  }
}