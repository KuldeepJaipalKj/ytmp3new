import express from "express";
import axios from "axios";
import CryptoJS from "crypto-js";

const app = express();
const PORT = 3000;

class SavetubeDownloader {
  constructor() {
    this.cryptoKey = "C5D58EF67A7584E4A29F6C35BBC4EB12";
  }

  async getRandomCdn() {
    try {
      const { data } = await axios.get("https://media.savetube.vip/api/random-cdn");
      return data.cdn;
    } catch (error) {
      throw new Error("Unable to get CDN endpoint");
    }
  }

  formatInput(input) {
    const cleanInput = input.replace(/\s/g, "");
    const rawData = Buffer.from(cleanInput, "base64");
    const iv = rawData.slice(0, 16);
    const encrypted = rawData.slice(16);
    return { iv, encrypted };
  }

  decryptData(encryptedBase64) {
    const { iv, encrypted } = this.formatInput(encryptedBase64);
    const key = CryptoJS.enc.Hex.parse(this.cryptoKey);
    const ivWordArray = CryptoJS.lib.WordArray.create(iv);
    const encryptedWordArray = CryptoJS.lib.WordArray.create(encrypted);
    const decrypted = CryptoJS.AES.decrypt({ ciphertext: encryptedWordArray }, key, {
      iv: ivWordArray, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7
    });
    return JSON.parse(decrypted.toString(CryptoJS.enc.Utf8));
  }

  async fetchVideoInfo(url) {
    try {
      const cdn = await this.getRandomCdn();
      const { data } = await axios.post(`https://${cdn}/v2/info`, { url });
      if (!data.status) return { status: false, data: null, message: data.message };
      return { status: true, data: this.decryptData(data.data), message: "" };
    } catch (error) {
      return { status: false, data: null, message: "Fetch failed" };
    }
  }

  async fetchDownloadUrl(videoKey, quality, type, directUrl = null, titleSlug = "") {
    try {
      const cdn = await this.getRandomCdn();
      if (directUrl && type !== "audio") {
        return { status: true, data: { downloadUrl: `${directUrl}&title=${titleSlug}-ytshorts.savetube.vip` }, message: "" };
      }
      const { data } = await axios.post(`https://${cdn}/download`, {
        downloadType: type === "audio" || quality === "128" ? "audio" : "video",
        quality: quality,
        key: videoKey
      });
      return data;
    } catch (error) {
      return { status: false, message: "Download failed", data: null };
    }
  }

  async download({ url, quality = "360", type = "video" }) {
    const info = await this.fetchVideoInfo(url);
    if (!info.status) return info;
    const data = info.data;
    let directUrl = type === "video" 
      ? data.video_formats?.find(f => String(f.height) === String(quality))?.url 
      : data.audio_formats?.find(f => String(f.quality) === String(quality))?.url;

    if (!directUrl) return { status: false, message: "Quality not found", data: null };
    
    return await this.fetchDownloadUrl(data.key, quality, type, directUrl, data.titleSlug);
  }
}

// API Route
app.get("/download", async (req, res) => {
  const { q, format, apikey } = req.query;

  // API Key පරීක්ෂාව (Optional)
  if (apikey !== "SULA0310") {
    return res.status(403).json({ status: false, message: "Invalid API Key" });
  }

  if (!q) return res.status(400).json({ status: false, message: "URL (q) is required" });

  const downloader = new SavetubeDownloader();
  const type = format === "mp3" ? "audio" : "video";
  const quality = type === "audio" ? "128" : "360";

  try {
    const result = await downloader.download({ url: q, quality, type });
    
    if (result.status) {
      // ඔබ ඉල්ලූ JSON format එකට දත්ත සකස් කිරීම
      const responseData = {
        status: true,
        code: 200,
        result: {
          title: result.data.videoInfo.title,
          type: type,
          format: format || "mp3",
          thumbnail: result.data.videoInfo.thumbnail,
          download: result.data.downloadUrl,
          id: result.data.videoInfo.id,
          key: result.data.videoInfo.key,
          duration: result.data.videoInfo.duration,
          //quality: quality,
          downloaded: false
        }
      };
      res.json(responseData);
    } else {
      res.status(400).json({ status: false, message: result.message });
    }
  } catch (error) {
    res.status(500).json({ status: false, message: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
