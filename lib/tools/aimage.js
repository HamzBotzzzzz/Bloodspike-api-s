const axios = require("axios");

async function fetchGeneratedAiImage(promptText, ratioValue = "1:1") {
  try {
    const apiUrl = `https://www.ai4chat.co/api/image/generate?prompt=${encodeURIComponent(
      promptText
    )}&aspect_ratio=${encodeURIComponent(ratioValue)}`;

    const response = await axios.get(apiUrl);
    const { image_link, status } = response.data;

    if (status !== "success" || !image_link) {
      throw new Error("Gagal generate image");
    }

    return image_link;
  } catch (error) {
    throw new Error(error.message);
  }
}

module.exports = { fetchGeneratedAiImage };