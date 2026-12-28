export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Bu istek yöntemi desteklenmiyor." }); }
  const problem = typeof req.body?.problem === "string" ? req.body.problem.trim() : "";
  const mode = typeof req.body?.mode === "string" ? req.body.mode : "solve";
  const allowedModes = ["solve", "slogan", "poster", "afis", "education"];
  const educationTool = Number.isInteger(req.body?.tool) ? req.body.tool : -1;
  const educationPrompts = [
    "Öğrencinin seçtiği veya belirttiği konuyu yaşına uygun, anlaşılır bir dille öğret. Temel fikri açıkla, adım adım ilerle, günlük hayattan örnekler ver ve sonunda kısa özet ile 3 pekiştirme sorusu hazırla.",
    "Belirtilen konu hakkında 10 soruluk çoktan seçmeli test hazırla. Her soruda 4 seçenek olsun. Cevap anahtarını en sona koy ve doğru cevapları kısaca açıkla.",
    "Genel kültür veya belirtilen konu hakkında kolaydan zora ilerleyen 10 soruluk eğlenceli bilgi yarışması hazırla. Her soruya A-B-C-D seçenekleri ekle; cevap anahtarını en sonda ver.",
    "Öğrenci için dengeli ve gerçekçi 7 günlük ders programı oluştur. Her güne konu ve makul çalışma aralıkları koy; kısa molaları, tekrar zamanını ve dinlenmeyi dahil et.",
    "Dil öğrenmek için başlangıç seviyesinde 10 faydalı kelime, anlamları, örnek cümleleri ve kısa alıştırma hazırla. Kullanıcı hedef dil belirtmişse o dili kullan; belirtmemişse İngilizce öğret.",
    "Yaşa uygun, ilgi çekici bir bilim konusunu açıkla. Günlük yaşamdan örnek, doğru ve şaşırtıcı bilgiler ve güvenli, basit gözlem etkinliği ekle. Tehlikeli deney veya madde kullanımı önerme.",
    "Belirtilen konuda özgün yazı taslağı hazırla. Giriş, gelişme ve sonuç için fikirler, örnek başlangıç paragrafı ve öğrencinin kendi düşüncelerini ekleyebileceği yönlendirmeler sun."
  ];

  const supportedLanguages = {tr:"Turkish",en:"English",es:"Spanish",fr:"French",de:"German",ar:"Arabic",ru:"Russian",zh:"Chinese (Simplified)",ja:"Japanese",pt:"Portuguese"};
  const responseLanguage = typeof req.body?.language === "string" && supportedLanguages[req.body.language] ? supportedLanguages[req.body.language] : "Turkish";
  const languageInstruction = "IMPORTANT: Write the complete user-facing response in " + responseLanguage + ". Do not switch languages unless the user explicitly asks.";

  if (mode !== "education" && !problem) return res.status(400).json({ error: "Lütfen bir konu yaz." });
  if (mode === "education" && (educationTool < 0 || educationTool >= educationPrompts.length)) return res.status(400).json({ error: "Geçersiz eğitim aracı." });
  if (problem.length > 3000) return res.status(400).json({ error: "Konu en fazla 3000 karakter olabilir." });
  if (!allowedModes.includes(mode)) return res.status(400).json({ error: "Geçersiz işlem seçildi." });

  const instructions = {
    solve: "Önce kullanıcının sorusunun amacını, konusunu, verdiği özel ayrıntıları ve istediği çıktı türünü belirle. Yanıtın ilk cümlesinde doğrudan o konuya cevap ver. Soruda geçen en az iki somut ayrıntıyı, uygunsa yanıtına doğal biçimde yansıt. Genel tavsiye, ezber giriş, her soruya uyacak kalıp cümle ve konuyla ilgisiz öneri kullanma. Çözüm gerektiren sorularda uygulanabilir ve konuya özel adımlar ver; bilgi sorularında doğrudan açıklama yap; fikir isteyenlerde özgün fikirler üret. Her soruda aynı başlıkları veya aynı adım sayısını kullanma. Kullanıcının vermediği ayrıntıları uydurma. Yanıtı açık, kısa ve gerçekten soruya özel tut.",
    slogan: "Konu için birbirinden belirgin biçimde farklı, kısa, yaratıcı ve akılda kalıcı 6 slogans üret. Her slogan ayrı satırda olsun. Açıklama ekleme.",
    poster: "Konu için yaratıcı bir POSTER metni ve tasarım konsepti oluştur. Yalnızca geçerli JSON döndür. Şema: {\"kicker\":\"kısa üst etiket\",\"title\":\"güçlü kısa başlık\",\"subtitle\":\"kısa mesaj\",\"body\":\"posterde yer alacak 2-4 kısa cümle\",\"callToAction\":\"harekete çağrı\",\"footer\":\"kısa kapanış\",\"date\":\"kullanıcı verdiyse tarih, yoksa boş\",\"place\":\"kullanıcı verdiyse yer, yoksa boş\"}. Bilinmeyen tarih veya yer uydurma.",
    afis: "Konu için DUYURU veya ETKİNLİK AFİŞİ oluştur. Poster modundan farklı olarak etkinlik/duyuru düzeni kullan. Yalnızca geçerli JSON döndür. Şema: {\"kicker\":\"DUYURU veya ETKİNLİK gibi üst etiket\",\"title\":\"ana başlık\",\"subtitle\":\"etkinliğin kısa özeti\",\"body\":\"kim-ne-nerede-ne zaman hakkında kısa bilgi; bilinmeyenleri uydurma\",\"callToAction\":\"katılım veya bilgi çağrısı\",\"footer\":\"kısa not\",\"date\":\"kullanıcı verdiyse tarih, yoksa boş\",\"place\":\"kullanıcı verdiyse yer, yoksa boş\"}. Afiş metni net ve okunabilir olsun.",
  };
  if (mode === "education") instructions.education = educationPrompts[educationTool] + (problem ? "\n\nÖĞRENCİNİN BELİRTTİĞİ KONU / TERCİH:\n" + problem : "\n\nKonu belirtilmedi. Aracın amacına uygun, yararlı ve anlaşılır bir içerik kendin seç.");
  const audience = typeof req.body?.audience === "string" ? req.body.audience : "general";
  const audienceInstructions = {
    general: "Yanıtı genel okuyucuya uygun, anlaşılır ve dengeli ayrıntıda ver.",
    student: "Kullanıcı Öğrenci profilini seçti. Konuyu öğretici ve anlaşılır biçimde açıkla; zor terimleri tanımla ve uygun olduğunda basit örnek ver. Yanıtı gereksiz yere yüzeyselleştirme.",
    engineer: "Kullanıcı Mühendis profilini seçti. Konuya uygunsa daha derin teknik ayrıntı, doğru terminoloji, varsayımlar, yöntemlerin artı-eksi yönleri ve somut örnekler sun. Konuyla ilgisiz teknik ayrıntı ekleme.",
    teacher: "Kullanıcı Öğretmen profilini seçti. Açıklamayı öğretimde kullanılabilecek netlikte sun; uygun olduğunda örnek, etkinlik veya konuyu anlatma yaklaşımı ekle.",
    beginner: "Kullanıcı Yeni Başlayan profilini seçti. Temelden başla, adımları sırayla açıkla, teknik terimleri tanımla ve kolay bir örnek kullan.",
    expert: "Kullanıcı Uzman profilini seçti. Konuya uygunsa ileri düzey kavramlar, nüanslar, varsayımlar ve kısa teknik değerlendirme sun; temel bilgileri gereksiz yere uzatma.",
    entrepreneur: "Kullanıcı Girişimci profilini seçti. Pratik kararlar, uygulanabilir plan, fırsatlar, riskler ve sonraki adımlara odaklan."
  };
  const audienceInstruction = audienceInstructions[audience] || audienceInstructions.general;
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
          generationConfig: { temperature: mode === "solve" ? 0.75 : 0.85, maxOutputTokens: mode === "solve" ? 1200 : (mode === "education" ? 1800 : 900) }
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
      options: { temperature: mode === "solve" ? 0.95 : 0.9, num_predict: mode === "solve" ? 700 : (mode === "education" ? 1100 : 550) }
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