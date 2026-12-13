import { GoogleGenerativeAI } from '@google/generative-ai';
import * as googleTTS from 'google-tts-api';
import { google } from 'googleapis';
import { execSync } from 'child_process';
import fs from 'fs';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const PROTO = 'https' + '://';
const SF_HOST = ['api', 'sketchfab', 'com'].join('.');
const SKETCHFAB_API = `${PROTO}${SF_HOST}/v3`;
const EL_HOST = ['api', 'elevenlabs', 'io'].join('.');
const ELEVENLABS_API = `${PROTO}${EL_HOST}/v1`;

async function downloadFromSketchfab(query, type, outputFilename) {
  const token = process.env.SKETCHFAB_TOKEN;
  const fallbacks = {
    engine: ['car engine turbo', 'v8 engine'],
    car1: ['sports car', 'supercar'],
    car2: ['muscle car', 'race car'],
    track: ['drag strip', 'race track circuit'],
  };
  for (const term of [query, ...(fallbacks[type] || [])]) {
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

async function generateVoice(text) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (apiKey) {
    try {
      const res = await fetch(`${ELEVENLABS_API}/text-to-speech/pNInz6obpgDQGcFmaJgB`, {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          'Accept': 'audio/mpeg',
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_turbo_v2_5',
          voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.35 },
        }),
      });
      if (res.ok) {
        fs.writeFileSync('public/voice.mp3', Buffer.from(await res.arrayBuffer()));
        console.log('Generated ElevenLabs Pro Voice!');
        return;
      }
    } catch (e) {
      console.log('ElevenLabs fallback:', e.message);
    }
  }
  const parts = await googleTTS.getAllAudioBase64(text, { lang: 'en', slow: false, splitPunct: ',.?!' });
  fs.writeFileSync('public/raw_voice.mp3', Buffer.concat(parts.map(p => Buffer.from(p.base64, 'base64'))));
  execSync('ffmpeg -y -i public/raw_voice.mp3 -af "asetrate=24000*0.84,aresample=24000,atempo=1.25,bass=g=6" public/voice.mp3', { stdio: 'inherit' });
}

async function run() {
  if (!fs.existsSync('public')) fs.mkdirSync('public');
  const usedFile = 'used_ideas.json';
  const usedIdeas = fs.existsSync(usedFile) ? JSON.parse(fs.readFileSync(usedFile, 'utf8')) : [];

  const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });
  const prompt = `You are a viral automotive director. Create a 40-second 3D car battle video planned SCENE BY SCENE (4 scenes, 10s each) in English.
  Pick two famous rival cars, a real tuning upgrade, and a race track.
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
    "trackQuery": "drag strip",
    "car1Hp": 1050,
    "car2Hp": 890,
    "scenes": [
      {"subtitle": "FORGED TWIN-TURBO 1050 HP!", "narration": "22 words exciting intro about the engine build"},
      {"subtitle": "AWD GODZILLA ENTERS THE STRIP", "narration": "22 words introducing Car 1 specs and grip"},
      {"subtitle": "GERMAN PRECISION FIGHTS BACK", "narration": "22 words introducing Car 2 specs and speed"},
      {"subtitle": "FULL THROTTLE! WHO WINS?", "narration": "22 words dramatic drag race finish"}
    ]
  }`;

  const result = await model.generateContent(prompt);
  const data = JSON.parse(result.response.text().replace(/```json|```/g, '').trim());

  await downloadFromSketchfab(data.car1Query, 'car1', 'car1.glb');
  await downloadFromSketchfab(data.car2Query, 'car2', 'car2.glb');
  await downloadFromSketchfab(data.engineQuery, 'engine', 'engine.glb');
  await downloadFromSketchfab(data.trackQuery, 'track', 'track.glb');

  const fullNarration = data.scenes.map(s => s.narration).join(' ');
  await generateVoice(fullNarration);

  fs.writeFileSync('props.json', JSON.stringify(data));
  execSync('blender -b -P render.py', { stdio: 'inherit' });

  const font = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
  const drawFilters = data.scenes.map((s, i) => {
    const start = i * 10;
    const end = (i + 1) * 10;
    const cleanText = String(s.subtitle || '').replace(/[^a-zA-Z0-9 !?.-]/g, '').toUpperCase();
    return `drawtext=fontfile=${font}:text='${cleanText}':fontcolor=white:fontsize=34:box=1:boxcolor=black@0.75:boxborderw=14:x=(w-text_w)/2:y=h-190:enable='between(t,${start},${end})'`;
  }).join(',');

  const hudText = `${data.car1Name} (${data.car1Hp} HP)  VS  ${data.car2Name} (${data.car2Hp} HP)`.replace(/[^a-zA-Z0-9 ()-]/g, '');
  const hudFilter = `drawtext=fontfile=${font}:text='${hudText}':fontcolor=yellow:fontsize=28:box=1:boxcolor=black@0.8:boxborderw=12:x=(w-text_w)/2:y=80`;

  try {
    execSync(`ffmpeg -y -framerate 20 -i frames/frame_%04d.png -i public/voice.mp3 -vf "${hudFilter},${drawFilters}" -c:v libx264 -pix_fmt yuv420p -crf 19 -c:a aac -shortest out.mp4`, { stdio: 'inherit' });
  } catch {
    execSync(`ffmpeg -y -framerate 20 -i frames/frame_%04d.png -i public/voice.mp3 -c:v libx264 -pix_fmt yuv420p -crf 19 -c:a aac -shortest out.mp4`, { stdio: 'inherit' });
  }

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


