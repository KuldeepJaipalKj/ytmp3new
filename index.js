import express from 'express';
import axios from "axios";
import CryptoJS from "crypto-js";

const app = express();
app.use(express.json());

// SavetubeDownloader පන්තිය
class SavetubeDownloader {
    constructor() {
        this.cryptoKey = "C5D58EF67A7584E4A29F6C35BBC4EB12";
    }

    async getRandomCdn() {
        const { data } = await axios.get("https://media.savetube.vip/api/random-cdn");
        return data.cdn;
    }

    formatInput(input) {
        const cleanInput = input.replace(/\s/g, "");
        const rawData = Buffer.from(cleanInput, "base64");
        return { iv: rawData.slice(0, 16), encrypted: rawData.slice(16) };
    }

    decryptData(encryptedBase64) {
        const { iv, encrypted } = this.formatInput(encryptedBase64);
        const key = CryptoJS.enc.Hex.parse(this.cryptoKey);
        const decrypted = CryptoJS.AES.decrypt({ ciphertext: CryptoJS.lib.WordArray.create(encrypted) }, key, {
            iv: CryptoJS.lib.WordArray.create(iv),
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7
        });
        return JSON.parse(decrypted.toString(CryptoJS.enc.Utf8));
    }

    async fetchVideoInfo(url) {
        const cdn = await this.getRandomCdn();
        const { data } = await axios.post(`https://${cdn}/v2/info`, { url });
        if (!data.status) throw new Error(data.message);
        return this.decryptData(data.data);
    }

    async download({ url, quality, type }) {
        const data = await this.fetchVideoInfo(url);
        const formats = type === "audio" ? data.audio_formats : data.video_formats;
        const directUrl = formats.find(f => String(f.quality || f.height) === String(quality))?.url;
        
        if (!directUrl) throw new Error("Quality not found");

        const cdn = await this.getRandomCdn();
        const { data: dlData } = await axios.post(`https://${cdn}/download`, {
            downloadType: type, quality, key: data.key
        });
        return dlData.data.downloadUrl;
    }
}

// API Endpoint
app.get('/download', async (req, res) => {
    const { q, format, apikey } = req.query;

    if (apikey !== "SULA031") return res.status(403).json({ error: "Invalid API Key" });
    if (!q || format !== "mp3") return res.status(400).json({ error: "Invalid URL or Format" });

    try {
        const downloader = new SavetubeDownloader();
        const downloadUrl = await downloader.download({ url: q, quality: '128', type: 'audio' });
        return res.redirect(downloadUrl);
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

app.listen(3000, () => console.log('Server running on port 3000'));
