// simpan sebagai lib/reactch.js
const axios = require('axios');

/**
 * Mengirim permintaan reaksi ke API whyux-xec
 * @param {string} link - URL channel WhatsApp
 * @param {string} emojis - Daftar emoji, dipisahkan koma
 * @param {string} apiKey - Kunci API untuk layanan
 * @returns {Promise<object>} - Hasil dari API eksternal
 */
async function reactToChannel(link, emojis, apiKey) {
  // Validasi dasar
  if (!link || !emojis || !apiKey) {
    throw new Error('Link, emojis, dan apiKey diperlukan untuk fungsi reactToChannel');
  }

  const apiUrl = `https://react.whyux-xec.my.id/api/rch?link=${encodeURIComponent(link)}&emoji=${encodeURIComponent(emojis)}`;

  try {
    const response = await axios.get(apiUrl, {
      headers: { 'x-api-key': apiKey }
    });
    // Kembalikan data dari respons API
    return response.data;
  } catch (error) {
    // Jika API eksternal mengembalikan error, teruskan error tersebut
    if (error.response && error.response.data) {
      // Melemparkan error agar bisa ditangkap oleh pemanggil (endpoint di index.js)
      throw new Error(JSON.stringify(error.response.data));
    }
    // Untuk error jaringan atau lainnya
    throw error;
  }
}

module.exports = { reactToChannel };
