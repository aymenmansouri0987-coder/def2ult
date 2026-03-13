import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export const getGeminiResponse = async (prompt: string, history: { role: "user" | "model"; parts: { text: string }[] }[] = []) => {
  try {
    const model = ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        ...history.map(h => ({ role: h.role, parts: h.parts })),
        { role: "user", parts: [{ text: prompt }] }
      ],
      config: {
        systemInstruction: "أنت مساعد ذكاء اصطناعي متقدم للمبرمجين باسم def2ult. مهمتك هي تعليم البرمجة والذكاء الاصطناعي بجميع اللغات. كن دقيقاً، تقنياً، وودوداً. استخدم لغة عربية فصحى وبسيطة عند الشرح بالعربي، وكن متمكناً من المصطلحات التقنية بالإنجليزية.",
      }
    });

    const response = await model;
    return response.text || "عذراً، لم أستطع معالجة طلبك.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "حدث خطأ أثناء الاتصال بالذكاء الاصطناعي.";
  }
};
