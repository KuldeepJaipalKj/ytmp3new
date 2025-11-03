const express = require('express');
const fetch = (...args) => import("node-fetch").then(({ default: fetch }) => fetch(...args));
const crypto = require('crypto');

const app = express();
app.use(express.json());

const PORT = 3000;

// Define your API Key
// **Replace 'fgg' with your actual secret API key for production.**
// It's highly recommended to use environment variables for API keys in a production environment.
const API_KEY = 'sadas2007'; // Consider using process.env.API_KEY

const savetube = {
  api: {
    base: "https://media.savetube.me/api",
    cdn: "/random-cdn",
    info: "/v2/info",
    download: "/download"
  },
  headers: {
    'accept': '*/*',
    'content-type': 'application/json',
    'origin': 'https://yt.savetube.me',
    'referer': 'https://yt.savetube.me/',
    'user-agent': 'Postify/1.0.0'
  },
  formats: ['144', '240', '360', '480', '720', '1080', 'mp3'],

  crypto: {
    hexToBuffer: hexString => Buffer.from(hexString.match(/.{1,2}/g).join(''), 'hex'),

    decrypt: async enc => {
      try {
        // Consider storing secretKey in environment variables for security.
        const secretKey = 'C5D58EF67A7584E4A29F6C35BBC4EB12';
        const data = Buffer.from(enc, 'base64');
        const iv = data.slice(0, 16);
        const content = data.slice(16);
        const key = savetube.crypto.hexToBuffer(secretKey);

        const decipher = crypto.createDecipheriv('aes-128-cbc', key, iv);
        let decrypted = decipher.update(content);
        decrypted = Buffer.concat([decrypted, decipher.final()]);

        return JSON.parse(decrypted.toString());
      } catch (error) {
        throw new Error(error.message);
      }
    }
  },

  isUrl: str => {
    try {
      new URL(str);
      return true;
    } catch (_) {
      return false;
    }
  },

  youtube: url => {
    const patterns = [
      /youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
      /youtu\.be\/([a-zA-Z0-9_-]{11})/
    ];
    for (let pattern of patterns) {
      const match = url.match(pattern);
      if (match) return match[1];
    }
    return null;
  },

  request: async (endpoint, data = {}, method = 'POST') => {
    try {
      const url = `${endpoint.startsWith('http') ? '' : savetube.api.base}${endpoint}`;
      const options = {
        method,
        headers: savetube.headers,
        body: method === 'POST' ? JSON.stringify(data) : undefined
      };
      const response = await fetch(url, options);
      // Check for non-2xx response status
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Unknown error' }));
        return { status: false, code: response.status, error: errorData.message || response.statusText };
      }
      const responseData = await response.json();
      return { status: true, code: 200, data: responseData };
    } catch (error) {
      return { status: false, code: 500, error: error.message };
    }
  },

  getCDN: async () => {
    const response = await savetube.request(savetube.api.cdn, {}, 'GET');
    return response.status ? { status: true, code: 200, data: response.data.cdn } : response;
  },

  download: async (link, format) => {
    if (!savetube.isUrl(link)) return { status: false, code: 400, error: "Invalid YouTube link." };
    if (!format || !savetube.formats.includes(format)) return { status: false, code: 400, error: `Invalid format. Available formats: ${savetube.formats.join(', ')}` };

    const id = savetube.youtube(link);
    if (!id) return { status: false, code: 400, error: "Invalid YouTube video ID or link." };

    try {
      const cdnx = await savetube.getCDN();
      if (!cdnx.status) return cdnx;
      const cdn = cdnx.data;

      const result = await savetube.request(`https://${cdn}${savetube.api.info}`, { url: `https://www.youtube.com/watch?v=${id}` });
      if (!result.status) return result;
      const decrypted = await savetube.crypto.decrypt(result.data.data);

      const dl = await savetube.request(`https://${cdn}${savetube.api.download}`, {
        id: id,
        downloadType: format === 'mp3' ? 'audio' : 'video',
        quality: format === 'mp3' ? '128' : format,
        key: decrypted.key
      });

      // Ensure dl.data.data exists before accessing its properties
      if (!dl.status || !dl.data || !dl.data.data) {
        return { status: false, code: dl.code || 500, error: dl.error || "Failed to get download URL." };
      }

      return {
        status: true,
        code: 200,
        result: {
          title: decrypted.title || "Unknown",
          type: format === 'mp3' ? 'audio' : 'video',
          format,
          thumbnail: decrypted.thumbnail || `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
          download: dl.data.data.downloadUrl,
          id,
          key: decrypted.key,
          duration: decrypted.duration,
          quality: format === 'mp3' ? '128' : format,
          downloaded: dl.data.data.downloaded || false
        }
      };
    } catch (error) {
      return { status: false, code: 500, error: error.message };
    }
  }
};

// Welcome route
app.get('/', (req, res) => {
  res.json({ message: "Welcome to SaveTube API. Use POST or GET /download to fetch video download details." });
});

// GET /download?q=<url>&format=<format>&apikey=<key>
app.get('/download', async (req, res) => {
  // Destructure the parameters requested by the user
  const { q, format, apikey } = req.query;

  // 1. Validate API Key
  if (!apikey || apikey !== API_KEY) {
    return res.status(401).json({ status: false, error: "Unauthorized: Invalid or missing API key. 🔒" });
  }

  // 2. Validate required parameters
  if (!q || !format) {
    return res.status(400).json({ status: false, error: "Missing 'q' (YouTube link) or 'format' query parameter. 🧐" });
  }

  // 3. Process the download request
  // FIX: Changed 'url' to 'q' to correctly use the query parameter.
  const response = await savetube.download(q, format);
  res.status(response.code).json(response);
});

// POST /download with JSON body
app.post('/download', async (req, res) => {
  // Note: For POST requests, the key would typically be in a header or the body.
  // It's strongly recommended to add API key validation for this route as well.
  const { url, format, apikey } = req.body; // Added apikey to destructuring for consistency and future use

  // Optional: Add API key validation for POST requests too
  // if (!apikey || apikey !== API_KEY) {
  //   return res.status(401).json({ status: false, error: "Unauthorized: Invalid or missing API key. 🔒" });
  // }

  if (!url || !format) {
    return res.status(400).json({ status: false, error: "Missing 'url' or 'format' parameter. 🧐" });
  }

  const response = await savetube.download(url, format);
  res.status(response.code).json(response);
});

// Start the server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT} 🚀`);
});
