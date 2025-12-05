const axios = require("axios");

async function fetchAllPlatformDownload(url) {
  if (!url) throw new Error("URL is required");
  
  console.log(`Processing download for: ${url}`);
  
  try {
    // Panggil API Nekolabs
    const response = await axios.get("https://api.nekolabs.web.id/downloader/aio/v2", {
      params: { url },
      timeout: 30000,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/json"
      }
    });
    
    if (!response.data?.success) {
      throw new Error("Failed to fetch download info");
    }
    
    return response.data.result;
    
  } catch (error) {
    console.error("Downloader error:", error.message);
    throw new Error(`Download failed: ${error.message}`);
  }
}

// Fungsi khusus untuk format response yang konsisten
async function getDownloadInfo(url) {
  try {
    const result = await fetchAllPlatformDownload(url);
    
    // Format response sesuai kebutuhan
    return {
      success: true,
      source: result.source || "unknown",
      platform: result.source,
      title: result.title || result.author || "No Title",
      author: result.author || "Unknown",
      duration: result.duration || 0,
      thumbnail: result.thumbnail || "",
      
      // Media files
      videos: result.medias ? result.medias.filter(m => m.type === 'video') : [],
      audios: result.medias ? result.medias.filter(m => m.type === 'audio') : [],
      
      // URLs untuk download
      download_links: result.medias ? result.medias.map(media => ({
        url: media.url,
        quality: media.quality || "unknown",
        type: media.type,
        size: media.data_size || 0,
        extension: media.extension || "mp4"
      })) : [],
      
      // Original response
      original: result
    };
    
  } catch (error) {
    return {
      success: false,
      error: error.message,
      note: "Try another URL or check if the platform is supported"
    };
  }
}

module.exports = { fetchAllPlatformDownload, getDownloadInfo };