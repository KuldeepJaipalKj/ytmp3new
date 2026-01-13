const express = require('express');
const axios = require('axios');
const qs = require('qs');

const app = express();

// ඔබගේ API Key එක මෙතැන සඳහන් කරන්න
const MY_API_KEY = "SULA0310";

app.get('/download', async (req, res) => {
    const { q, format, apikey } = req.query;

    // 1. API Key එක නිවැරදිදැයි පරීක්ෂා කිරීම
    if (!apikey || apikey !== MY_API_KEY) {
        return res.status(403).json({
            status: false,
            code: 403,
            message: "Invalid or missing API Key"
        });
    }

    // 2. Link එක තිබේදැයි පරීක්ෂා කිරීම
    if (!q) {
        return res.status(400).json({
            status: false,
            code: 400,
            message: "Please provide a YouTube link (q parameter)"
        });
    }

    try {
        // Step A: Get the token key from cnv.cx
        const keyRes = await axios.get('https://cnv.cx/v2/sanity/key', {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                'Referer': 'https://iframe.y2meta-uk.com/',
                'Origin': 'https://iframe.y2meta-uk.com',
                'Accept': 'application/json',
            }
        });
        const token = keyRes.data.key;

        // Step B: Form data සකස් කිරීම
        const formData = qs.stringify({
            link: q,
            format: format || 'mp3', // format එක නැතිනම් default mp3
            audioBitrate: '128',
            videoQuality: '720',
            filenameStyle: 'pretty',
            vCodec: 'h264'
        });

        // Step C: Converter endpoint එකට POST request එක යැවීම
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

        // Step D: ඔබ ඉල්ලූ Format එකට response එක ලබා දීම
        // cnv.cx සාමාන්‍යයෙන් downloadUrl එක එවන්නේ dlData.url හෝ dlData.downloadUrl ලෙසයි. 
        // ලැබෙන JSON response එක අනුව මෙය වෙනස් විය හැක.
        
        return res.json({
            status: true,
            code: 200,
            result: {
                title: dlData.filename || "YouTube Video",
                download: dlData.url || dlData.downloadUrl || "Link not found"
                
            }
        });

    } catch (err) {
        if (err.response) {
            res.status(err.response.status).json({
                status: false,
                code: err.response.status,
                message: err.response.data
            });
        } else {
            res.status(500).json({ 
                status: false, 
                code: 500, 
                message: err.message 
            });
        }
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API running on port ${PORT}`));
