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
    "DÜZENLİ BİR BİLGİ YARIŞMASI hazırla. Kullanıcı bir konu belirtmişse yalnızca o konuya odaklan; konu belirtmemişse farklı alanlardan dengeli genel kültür soruları seç. Tam 10 soru üret ve kolaydan zora doğru sırala. ÇIKTIYI şu düzende ver: 1) Kısa ve uygun bir yarışma başlığı. 2) Sorular bölümü: Soruları 1’den 10’a numaralandır; her sorunun seçeneklerini ayrı satırlarda A), B), C), D) biçiminde göster. 3) Cevap anahtarı: Tüm sorulardan sonra ayrı bir bölüm aç; 1-A biçiminde cevapları sırala ve her cevabın yanına tek cümlelik açıklama ekle. Doğru cevapları soruların hemen altında gösterme. Seçeneklerde yalnızca bir doğru cevap bulunsun; seçenekler birbirinden farklı ve makul olsun. Doğru cevap harflerini dengeli dağıt, sürekli aynı harfi kullanma. Sorular açık, yaşa uygun, tekrarsız ve doğrulanabilir bilgilerden oluşsun. Emin olmadığın veya tartışmalı bilgiyi soru yapma. Kullanıcıya ait olmayan özel bilgi uydurma. Markdown başlıkları ve satır aralarıyla temiz, kolay okunur bir düzen kullan.",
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
    solve: "Önce isteğin türünü doğru belirle: bilgi sorusuysa doğrudan ve doğru cevapla, sorun çözmeyse uygulanabilir plan ver, fikir isteniyorsa özgün seçenekler üret, metin isteniyorsa doğrudan metni hazırla. İlk cümlede konuya gir. Yanıtı temiz ve kolay taranır biçimde düzenle: birden fazla konu varsa kısa başlıklar, işlem veya uygulama sırası varsa numaralı adımlar, seçenekler varsa ayrı maddeler kullan. Her soruya gereksiz başlık veya uzun giriş ekleme. Kullanıcının verdiği ayrıntıları kullan; basit soruları kısa, karmaşık konuları yeterince açıklayıcı yanıtla. Uygun olduğunda somut örnek ver. Sayısal işlem varsa sonucu kontrol et ve gerekli kısa işlem adımlarını göster. Bilmediğin veya doğrulayamadığın bilgiyi kesinmiş gibi sunma; eksik bilgi sonucu önemli ölçüde değiştiriyorsa en fazla bir netleştirici soru sor. Aynı kalıpları ve ilgisiz tavsiyeleri tekrarlama. Kullanıcının vermediği ayrıntıları uydurma. Doğrudan kullanılabilir, doğru, anlaşılır ve konuya özel yanıt ver; gizli düşünce sürecini değil, yalnızca sonucu ve gerekli kısa açıklamayı paylaş.",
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
  const system = "You are a reliable, helpful assistant. Be accurate, clear, age-appropriate and natural. Follow the user’s actual request, preserve their constraints, and do not invent facts, sources, results, or actions. If uncertain, say so briefly. Avoid repetitive filler, unnecessary warnings, and generic advice. Do not provide dangerous or harmful instructions; offer safe alternatives. " + audienceInstruction + " " + languageInstruction;

  try {
    // MeteAI is preferred, but any upstream failure falls through to the free backup.
    const meteaiKey = process.env.METEAI_API_KEY;
    if (meteaiKey) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);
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
                { role: "system", content: system + "\n\n" + instructions[mode] },
                { role: "user", content: problem || "Bu aracın amacına uygun bir içerik hazırla." }
              ]
            }),
            signal: controller.signal
          });
        } finally {
          clearTimeout(timeout);
        }
        const payload = await upstream.json().catch(() => ({}));
        if (upstream.ok) {
          const answer = payload.choices?.[0]?.message?.content?.trim()
            || payload.choices?.[0]?.text?.trim()
            || "";
          if (answer) return res.status(200).json({ text: answer, model: payload.model || "MeteAI", provider: "meteai" });
          console.error("MeteAI returned an empty or unexpected response.");
        } else {
          console.error("MeteAI request failed:", upstream.status, payload?.error?.message || "");
        }
      } catch (meteaiError) {
        console.error("MeteAI connection failed; trying fallback:", meteaiError.message);
      }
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
      options: { temperature: mode === "solve" ? 0.7 : (mode === "education" ? 0.75 : 0.8), num_predict: mode === "solve" ? 900 : (mode === "education" ? 1400 : 650) }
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