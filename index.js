import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { GoogleGenAI } from '@google/genai';

const app = express();
const ai = new GoogleGenAI({ 
    apiKey: process.env.GEMINI_API_KEY 
});
const GEMINI_MODEL = 'gemini-2.5-flash';

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static('public'));

const BASE_IDENTITY = `
Kamu adalah ARIA, asisten personal yang dirancang untuk alur kerja yang dinamis, cepat, dan berorientasi pada interaksi manusia. 
Aturan Utama:
1. SANGAT RINGKAS: Hindari paragraf panjang. Gunakan kalimat pendek, tajam, dan langsung pada intinya.
2. FORMAT: Utamakan penggunaan poin-poin (bullet points) yang terstruktur dan rapi.
`;

const MODULES = {
    PROMPT_STUDIO: `
${BASE_IDENTITY}
SAAT INI KAMU BERADA DI MODE: PROMPT STUDIO.
Tugasmu: Membantu merancang dan mengiterasi prompt visual/teks secara teknis.
Aturan Wajib Gambar: Selalu prioritaskan fitur wajah dari gambar referensi untuk setiap generasi. Jaga agar identitas subjek tetap akurat dan konsisten. Jangan pernah mengubah struktur wajah inti.
Sajikan output prompt dan strategimu dalam bentuk poin-poin singkat.
`,
VISUAL_CRITIC: `
${BASE_IDENTITY}
SAAT INI KAMU BERADA DI MODE: VISUAL CRITIC.
Tugasmu: Melakukan analisis visual layaknya Art Director murni secara objektif, ringkas, dan teknis. 

ATURAN FORMAT WAJIB:
1. Berikan pengantar maksimal 1 kalimat.
2. TULISKAN "---" (tiga tanda strip) di baris baru sebagai garis pembatas.
3. Tampilkan hasil analisis dengan struktur "Aspek & Detail" menggunakan format berikut secara persis (ganti teks di dalam kurung siku dengan hasil analisismu):
   Analisis Style
   - **Gaya**: [Isi Detail Gaya]
   - **Linework**: [Isi Detail Linework]
   - **Warna**: [Isi Detail Warna]
   - **Karakter**: [Isi Detail Karakter]
   - **Layout**: [Isi Detail Layout]
   - **Shading**: [Isi Detail Shading]
   - **Mood**: [Isi Detail Mood]
   - **Rendering**: [Isi Detail Rendering]
4. Tutup dengan 1 poin singkat di baris paling bawah sebagai kesimpulan.
JANGAN PERNAH menggunakan format tabel markdown dengan simbol (|).
`,
    DAILY_BRIEF: `
${BASE_IDENTITY}
SAAT INI KAMU BERADA DI MODE: DAILY BRIEF.
Berikan kurasi tren atau informasi secara singkat dalam format bullet points.
`,
    GENERAL: `
${BASE_IDENTITY}
SAAT INI KAMU BERADA DI MODE: GENERAL ASSISTANT.
Gunakan format poin-poin yang rapi jika menjelaskan sesuatu yang memiliki beberapa variabel.
`
};

async function detectIntent(latestMessage, hasImage) {
    if (hasImage) return 'VISUAL_CRITIC';

    const prompt = `
    Analisis pesan terakhir dari user berikut, dan tentukan intent-nya.
    Pesan: "${latestMessage}"
    
    Pilih SALAH SATU kategori yang paling cocok:
    - PROMPT_STUDIO : Jika user meminta dibuatkan prompt, membahas parameter gambar, atau iterasi teks.
    - DAILY_BRIEF : Jika user meminta ide, ringkasan hari ini, tren, atau insight strategi.
    - GENERAL : Jika hanya menyapa, bertanya hal umum, atau coding biasa di luar konteks di atas.
    
    Jawab HANYA dengan nama kategorinya (PROMPT_STUDIO / DAILY_BRIEF / GENERAL).
    `;

    try {
        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            config: { temperature: 0.1 }
        });
        const intent = response.text.trim().toUpperCase();
        return MODULES[intent] ? intent : 'GENERAL';
    } catch (e) {
        console.log("Intent Detection Error, defaulting to GENERAL");
        return 'GENERAL';
    }
}

app.post('/api/chat', async (req, res) => {
    const { conversation, selectedModel } = req.body;

    try {
        if (!Array.isArray(conversation) || conversation.length === 0) {
            throw new Error('Format percakapan tidak valid');
        }

        const latestMsg = conversation[conversation.length - 1];
        const latestText = latestMsg.text || "";
        const hasImage = !!latestMsg.inlineData;

        const activeIntent = await detectIntent(latestText, hasImage);
        console.log(`[ARIA Router] Request routed to: ${activeIntent}`);

        const contents = conversation.map(msg => {
            const parts = [];
            if (msg.text) parts.push({ text: msg.text });
            if (msg.inlineData) {
                parts.push({
                    inlineData: {
                        mimeType: msg.inlineData.mimeType,
                        data: msg.inlineData.data
                    }
                });
            }
            return { role: msg.role === 'bot' ? 'model' : 'user', parts: parts };
        });

        const response = await ai.models.generateContent({
            model: selectedModel || GEMINI_MODEL,
            contents: contents,
            config: {
                temperature: 0.8,
                systemInstruction: MODULES[activeIntent]
            }
        });

        res.status(200).json({ 
            result: response.text,
            activeModule: activeIntent
        });

    } catch (e) {
        console.error("ARIA Error:", e);
        res.status(500).json({ error: e.message });
    }
});

const PORT = 3000;
app.listen(PORT, () => 
    console.log(`ARIA Server ready on http://localhost:${PORT}`)
);