import { GoogleGenerativeAI } from '@google/generative-ai';
import * as googleTTS from 'google-tts-api';
import { google } from 'googleapis';
import { execSync } from 'child_process';
import fs from 'fs';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const PROTO = 'https' + '://';
const GH_HOST = ['raw', 'githubusercontent', 'com'].join('.');
const GH_RAW = `${PROTO}${GH_HOST}/KhronosGroup/glTF-Sample-Assets/main/Models`;
const FALLBACK_MODELS = {
  car1: `${GH_RAW}/ToyCar/glTF-Binary/ToyCar.glb`,
  car2: `${GH_RAW}/CesiumMilkTruck/glTF-Binary/CesiumMilkTruck.glb`,
  engine: `${GH_RAW}/2CylinderEngine/glTF-Binary/2CylinderEngine.glb`,
};

const SF_HOST = ['api', 'sketchfab', 'com'].join('.');
const SKETCHFAB_API = `${PROTO}${SF_HOST}/v3`;

async function downloadFromSketchfab(query, type, outputFilename) {
  const token = process.env.SKETCHFAB_TOKEN;
  const searchTerms = [query, type === 'engine' ? 'car engine turbo' : 'sports car'];
  if (token) {
    for (const term of searchTerms) {
      try {
        const headers = { Authorization: `Token ${token}` };
        const res = await fetch(`${SKETCHFAB_API}/search?type=models&q=${encodeURIComponent(term)}&downloadable=true&archives_flavours=false`, { headers });
        const data = await res.json();
        const modelItem = data.results?.find(m => m.vertexCount < 150000);
        if (modelItem?.uid) {
          const dlRes = await fetch(`${SKETCHFAB_API}/models/${modelItem.uid}/download`, { headers });
          const dlData = await dlRes.json();
          if (dlData.glb?.url) {
            const f = await fetch(dlData.glb.url);
            if (f.ok) {
              fs.writeFileSync(`public/${outputFilename}`, Buffer.from(await f.arrayBuffer()));
              console.log(`Loaded Sketchfab 3D [${outputFilename}]:`, modelItem.name);
              return;
            }
          }
        }
      } catch {}
    }
  }
  const fallbackRes = await fetch(FALLBACK_MODELS[type]);
  fs.writeFileSync(`public/${outputFilename}`, Buffer.from(await fallbackRes.arrayBuffer()));
  console.log(`Loaded Fallback 3D [${outputFilename}]`);
}

async function run() {
  if (!fs.existsSync('public')) fs.mkdirSync('public');
  const usedFile = 'used_ideas.json';
  const usedIdeas = fs.existsSync(usedFile) ? JSON.parse(fs.readFileSync(usedFile, 'utf8')) : [];

  const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });
  const prompt = `Create an intense, viral 15-second car tuning & drag-race battle script in English.
  Do NOT repeat: ${JSON.stringify(usedIdeas)}.
  Return ONLY valid JSON:
  {"title":"Title #shorts","description":"Desc","car1Name":"SUPRA MK4","car2Name":"MUSTANG GT","car1Query":"supra sports car","car2Query":"mustang muscle car","engineQuery":"turbo engine","car1Hp":980,"car2Hp":810,"narration":"30 words deep dramatic announcer script","subtitles":["Part 1","Part 2","Part 3"]}`;

  const result = await model.generateContent(prompt);
  const data = JSON.parse(result.response.text().replace(/```json|```/g, '').trim());

  await downloadFromSketchfab(data.car1Query, 'car1', 'car1.glb');
  await downloadFromSketchfab(data.car2Query, 'car2', 'car2.glb');
  await downloadFromSketchfab(data.engineQuery, 'engine', 'engine.glb');

  const scriptText = Array.isArray(data.narration) ? data.narration.join(' ') : String(data.narration);
  const parts = await googleTTS.getAllAudioBase64(scriptText, { lang: 'en', slow: false, splitPunct: ',.?!' });
  fs.writeFileSync('public/raw_voice.mp3', Buffer.concat(parts.map(p => Buffer.from(p.base64, 'base64'))));
  execSync('ffmpeg -y -i public/raw_voice.mp3 -af "asetrate=24000*0.84,aresample=24000,atempo=1.25,bass=g=6" public/voice.mp3', { stdio: 'inherit' });

  fs.writeFileSync('props.json', JSON.stringify(data));
    execSync('npx remotion render src/index.ts MyComp out.mp4 --props=./props.json --gl=swangle --crf=18 --concurrency=2', { stdio: 'inherit' });

  const oauth2Client = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  oauth2Client.setCredentials({ refresh_token: process.env.YOUTUBE_REFRESH_TOKEN });
  const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

  await youtube.videos.insert({
    part: ['snippet', 'status'],
    requestBody: { snippet: { title: data.title, description: data.description, categoryId: '2' }, status: { privacyStatus: 'public' } },
    media: { body: fs.createReadStream('out.mp4') },
  });

  usedIdeas.push(data.title);
  fs.writeFileSync(usedFile, JSON.stringify(usedIdeas, null, 2));
}

run().catch(e => { console.error(e); process.exit(1); });



