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

// ===== INSTAGRAM STALKER IMPROVED =====
async function stalkInstagram(username) {
  if (!username) throw new Error("Username is required");
  
  const cleanUsername = username.replace(/^@/, '');
  const url = `https://www.instagram.com/${cleanUsername}/`;
  
  console.log(`Stalking Instagram: ${url}`);
  
  try {
    // Method 1: Coba dengan headers yang lebih lengkap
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
        "Cache-Control": "max-age=0",
        "Referer": "https://www.google.com/"
      },
      timeout: 30000
    });
    
    const html = response.data;
    
    // Method 1: Cari data di SharedData
    let userData = extractInstagramSharedData(html, cleanUsername);
    
    // Method 2: Cari di window._sharedData
    if (!userData) {
      userData = extractInstagramWindowData(html, cleanUsername);
    }
    
    // Method 3: Cari di GraphQL response
    if (!userData) {
      userData = await extractInstagramGraphQL(cleanUsername);
    }
    
    // Method 4: Parse meta tags (fallback)
    if (!userData) {
      userData = extractInstagramMetaTags(html, cleanUsername);
    }
    
    return {
      success: true,
      platform: "instagram",
      url: url,
      data: userData,
      timestamp: new Date().toISOString(),
      note: userData.is_private ? "Account is private. Limited data available." : ""
    };
    
  } catch (error) {
    console.error("Instagram stalk error:", error.message);
    
    // Coba method terakhir
    try {
      return await stalkInstagramAlternative(cleanUsername);
    } catch (fallbackError) {
      return {
        success: false,
        error: error.message,
        platform: "instagram",
        username: cleanUsername,
        note: "Instagram requires authentication for detailed data. Try public accounts only."
      };
    }
  }
}

// Method 1: Extract from sharedData
function extractInstagramSharedData(html, username) {
  try {
    const sharedDataMatch = html.match(/window\._sharedData\s*=\s*({.*?});/);
    if (sharedDataMatch) {
      const data = JSON.parse(sharedDataMatch[1]);
      const user = data.entry_data?.ProfilePage?.[0]?.graphql?.user;
      
      if (user) {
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
          is_business: user.is_business_account,
          category: user.category_name || "",
          external_url: user.external_url || "",
          recent_posts: user.edge_owner_to_timeline_media?.edges?.slice(0, 3) || []
        };
      }
    }
  } catch (e) {
    console.log("SharedData extraction failed:", e.message);
  }
  return null;
}

// Method 2: Extract from window.__additionalData
function extractInstagramWindowData(html, username) {
  try {
    const additionalDataMatch = html.match(/window\.__additionalDataLoaded\('extra',({.*?})\);/);
    if (additionalDataMatch) {
      const data = JSON.parse(additionalDataMatch[1]);
      const user = data.graphql?.user;
      
      if (user) {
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
    }
  } catch (e) {
    console.log("Window data extraction failed:", e.message);
  }
  return null;
}

// Method 3: GraphQL API
async function extractInstagramGraphQL(username) {
  console.log("Trying Instagram GraphQL API...");
  
  try {
    const response = await axios.get(`https://www.instagram.com/${username}/?__a=1&__d=dis`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/json",
        "X-Requested-With": "XMLHttpRequest",
        "Referer": `https://www.instagram.com/${username}/`
      },
      timeout: 15000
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
        is_business: user.is_business_account,
        category: user.category_name || ""
      };
    }
  } catch (e) {
    console.log("GraphQL API failed:", e.message);
  }
  return null;
}

// Method 4: Meta tags fallback
function extractInstagramMetaTags(html, username) {
  try {
    const $ = cheerio.load(html);
    
    // Extract dari meta tags
    const metaData = {
      full_name: $('meta[property="og:title"]').attr('content') || username,
      bio: $('meta[property="og:description"]').attr('content') || "",
      avatar: $('meta[property="og:image"]').attr('content') || ""
    };
    
    // Cari stats dengan regex
    const text = html;
    const postsMatch = text.match(/"edge_owner_to_timeline_media":{"count":(\d+)/);
    const followersMatch = text.match(/"edge_followed_by":{"count":(\d+)/);
    const followingMatch = text.match(/"edge_follow":{"count":(\d+)/);
    
    return {
      id: `@${username}`,
      username: `@${username}`,
      full_name: metaData.full_name,
      bio: metaData.bio,
      avatar: metaData.avatar,
      posts: postsMatch ? parseInt(postsMatch[1]) : 0,
      followers: followersMatch ? parseInt(followersMatch[1]) : 0,
      following: followingMatch ? parseInt(followingMatch[1]) : 0,
      is_private: text.includes('"is_private":true'),
      is_verified: text.includes('"is_verified":true'),
      is_business: text.includes('"is_business_account":true')
    };
  } catch (e) {
    console.log("Meta tags extraction failed:", e.message);
    return null;
  }
}

// Method 5: Alternative scraping
async function stalkInstagramAlternative(username) {
  console.log(`Trying alternative Instagram method for: ${username}`);
  
  try {
    // Coba dengan endpoint mobile
    const response = await axios.get(`https://i.instagram.com/api/v1/users/web_profile_info/?username=${username}`, {
      headers: {
        "User-Agent": "Instagram 219.0.0.12.117 Android",
        "X-IG-App-ID": "936619743392459",
        "Accept": "application/json",
        "Accept-Language": "en-US",
        "X-Requested-With": "XMLHttpRequest"
      },
      timeout: 15000
    });
    
    if (response.data && response.data.data && response.data.data.user) {
      const user = response.data.data.user;
      return {
        success: true,
        platform: "instagram",
        url: `https://www.instagram.com/${username}/`,
        data: {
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
          is_business: user.is_business_account,
          category: user.category_name || ""
        },
        timestamp: new Date().toISOString()
      };
    }
  } catch (e) {
    console.log("Alternative method failed:", e.message);
  }
  
  // Last resort: public web scraping
  try {
    const response = await axios.get(`https://www.instagram.com/${username}/`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Linux; Android 10; SM-G975F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"
      }
    });
    
    const $ = cheerio.load(response.data);
    
    // Cari info di meta
    const title = $('title').text();
    const description = $('meta[name="description"]').attr('content') || '';
    
    // Extract stats dari description
    let posts = 0, followers = 0, following = 0;
    const descMatch = description.match(/([\d,]+)\s*Posts/);
    const followersMatch = description.match(/([\d,]+)\s*Followers/);
    const followingMatch = description.match(/([\d,]+)\s*Following/);
    
    if (descMatch) posts = parseInt(descMatch[1].replace(/,/g, ''));
    if (followersMatch) followers = parseInt(followersMatch[1].replace(/,/g, ''));
    if (followingMatch) following = parseInt(followingMatch[1].replace(/,/g, ''));
    
    const name = title.replace(` (@${username}) • Instagram photos and videos`, '').trim();
    
    return {
      success: true,
      platform: "instagram",
      url: `https://www.instagram.com/${username}/`,
      data: {
        id: `@${username}`,
        username: `@${username}`,
        full_name: name,
        bio: description.split(' - ')[0] || "",
        avatar: $('meta[property="og:image"]').attr('content') || "",
        posts: posts,
        followers: followers,
        following: following,
        is_private: description.includes('Private') || title.includes('Private'),
        is_verified: description.includes('Verified') || title.includes('Verified'),
        is_business: false
      },
      timestamp: new Date().toISOString()
    };
    
  } catch (e) {
    console.log("Last resort failed:", e.message);
    throw new Error("Cannot fetch Instagram data. Account might be private or requires login.");
  }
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