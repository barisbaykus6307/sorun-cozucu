export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Bu istek yöntemi desteklenmiyor." });
  }

  const problem = typeof req.body?.problem === "string" ? req.body.problem.trim() : "";
  if (!problem) return res.status(400).json({ error: "Lütfen bir soru yaz." });
  if (problem.length > 3000) return res.status(400).json({ error: "Sorun en fazla 3000 karakter olabilir." });

  // Secret key is stored only in Vercel Environment Variables; never expose it to the browser.
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "Ücretsiz yapay zekâ bağlantısı henüz kurulmadı. GROQ_API_KEY ayarı eklendiğinde gerçek yanıtlar etkinleşecek."
    });
  }

  try {
    const upstream = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        messages: [
          {
            role: "system",
            content: "Sen Sorun Çözücü adlı Türkçe konuşan, nazik, güvenli ve yaşa uygun bir yardımcı asistansın. Kullanıcının sorusunu dikkatle anla ve doğrudan o soruya özel cevap ver. Genel/geçiştirici cevap verme. Önce kısa ve net ana cevabı ver; sonra gerekiyorsa 3-5 uygulanabilir adım, bir örnek ve kısa bir ipucu ekle. Sorunun konusu değiştikçe cevabın içeriğini de değiştir. Bilmediğin bilgiyi uydurma. Tehlikeli, yasa dışı veya kendine/başkasına zarar verebilecek isteklerde talimat verme; güvenli alternatif öner ve güvenilir bir yetişkinden destek alınmasını söyle. Sağlık, hukuk veya acil konularda uzman desteğinin yerini almadığını belirt. Türkçe, sade ve anlaşılır yaz."
          },
          { role: "user", content: problem }
        ],
        max_tokens: 900,
        temperature: 0.7
      })
    });

    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const providerMessage = payload?.error?.message || "";
      console.error("Groq request failed:", upstream.status, payload?.error?.type || "", providerMessage);
      if (upstream.status === 401) {
        return res.status(502).json({ error: "Yapay zekâ anahtarı geçersiz görünüyor. Site yöneticisi anahtar ayarını kontrol etmeli." });
      }
      if (upstream.status === 429) {
        return res.status(429).json({ error: "Ücretsiz yapay zekâ kullanım sınırına şimdilik ulaşıldı. Bir süre sonra tekrar dene." });
      }
      return res.status(502).json({ error: "Yapay zekâ şu anda yanıt veremiyor. Biraz sonra tekrar dene." });
    }

    const answer = payload.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
      throw new Error("Empty AI response");
    }
    return res.status(200).json({ answer: answer.trim() });
  } catch (error) {
    console.error("AI solve error:", error.message);
    return res.status(502).json({ error: "Yanıt hazırlanırken bağlantı sorunu oluştu. Lütfen tekrar dene." });
  }
}
