const axios = require("axios");
const cheerio = require("cheerio");

// ===== TIKTOK STALKER =====
async function stalkTikTok(username) {
  if (!username) throw new Error("Username is required");
  
  const cleanUsername = username.replace(/^@/, '');
  const url = `https://www.tiktok.com/@${cleanUsername}`;
  
  console.log(`Stalking TikTok: ${url}`);
  
  try {
    const response = await axios.get(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
        "Accept-Encoding": "gzip, deflate, br",
        "Connection": "keep-alive",
        "Upgrade-Insecure-Requests": "1",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Sec-Fetch-User": "?1",
        "Cache-Control": "max-age=0"
      },
      timeout: 30000
    });
    
    const html = response.data;
    
    // Method 1: Cari data di script tag
    let userData = extractTikTokDataFromScript(html, cleanUsername);
    
    // Method 2: Jika Method 1 gagal, coba parse JSON-LD
    if (!userData) {
      userData = extractTikTokDataFromJSONLD(html, cleanUsername);
    }
    
    // Method 3: Jika masih gagal, coba regex matching
    if (!userData) {
      userData = extractTikTokDataWithRegex(html, cleanUsername);
    }
    
    // Method 4: Coba cari di meta tags
    if (!userData) {
      userData = extractTikTokDataFromMeta(html, cleanUsername);
    }
    
    // Fallback: Data minimal
    if (!userData) {
      userData = {
        id: `@${cleanUsername}`,
        nickname: cleanUsername,
        username: `@${cleanUsername}`,
        bio: "",
        avatar: "",
        followers: 0,
        following: 0,
        likes: 0,
        videos: 0,
        verified: false,
        private: false
      };
    }
    
    return {
      success: true,
      platform: "tiktok",
      url: url,
      data: userData,
      timestamp: new Date().toISOString()
    };
    
  } catch (error) {
    console.error("TikTok stalk error:", error.message);
    
    // Fallback ke unofficial API
    try {
      return await stalkTikTokUnofficial(cleanUsername);
    } catch (fallbackError) {
      return {
        success: false,
        error: error.message,
        platform: "tiktok",
        username: cleanUsername,
        note: "TikTok uses heavy JavaScript rendering. Try unofficial method below."
      };
    }
  }
}

function extractTikTokDataFromScript(html, username) {
  try {
    // Cari SIGI_STATE
    const sigiMatch = html.match(/window\['SIGI_STATE'\]\s*=\s*({.*?});/);
    if (sigiMatch) {
      const data = JSON.parse(sigiMatch[1]);
      if (data.UserModule && data.UserModule.users) {
        const users = data.UserModule.users;
        const userKey = Object.keys(users)[0];
        const user = users[userKey];
        
        return {
          id: user.id || `@${user.uniqueId}`,
          username: `@${user.uniqueId}`,
          nickname: user.nickname || user.uniqueId,
          bio: user.signature || "",
          avatar: user.avatarThumb || user.avatarMedium || user.avatarLarger || "",
          followers: user.followerCount || 0,
          following: user.followingCount || 0,
          likes: user.heartCount || user.diggCount || 0,
          videos: user.videoCount || 0,
          verified: user.verified || false,
          private: user.privateAccount || false,
          is_commerce: user.commerceUser || false,
          is_underage: user.isUnderAge18 || false
        };
      }
    }
    
    // Cari __NEXT_DATA__
    const nextDataMatch = html.match(/<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/);
    if (nextDataMatch) {
      const data = JSON.parse(nextDataMatch[1]);
      if (data.props && data.props.pageProps && data.props.pageProps.userInfo) {
        const user = data.props.pageProps.userInfo;
        return {
          id: user.user.id,
          username: `@${user.user.uniqueId}`,
          nickname: user.user.nickname,
          bio: user.user.signature,
          avatar: user.user.avatarThumb || user.user.avatarMedium,
          followers: user.stats.followerCount,
          following: user.stats.followingCount,
          likes: user.stats.heartCount,
          videos: user.stats.videoCount,
          verified: user.user.verified,
          private: user.user.privateAccount
        };
      }
    }
  } catch (e) {
    console.log("Script extraction failed:", e.message);
  }
  return null;
}

function extractTikTokDataFromJSONLD(html, username) {
  try {
    const $ = cheerio.load(html);
    const jsonld = $('script[type="application/ld+json"]').html();
    if (jsonld) {
      const data = JSON.parse(jsonld);
      if (data.mainEntity && data.mainEntity.interactionStatistic) {
        const stats = {};
        data.mainEntity.interactionStatistic.forEach(stat => {
          if (stat.interactionType === 'https://schema.org/FollowAction') {
            stats.followers = stat.userInteractionCount;
          }
        });
        
        return {
          id: data.mainEntity.url,
          username: `@${data.mainEntity.alternateName}`,
          nickname: data.mainEntity.name,
          bio: data.mainEntity.description || "",
          avatar: data.mainEntity.image,
          followers: stats.followers || 0,
          following: 0,
          likes: 0,
          videos: 0,
          verified: data.mainEntity.author && data.mainEntity.author.name === 'Verified',
          private: false
        };
      }
    }
  } catch (e) {
    console.log("JSON-LD extraction failed:", e.message);
  }
  return null;
}

function extractTikTokDataWithRegex(html, username) {
  try {
    // Cari data dengan regex pattern
    const patterns = {
      nickname: /"nickname":"([^"]+)"/,
      signature: /"signature":"([^"]*)"/,
      followers: /"followerCount":(\d+)/,
      following: /"followingCount":(\d+)/,
      likes: /"heartCount":(\d+)/,
      videos: /"videoCount":(\d+)/,
      avatar: /"avatarThumb":"([^"]+)"/,
      verified: /"verified":(true|false)/,
      private: /"privateAccount":(true|false)/
    };
    
    const data = {};
    for (const [key, pattern] of Object.entries(patterns)) {
      const match = html.match(pattern);
      if (match) {
        if (key === 'verified' || key === 'private') {
          data[key] = match[1] === 'true';
        } else if (key === 'followers' || key === 'following' || key === 'likes' || key === 'videos') {
          data[key] = parseInt(match[1]);
        } else {
          data[key] = match[1].replace(/\\u([0-9a-fA-F]{4})/g, (match, hex) => 
            String.fromCharCode(parseInt(hex, 16))
          );
        }
      }
    }
    
    if (Object.keys(data).length > 0) {
      return {
        id: `@${username}`,
        username: `@${username}`,
        nickname: data.nickname || username,
        bio: data.signature || "",
        avatar: data.avatar || "",
        followers: data.followers || 0,
        following: data.following || 0,
        likes: data.likes || 0,
        videos: data.videos || 0,
        verified: data.verified || false,
        private: data.private || false
      };
    }
  } catch (e) {
    console.log("Regex extraction failed:", e.message);
  }
  return null;
}

function extractTikTokDataFromMeta(html, username) {
  try {
    const $ = cheerio.load(html);
    
    const data = {
      nickname: $('meta[property="og:title"]').attr('content') || 
                $('title').text().replace(' | TikTok', '').trim(),
      bio: $('meta[property="og:description"]').attr('content') || 
           $('meta[name="description"]').attr('content') || "",
      avatar: $('meta[property="og:image"]').attr('content') || 
              $('link[rel="image_src"]').attr('href') || ""
    };
    
    // Cari stats di HTML text
    const text = $('body').text();
    const followerMatch = text.match(/([\d,]+)\s*Followers?/i);
    const followingMatch = text.match(/([\d,]+)\s*Following/i);
    const likesMatch = text.match(/([\d,]+)\s*Likes?/i);
    
    return {
      id: `@${username}`,
      username: `@${username}`,
      nickname: data.nickname || username,
      bio: data.bio,
      avatar: data.avatar,
      followers: followerMatch ? parseInt(followerMatch[1].replace(/,/g, '')) : 0,
      following: followingMatch ? parseInt(followingMatch[1].replace(/,/g, '')) : 0,
      likes: likesMatch ? parseInt(likesMatch[1].replace(/,/g, '')) : 0,
      videos: 0,
      verified: text.includes('Verified') || $('svg').filter((i, el) => 
        $(el).html().includes('verified')).length > 0,
      private: text.includes('Private Account') || text.includes('This account is private')
    };
  } catch (e) {
    console.log("Meta extraction failed:", e.message);
    return null;
  }
}

// UNOFFICIAL API METHOD (lebih reliable)
async function stalkTikTokUnofficial(username) {
  console.log(`Trying unofficial TikTok API for: ${username}`);
  
  try {
    // Coba beberapa unofficial endpoints
    const endpoints = [
      `https://www.tiktok.com/node/share/user/@${username}`,
      `https://m.tiktok.com/api/user/detail/?uniqueId=${username}`,
      `https://tiktok.com/node/share/user/@${username}`
    ];
    
    for (const endpoint of endpoints) {
      try {
        const response = await axios.get(endpoint, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept": "application/json",
            "Referer": "https://www.tiktok.com/"
          },
          timeout: 10000
        });
        
        if (response.data && response.data.userInfo) {
          const user = response.data.userInfo.user || response.data.userInfo;
          return {
            success: true,
            platform: "tiktok",
            url: `https://www.tiktok.com/@${username}`,
            data: {
              id: user.id || `@${username}`,
              username: `@${user.uniqueId || username}`,
              nickname: user.nickname || user.uniqueId || username,
              bio: user.signature || "",
              avatar: user.avatarThumb || user.avatarMedium || user.avatarLarger || "",
              followers: user.followerCount || user.followers || 0,
              following: user.followingCount || user.following || 0,
              likes: user.heartCount || user.heart || user.diggCount || 0,
              videos: user.videoCount || user.mediaCount || 0,
              verified: user.verified || false,
              private: user.privateAccount || false,
              is_commerce: user.commerceUser || false
            },
            timestamp: new Date().toISOString()
          };
        }
      } catch (e) {
        console.log(`Endpoint ${endpoint} failed: ${e.message}`);
      }
    }
    
    throw new Error("All unofficial endpoints failed");
    
  } catch (error) {
    console.error("Unofficial API error:", error.message);
    throw error;
  }
}

// ===== INSTAGRAM STALKER FIXED =====
async function stalkInstagram(username) {
  if (!username) throw new Error("Username is required");
  
  const cleanUsername = username.replace(/^@/, '');
  const url = `https://www.instagram.com/${cleanUsername}/`;
  
  console.log(`Stalking Instagram: ${url}`);
  
  try {
    // Coba dengan mobile user-agent
    const response = await axios.get(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Linux; Android 10; SM-G975F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
        "Accept-Encoding": "gzip, deflate, br",
        "Connection": "keep-alive",
        "Upgrade-Insecure-Requests": "1"
      },
      timeout: 30000
    });
    
    const html = response.data;
    const $ = cheerio.load(html);
    
    // Method 1: Parse data dari meta description (paling reliable sekarang)
    let userData = parseInstagramFromMeta(html, cleanUsername, $);
    
    // Method 2: Cari di JSON-LD
    if (!userData || !userData.followers) {
      userData = parseInstagramFromJSONLD(html, cleanUsername, $);
    }
    
    // Method 3: Cari di script tags
    if (!userData || !userData.followers) {
      userData = parseInstagramFromScripts(html, cleanUsername);
    }
    
    // Method 4: Coba GraphQL API
    if (!userData || !userData.followers) {
      userData = await tryInstagramGraphQL(cleanUsername);
    }
    
    return {
      success: true,
      platform: "instagram",
      url: url,
      data: userData,
      timestamp: new Date().toISOString(),
      note: userData.is_private ? "Account is private" : ""
    };
    
  } catch (error) {
    console.error("Instagram stalk error:", error.message);
    return {
      success: false,
      error: error.message,
      platform: "instagram",
      username: cleanUsername,
      note: "Try public accounts only (instagram, nasa, etc.)"
    };
  }
}

// Parse dari meta description (97M Followers, 95 Following, 4,551 Posts)
function parseInstagramFromMeta(html, username, $) {
  try {
    // Ambil title dan description
    const title = $('title').text();
    const description = $('meta[name="description"]').attr('content') || '';
    const ogDescription = $('meta[property="og:description"]').attr('content') || '';
    
    // Gunakan description yang ada data
    const desc = description || ogDescription;
    
    console.log("Instagram description:", desc);
    
    // Parse stats dari description
    let followers = 0, following = 0, posts = 0;
    let full_name = username;
    let bio = "";
    
    // Pattern untuk: "97M Followers, 95 Following, 4,551 Posts - See Instagram photos and videos from NASA (@nasa)"
    if (desc) {
      // Extract followers
      const followersMatch = desc.match(/([\d.,]+[KMB]?)\s*Followers?/i);
      if (followersMatch) {
        followers = parseSocialNumber(followersMatch[1]);
      }
      
      // Extract following
      const followingMatch = desc.match(/([\d.,]+[KMB]?)\s*Following/i);
      if (followingMatch) {
        following = parseSocialNumber(followingMatch[1]);
      }
      
      // Extract posts
      const postsMatch = desc.match(/([\d.,]+[KMB]?)\s*Posts?/i);
      if (postsMatch) {
        posts = parseSocialNumber(postsMatch[1]);
      }
      
      // Extract name (segala sebelum tanda - atau •)
      const nameMatch = desc.match(/^([^-•]+)/);
      if (nameMatch) {
        bio = nameMatch[1].trim();
      }
    }
    
    // Extract full name dari title
    // Format: "NASA (@nasa) • Instagram photos and videos"
    if (title) {
      const titleMatch = title.match(/^([^(@]+)/);
      if (titleMatch) {
        full_name = titleMatch[1].trim();
      }
    }
    
    // Ambil avatar
    const avatar = $('meta[property="og:image"]').attr('content') || '';
    
    // Cek verified
    const is_verified = html.includes('"is_verified":true') || 
                       html.includes('Verified') ||
                       $('svg').filter((i, el) => $(el).html().includes('verified')).length > 0;
    
    // Cek private account
    const is_private = html.includes('"is_private":true') || 
                      desc.includes('Private') || 
                      title.includes('Private');
    
    return {
      id: `@${username}`,
      username: `@${username}`,
      full_name: full_name,
      bio: bio,
      avatar: avatar,
      posts: posts,
      followers: followers,
      following: following,
      is_private: is_private,
      is_verified: is_verified,
      is_business: html.includes('"is_business_account":true')
    };
    
  } catch (e) {
    console.log("Meta parsing failed:", e.message);
    return null;
  }
}

// Helper: Parse numbers like 97M, 4.5K, 1,234
function parseSocialNumber(str) {
  try {
    str = str.replace(/,/g, '');
    
    if (str.includes('M')) {
      return parseFloat(str.replace('M', '')) * 1000000;
    } else if (str.includes('K')) {
      return parseFloat(str.replace('K', '')) * 1000;
    } else if (str.includes('B')) {
      return parseFloat(str.replace('B', '')) * 1000000000;
    } else {
      return parseInt(str);
    }
  } catch {
    return 0;
  }
}

// Parse dari JSON-LD
function parseInstagramFromJSONLD(html, username, $) {
  try {
    const jsonld = $('script[type="application/ld+json"]').html();
    if (jsonld) {
      const data = JSON.parse(jsonld);
      
      if (data.mainEntity && data.mainEntity.interactionStatistic) {
        const stats = {};
        data.mainEntity.interactionStatistic.forEach(stat => {
          if (stat.interactionType.includes('FollowAction')) {
            stats.followers = stat.userInteractionCount;
          }
        });
        
        return {
          id: data.mainEntity.url,
          username: `@${username}`,
          full_name: data.mainEntity.name || username,
          bio: data.mainEntity.description || "",
          avatar: data.mainEntity.image || "",
          posts: 0,
          followers: stats.followers || 0,
          following: 0,
          is_private: false,
          is_verified: data.mainEntity.author && data.mainEntity.author.name === 'Verified',
          is_business: false
        };
      }
    }
  } catch (e) {
    console.log("JSON-LD parsing failed:", e.message);
  }
  return null;
}

// Parse dari berbagai script tags
function parseInstagramFromScripts(html, username) {
  try {
    // Cari berbagai pattern JSON
    const patterns = [
      // Pattern 1: data":{"user":{"id":"...","username":"...","edge_followed_by":{"count":123}}}
      /"user":{.*?"username":"([^"]+)".*?"full_name":"([^"]*)".*?"biography":"([^"]*)".*?"edge_followed_by":{.*?"count":(\d+).*?"edge_follow":{.*?"count":(\d+).*?"edge_owner_to_timeline_media":{.*?"count":(\d+)/s,
      
      // Pattern 2: "id":"...","username":"..."
      /"id":"(\d+)","username":"([^"]+)","full_name":"([^"]*)","biography":"([^"]*)"/,
      
      // Pattern 3: stats
      /"edge_followed_by":{.*?"count":(\d+)/,
      /"edge_follow":{.*?"count":(\d+)/,
      /"edge_owner_to_timeline_media":{.*?"count":(\d+)/
    ];
    
    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match) {
        console.log("Found pattern match:", match[0].substring(0, 100));
        // Return basic data jika ada match
        return {
          id: `@${username}`,
          username: `@${username}`,
          full_name: username,
          bio: "",
          avatar: "",
          posts: 0,
          followers: 0,
          following: 0,
          is_private: false,
          is_verified: false,
          is_business: false
        };
      }
    }
  } catch (e) {
    console.log("Script parsing failed:", e.message);
  }
  return null;
}

// Coba GraphQL API
async function tryInstagramGraphQL(username) {
  try {
    const response = await axios.get(`https://www.instagram.com/${username}/?__a=1`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Linux; Android 10; SM-G975F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
        "Accept": "application/json",
        "X-Requested-With": "XMLHttpRequest",
        "Referer": `https://www.instagram.com/${username}/`
      },
      timeout: 10000
    });
    
    if (response.data && response.data.graphql && response.data.graphql.user) {
      const user = response.data.graphql.user;
      return {
        id: user.id,
        username: `@${user.username}`,
        full_name: user.full_name,
        bio: user.biography,
        avatar: user.profile_pic_url_hd,
        posts: user.edge_owner_to_timeline_media?.count || 0,
        followers: user.edge_followed_by?.count || 0,
        following: user.edge_follow?.count || 0,
        is_private: user.is_private,
        is_verified: user.is_verified,
        is_business: user.is_business_account
      };
    }
  } catch (e) {
    console.log("GraphQL API failed:", e.message);
  }
  return null;
}

// Alternative method yang lebih agresif
async function stalkInstagramAlternative(username) {
  console.log(`Trying aggressive Instagram method for: ${username}`);
  
  try {
    // Coba dengan berbagai user agents
    const userAgents = [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1',
      'Instagram 219.0.0.12.117 Android',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    ];
    
    for (const agent of userAgents) {
      try {
        const response = await axios.get(`https://www.instagram.com/${username}/`, {
          headers: { 'User-Agent': agent },
          timeout: 10000
        });
        
        const $ = cheerio.load(response.data);
        const title = $('title').text();
        const description = $('meta[name="description"]').attr('content') || '';
        
        // Parse dengan lebih agresif
        const data = parseInstagramDataAggressive(title, description, username);
        
        if (data.followers > 0) {
          return {
            success: true,
            platform: "instagram",
            url: `https://www.instagram.com/${username}/`,
            data: data,
            timestamp: new Date().toISOString()
          };
        }
      } catch (e) {
        continue;
      }
    }
    
    throw new Error("All methods failed");
    
  } catch (error) {
    console.log("Aggressive method failed:", error.message);
    throw error;
  }
}

// Parse agresif dari title dan description
function parseInstagramDataAggressive(title, description, username) {
  let followers = 0, following = 0, posts = 0;
  let full_name = username;
  let bio = "";
  
  // Parse dari title: "NASA (@nasa) • Instagram photos and videos"
  if (title) {
    const nameMatch = title.match(/^([^(]+)/);
    if (nameMatch) {
      full_name = nameMatch[1].trim();
    }
  }
  
  // Parse dari description
  if (description) {
    // Contoh: "97M Followers, 95 Following, 4,551 Posts - See Instagram photos and videos from NASA (@nasa)"
    
    // Followers
    const fMatch = description.match(/([\d.,]+[KMB]?)\s*Followers?/i);
    if (fMatch) followers = parseSocialNumber(fMatch[1]);
    
    // Following
    const fwMatch = description.match(/([\d.,]+[KMB]?)\s*Following/i);
    if (fwMatch) following = parseSocialNumber(fwMatch[1]);
    
    // Posts
    const pMatch = description.match(/([\d.,]+[KMB]?)\s*Posts?/i);
    if (pMatch) posts = parseSocialNumber(pMatch[1]);
    
    // Bio (teks sebelum - atau angka pertama)
    const bioMatch = description.match(/^([^-•0-9]+)/);
    if (bioMatch) bio = bioMatch[1].trim();
  }
  
  return {
    id: `@${username}`,
    username: `@${username}`,
    full_name: full_name,
    bio: bio,
    avatar: "",
    posts: posts,
    followers: followers,
    following: following,
    is_private: description.includes('Private') || title.includes('Private'),
    is_verified: description.includes('Verified') || title.includes('Verified'),
    is_business: false
  };
}

// ===== TWITTER STALKER =====
async function stalkTwitter(username) {
  if (!username) throw new Error("Username is required");
  
  const cleanUsername = username.replace(/^@/, '');
  const url = `https://twitter.com/${cleanUsername}`;
  
  console.log(`Stalking Twitter: ${url}`);
  
  try {
    const response = await axios.get(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
        "Accept-Encoding": "gzip, deflate, br"
      },
      timeout: 30000
    });
    
    const html = response.data;
    const $ = cheerio.load(html);
    
    // Extract dari meta tags
    const metaData = {
      name: $('meta[property="og:title"]').attr('content') || cleanUsername,
      bio: $('meta[property="og:description"]').attr('content') || 
           $('meta[name="description"]').attr('content') || "",
      avatar: $('meta[property="og:image"]').attr('content') || ""
    };
    
    // Cari data di script
    let userData = null;
    $('script').each((i, elem) => {
      const scriptContent = $(elem).html();
      if (scriptContent && scriptContent.includes('"user_id"')) {
        try {
          // Cari data user
          const userMatch = scriptContent.match(/"user_id":"(\d+)"/);
          const nameMatch = scriptContent.match(/"name":"([^"]+)"/);
          const screenNameMatch = scriptContent.match(/"screen_name":"([^"]+)"/);
          const followersMatch = scriptContent.match(/"followers_count":(\d+)/);
          const followingMatch = scriptContent.match(/"friends_count":(\d+)/);
          const tweetsMatch = scriptContent.match(/"statuses_count":(\d+)/);
          const verifiedMatch = scriptContent.match(/"verified":(true|false)/);
          const protectedMatch = scriptContent.match(/"protected":(true|false)/);
          
          if (userMatch) {
            userData = {
              id: userMatch[1],
              username: `@${screenNameMatch ? screenNameMatch[1] : cleanUsername}`,
              name: nameMatch ? nameMatch[1] : metaData.name,
              bio: metaData.bio,
              avatar: metaData.avatar,
              tweets: tweetsMatch ? parseInt(tweetsMatch[1]) : 0,
              following: followingMatch ? parseInt(followingMatch[1]) : 0,
              followers: followersMatch ? parseInt(followersMatch[1]) : 0,
              verified: verifiedMatch ? verifiedMatch[1] === 'true' : false,
              protected: protectedMatch ? protectedMatch[1] === 'true' : false,
              location: "",
              website: "",
              joined: ""
            };
          }
        } catch (e) {
          console.log("Twitter JSON parse error:", e.message);
        }
      }
    });
    
    // Fallback ke parsing HTML
    if (!userData) {
      // Cari stats di HTML
      const text = html;
      const tweetsMatch = text.match(/([\d,]+)\s*Tweets?/i);
      const followingMatch = text.match(/([\d,]+)\s*Following/i);
      const followersMatch = text.match(/([\d,]+)\s*Followers?/i);
      
      userData = {
        id: `@${cleanUsername}`,
        username: `@${cleanUsername}`,
        name: metaData.name,
        bio: metaData.bio,
        avatar: metaData.avatar,
        tweets: tweetsMatch ? parseInt(tweetsMatch[1].replace(/,/g, '')) : 0,
        following: followingMatch ? parseInt(followingMatch[1].replace(/,/g, '')) : 0,
        followers: followersMatch ? parseInt(followersMatch[1].replace(/,/g, '')) : 0,
        verified: text.includes('Verified') || $('svg').filter((i, el) => 
          $(el).html().includes('verified')).length > 0,
        protected: text.includes('Protected Tweets') || text.includes('This account is protected'),
        location: "",
        website: "",
        joined: ""
      };
    }
    
    return {
      success: true,
      platform: "twitter",
      url: url,
      data: userData,
      timestamp: new Date().toISOString()
    };
    
  } catch (error) {
    console.error("Twitter stalk error:", error.message);
    return {
      success: false,
      error: error.message,
      platform: "twitter",
      username: cleanUsername,
      note: "Twitter/X may require authentication for some data."
    };
  }
}

// ===== AUTO DETECT PLATFORM =====
async function stalkFromURL(input) {
  if (!input) throw new Error("Input is required");
  
  let platform = null;
  let username = null;
  
  // Deteksi platform dari URL atau username
  if (input.includes('tiktok.com')) {
    platform = 'tiktok';
    const match = input.match(/tiktok\.com\/@([a-zA-Z0-9._]+)/);
    username = match ? match[1] : input.split('/').pop();
  } else if (input.includes('instagram.com')) {
    platform = 'instagram';
    const match = input.match(/instagram\.com\/([a-zA-Z0-9._]+)/);
    username = match ? match[1] : input.split('/').pop();
  } else if (input.includes('twitter.com') || input.includes('x.com')) {
    platform = 'twitter';
    const match = input.match(/(?:twitter|x)\.com\/([a-zA-Z0-9_]+)/);
    username = match ? match[1] : input.split('/').pop();
  } else if (input.startsWith('@')) {
    // Default ke TikTok jika dimulai dengan @
    platform = 'tiktok';
    username = input.replace('@', '');
  } else {
    // Asumsi username tanpa @
    platform = 'tiktok';
    username = input;
  }
  
  console.log(`Detected: platform=${platform}, username=${username}`);
  
  // Panggil fungsi stalk berdasarkan platform
  switch (platform) {
    case 'tiktok':
      return await stalkTikTok(username);
    case 'instagram':
      return await stalkInstagram(username);
    case 'twitter':
      return await stalkTwitter(username);
    default:
      throw new Error(`Unsupported platform: ${platform}`);
  }
}

// ===== EXPORT ALL FUNCTIONS =====
module.exports = {
  // TikTok
  stalkTikTok,
  stalkTikTokUnofficial,
  
  // Instagram
  stalkInstagram,
  stalkInstagramAlternative,
  
  // Twitter
  stalkTwitter,
  
  // General
  stalkFromURL
};