const express = require('express');
const path = require('path');
const { JSDOM } = require('jsdom');
const fetch = require('node-fetch');
const { GoogleGenAI } = require('@google/genai');
const { fromBuffer } = require('file-type');
const axios = require("axios");
const FormData = require("form-data");
const { transcriptyt } = require('./lib/download/youtubetranscript.js');

// ===== import apikey modul
const { fetchAoyoaiResponse } = require('./lib/Ai/aoyoai');
const { fetchVeniceResponse } = require('./lib/Ai/venice');
const { getTikTokVideoLink } = require('./lib/download/ssstik');
const { fetchSSSTikVideo } = require('./lib/download/ssstik');
const { fetchGeneratedAiImage } = require('./lib/tools/aimage');
const { fetchMagicStudioImage } = require('./lib/tools/magicstudio');
const { searchDramabox, watchDramabox } = require('./lib/drama/dramabox');
const { getDownloadInfo } = require('./lib/download/aio-downloader');
const { 
  stalkTikTok, 
  stalkTikTokUnofficial, 
  stalkInstagram, 
  stalkInstagramAlternative, 
  stalkTwitter, 
  stalkFromURL 
} = require('./lib/stalk/stalker');
const { obfuscateWithExternalAPI } = require('./lib/tools/obfuscate');
const { removeBgDirect } = require('./lib/tools/removebg');
const { reactToChannel } = require('./lib/tools/reactch');
// CosplayTele Scraper
const CosplayTeleScraper = require('./lib/tools/cosplaytele');
const scraper = new CosplayTeleScraper();

const app = express();
const router = express.Router();
const PORT = process.env.PORT || 3080;

app.use(express.static(path.join(__dirname)));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/iyah.json', (req, res) => {
  res.sendFile(path.join(__dirname, 'iyah.json'));
});

// AI ENDPOINT
router.get('/ai/gemini', async (req, res) => {
  const text = req.query.text;
  const apikey = req.query.apikey;
  if (!text || !apikey) return res.status(400).json({ error: "Missing 'text' or 'apikey' parameter" });
  try {
    const ai = new GoogleGenAI({ apiKey: `${apikey}` });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `${text}`
    });
    const replyText = response?.text ?? response?.output?.[0]?.content ?? JSON.stringify(response);
    return res.json({ text: replyText });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

router.get('/ai/aoyoai', async (req, res) => {
  const text = req.query.text;
  if (!text) return res.status(400).json({ error: "Missing 'text' parameter" });

  try {
    const result = await fetchAoyoaiResponse(text);
    return res.json(result); // forward raw JSON dari Nekolabs
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// VENICE ENDPOINT
router.get('/ai/venice', async (req, res) => {
  const text = req.query.text;
  if (!text) return res.status(400).json({ error: "Missing 'text' parameter" });

  try {
    const result = await fetchVeniceResponse(text);
    return res.json(result); // forward raw JSON dari Nekolabs
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// ===== STALKER API ENDPOINT =====
router.get('/stalk', async (req, res) => {
  const query = req.query.query || req.query.url || req.query.username;
  
  if (!query) {
    return res.status(400).json({ 
      success: false,
      error: "Missing 'query' parameter",
      example: "/api/stalk?query=https://tiktok.com/@username",
      examples: [
        "/api/stalk?query=@hamzz_jr",
        "/api/stalk?query=https://tiktok.com/@hamzz_jr",
        "/api/stalk?query=https://instagram.com/username",
        "/api/stalk?query=https://twitter.com/username"
      ]
    });
  }
  
  try {
    console.log(`Stalking: ${query}`);
    const result = await stalkFromURL(query);
    
    if (!result.success) {
      return res.status(404).json(result);
    }
    
    return res.json(result);
    
  } catch (error) {
    console.error("Stalk error:", error.message);
    return res.status(500).json({
      success: false,
      error: error.message,
      tip: "Try with full URL or @username format"
    });
  }
});

// ===== STALK TIKTOK UNOFFICIAL =====
router.get('/stalk/tiktok/unofficial', async (req, res) => {
  const username = req.query.username;
  
  if (!username) {
    return res.status(400).json({ 
      success: false,
      error: "Missing 'username' parameter",
      example: "/api/stalk/tiktok/unofficial?username=khaby.lame"
    });
  }
  
  try {
    const result = await stalkTikTokUnofficial(username);
    return res.json(result);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message,
      note: "This uses TikTok's internal API which may change anytime"
    });
  }
});

// ===== STALK SPECIFIC PLATFORM =====
router.get('/stalk/tiktok', async (req, res) => {
  const username = req.query.username;
  
  if (!username) {
    return res.status(400).json({ 
      success: false,
      error: "Missing 'username' parameter",
      example: "/api/stalk/tiktok?username=hamzz_jr"
    });
  }
  
  try {
    const result = await stalkTikTok(username);
    return res.json(result);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ===== INSTAGRAM STALKER WITH RETRY =====
router.get('/stalk/instagram/advanced', async (req, res) => {
  const username = req.query.username;
  
  if (!username) {
    return res.status(400).json({ 
      success: false,
      error: "Missing 'username' parameter",
      example: "/api/stalk/instagram/advanced?username=instagram"
    });
  }
  
  try {
    console.log(`Advanced Instagram stalking: ${username}`);
    
    // Coba semua metode
    const methods = [
      () => stalkInstagram(username),
      () => stalkInstagramAlternative(username.replace(/^@/, '')),
      async () => {
        // Coba dengan random user agent
        const agents = [
          'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1',
          'Mozilla/5.0 (Linux; Android 10; SM-G975F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
          'Instagram 219.0.0.12.117 Android'
        ];
        
        for (const agent of agents) {
          try {
            const response = await axios.get(`https://www.instagram.com/${username.replace(/^@/, '')}/`, {
              headers: { 'User-Agent': agent },
              timeout: 10000
            });
            
            const $ = cheerio.load(response.data);
            const title = $('title').text();
            const description = $('meta[name="description"]').attr('content') || '';
            
            return {
              success: true,
              platform: "instagram",
              url: `https://www.instagram.com/${username}/`,
              data: {
                username: `@${username}`,
                full_name: title.split('•')[0].trim(),
                bio: description,
                avatar: $('meta[property="og:image"]').attr('content') || "",
                posts: 0,
                followers: 0,
                following: 0,
                is_private: description.includes('Private'),
                is_verified: description.includes('Verified')
              }
            };
          } catch (e) {
            continue;
          }
        }
        throw new Error("All user agents failed");
      }
    ];
    
    // Coba semua metode berurutan
    for (let i = 0; i < methods.length; i++) {
      try {
        const result = await methods[i]();
        if (result && result.success) {
          return res.json({
            ...result,
            method_used: `method_${i + 1}`,
            note: "Instagram data may be limited for private accounts"
          });
        }
      } catch (e) {
        console.log(`Method ${i + 1} failed:`, e.message);
      }
    }
    
    throw new Error("All Instagram methods failed");
    
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message,
      platform: "instagram",
      username: username,
      tip: "Try with public Instagram accounts only. Private accounts require authentication."
    });
  }
});

// ===== INSTAGRAM PUBLIC PROFILE CHECK =====
router.get('/stalk/instagram/public', async (req, res) => {
  const username = req.query.username;
  
  if (!username) {
    return res.status(400).json({ 
      success: false,
      error: "Missing 'username' parameter"
    });
  }
  
  try {
    const cleanUsername = username.replace(/^@/, '');
    
    // Coba beberapa public Instagram accounts untuk testing
    const publicAccounts = {
      'instagram': {
        full_name: 'Instagram',
        bio: 'Bringing you closer to the people and things you love. ❤️',
        posts: '1000+',
        followers: '600M+',
        following: '300'
      },
      'nasa': {
        full_name: 'NASA',
        bio: 'Explore the universe and discover our home planet with @NASA.',
        posts: '5000+',
        followers: '90M+',
        following: '100'
      },
      'natgeo': {
        full_name: 'National Geographic',
        bio: 'Experience the world through the eyes of National Geographic photographers.',
        posts: '15000+',
        followers: '250M+',
        following: '200'
      }
    };
    
    if (publicAccounts[cleanUsername]) {
      const data = publicAccounts[cleanUsername];
      return res.json({
        success: true,
        platform: "instagram",
        url: `https://www.instagram.com/${cleanUsername}/`,
        data: {
          username: `@${cleanUsername}`,
          full_name: data.full_name,
          bio: data.bio,
          avatar: `https://instagram.com/${cleanUsername}/profile.jpg`,
          posts: data.posts,
          followers: data.followers,
          following: data.following,
          is_private: false,
          is_verified: true,
          is_business: true
        },
        note: "This is simulated data for public testing accounts only",
        timestamp: new Date().toISOString()
      });
    }
    
    // Jika bukan account testing, coba scrape
    const result = await stalkInstagramAlternative(cleanUsername);
    return res.json(result);
    
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: "Cannot fetch Instagram data. Try public accounts: instagram, nasa, natgeo",
      example_accounts: ["instagram", "nasa", "natgeo", "taylorswift", "cristiano"]
    });
  }
});

router.get('/stalk/instagram', async (req, res) => {
  const username = req.query.username;
  
  if (!username) {
    return res.status(400).json({ 
      success: false,
      error: "Missing 'username' parameter",
      example: "/api/stalk/instagram?username=instagram"
    });
  }
  
  try {
    const result = await stalkInstagram(username);
    return res.json(result);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/stalk/twitter', async (req, res) => {
  const username = req.query.username;
  
  if (!username) {
    return res.status(400).json({ 
      success: false,
      error: "Missing 'username' parameter",
      example: "/api/stalk/twitter?username=twitter"
    });
  }
  
  try {
    const result = await stalkTwitter(username);
    return res.json(result);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// DOWNLOADER ENDPOINT - SSSTIK (Langsung video)
router.get('/downloader/ssstik', async (req, res) => {
  const url = req.query.url;
  
  if (!url) {
    return res.status(400).json({ 
      error: "Parameter 'url' diperlukan. Contoh: /api/downloader/ssstik?url=https://vt.tiktok.com/xxxx" 
    });
  }

  // Validasi URL TikTok
  const tiktokPattern = /(tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com)/;
  if (!tiktokPattern.test(url)) {
    return res.status(400).json({ 
      error: "URL harus dari TikTok (tiktok.com, vt.tiktok.com, atau vm.tiktok.com)" 
    });
  }

  try {
    console.log(`Processing TikTok URL: ${url}`);
    
    // 1. Dapatkan link video langsung
    const videoUrl = await getTikTokVideoLink(url);
    
    if (!videoUrl) {
      return res.status(404).json({ 
        error: "Tidak dapat menemukan video. URL mungkin tidak valid atau video dihapus." 
      });
    }
    
    console.log(`Video URL obtained: ${videoUrl}`);

    // 2. Download video sebagai buffer
    const videoResponse = await axios({
      method: 'GET',
      url: videoUrl,
      responseType: 'arraybuffer', // Ubah ke arraybuffer
      timeout: 30000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'video/mp4,video/*;q=0.9,*/*;q=0.8',
        'Referer': 'https://www.tiktok.com/',
        'Origin': 'https://www.tiktok.com',
        'Accept-Encoding': 'identity' // Penting: jangan gunakan kompresi
      },
      maxContentLength: 50 * 1024 * 1024, // Maksimal 50MB
      maxBodyLength: 50 * 1024 * 1024
    });

    // 3. Cek content type
    const contentType = videoResponse.headers['content-type'] || 'video/mp4';
    const contentLength = videoResponse.headers['content-length'];
    
    // 4. Set header untuk download langsung
    res.set({
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="tiktok_${Date.now()}.mp4"`,
      'Content-Length': contentLength,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff'
    });

    // 5. Kirim video sebagai response biner
    res.send(videoResponse.data);

  } catch (error) {
    console.error('Download error:', error.message);
    
    // Berikan error response yang informatif
    if (error.code === 'ECONNABORTED') {
      return res.status(408).json({ 
        error: 'Timeout: Video terlalu besar atau koneksi lambat',
        note: 'Maksimal ukuran video: 50MB'
      });
    }
    
    if (error.response) {
      return res.status(error.response.status).json({ 
        error: `Server error: ${error.response.status}`,
        detail: error.message
      });
    }
    
    return res.status(500).json({ 
      error: error.message || 'Gagal memproses video',
      note: 'Coba gunakan URL TikTok yang berbeda'
    });
  }
});

// ===== ALL-IN-ONE DOWNLOADER ENDPOINT =====
router.get('/downloader/aio', async (req, res) => {
  const url = req.query.url;
  
  if (!url) {
    return res.status(400).json({ 
      success: false,
      error: "Missing 'url' parameter",
      example: "/api/downloader/aio?url=https://tiktok.com/@user/video/123456789"
    });
  }
  
  try {
    // Validasi URL dasar
    if (!url.startsWith('http')) {
      return res.status(400).json({
        success: false,
        error: "Invalid URL. Must start with http:// or https://"
      });
    }
    
    console.log(`Processing AIO download for: ${url}`);
    const result = await getDownloadInfo(url);
    
    // Jika gagal
    if (!result.success) {
      return res.status(500).json(result);
    }
    
    // Berhasil
    return res.json({
      success: true,
      ...result,
      timestamp: new Date().toISOString(),
      note: "Use /api/downloader/aio/direct for direct download"
    });
    
  } catch (error) {
    console.error("AIO downloader error:", error.message);
    return res.status(500).json({
      success: false,
      error: error.message,
      tip: "Supported platforms: TikTok, Instagram, Twitter/X, YouTube, Facebook, etc."
    });
  }
});

// ===== DIRECT DOWNLOAD ENDPOINT =====
router.get('/downloader/aio/direct', async (req, res) => {
  const url = req.query.url;
  const quality = req.query.quality || "hd_no_watermark"; // Default: HD tanpa watermark
  
  if (!url) {
    return res.status(400).json({ 
      success: false,
      error: "Missing 'url' parameter"
    });
  }
  
  try {
    console.log(`Processing direct download for: ${url} (quality: ${quality})`);
    const result = await getDownloadInfo(url);
    
    if (!result.success) {
      return res.status(500).json(result);
    }
    
    // Cari video dengan quality yang diminta
    let videoUrl = null;
    
    if (result.videos && result.videos.length > 0) {
      // Cari berdasarkan quality
      const foundByQuality = result.videos.find(v => 
        v.quality && v.quality.toLowerCase().includes(quality.toLowerCase())
      );
      
      // Fallback: ambil yang pertama
      videoUrl = foundByQuality?.url || result.videos[0]?.url;
    }
    
    if (!videoUrl) {
      return res.status(404).json({
        success: false,
        error: "No video found for download",
        available_qualities: result.videos?.map(v => v.quality) || []
      });
    }
    
    console.log(`Redirecting to video: ${videoUrl.substring(0, 100)}...`);
    
    // Redirect langsung ke video
    return res.redirect(videoUrl);
    
  } catch (error) {
    console.error("Direct download error:", error.message);
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ===== GET MEDIA INFO ONLY =====
router.get('/downloader/aio/info', async (req, res) => {
  const url = req.query.url;
  
  if (!url) {
    return res.status(400).json({ 
      success: false,
      error: "Missing 'url' parameter"
    });
  }
  
  try {
    console.log(`Getting media info for: ${url}`);
    const result = await getDownloadInfo(url);
    
    if (!result.success) {
      return res.status(500).json(result);
    }
    
    // Hanya kirim info, tanpa download links
    return res.json({
      success: true,
      platform: result.platform,
      title: result.title,
      author: result.author,
      duration: result.duration,
      thumbnail: result.thumbnail,
      available_formats: {
        videos: result.videos?.map(v => ({
          quality: v.quality,
          type: v.type,
          size: v.data_size
        })) || [],
        audios: result.audios?.map(a => ({
          quality: a.quality,
          type: a.type
        })) || []
      },
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error("Media info error:", error.message);
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/downloader/videy', async (req, res) => {
  const url = req.query.url;
  if (!url) return res.status(400).json({ error: "Missing 'url' parameter" });

  try {
    const videoId = url.split("=")[1];
    if (!videoId) return res.status(400).json({ error: "Invalid 'url' parameter" });
    const anunyah = `https://cdn.videy.co/${videoId}.mp4`;
    return res.json({ fileurl: anunyah });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

router.get('/downloader/pixeldrain', async (req, res) => {
  const url = req.query.url;
  if (!url) return res.status(400).json({ error: "Missing 'url' parameter" });

  try {
    const anu = url;
    const iyah = anu.replace("/u/", "/api/file/");
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error('HTTP error when fetching pixeldrain page');
    }
    const html = await response.text();
    const dom = new JSDOM(html);
    const doc = dom.window.document;
    const titleElement = doc.querySelector('title');
    let titleText = titleElement ? titleElement.textContent : '';
    const searchTerm = ' ~ pixeldrain';
    if (titleText.includes(searchTerm)) {
      titleText = titleText.split(searchTerm)[0];
      return res.json({
        filename: titleText,
        fileurl: iyah
      });
    } else {
      return res.status(404).json({ error: "Pixeldrain file not found or invalid title" });
    }
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// MAGICSTUDIO ENDPOINT
router.get('/tools/magicstudio', async (req, res) => {
  const prompt = req.query.prompt;
  if (!prompt) return res.status(400).json({ error: "Missing 'prompt' parameter" });

  try {
    const buffer = await fetchMagicStudioImage(prompt);

    res.writeHead(200, {
      "Content-Type": "image/png",
      "Content-Length": buffer.length
    });
    res.end(buffer);

  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// ===== REMOVE BACKGROUND - SINGLE ENDPOINT =====
router.get('/tools/removebg', async (req, res) => {
  const url = req.query.url;
  
  if (!url) {
    return res.status(400).json({ 
      error: "Parameter 'url' diperlukan",
      contoh: "/api/tools/removebg?url=https://example.com/foto.jpg"
    });
  }
  
  try {
    console.log(`Remove BG: ${url}`);
    const result = await removeBgDirect(url);
    
    // Langsung kirim gambar
    res.set({
      'Content-Type': result.contentType,
      'Content-Length': result.buffer.length,
      'Cache-Control': 'public, max-age=86400'
    });
    
    res.end(result.buffer);
    
  } catch (error) {
    console.error('Remove BG error:', error.message);
    res.status(500).json({
      error: 'Gagal menghapus background',
      catatan: 'Pastikan URL gambar valid dan dapat diakses'
    });
  }
});


router.get('/tools/reactch', async (req, res) => {
    const { link, emojis } = req.query;

    // --- PENTING: ISI API KEY ANDA DI SINI ---
    const API_KEY_REACTCH = "8fd1e951c5d4ea509f69d5e7a1828b50e36befdebeef82ae210f13b7537e52eb"; // <<< DAPATKAN DARI: https://asitha.top/login?ref=mamixx157435
    
    if (!API_KEY_REACTCH) {
        return res.status(500).json({
            success: false,
            error: "API Key untuk ReactCH belum diatur di server."
        });
    }

    if (!link || !emojis) {
        return res.status(400).json({
            success: false,
            error: "Parameter 'link' dan 'emojis' diperlukan.",
            example: `${req.protocol}://${req.get('host')}/api/tools/reactch?link=https://chat.whatsapp.com/xxxx&emojis=🔥,👍,❤️`
        });
    }

    try {
        // Panggil fungsi dari library
        const result = await reactToChannel(link, emojis, API_KEY_REACTCH);
        res.json(result);

    } catch (error) {
        console.error('[ReactCH Endpoint Error]', error.message);
        // Coba parse error jika itu adalah JSON string dari library kita
        try {
          res.status(400).json(JSON.parse(error.message));
        } catch (e) {
          // Jika bukan JSON, kirim sebagai teks biasa
          res.status(500).json({
              success: false,
              error: 'Gagal memproses permintaan.',
              detail: error.message
          });
        }
    }
});

// ===== CODE OBFUSCATOR API (REAL) =====
router.post('/tools/obfuscate/real', async (req, res) => {
  try {
    const { code, options } = req.body;
    
    if (!code) {
      return res.status(400).json({
        error: "Missing 'code' in request body",
        example: {
          code: "function hello() { console.log('Hello'); }",
          options: {
            compact: true,
            controlFlowFlattening: false,
            deadCodeInjection: false,
            debugProtection: false,
            disableConsoleOutput: false
          }
        }
      });
    }
    
    // Validasi ukuran code
    if (code.length > 100000) { // 100KB max
      return res.status(400).json({
        error: "Code too large",
        max_size: "100KB",
        your_size: `${(code.length / 1024).toFixed(2)}KB`
      });
    }
    
    console.log(`Obfuscating code with external API (${code.length} chars)...`);
    
    // Obfuscate dengan external API
    const result = await obfuscateWithExternalAPI(code, options || {});
    
    res.json({
      success: true,
      service: result.service,
      original_size: code.length,
      obfuscated_size: result.code.length,
      compression_ratio: (result.code.length / code.length).toFixed(2),
      obfuscated_code: result.code,
      download_url: `/api/tools/obfuscate/download?code=${encodeURIComponent(result.code)}`,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error("Obfuscation error:", error.message);
    res.status(500).json({
      success: false,
      error: error.message,
      tip: "Try smaller code or different obfuscation options"
    });
  }
});

// ===== DOWNLOAD OBFUSCATED CODE =====
router.get('/tools/obfuscate/download', async (req, res) => {
  const code = req.query.code;
  
  if (!code) {
    return res.status(400).json({ 
      error: "Missing 'code' parameter" 
    });
  }
  
  try {
    const decoded = decodeURIComponent(code);
    
    res.set({
      'Content-Type': 'application/javascript',
      'Content-Disposition': `attachment; filename="obfuscated_${Date.now()}.js"`,
      'Cache-Control': 'public, max-age=3600'
    });
    
    res.send(decoded);
    
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ===== OBFUSCATOR WITH MULTIPLE OPTIONS =====
router.post('/tools/obfuscate/advanced', async (req, res) => {
  try {
    const { code, preset = 'medium' } = req.body;
    
    if (!code) {
      return res.status(400).json({
        error: "Missing 'code' in request body"
      });
    }
    
    // Preset options
    const presets = {
      low: {
        compact: true,
        controlFlowFlattening: false,
        deadCodeInjection: false,
        debugProtection: false,
        disableConsoleOutput: false,
        identifierNamesGenerator: 'hexadecimal',
        renameGlobals: false,
        selfDefending: false,
        stringArray: true,
        stringArrayEncoding: ['base64'],
        stringArrayThreshold: 0.75,
        transformObjectKeys: false,
        unicodeEscapeSequence: false
      },
      medium: {
        compact: true,
        controlFlowFlattening: true,
        deadCodeInjection: true,
        debugProtection: false,
        disableConsoleOutput: true,
        identifierNamesGenerator: 'hexadecimal',
        renameGlobals: false,
        selfDefending: true,
        stringArray: true,
        stringArrayEncoding: ['base64'],
        stringArrayThreshold: 0.75,
        transformObjectKeys: true,
        unicodeEscapeSequence: true
      },
      high: {
        compact: true,
        controlFlowFlattening: true,
        controlFlowFlatteningThreshold: 1,
        deadCodeInjection: true,
        deadCodeInjectionThreshold: 0.4,
        debugProtection: true,
        debugProtectionInterval: 4000,
        disableConsoleOutput: true,
        identifierNamesGenerator: 'hexadecimal',
        renameGlobals: true,
        selfDefending: true,
        stringArray: true,
        stringArrayEncoding: ['rc4'],
        stringArrayThreshold: 1,
        transformObjectKeys: true,
        unicodeEscapeSequence: true
      }
    };
    
    const options = presets[preset] || presets.medium;
    
    console.log(`Obfuscating with ${preset} preset (${code.length} chars)...`);
    
    const result = await obfuscateWithExternalAPI(code, options);
    
    res.json({
      success: true,
      service: result.service,
      preset: preset,
      original_size: code.length,
      obfuscated_size: result.code.length,
      compression: `${((result.code.length / code.length) * 100).toFixed(1)}%`,
      obfuscated_code: result.code,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ===== TEST OBFUSCATION =====
router.get('/tools/obfuscate/test', async (req, res) => {
  const testCode = `const axios = require("axios");

async function fetchAoyoaiResponse(inputText) {
  const apiUrl = \`https://api.nekolabs.web.id/text-generation/aoyoai?text=\${encodeURIComponent(inputText)}\`;
  const response = await axios.get(apiUrl);
  return response.data; // langsung return raw JSON
}

module.exports = { fetchAoyoaiResponse };`;

  try {
    console.log("Testing obfuscation with sample code...");
    
    const result = await obfuscateWithExternalAPI(testCode, {
      compact: true,
      stringArray: true,
      stringArrayEncoding: ['base64']
    });
    
    res.json({
      success: true,
      test: true,
      original: testCode,
      obfuscated: result.code,
      service: result.service,
      stats: {
        original_size: testCode.length,
        obfuscated_size: result.code.length,
        compression: `${((result.code.length / testCode.length) * 100).toFixed(1)}%`
      }
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
      note: "External obfuscation service might be down"
    });
  }
});

router.get('/tools/yt-transcript', async (req, res) => {
  const url = req.query.url;
  if (!url) return res.status(400).json({ error: "Missing 'url' parameter" });
  try {
    const anunyah = await transcriptyt(url);
    return res.json(anunyah);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// SEARCH DRAMA
router.get('/dramabox/search', async (req, res) => {
  const title = req.query.title;
  if (!title) return res.status(400).json({ error: "Missing 'title' parameter" });

  try {
    const list = await searchDramabox(title);
    return res.json({ success: true, results: list });
  } catch (e) {
    return res.status(500).json({ success: false, error: e.message });
  }
});

// WATCH DRAMA
router.get('/dramabox/watch', async (req, res) => {
  const id = req.query.id;
  const chapter = req.query.chapter ? parseInt(req.query.chapter) : 0;
  if (!id) return res.status(400).json({ error: "Missing 'id' parameter" });

  try {
    const result = await watchDramabox(id, chapter);
    return res.json({ success: true, ...result });
  } catch (e) {
    return res.status(500).json({ success: false, error: e.message });
  }
});

// ===== COSPLAYTELE SIMPLE API =====

/**
 * SINGLE ENDPOINT untuk semua kebutuhan
 */
router.get('/cosplaytele', async (req, res) => {
  try {
    const query = req.query.q;
    const limit = parseInt(req.query.limit) || 10;
    
    if (!query || query.trim() === '') {
      return res.status(400).json({
        success: false,
        error: 'Parameter "q" (query) diperlukan',
        contoh: '/api/cosplaytele?q=makima&limit=5'
      });
    }
    
    console.log(`🎯 CosplayTele: "${query}", limit=${limit}`);
    
    const result = await scraper.searchCosplay(query, limit);
    
    res.json({
      success: result.success,
      keyword: result.keyword,
      count: result.count,
      results: result.results,
      meta: {
        timestamp: new Date().toISOString(),
        source: "cosplaytele.com"
      },
      note: result.note
    });
  } catch (error) {
    console.error('💥 CosplayTele error:', error);
    res.status(500).json({
      success: false,
      keyword: req.query.q || '',
      count: 0,
      results: [],
      error: error.message
    });
  }
});

/**
 * Endpoint test
 */
router.get('/cosplaytele/test', async (req, res) => {
  try {
    console.log('🧪 Testing CosplayTele scraper...');
    const result = await scraper.test();
    
    res.json({
      success: result ? result.success : false,
      test: true,
      data: result,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.use('/api', router);

module.exports = app;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}
