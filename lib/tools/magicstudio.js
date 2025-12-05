const axios = require("axios");

async function fetchMagicStudioImage(promptText) {
  try {
    const apiUrl = `https://api-image-ilham.vercel.app/api/ai/magicstudio?prompt=${encodeURIComponent(promptText)}`;
    const response = await axios.get(apiUrl, { responseType: "arraybuffer" });

    return Buffer.from(response.data);
  } catch (error) {
    throw new Error(error.message);
  }
}

module.exports = { fetchMagicStudioImage };