const axios = require("axios");

async function searchDramabox(keyword) {
  try {
    const apiUrl = `https://sapi.dramabox.be/api/search/${encodeURIComponent(keyword)}/1`;
    const res = await axios.get(apiUrl);
    const data = res.data;

    if (!data.success || !data.data) {
      throw new Error("Gagal ambil hasil pencarian");
    }

    return data.data.list;
  } catch (err) {
    throw new Error(err.message);
  }
}

async function watchDramabox(bookId, chapterIndex = 0) {
  try {
    const apiUrl = `https://sapi.dramabox.be/api/watch/${bookId}/${chapterIndex}?source=search_result`;
    const res = await axios.get(apiUrl);
    const data = res.data;

    if (!data.success || !data.data) {
      throw new Error("Gagal ambil video");
    }

    return {
      videoUrl: data.data.videoUrl,
      qualities: data.data.qualities,
      cover: data.data.cover,
    };
  } catch (err) {
    throw new Error(err.message);
  }
}

module.exports = { searchDramabox, watchDramabox };