export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Bu istek yöntemi desteklenmiyor." }); }
  const problem = typeof req.body?.problem === "string" ? req.body.problem.trim() : "";
  const mode = typeof req.body?.mode === "string" ? req.body.mode : "solve";
  const allowedModes = ["solve", "slogan", "poster", "afis"];

  const supportedLanguages = {tr:"Turkish",en:"English",es:"Spanish",fr:"French",de:"German",ar:"Arabic",ru:"Russian",zh:"Chinese (Simplified)",ja:"Japanese",pt:"Portuguese"};
  const responseLanguage = typeof req.body?.language === "string" && supportedLanguages[req.body.language] ? supportedLanguages[req.body.language] : "Turkish";
  const languageInstruction = "IMPORTANT: Write the complete user-facing response in " + responseLanguage + ". Do not switch languages unless the user explicitly asks.";

  if (!problem) return res.status(400).json({ error: "Lütfen bir konu yaz." });
  if (problem.length > 3000) return res.status(400).json({ error: "Konu en fazla 3000 karakter olabilir." });
  if (!allowedModes.includes(mode)) return res.status(400).json({ error: "Geçersiz işlem seçildi." });

  const instructions = {
    solve: "Önce kullanıcının sorusunun amacını, konusunu, verdiği özel ayrıntıları ve istediği çıktı türünü belirle. Yanıtın ilk cümlesinde doğrudan o konuya cevap ver. Soruda geçen en az iki somut ayrıntıyı, uygunsa yanıtına doğal biçimde yansıt. Genel tavsiye, ezber giriş, her soruya uyacak kalıp cümle ve konuyla ilgisiz öneri kullanma. Çözüm gerektiren sorularda uygulanabilir ve konuya özel adımlar ver; bilgi sorularında doğrudan açıklama yap; fikir isteyenlerde özgün fikirler üret. Her soruda aynı başlıkları veya aynı adım sayısını kullanma. Kullanıcının vermediği ayrıntıları uydurma. Yanıtı açık, kısa ve gerçekten soruya özel tut.",
    slogan: "Konu için birbirinden belirgin biçimde farklı, kısa, yaratıcı ve akılda kalıcı 6 slogans üret. Her slogan ayrı satırda olsun. Açıklama ekleme.",
    poster: "Konu için yaratıcı bir POSTER metni ve tasarım konsepti oluştur. Yalnızca geçerli JSON döndür. Şema: {\"kicker\":\"kısa üst etiket\",\"title\":\"güçlü kısa başlık\",\"subtitle\":\"kısa mesaj\",\"body\":\"posterde yer alacak 2-4 kısa cümle\",\"callToAction\":\"harekete çağrı\",\"footer\":\"kısa kapanış\",\"date\":\"kullanıcı verdiyse tarih, yoksa boş\",\"place\":\"kullanıcı verdiyse yer, yoksa boş\"}. Bilinmeyen tarih veya yer uydurma.",
    afis: "Konu için DUYURU veya ETKİNLİK AFİŞİ oluştur. Poster modundan farklı olarak etkinlik/duyuru düzeni kullan. Yalnızca geçerli JSON döndür. Şema: {\"kicker\":\"DUYURU veya ETKİNLİK gibi üst etiket\",\"title\":\"ana başlık\",\"subtitle\":\"etkinliğin kısa özeti\",\"body\":\"kim-ne-nerede-ne zaman hakkında kısa bilgi; bilinmeyenleri uydurma\",\"callToAction\":\"katılım veya bilgi çağrısı\",\"footer\":\"kısa not\",\"date\":\"kullanıcı verdiyse tarih, yoksa boş\",\"place\":\"kullanıcı verdiyse yer, yoksa boş\"}. Afiş metni net ve okunabilir olsun."
  };
  const audienceInstruction = "ADAPT TO THE USER: First notice whether the user explicitly says who they are or what level they have (for example: engineer, student, teacher, beginner, experienced professional, entrepreneur, parent). If they do, adapt the explanation to that context without stereotyping: for an engineer or experienced professional, give appropriately deeper technical detail, relevant terminology, assumptions, trade-offs and examples; for a student or beginner, explain in plain language, define difficult terms and use simple examples while still giving a complete and useful answer; for a teacher, focus on clear teaching explanations and learning activities; for an entrepreneur or manager, emphasize practical decisions, planning, risks and next steps. If no role or level is stated, answer for a general audience. Never infer a profession, age, ability or expertise from unrelated clues. If the user's role is ambiguous, do not guess. Keep the answer relevant to the actual question; do not add irrelevant detail just because a role is mentioned.";
  const system = "You are a helpful, creative assistant. Be polite, clear, age-appropriate and concise. Do not provide dangerous or harmful instructions; offer safe alternatives. " + audienceInstruction + " " + languageInstruction;

  try {
    // MeteAI is the preferred provider when its server-side key is configured.
    const meteaiKey = process.env.METEAI_API_KEY;
    if (meteaiKey) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 50000);
      let upstream;
      try {
        upstream = await fetch("https://meteai-public-api.meteai.workers.dev/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + meteaiKey,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            messages: [
              { role: "system", content: system + "\\n\\n" + instructions[mode] },
              { role: "user", content: problem }
            ]
          }),
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeout);
      }
      const payload = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        console.error("MeteAI request failed:", upstream.status, payload?.error?.message || "");
        if (upstream.status === 401 || upstream.status === 403) {
          return res.status(502).json({ error: "MeteAI anahtarı kabul edilmedi. Vercel'deki METEAI_API_KEY değerini kontrol et." });
        }
        if (upstream.status === 429) return res.status(429).json({ error: "MeteAI şu anda yoğun. Biraz sonra tekrar dene." });
        return res.status(502).json({ error: "MeteAI şu anda yanıt veremiyor. Biraz sonra tekrar dene." });
      }
      const answer = payload.choices?.[0]?.message?.content?.trim()
        || payload.choices?.[0]?.text?.trim()
        || "";
      if (!answer) {
        console.error("MeteAI returned an empty or unexpected response.");
        return res.status(502).json({ error: "MeteAI boş yanıt verdi. API yanıt biçimini kontrol etmemiz gerekiyor." });
      }
      return res.status(200).json({ text: answer, model: payload.model || "MeteAI", provider: "meteai" });
    }

    // Gemini key is optional. If it exists, keep using Gemini.
    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey) {
      const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
      const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent";
      const upstream = await fetch(endpoint, {
        method: "POST",
        headers: { "x-goog-api-key": geminiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: instructions[mode] + "\n\nKULLANICININ KONUSU:\n" + problem }] }],
          generationConfig: { temperature: mode === "solve" ? 0.75 : 0.95, maxOutputTokens: mode === "solve" ? 1200 : 900 }
        })
      });
      const payload = await upstream.json().catch(() => ({}));
      if (upstream.ok) {
        const answer = payload.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
        if (answer) return res.status(200).json({ text: answer, model: payload.modelVersion || model });
      }
      console.error("Gemini request failed:", upstream.status, payload?.error?.message || "");
      if (upstream.status === 429) return res.status(429).json({ error: "Gemini ücretsiz kullanım sınırına ulaşıldı. Daha sonra tekrar deneyebilirsin." });
      // If Gemini is configured but temporarily unavailable, use the free fallback below.
    }

    // No-key fallback for personal, educational and research use.
    const prompt = languageInstruction + "\n" + instructions[mode] + (mode === "solve" ? "\n\nYANIT KALİTESİ: Bu isteği tek başına değerlendir. Önce sorunun türünü doğru tanı ve yalnızca bu soruya cevap ver. Cevabında kullanıcının verdiği konuya özgü ayrıntıları kullan; başka konulara da uyacak genel metin üretme. Uygun değilse madde listesi veya standart şablon kullanma. Önceki soruların cevabını varsayma." : "") + "\n\nKULLANICININ KONUSU:\n" + problem;
    const body = {
      model: "deepseek-r1:1.5b",
      system,
      prompt,
      stream: false,
      options: { temperature: mode === "solve" ? 0.95 : 0.9, num_predict: mode === "solve" ? 700 : 550 }
    };
    if (mode === "poster" || mode === "afis") body.format = "json";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 50000);
    let upstream;
    try {
      upstream = await fetch("https://mlvoca.com/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }
    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error("Free AI request failed:", upstream.status);
      if (upstream.status === 429) return res.status(429).json({ error: "Ücretsiz yapay zekâ şu anda yoğun. Biraz bekleyip tekrar dene." });
      return res.status(502).json({ error: "Ücretsiz yapay zekâ şu anda yanıt veremiyor. Biraz sonra tekrar dene." });
    }
    const answer = typeof payload.response === "string" ? payload.response.trim() : "";
    if (!answer) return res.status(502).json({ error: "Yapay zekâ boş yanıt verdi. Biraz sonra tekrar dene." });
    return res.status(200).json({ text: answer, model: payload.model || "deepseek-r1:1.5b", provider: "mlvoca" });
  } catch (error) {
    console.error("AI solve error:", error.message);
    if (error.name === "AbortError") return res.status(504).json({ error: "Yapay zekâ yanıtı çok uzun sürdü. Daha kısa bir konu ile tekrar dene." });
    return res.status(502).json({ error: "Yanıt hazırlanırken bağlantı sorunu oluştu. Lütfen tekrar dene." });
  }
}