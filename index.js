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
async download({ url, quality = "360", type = "video" }) {
  try {
    const info = await this.fetchVideoInfo(url);
    if (!info.status) return info;
    const data = info.data;

    let formatObj = null;
    let formats = (type === "video") ? (data.video_formats || []) : (data.audio_formats || []);

    // 1. ඉල්ලූ quality එක තිබේදැයි බලන්න
    formatObj = formats.find(f => String(f.quality) === String(quality));

    // 2. ඉල්ලූ quality එක නැතිනම්, පවතින පළමු format එක (Best quality) තෝරන්න
    if (!formatObj || !formatObj.url) {
      // ලබාගත හැකි URL එකක් සහිත පළමු format එක සොයන්න
      formatObj = formats.find(f => f.url !== null);
    }

    if (!formatObj) {
      return { status: false, message: "No downloadable formats found.", data: null };
    }

    // බාගත කිරීමේ URL ලබා ගැනීම
    const result = await this.fetchDownloadUrl(data.key, formatObj.quality, type, formatObj.url, data.titleSlug);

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
        quality: String(formatObj.quality), // සැබවින්ම ලැබුණු quality එක
        downloaded: false
      }
    };
  } catch (error) {
    console.error("Error in download:", error.message);
    return { status: false, message: error.message };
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
  // query parameters හෝ body වලින් දත්ත ලබා ගැනීම
  const params = req.method === "GET" ? req.query : req.body;
  
  // 'url' වෙනුවට 'q' යන්න පරීක්ෂා කරන්න
  const videoUrl = params.url || params.q; 

  if (!videoUrl) {
    return res.status(400).json({
      status: false,
      message: "URL (q) is required"
    });
  }
  
  try {
    const downloader = new SavetubeDownloader();
    // 'url' එක වෙනුවට 'videoUrl' යවන්න
    const response = await downloader.download({
        url: videoUrl,
        quality: params.quality || '360',
        type: params.format === 'mp3' ? 'audio' : 'video'
    });
    return res.status(200).json(response);
  } catch (error) {
    res.status(500).json({
      status: false,
      message: error.message || "Internal Server Error"
    });
  }
}

app.get('/download', async (req, res) => {
    const { q, format, apikey } = req.query;

    // 1. API Key පරීක්ෂාව
    if (apikey !== 'SULA0310') {
        return res.status(403).json({ status: false, message: "Invalid API Key" });
    }

    // 2. URL සහ Format පරීක්ෂාව
    if (!q) {
        return res.status(400).json({ status: false, message: "URL (q) එක ඇතුළත් කරන්න." });
    }

    try {
        const downloader = new SavetubeDownloader();
        
        // format එක අනුව type සහ quality තීරණය කිරීම
        const type = (format === 'mp3' || format === 'audio') ? 'audio' : 'video';
        const quality = (format === 'mp3') ? '128' : '360'; // පෙරනිමි තත්ත්වයන්

        const result = await downloader.download({
            url: q,
            quality: quality,
            type: type
        });

        if (result.status) {
            // සාර්ථක නම් ඔබ ඉල්ලූ JSON ආකෘතියෙන් ප්‍රතිචාරය යැවීම
            return res.status(200).json(result);
        } else {
            return res.status(404).json({ status: false, message: result.message || "Download link එක ලබාගත නොහැක." });
        }
    } catch (error) {
        return res.status(500).json({ status: false, message: error.message });
    }
});

app.listen(3000, () => console.log('Server running on port 3000'));
