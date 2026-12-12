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
  const fallbacks = {
    engine: ['car engine turbo', 'v8 engine'],
    car1: ['sports car', 'supercar'],
    car2: ['muscle car', 'race car'],
    track: ['race track circuit', 'highway road', 'drag strip'],
  };
  const searchTerms = [query, ...(fallbacks[type] || [])];

  if (token) {
    for (const term of searchTerms) {
      try {
        const headers = { Authorization: `Token ${token}` };
        const res = await fetch(`${SKETCHFAB_API}/search?type=models&q=${encodeURIComponent(term)}&downloadable=true&archives_flavours=false`, { headers });
        const data = await res.json();
        const modelItem = data.results?.find(m => m.vertexCount < 180000);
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
  if (FALLBACK_MODELS[type]) {
    const fallbackRes = await fetch(FALLBACK_MODELS[type]);
    fs.writeFileSync(`public/${outputFilename}`, Buffer.from(await fallbackRes.arrayBuffer()));
  }
}

async function run() {
  if (!fs.existsSync('public')) fs.mkdirSync('public');
  const usedFile = 'used_ideas.json';
  const usedIdeas = fs.existsSync(usedFile) ? JSON.parse(fs.readFileSync(usedFile, 'utf8')) : [];

  const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });
  const prompt = `You are a viral automotive director. Create a 40-second 3D car battle video planned SCENE BY SCENE (4 scenes, 10s each) in English.
  Pick two famous rival cars, a real tuning upgrade, and a cool 3D race track environment.
  Do NOT repeat: ${JSON.stringify(usedIdeas)}.
  Return ONLY valid JSON:
  {
    "title": "Catchy Viral Title #shorts",
    "description": "Engaging description #cars #dragrace #tuning #shorts",
    "car1Name": "NISSAN GT-R R35",
    "car2Name": "PORSCHE 911 TURBO S",
    "car1Query": "nissan gtr r35",
    "car2Query": "porsche 911",
    "engineQuery": "twin turbo engine",
    "trackQuery": "race track circuit",
    "car1Hp": 1050,
    "car2Hp": 890,
    "scenes": [
      {"subtitle": "Scene 1: Forged twin-turbo upgrade pushes 1050 HP!", "narration": "22 words exciting intro about the engine build"},
      {"subtitle": "Scene 2: The AWD Godzilla enters the track.", "narration": "22 words introducing Car 1 specs and grip"},
      {"subtitle": "Scene 3: Facing the lightweight German precision machine.", "narration": "22 words introducing Car 2 specs and speed"},
      {"subtitle": "Scene 4: Full throttle launch! Who takes the victory?", "narration": "22 words dramatic drag race finish"}
    ]
  }`;

  const result = await model.generateContent(prompt);
  const data = JSON.parse(result.response.text().replace(/```json|```/g, '').trim());

  await downloadFromSketchfab(data.car1Query, 'car1', 'car1.glb');
  await downloadFromSketchfab(data.car2Query, 'car2', 'car2.glb');
  await downloadFromSketchfab(data.engineQuery, 'engine', 'engine.glb');
  await downloadFromSketchfab(data.trackQuery, 'track', 'track.glb');

  const fullNarration = data.scenes.map(s => s.narration).join(' ');
  const parts = await googleTTS.getAllAudioBase64(fullNarration, { lang: 'en', slow: false, splitPunct: ',.?!' });
  fs.writeFileSync('public/raw_voice.mp3', Buffer.concat(parts.map(p => Buffer.from(p.base64, 'base64'))));
  execSync('ffmpeg -y -i public/raw_voice.mp3 -af "asetrate=24000*0.84,aresample=24000,atempo=1.25,bass=g=6" public/voice.mp3', { stdio: 'inherit' });

  fs.writeFileSync('props.json', JSON.stringify(data));
  execSync('npx remotion render src/index.ts MyComp out.mp4 --props=./props.json --gl=swangle --crf=20 --concurrency=4', { stdio: 'inherit' });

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




