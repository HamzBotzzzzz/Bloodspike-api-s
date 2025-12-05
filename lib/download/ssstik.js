// ./lib/ssstik.js
const axios = require("axios");
const cheerio = require("cheerio");

async function resolveTikTokUrl(shortUrl) {
  try {
    const res = await axios.get(shortUrl, {
      maxRedirects: 0,
      validateStatus: (status) => status >= 300 && status < 400,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5"
      },
      timeout: 5000
    }).catch(e => {
      if (e.response && e.response.headers && e.response.headers.location) {
        return { headers: { location: e.response.headers.location } };
      }
      throw e;
    });

    return res.headers.location || shortUrl;
  } catch (err) {
    console.log(`URL resolution failed: ${err.message}`);
    return shortUrl;
  }
}

async function getTikTokVideoLink(tiktokUrl) {
  try {
    // Normalize URL
    let processedUrl = tiktokUrl.trim();
    
    // Resolve short URL jika perlu
    if (processedUrl.includes('vt.tiktok.com') || processedUrl.includes('vm.tiktok.com')) {
      processedUrl = await resolveTikTokUrl(processedUrl);
    }
    
    console.log(`Processing URL: ${processedUrl}`);

    // Coba beberapa scraper berbeda
    const scrapers = [
      {
        name: "tikwm",
        url: "https://www.tikwm.com/api/",
        method: "GET",
        params: { url: processedUrl, hd: 1 },
        extractor: (data) => {
          if (data.code === 0 && data.data) {
            return data.data.hdplay || data.data.play || data.data.wmplay;
          }
          return null;
        }
      },
      {
        name: "snaptik",
        url: "https://snaptik.app/abc.php",
        method: "POST",
        formData: { url: processedUrl },
        selector: ".download-link[href*='.mp4']",
        extractor: ($) => {
          const link = $(".download-link[href*='.mp4']").first().attr("href");
          if (link && !link.startsWith('http')) {
            return 'https://snaptik.app' + link;
          }
          return link;
        }
      },
      {
        name: "ssstik",
        url: "https://ssstik.io/abc",
        method: "POST",
        formData: { 
          id: processedUrl,
          locale: 'en',
          tt: Date.now().toString(36)
        },
        selector: "a[download*='.mp4']",
        extractor: ($) => {
          const link = $("a[download*='.mp4']").first().attr("href");
          return link;
        }
      }
    ];

    // Coba setiap scraper secara berurutan
    for (const scraper of scrapers) {
      try {
        console.log(`Trying scraper: ${scraper.name}`);
        
        let response;
        if (scraper.method === "POST") {
          const formData = new URLSearchParams();
          for (const [key, value] of Object.entries(scraper.formData)) {
            formData.append(key, value);
          }
          
          response = await axios.post(scraper.url, formData, {
            headers: {
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
              "Content-Type": "application/x-www-form-urlencoded",
              "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
              "Referer": scraper.url.replace('/abc', ''),
              "Origin": new URL(scraper.url).origin
            },
            timeout: 10000
          });
          
          if (scraper.selector) {
            const $ = cheerio.load(response.data);
            const videoUrl = scraper.extractor($);
            if (videoUrl) {
              console.log(`Found video via ${scraper.name}: ${videoUrl}`);
              return videoUrl;
            }
          }
          
        } else {
          // GET method untuk API
          response = await axios.get(scraper.url, {
            params: scraper.params,
            headers: {
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
              "Accept": "application/json, text/plain, */*"
            },
            timeout: 10000
          });
          
          if (scraper.extractor) {
            const videoUrl = scraper.extractor(response.data);
            if (videoUrl) {
              console.log(`Found video via ${scraper.name} API: ${videoUrl}`);
              return videoUrl;
            }
          }
        }
        
      } catch (scraperErr) {
        console.log(`Scraper ${scraper.name} failed: ${scraperErr.message}`);
        continue;
      }
    }

    // Fallback ke API publik
    try {
      console.log("Trying public API fallback...");
      const fallbackApis = [
        `https://api.tiklydown.eu.org/api/download?url=${encodeURIComponent(processedUrl)}`,
        `https://tikdown.io/getAjax?url=${encodeURIComponent(processedUrl)}&_=${Date.now()}`,
        `https://www.tikdown.org/api/ajaxSearch?url=${encodeURIComponent(processedUrl)}`
      ];
      
      for (const apiUrl of fallbackApis) {
        try {
          const response = await axios.get(apiUrl, {
            headers: {
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
              "Accept": "application/json"
            },
            timeout: 8000
          });
          
          // Parse berbagai format response
          let videoUrl = null;
          if (response.data) {
            const data = response.data;
            
            if (data.videoUrl) videoUrl = data.videoUrl;
            else if (data.links && data.links.mp4) videoUrl = data.links.mp4;
            else if (data.data && data.data.play) videoUrl = data.data.play;
            else if (data.medias && data.medias.length > 0) videoUrl = data.medias[0].url;
            else if (typeof data === 'string' && data.includes('http')) {
              // Coba parse dari string JSON
              try {
                const parsed = JSON.parse(data);
                if (parsed.downloadUrl) videoUrl = parsed.downloadUrl;
              } catch (e) {
                // Bukan JSON, cari URL dalam string
                const urlMatch = data.match(/https?:\/\/[^\s"']+\.mp4/);
                if (urlMatch) videoUrl = urlMatch[0];
              }
            }
          }
          
          if (videoUrl) {
            console.log(`Found video via fallback API: ${videoUrl}`);
            return videoUrl;
          }
          
        } catch (apiErr) {
          console.log(`Fallback API failed: ${apiErr.message}`);
          continue;
        }
      }
    } catch (fallbackErr) {
      console.log("All fallbacks failed:", fallbackErr.message);
    }

    throw new Error("Tidak dapat menemukan link video dari semua sumber");

  } catch (err) {
    console.error("Error getTikTokVideoLink:", err.message);
    throw new Error(`Gagal mendapatkan link video: ${err.message}`);
  }
}

// Fungsi untuk kompatibilitas
async function fetchSSSTikVideo(tiktokUrl) {
  try {
    const videoUrl = await getTikTokVideoLink(tiktokUrl);
    
    return {
      success: true,
      video_url: videoUrl,
      note: "Gunakan endpoint /downloader/ssstik untuk download langsung"
    };
  } catch (err) {
    return { 
      success: false, 
      message: `Error: ${err.message}`,
      note: "Coba gunakan URL TikTok yang berbeda"
    };
  }
}

module.exports = { 
  getTikTokVideoLink,
  fetchSSSTikVideo
};