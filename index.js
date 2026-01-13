
const express = require('express');
const axios = require('axios');
const qs = require('qs');

const app = express();

// ඔබේ API Key එක මෙහි සඳහන් කරන්න
const MY_API_KEY = "SULA0310";

app.get('/download', async (req, res) => {
    // URL එකෙන් q, format, සහ apikey ලබා ගැනීම
    const { q, format, apikey } = req.query;

    // 1. API Key එක පරීක්ෂා කිරීම
    if (!apikey || apikey !== MY_API_KEY) {
        return res.status(403).json({
            status: false,
            code: 403,
            message: "Invalid API Key!"
        });
    }

    // 2. Link එක (q) තිබේදැයි පරීක්ෂා කිරීම
    if (!q) {
        return res.status(400).json({
            status: false,
            code: 400,
            message: "Please provide a YouTube link using 'q' parameter."
        });
    }

    try {
        // Step 1: Session එක සඳහා Key එක ලබා ගැනීම
        const keyRes = await axios.get('https://cnv.cx/v2/sanity/key', {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                'Referer': 'https://iframe.y2meta-uk.com/',
                'Origin': 'https://iframe.y2meta-uk.com',
                'Accept': 'application/json',
            }
        });
        const token = keyRes.data.key;

        // Step 2: Request එක සකස් කිරීම
        // format එක query එකේ නැතිනම් default mp3 ලෙස ගනියි
        const requestedFormat = format || 'mp3';
        
        const formData = qs.stringify({
            link: q,
            format: requestedFormat,
            audioBitrate: '128',
            videoQuality: '720',
            filenameStyle: 'pretty',
            vCodec: 'h264'
        });

        // Step 3: Converter එකට Request එක යැවීම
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

        // Step 4: ඔබ ඉල්ලූ format එකටම Output එක ලබා දීම
        return res.json({
            status: true,
            code: 200,
            result: {
                title: dlData.filename || "Video/Audio File",
                thumbnail : `https://files.catbox.moe/xiy0uc.jpg`,
                download: dlData.url || dlData.downloadUrl
                
            }
        });

    } catch (err) {
        // Error handling
        const statusCode = err.response ? err.response.status : 500;
        const errMsg = err.response ? err.response.data : err.message;

        res.status(statusCode).json({
            status: false,
            code: statusCode,
            message: errMsg
        });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API is running on http://localhost:${PORT}`));
