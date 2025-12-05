const axios = require("axios");

async function fetchAoyoaiResponse(inputText) {
  const apiUrl = `https://api.nekolabs.web.id/text-generation/aoyoai?text=${encodeURIComponent(inputText)}`;
  const response = await axios.get(apiUrl);
  return response.data; // langsung return raw JSON
}

module.exports = { fetchAoyoaiResponse };