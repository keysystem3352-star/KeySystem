const Database_Link = "https://key-system-2136f-default-rtdb.firebaseio.com";
const Database_Key = "xTlsK85HfkZMWbR6CRYIx7olQ6pnVEAp3HYVGcnP";
const ServiceKey = "44pk-uopl-cVIp-kayv-kaBw-QdG1-Dns1-TrAn-ruski-1ov3r";

//-- Encode Decode Word Function
const base32Alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890';
function toBase32(bytes) {
  let bits = 0, value = 0, output = '';
  for (let byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += base32Alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += base32Alphabet[(value << (5 - bits)) & 31];
  }
  return output;
}
function fromBase32(str) {
  let bits = 0, value = 0, output = [];
  for (let c of str.toUpperCase()) {
    const index = base32Alphabet.indexOf(c);
    if (index === -1) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(output);
}

function EncodeText(text, key) {
  const data = new TextEncoder().encode(text);
  const keyData = new TextEncoder().encode(key);
  const encrypted = data.map((b, i) => b ^ keyData[i % keyData.length]);
  return toBase32(encrypted);
}

function DecodeText(encoded, key) {
  const data = fromBase32(encoded);
  const keyData = new TextEncoder().encode(key);
  const decrypted = data.map((b, i) => b ^ keyData[i % keyData.length]);
  return new TextDecoder().decode(new Uint8Array(decrypted));
}
//--


// Get timestamp with days expiration
function getTimestamp(days = 0) {
  const now = Date.now();
  const add = days * 24 * 60 * 60 * 1000;
  return now + add;
}

// Remove All Expired Data from Database function
async function ClearExpiredData() {
  const res = await fetch(`${Database_Link}/Keys.json`);
  const data = await res.json();
  if (!data) return
  const now = Date.now();
  for (const key in data) {
    const keyData = data[key];
    let expires = keyData.expiration;
    if (!expires) continue;
    if (Number(expires) <= now) {
      await fetch(`${Database_Link}/Keys/${key}.json?auth=${Database_Key}`, {
        method: 'DELETE',
        headers: {"Content-Type": "application/json"},
        body: null
      })
    }
  }
}

// Remove Data from Database function
async function RemoveData(key) {
  const res = await fetch(`${Database_Link}/Keys/${key}.json?auth=${Database_Key}`, {
    method: 'DELETE',
    headers: {"Content-Type": "application/json"},
    body: null
  })
}

// Add Data to Database function
async function AddData(key, time, country_code) {
  const res = await fetch(`${Database_Link}/Keys/${key}.json?auth=${Database_Key}`, {
    method: 'PUT',
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({
      expiration: time,
      country_code: country_code
    })
  })
}



// Hash with Password Function 
const hex = (u8) => [...u8].map((b) => b.toString(16).padStart(2, "0")).join("");
async function hashPassword(password, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256);
  return { salt: hex(salt), hash: hex(new Uint8Array(bits)) }; // hash = 64 hex chars
}








// Allow CORS requests
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const domain = url.origin; // get service full link
    const path = url.pathname.split("/").filter(Boolean);
    const method = request.method;
    const ip = request.headers.get("CF-Connecting-IP") || "Unknown";
    const countryCode = request.headers.get("CF-IPCountry") || "Unknown";
    const referer = request.headers.get("referer"); // get 1st link to redirected link
    const fewhours = url.searchParams.get("4hours") || ''; // get key in '?4hours=true'
    

    
    // Generate Key Starter
    if (path[0] === "8a2f56" || path[0] === "make") {
      if (method === "GET" && referer) {
        let timestamp = getTimestamp(1); // get current time with 24 hours advanced
        if (path[0] === "8a2f56") {
          if (fewhours && fewhours === "true") {
            timestamp = getTimestamp(0.1666666667); // get current time with 4 hours advanced
          }         
        } else if (path[0] === "make") {
          const turnstileToken = path[1];
          if (!turnstileToken) {
            return new Response(`Missing Verification!`, { 
              status: 403,
              headers: corsHeaders
            });
          }
          const formData = new FormData();
          formData.append("secret", "0x4AAAAAADqBnllIHJrdP6W4rw2rb1zvDRw");
          formData.append("response", turnstileToken);
          const verify = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
            method: "POST",
            body: formData
          });
          const result = await verify.json();
          if (!result.success) {
            return new Response("Verification Failed!", {
              status: 403,
              headers: corsHeaders
            });
          }
        }
        const key = crypto.randomUUID().replace(/-/g, "").slice(0, 26);
        ctx.waitUntil(AddData(key, timestamp, countryCode)); // code below it will run imidietly without waiting it finished
        return Response.redirect(`${domain}/show/${key}`, 302);
      }
    }
    


    // Show Key (always expires in 24h)
    if (path[0] === "show" && path[1] && method === "GET") {
      const key = path[1];
      const html = `
      <!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Show Key</title>

  <style>
    body {
      margin: 0;
      padding: 0;
      background: #000;
      font-family: "Segoe UI", Arial, sans-serif;
      color: #fff;
    }
    .banner-ad {
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      text-align: center;
      z-index: 9999;
      background: #000;
      padding: 5px 0;
    }
    .container {
      text-align: center;
      padding: 40px 60px;
      border: 1px solid #fff;
      border-radius: 10px;
      background: #111;
      max-width: 500px;
      width: 90%;
      margin: 130px auto 0 auto; /* Push down below banner */
      box-sizing: border-box;
    }
    .bottom-banner {
      position: fixed;
      bottom: 0;
      left: 0;
      width: 100%;
      text-align: center;
      z-index: 9999;
      background: #000;
      padding: 5px 0;
    }
    .title {
      font-size: 20px;
      font-weight: 500;
      margin-bottom: 15px;
      letter-spacing: 1px;
      color: #aaa;
    }
    .divider {
      width: 60px;
      height: 2px;
      background: #fff;
      margin: 15px auto 25px;
    }
    .key-text {
      font-size: 15px;
      font-weight: bold;
      margin-bottom: 25px;
      word-break: break-all;
    }
    button {
      padding: 12px 30px;
      font-size: 16px;
      font-weight: 600;
      background: #fff;
      color: #000;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      transition: background 0.3s ease;
    }
    button:hover {
      background: #ddd;
    }
    @media (max-width: 768px) {
      .container {
        padding: 30px 20px;
        width: 95%;
        margin: 130px auto 280px auto;
      }
    }
  </style>
</head>
<body>

  <!-- POPUNDER AD -->
  <script data-cfasync="false" src="https://abscloud.org/1/f4119f495b011890e222c01927fd7898"></script>
  
  <!-- TOP BANNER -->
  <div class="banner-ad">
    <script>
      atOptions = {
        'key' : 'cc37eb734388c1a88867aeca92b43ee9',
        'format' : 'iframe',
        'height' : 90,
        'width' : 728,
        'params' : {}
      };
    </script>
    <script src="https://bauval.org/22/cc37eb734388c1a88867aeca92b43ee9"></script>
  </div>

  <!-- KEY BOX -->
  <div class="container">
    <div class="title">Your Access Key</div>
    <div class="divider"></div>

    <div class="key-text" id="keyText">KEY_${key}</div>

    <button id="copyBtn" onclick="copyKey()">Copy Key</button>
  </div>

  
  <script>
    function copyKey() {
      const keyText = document.getElementById("keyText").innerText;
      const copyBtn = document.getElementById("copyBtn");

      navigator.clipboard.writeText(keyText).then(() => {
        copyBtn.innerText = "Copied!";
        setTimeout(() => {
          copyBtn.innerText = "Copy Key";
        }, 2000);
      }).catch(() => {
        const textarea = document.createElement("textarea");
        textarea.value = keyText;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
        copyBtn.innerText = "Copied!";
        setTimeout(() => {
          copyBtn.innerText = "Copy Key";
        }, 2000);
      });
      window.location.href =
        "https://asiafilm.org/4/1c1cb4fb07424cd21d64a1f69374af54";
    }
  </script>


  <!-- BOTTOM BANNER -->
  <div class="bottom-banner">
    <script>
      atOptions = {
        'key' : 'e57b92dbfcd6136f0f52a6b143c3abbb',
        'format' : 'iframe',
        'height' : 250,
        'width' : 300,
        'params' : {}
      };
    </script>
    <script src="https://bauval.org/22/e57b92dbfcd6136f0f52a6b143c3abbb"></script>
  </div>

</body>
</html>
`;
      return new Response(html, {
        headers: {...corsHeaders, "Content-Type": "text/html" }
      });
    }
  

    // Check Key
    if (path[0] === "check" && path[1] && method === "GET") {
      let key = path[1];
      key = key.replace("KEY_", "");
      const res = await fetch(`${Database_Link}/Keys/${key}.json`);
      const result = await res.json();
      if (result === null || /[^a-zA-Z0-9_]/.test(key)) {
        return new Response("403: Invalid Key", { status: 403, headers: {...corsHeaders, "Content-Type": "text/plain" }});
      }
      const expiration = result.expiration;
      const time = getTimestamp();
      if (Number(expiration) < time) {
        ctx.waitUntil(RemoveData(key)); // code below it will run imidietly without waiting it finished
        ctx.waitUntil(ClearExpiredData()); // code below it will run imidietly without waiting it finished
        return new Response("403: Key Expired", { status: 403, headers: {...corsHeaders, "Content-Type": "text/plain" }});
      }
      return new Response('200: Success', { status: 200, headers: {...corsHeaders, "Content-Type": "text/plain" }});
    }
    
    // Check Service Status
    if (path[0] === "status" && method === "GET") {
      return new Response("true", { status: 200, headers: {...corsHeaders, "Content-Type": "text/plain" }});
    }

    // Testing
    if (path[0] === "testing") {
      const text = new URL(request.url).searchParams.get("text") ?? "hello";
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      const hash = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
      return new Response(hash, { status: 200, headers: {...corsHeaders, "Content-Type": "text/plain" }});
    }

    
    
    return new Response("404: Not found", { status: 404, headers: {...corsHeaders, "Content-Type": "text/plain" }});
  }
};
