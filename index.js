
import axios from "axios";
import CryptoJS from "crypto-js";
import express from 'express';
const app = express();

class SavetubeDownloader {
  constructor() {
    this.cryptoKey = "C5D58EF67A7584E4A29F6C35BBC4EB12";
  }
  async getRandomCdn() {
    try {
      const {
        data
      } = await axios.get("https://media.savetube.vip/api/random-cdn");
      console.log("[CDN]", data.cdn);
      return data.cdn;
    } catch (error) {
      console.error("Failed to get CDN:", error.message);
      throw new Error("Unable to get CDN endpoint");
    }
  }
  formatInput(input) {
    try {
      const cleanInput = input.replace(/\s/g, "");
      const rawData = Buffer.from(cleanInput, "base64");
      const iv = rawData.slice(0, 16);
      const encrypted = rawData.slice(16);
      return {
        iv: iv,
        encrypted: encrypted
      };
    } catch (error) {
      throw new Error(`Input format error: ${error.message}`);
    }
  }
  decryptData(encryptedBase64) {
    try {
      const {
        iv,
        encrypted
      } = this.formatInput(encryptedBase64);
      const key = CryptoJS.enc.Hex.parse(this.cryptoKey);
      const ivWordArray = CryptoJS.lib.WordArray.create(iv);
      const encryptedWordArray = CryptoJS.lib.WordArray.create(encrypted);
      const decrypted = CryptoJS.AES.decrypt({
        ciphertext: encryptedWordArray
      }, key, {
        iv: ivWordArray,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
      });
      const decryptedText = decrypted.toString(CryptoJS.enc.Utf8);
      return JSON.parse(decryptedText);
    } catch (error) {
      console.error("Decryption failed:", error.message);
      throw error;
    }
  }
  async fetchVideoInfo(url) {
    try {
      const cdn = await this.getRandomCdn();
      const {
        data
      } = await axios.post(`https://${cdn}/v2/info`, {
        url: url
      });
      if (!data.status) {
        console.warn("Fetch video info failed:", data.message);
        return {
          status: false,
          data: null,
          message: data.message || "Failed to fetch video info"
        };
      }
      const decrypted = this.decryptData(data.data);
      console.log("[Video Info Fetched]", decrypted.title);
      return {
        status: true,
        data: decrypted,
        message: ""
      };
    } catch (error) {
      console.error("Error in fetchVideoInfo:", error.message);
      return {
        status: false,
        data: null,
        message: "Fetch failed"
      };
    }
  }
  async fetchDownloadUrl(videoKey, quality, type, directUrl = null, titleSlug = "") {
    try {
      const cdn = await this.getRandomCdn();
      if (directUrl && type !== "audio") {
        const result = {
          status: true,
          data: {
            downloadUrl: `${directUrl}&title=${titleSlug}-ytshorts.savetube.vip`
          },
          message: ""
        };
        console.log("[Direct Download URL]", result.data.downloadUrl);
        return result;
      }
      const {
        data
      } = await axios.post(`https://${cdn}/download`, {
        downloadType: type === "audio" || quality === "128" ? "audio" : "video",
        quality: quality,
        key: videoKey
      });
      console.log("[Download Fetched]", data.data?.downloadUrl);
      return data;
    } catch (error) {
      console.error("Error fetching download URL:", error.message);
      return {
        status: false,
        message: "Download failed",
        data: null
      };
    }
  }
  // SavetubeDownloader පන්තිය තුළ ඇති download ශ්‍රිතය මෙය සමඟ ප්‍රතිස්ථාපනය කරන්න
async download(params) {
  try {
    // Robustly extract the URL regardless of how it was passed
    const url = params.url || params.q;
    const quality = params.quality || params.format || "128";
    const type = params.type || "audio";

    if (!url) {
        return { status: false, data: null, message: "url is missing..." };
    }

    const info = await this.fetchVideoInfo(url);
    if (!info.status) return info;
    const data = info.data;

    let formatObj = null;
    if (type === "video") {
      formatObj = (data.video_formats || []).find(f => String(f.quality) === String(quality));
    } else if (type === "audio") {
      formatObj = (data.audio_formats || []).find(f => String(f.quality) === String(quality));
    }

    if (!formatObj || !formatObj.url) {
      return {
        status: false,
        message: `Quality "${quality}" not found or unavailable.`,
        data: null
      };
    }

    // බාගත කිරීමේ URL ලබා ගැනීම
    const result = await this.fetchDownloadUrl(data.key, quality, type, formatObj.url, data.titleSlug);

    // ඔබ ඉල්ලා සිටි නව JSON format එක සකස් කිරීම
    return {
      status: true,
      code: 200,
      result: {
        title: data.title,
        type: type,
        format: type === "audio" ? "mp3" : "mp4",
        thumbnail: data.thumbnail,
        download: result.data?.downloadUrl || formatObj.url,
        id: data.id,
        key: data.key,
        duration: data.duration,
        quality: String(quality),
        downloaded: false
      }
    };
  } catch (error) {
    console.error("Error in download:", error.message);
    return { status: false, code: 500, message: "Unexpected error occurred" };
  }
}
  async getAvailableFormats(url) {
    try {
      const info = await this.fetchVideoInfo(url);
      if (!info.status) return info;
      const data = info.data;
      return {
        status: true,
        message: "",
        data: {
          title: data.title,
          thumbnail: data.thumbnail,
          duration: data.durationLabel,
          videoFormats: data.video_formats || [],
          audioFormats: data.audio_formats || []
        }
      };
    } catch (error) {
      console.error("Error getting formats:", error.message);
      return {
        status: false,
        data: null,
        message: "Failed to get formats"
      };
    }
  }
}
export default async function handler(req, res) {
  const params = req.method === "GET" ? req.query : req.body;
  if (!params.q) {
    return res.status(400).json({
      error: "Url are required"
    });
  }
  try {
    const downloader = new SavetubeDownloader();
    const response = await downloader.download(params);
    return res.status(200).json(response);
  } catch (error) {
    res.status(500).json({
      error: error.message || "Internal Server Error"
    });
  }
}

app.get('/download', async (req, res) => {
    // Extract 'q' (the URL), 'format', and 'apikey'
    const { q, format, apikey } = req.query;

    if (apikey !== 'sadas2007') {
        return res.status(403).json({ status: false, message: "Unauthorized" });
    }

    if (!q) {
        return res.status(400).json({ status: false, message: "url is missing..." });
    }

    try {
        const downloader = new SavetubeDownloader();
        
        // Ensure the object passed has the key 'url'
        const result = await downloader.download({
            url: q, 
            quality: format || "128",
            type: 'audio'
        });

        if (result.status && result.result) {
            // Redirect to the download link generated inside the result object
            return res.redirect(result.result.download);
        } else {
            return res.status(404).json(result);
        }
    } catch (error) {
        return res.status(500).json({ status: false, message: error.message });
    }
});

app.listen(3000, () => console.log('Server running on port 3000'));
