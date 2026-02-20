
const express = require('express');
const crypto = require('crypto');
const fetch = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));

const app = express();
const PORT = process.env.PORT || 3000;

const savetube = {
    api: {
        base: "https://media.savetube.vip/api",
        cdn: "/random-cdn",
        info: "/v2/info",
        download: "/download"
    },
    headers: {
        'accept': '*/*',
        'content-type': 'application/json',
        'origin': 'https://yt.savetube.vip',
        'referer': 'https://yt.savetube.vip/',
        'user-agent': 'Postify/1.0.0'
    },
    formats: ['144', '240', '360', '480', '720', '1080', 'mp3'],

    crypto: {
        hexToBuffer: hexString => Buffer.from(hexString.match(/.{1,2}/g).join(''), 'hex'),
        decrypt: async enc => {
            try {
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
    isUrl: str => { try { new URL(str); return true; } catch (_) { return false; } },
    youtube: url => {
        const patterns = [/youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/, /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/, /youtube\.com\/v\/([a-zA-Z0-9_-]{11})/, /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/, /youtu\.be\/([a-zA-Z0-9_-]{11})/];
        for (let pattern of patterns) {
            const match = url.match(pattern);
            if (match) return match[1];
        }
        return null;
    },
    request: async (endpoint, data = {}, method = 'POST') => {
        try {
            const url = `${endpoint.startsWith('http') ? '' : savetube.api.base}${endpoint}`;
            const response = await fetch(url, {
                method,
                headers: savetube.headers,
                body: method === 'POST' ? JSON.stringify(data) : undefined
            });
            const responseData = await response.json();
            return { status: response.ok, code: response.status, data: responseData };
        } catch (error) {
            return { status: false, code: 500, error: error.message };
        }
    },
    getCDN: async () => {
        const response = await savetube.request(savetube.api.cdn, {}, 'GET');
        return response.status ? { status: true, code: 200, data: response.data.cdn } : response;
    }
};

// Main logic with your requested return format
const ytmp3 = async (link, format = 'mp3') => {
    if (!savetube.isUrl(link)) return { status: false, code: 400, error: "Invalid YouTube link." };
    if (!savetube.formats.includes(format)) return { status: false, code: 400, error: `Invalid format.` };

    const id = savetube.youtube(link);
    if (!id) return { status: false, code: 400, error: "Invalid YouTube video ID." };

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

        if (!dl.status || !dl.data || !dl.data.data) {
            return { status: false, code: dl.code || 500, error: "Failed to get download URL." };
        }

        // --- ඔබේ Result Format එක මෙතැන් සිට ---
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
};

// Express Route
app.get('/download', async (req, res) => {
    const { q, format, apikey } = req.query;

    if (apikey !== 'SULA0310') {
        return res.status(403).json({ status: false, code: 403, error: "Unauthorized: Invalid API Key" });
    }

    const response = await ytmp3(q, format);
    res.status(response.code).json(response);
});

app.listen(PORT, () => console.log(`API is live on port ${PORT}`));
