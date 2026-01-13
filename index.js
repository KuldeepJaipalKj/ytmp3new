const express = require('express');
const axios = require('axios');
const qs = require('qs');

const app = express();

// ඔබේ API Key එක
const MY_API_KEY = "SULA0310";

app.get('/download', async (req, res) => {
    const { q, format, apikey } = req.query;

    // 1. API Key පරීක්ෂාව
    if (!apikey || apikey !== MY_API_KEY) {
        return res.status(403).json({
            status: false,
            code: 403,
            message: "Invalid API Key!"
        });
    }

    // 2. YouTube Link එක පරීක්ෂාව
    if (!q) {
        return res.status(400).json({
            status: false,
            code: 400,
            message: "Please provide a YouTube link (q parameter)."
        });
    }

    try {
        // --- පියවර 1: YouTube oEmbed හරහා Thumbnail සහ Title ලබා ගැනීම ---
        let thumbnail = "";
        let title = "";
        try {
            const oembedUrl = `https://www.youtube.com/oembed?url=${q}&format=json`;
            const infoRes = await axios.get(oembedUrl);
            thumbnail = infoRes.data.thumbnail_url;
            title = infoRes.data.title;
        } catch (e) {
            // oembed අසාර්ථක වුවහොත් default අගයන් ලබා දීම
            thumbnail = "not found";
            title = "YouTube Video";
        }

        // --- පියවර 2: cnv.cx වෙතින් Converter Key එක ලබා ගැනීම ---
        const keyRes = await axios.get('https://cnv.cx/v2/sanity/key', {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                'Referer': 'https://iframe.y2meta-uk.com/',
                'Origin': 'https://iframe.y2meta-uk.com',
                'Accept': 'application/json',
            }
        });
        const token = keyRes.data.key;

        // --- පියවර 3: Converter එකට Request එක යැවීම ---
        const requestedFormat = format || 'mp3';
        const formData = qs.stringify({
            link: q,
            format: requestedFormat,
            audioBitrate: '128',
            videoQuality: '720',
            filenameStyle: 'pretty',
            vCodec: 'h264'
        });

        const converterRes = await axios.post('https://cnv.cx/v2/converter', formData, {
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                'Referer': 'https://iframe.y2meta-uk.com/',
                'Origin': 'https://iframe.y2meta-uk.com',
                'Accept': '*/*',
                'key': token
            }
        });

        const dlData = converterRes.data;

        // --- පියවර 4: අවසාන Response එක ලබා දීම ---
        return res.json({
            status: true,
            code: 200,
            result: {
                title: title,
                thumbnail: thumbnail,
                format: requestedFormat,
                download: dlData.url || dlData.downloadUrl || "Link not found"
            }
        });

    } catch (err) {
        const statusCode = err.response ? err.response.status : 500;
        res.status(statusCode).json({
            status: false,
            code: statusCode,
            message: err.message
        });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API running on port ${PORT}`));
