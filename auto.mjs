import { GoogleGenerativeAI } from '@google/generative-ai';
import * as googleTTS from 'google-tts-api';
import { google } from 'googleapis';
import { execSync } from 'child_process';
import fs from 'fs';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

async function download3DModel(query, outputFilename) {
  try {
    const res = await fetch(`https://poly.pizza{encodeURIComponent(query)}`);
    const data = await res.json();
    const url = data.results?.[0]?.Download;
    if (url) {
      const fileRes = await fetch(url);
      fs.writeFileSync(`public/${outputFilename}`, Buffer.from(await fileRes.arrayBuffer()));
      console.log('3D downloaded:', outputFilename);
    }
  } catch (e) { console.log('3D fallback:', e.message); }
}

async function run() {
  console.log('1. Starting video generation...');
  if (!fs.existsSync('public')) fs.mkdirSync('public');
  const usedFile = 'used_ideas.json';
  const usedIdeas = fs.existsSync(usedFile) ? JSON.parse(fs.readFileSync(usedFile, 'utf8')) : [];

  const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });
  const prompt = `Create a unique viral 15-second car drag-race & tuning challenge script in English.
  Do NOT repeat: ${JSON.stringify(usedIdeas)}.
  Return ONLY valid JSON:
  {"title":"Title #shorts","description":"Desc","car1Name":"Car1","car2Name":"Car2","car1Query":"sports car","car2Query":"muscle car","engineQuery":"engine","car1Hp":850,"car2Hp":707,"narration":"30 words energetic script","subtitles":["Part 1","Part 2","Part 3"]}`;

  const result = await model.generateContent(prompt);
  const data = JSON.parse(result.response.text().replace(/```json|```/g, '').trim());
  console.log('2. Idea created:', data.title);

  await download3DModel(data.car1Query, 'car1.glb');
  await download3DModel(data.car2Query, 'car2.glb');
  await download3DModel(data.engineQuery, 'engine.glb');

  console.log('3. Generating voice...');
  const scriptText = Array.isArray(data.narration) ? data.narration.join(' ') : String(data.narration || 'Check out this insane engine build and drag race!');
  const parts = await googleTTS.getAllAudioBase64(scriptText, { lang: 'en', slow: false, splitPunct: ',.?!' });
  const audioBuffers = parts.map(p => Buffer.from(p.base64, 'base64'));
  fs.writeFileSync('public/voice.mp3', Buffer.concat(audioBuffers));
  console.log('Voice saved successfully!');

  console.log('4. Rendering 3D video...');
  fs.writeFileSync('props.json', JSON.stringify(data));
  execSync('npx remotion render src/index.ts MyComp out.mp4 --props=./props.json', { stdio: 'inherit' });

  console.log('5. Connecting to YouTube...');
  const oauth2Client = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  oauth2Client.setCredentials({ refresh_token: process.env.YOUTUBE_REFRESH_TOKEN });
  const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

  const ch = await youtube.channels.list({ part: ['snippet'], mine: true });
  console.log('TARGET CHANNEL:', ch.data.items?.[0]?.snippet?.title);

  await youtube.videos.insert({
    part: ['snippet', 'status'],
    requestBody: { snippet: { title: data.title, description: data.description, categoryId: '2' }, status: { privacyStatus: 'public' } },
    media: { body: fs.createReadStream('out.mp4') },
  });

  usedIdeas.push(data.title);
  fs.writeFileSync(usedFile, JSON.stringify(usedIdeas, null, 2));
  console.log('6. DONE! Video uploaded successfully!');
}

run().catch(err => {
  console.error('FATAL ERROR:', err);
  process.exit(1);
});

