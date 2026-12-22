export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Bu istek yöntemi desteklenmiyor." });
  }
  const problem = typeof req.body?.problem === "string" ? req.body.problem.trim() : "";
  if (!problem) return res.status(400).json({ error: "Lütfen bir soru yaz." });
  if (problem.length > 3000) return res.status(400).json({ error: "Sorun en fazla 3000 karakter olabilir." });

  const token = process.env.AI_GATEWAY_API_KEY || req.headers?.["x-vercel-oidc-token"] || process.env.VERCEL_OIDC_TOKEN;
  if (!token) {
    return res.status(503).json({ error: "Yapay zekâ bağlantısı henüz etkin değil. Site yöneticisinin Vercel AI Gateway bağlantısını tamamlaması gerekiyor." });
  }

  try {
    const upstream = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "alibaba/qwen-3-14b",
        messages: [
          { role: "system", content: "Sen Sorun Çözücü adlı Türkçe konuşan, nazik, güvenli ve yaşa uygun bir yardımcı asistansın. Kullanıcının sorusunu gerçekten anla; her soruya özel, birbirinden farklı, açık ve uygulanabilir bir yanıt ver. Gerektiğinde 3-5 numaralı adım ve kısa bir ipucu kullan. Bilmediğin şeyi uydurma. Tehlikeli, yasa dışı veya kendine/başkasına zarar verebilecek isteklerde talimat verme; güvenli alternatif ve güvenilir bir yetişkinden destek öner. Sağlık, hukuk veya acil konularda profesyonel desteğin yerini almadığını belirt. Yanıtı Türkçe ve sade tut." },
          { role: "user", content: problem }
        ],
        max_tokens: 700,
        temperature: 0.7
      })
    });
    const payload = await upstream.json();
    if (!upstream.ok) {
      const gatewayError = payload?.error || {};
      console.error("AI Gateway request failed:", upstream.status, gatewayError.type || "", gatewayError.code || "", gatewayError.message || "");
      return res.status(upstream.status === 429 ? 429 : 502).json({
        error: upstream.status === 402 ? "Yapay zekâ kullanım bakiyesi veya bütçesi yetersiz." :
          upstream.status === 401 ? "Yapay zekâ bağlantısının kimlik doğrulaması tamamlanmamış." :
          "Yapay zekâ şu anda yanıt veremiyor. Biraz sonra tekrar dene."
      });
    }
    const answer = payload.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) throw new Error("Empty AI response");
    return res.status(200).json({ answer: answer.trim() });
  } catch (error) {
    console.error("AI solve error:", error.message);
    return res.status(502).json({ error: "Yanıt hazırlanırken bağlantı sorunu oluştu. Lütfen tekrar dene." });
  }
}
