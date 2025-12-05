const axios = require("axios");

async function fetchVeniceResponse(inputText) {
  try {
    const apiUrl = `https://api.nekolabs.web.id/text-generation/venice?text=${encodeURIComponent(inputText)}`;
    const response = await axios.get(apiUrl);
    return response.data; // langsung forward raw JSON dari Nekolabs
  } catch (error) {
    return { success: false, message: error.message };
  }
}

module.exports = { fetchVeniceResponse };