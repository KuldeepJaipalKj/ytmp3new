const express = require('express');
const axios = require('axios');
const CryptoJS = require('crypto-js');
const app = express();

app.use(express.json());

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
    // IV එක පළමු බයිට් 16, ඉතිරිය Encrypted Data එක
    return { iv: rawData.slice(0, 16), encrypted: rawData.slice(16) };
  }

  decryptData(encryptedBase64) {
    const { iv, encrypted } = this.formatInput(encryptedBase64);
    const key = CryptoJS.enc.Hex.parse(this.cryptoKey);
    const decrypted = CryptoJS.AES.decrypt(
      { ciphertext: CryptoJS.lib.WordArray.create(encrypted) },
      key,
      { 
        iv: CryptoJS.lib.WordArray.create(iv), 
        mode: CryptoJS.mode.CBC, 
        padding: CryptoJS.pad.Pkcs7 
      }
    );
    return JSON.parse(decrypted.toString(CryptoJS.enc.Utf8));
  }
}

const downloader = new SavetubeDownloader();

app.get('/download', async (req, res) => {
  // 'url' වෙනුවට 'q' ලෙස ලබා ගැනීම
  const { q, format, apikey } = req.query;

  // 1. API Key පරීක්ෂාව
  const VALID_API_KEY = "SULA0310"; 
  if (apikey !== VALID_API_KEY) {
    return res.status(403).json({ status: false, message: "Invalid API Key" });
  }

  // q එක තිබේදැයි පරීක්ෂා කිරීම
  if (!q) return res.status(400).json({ status: false, message: "Query parameter 'q' is required" });
  
  const downloadType = format === 'mp3' ? 'audio' : 'video';

  try {
    const cdn = await downloader.getRandomCdn();
    const headers = { 
        'Origin': 'https://save-tube.com',
        'Referer': 'https://save-tube.com/' 
    };

    // q භාවිතා කරමින් info ලබා ගැනීම
    const response = await axios.post(`https://${cdn}/v2/info`, { url: q }, { headers });
    const videoInfo = downloader.decryptData(response.data.data);

    const downloadRes = await axios.post(`https://${cdn}/download`, {
      downloadType: downloadType,
      quality: "128", 
      key: videoInfo.key
    }, { headers });

    // Thumbnail එකද ඇතුළත්ව ප්‍රතිචාරය
    res.json({
      status: true,
      code: 200,
      result: {
        title: videoInfo.title,
        thumbnail: videoInfo.thumbnail,
        duration: videoInfo.durationLabel,
        format: format,
        download: downloadRes.data.data.downloadUrl
      }
    });

  } catch (error) {
    res.status(500).json({ status: false, error: "Download link generate කිරීමට නොහැකි විය." });
  }
});
app.listen(3000, () => console.log("Server running on port 3000"));
