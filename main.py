import os
import json
import time
import random
import asyncio
import subprocess
import urllib.parse
import requests
from gtts import gTTS
from PIL import Image, ImageDraw, ImageFont
from google import genai
from google.genai import types
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

# --- CONFIGURATION ---
GEMINI_API_KEY = os.environ["GEMINI_API_KEY"]
YT_CLIENT_ID = os.environ["YT_CLIENT_ID"]
YT_CLIENT_SECRET = os.environ["YT_CLIENT_SECRET"]
YT_REFRESH_TOKEN = os.environ["YT_REFRESH_TOKEN"]
POLLINATIONS_API_KEY = os.environ.get("POLLINATIONS_API_KEY", "").strip()

RAW_EL_KEYS = os.environ.get("ELEVENLABS_API_KEYS", os.environ.get("ELEVENLABS_API_KEY", ""))
ELEVENLABS_KEYS = [k.strip() for k in RAW_EL_KEYS.split(",") if k.strip()]
CURRENT_KEY_INDEX = 0

ELEVENLABS_VOICE_ID = "nPczCjzI2devNBz1zQrb"

# --- SIGNATURE RECURRING CHARACTER (MASCOT ANCHOR) ---
MASCOT_DESCRIPTION = (
    "the recurring mascot character: a funny 2D round-headed cartoon guy with messy spiky black hair, "
    "big expressive cartoon eyes, wearing a bright red hoodie, blue jeans, and black sneakers"
)

STYLE_SUFFIX = (
    ", clean 2D flat vector comic illustration in the style of The Paint Explainer, "
    "bold thick black ink outlines, vibrant flat colors, centered composition isolated on pure solid white #FFFFFF background, "
    "high contrast, no text, no speech bubbles, no watermark"
)

os.makedirs("build", exist_ok=True)
client = genai.Client(api_key=GEMINI_API_KEY)

def get_font(size):
    font_paths = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ]
    for path in font_paths:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()

def generate_script():
    print("1. Generating Pro Max 5-minute script with recurring mascot...")
    prompt = f"""
    Create a viral YouTube explainer video script in the style of 'The Paint Explainer' ("Every [Topic] Explained in 5 Minutes").
    Pick a fascinating, high-CTR topic (e.g., Psychological Tricks, Historical Eras, Internet Mysteries, Logical Fallacies, Extreme Survival Scenarios, or Types of People).
    
    Requirements:
    - Exactly 10 distinct chapters.
    - Each chapter must have 3 short sub-scenes (total 30 scenes).
    - Each sub-scene narration should be 25-32 words (~10 seconds spoken), making the total video ~5 minutes long.
    - Keep the tone fast-paced, witty, punchy, and entertaining.
    - IMPORTANT FOR VISUALS: Every single 'image_prompt' MUST feature {MASCOT_DESCRIPTION} acting out the scene, reacting to an object, or dressed in a funny costume related to that chapter while keeping his red hoodie/spiky hair recognizable.
    - Return ONLY valid JSON matching this exact schema:
    {{
      "video_title": "Every [Topic] Explained in 5 Minutes",
      "description": "Engaging 2-paragraph YouTube description with keywords and chapter timestamps.",
      "tags": ["explainer", "education", "every explained", "animation"],
      "chapters": [
        {{
          "chapter_name": "Short 2-3 Word Title",
          "scenes": [
            {{
              "narration": "Spoken lines for this 10-second segment.",
              "image_prompt": "Action and pose of the mascot character in this scene"
            }}
          ]
        }}
      ]
    }}
    """
    models_to_try = ["gemini-3.5-flash-lite", "gemini-3.0-flash", "gemini-2.5-flash-lite"]
    for attempt in range(6):
        current_model = models_to_try[attempt % len(models_to_try)]
        try:
            print(f"Trying script generation with {current_model} (attempt {attempt + 1}/6)...")
            response = client.models.generate_content(
                model=current_model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.85,
                ),
            )
            return json.loads(response.text)
        except Exception as e:
            print(f"Model {current_model} busy/error ({e}), waiting 10s before retry...")
            time.sleep(10)
    raise RuntimeError("All Gemini models temporarily unavailable after 6 attempts.")
def generate_elevenlabs_tts(text, output_path):
    global CURRENT_KEY_INDEX
    el_base = "https://" + "api.elevenlabs.io"
    while CURRENT_KEY_INDEX < len(ELEVENLABS_KEYS):
        api_key = ELEVENLABS_KEYS[CURRENT_KEY_INDEX]
        url = f"{el_base}/v1/text-to-speech/{ELEVENLABS_VOICE_ID}"
        headers = {
            "Accept": "audio/mpeg",
            "Content-Type": "application/json",
            "xi-api-key": api_key,
        }
        data = {
            "text": text,
            "model_id": "eleven_turbo_v2_5",
            "voice_settings": {
                "stability": 0.45,
                "similarity_boost": 0.78,
                "style": 0.30,
                "use_speaker_boost": True
            }
        }
        try:
            r = requests.post(url, json=data, headers=headers, timeout=30)
            if r.status_code == 200:
                with open(output_path, "wb") as f:
                    f.write(r.content)
                return True
            else:
                print(f"Key #{CURRENT_KEY_INDEX + 1} error ({r.status_code}): {r.text[:120]}")
                CURRENT_KEY_INDEX += 1
        except Exception as e:
            print(f"ElevenLabs request error ({e}), rotating...")
            CURRENT_KEY_INDEX += 1
    return False

async def generate_tts(text, output_path):
    if generate_elevenlabs_tts(text, output_path):
        return
    tts = gTTS(text=text, lang="en", slow=False)
    tts.save(output_path)

def get_audio_duration(audio_path):
    cmd = [
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", audio_path
    ]
    result = subprocess.run(cmd, stdout=subprocess.PIPE, text=True)
    return float(result.stdout.strip())

def download_illustration(scene_prompt, save_path):
    combined_prompt = f"{MASCOT_DESCRIPTION}, {scene_prompt}{STYLE_SUFFIX}"
    encoded_prompt = urllib.parse.quote(combined_prompt)
    seed = random.randint(1, 999999)

    if POLLINATIONS_API_KEY:
        poll_base = "https://" + "gen.pollinations.ai"
        url = f"{poll_base}/image/{encoded_prompt}?width=1280&height=960&seed={seed}&model=flux&nologo=true"
        headers = {"Authorization": f"Bearer {POLLINATIONS_API_KEY}"}
    else:
        poll_base = "https://" + "image.pollinations.ai"
        url = f"{poll_base}/prompt/{encoded_prompt}?width=1280&height=960&seed={seed}&model=flux&nologo=true"
        headers = {}

    for attempt in range(3):
        try:
            r = requests.get(url, headers=headers, timeout=60)
            if r.status_code == 200 and len(r.content) > 5000:
                with open(save_path, "wb") as f:
                    f.write(r.content)
                return
            else:
                print(f"Image API returned {r.status_code}, retrying ({attempt+1}/3)...")
        except Exception as e:
            print(f"Retrying Flux image ({attempt+1}/3): {e}")
        time.sleep(4)
    Image.new("RGB", (1280, 960), "white").save(save_path)

def compose_pro_slide(raw_img_path, chapter_title, scene_num, total_scenes, out_path):
    canvas = Image.new("RGB", (1920, 1080), "#FFFFFF")
    draw = ImageDraw.Draw(canvas)

    draw.rectangle([(0, 0), (1920, 125)], fill="#121212")
    font = get_font(56)
    bbox = draw.textbbox((0, 0), chapter_title.upper(), font=font)
    text_w = bbox[2] - bbox[0]
    draw.text(((1920 - text_w) // 2, 30), chapter_title.upper(), fill="#FFFFFF", font=font)

    progress_w = int((scene_num / total_scenes) * 1920)
    draw.rectangle([(0, 1068), (progress_w, 1080)], fill="#FF3B30")

    art = Image.open(raw_img_path).convert("RGB")
    art = art.resize((1140, 855), Image.Resampling.LANCZOS)
    x_pos, y_pos = (1920 - 1140) // 2, 165

    draw.rectangle([(x_pos - 6, y_pos - 6), (x_pos + 1146, y_pos + 861)], outline="#E0E0E0", width=4)
    canvas.paste(art, (x_pos, y_pos))
    canvas.save(out_path, quality=95)
def get_camera_filter(scene_idx, frames):
    motion_type = scene_idx % 4
    if motion_type == 0:
        return (
            f"scale=3840:2160,zoompan=z='min(zoom+0.0007,1.15)':d={frames}:"
            f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1920x1080:fps=30"
        )
    elif motion_type == 1:
        return (
            f"scale=3840:2160,zoompan=z='if(lte(zoom,1.0),1.15,max(1.001,zoom-0.0007))':d={frames}:"
            f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1920x1080:fps=30"
        )
    elif motion_type == 2:
        return (
            f"scale=3840:2160,zoompan=z='1.12':d={frames}:"
            f"x='(iw-iw/zoom)*(on/{frames})':y='ih/2-(ih/zoom/2)':s=1920x1080:fps=30"
        )
    else:
        return (
            f"scale=3840:2160,zoompan=z='1.12':d={frames}:"
            f"x='(iw-iw/zoom)*(1 - on/{frames})':y='ih/2-(ih/zoom/2)':s=1920x1080:fps=30"
        )

def build_grid_thumbnail(script_data, raw_images, thumb_path):
    print("4. Creating viral 6-panel mascot grid thumbnail...")
    canvas = Image.new("RGB", (1280, 720), "white")
    draw = ImageDraw.Draw(canvas)
    font = get_font(34)

    cols, rows = 3, 2
    cell_w, cell_h = 1280 // cols, 720 // rows
    selected_indices = [0, 2, 4, 6, 8, 9]

    for idx, ch_idx in enumerate(selected_indices):
        chapter = script_data["chapters"][ch_idx]
        img_path = raw_images[ch_idx]
        r, c = divmod(idx, cols)
        x0, y0 = c * cell_w, r * cell_h

        art = Image.open(img_path).convert("RGB").resize((cell_w - 20, cell_h - 75), Image.Resampling.LANCZOS)
        canvas.paste(art, (x0 + 10, y0 + 10))

        draw.rectangle([(x0, y0), (x0 + cell_w, y0 + cell_h)], outline="black", width=6)

        label = chapter["chapter_name"]
        bbox = draw.textbbox((0, 0), label, font=font)
        lw = bbox[2] - bbox[0]
        draw.text((x0 + (cell_w - lw) // 2, y0 + cell_h - 52), label, fill="black", font=font)

    canvas.save(thumb_path, quality=95)

def render_with_smooth_transitions(segment_info, final_output):
    print("5. Stitching scenes with smooth crossfade/slide transitions...")
    batch_files = []
    batch_size = 10
    transitions = ["fade", "slideleft", "slideright", "smoothleft", "smoothright"]

    for b_idx in range(0, len(segment_info), batch_size):
        batch = segment_info[b_idx:b_idx + batch_size]
        batch_out = f"build/batch_{b_idx // batch_size}.mp4"

        inputs = []
        for seg_path, _ in batch:
            inputs.extend(["-i", seg_path])

        filter_complex = ""
        curr_v = "[0:v]"
        curr_a = "[0:a]"
        offset = 0.0
        fade_dur = 0.35

        for i in range(len(batch) - 1):
            dur = batch[i][1]
            offset += dur - fade_dur
            next_v = f"[{i+1}:v]"
            next_a = f"[{i+1}:a]"
            out_v = f"[v{i}]" if i < len(batch) - 2 else "[outv]"
            out_a = f"[a{i}]" if i < len(batch) - 2 else "[outa]"
            trans = transitions[i % len(transitions)]

            filter_complex += f"{curr_v}{next_v}xfade=transition={trans}:duration={fade_dur}:offset={offset:.3f}{out_v};"
            filter_complex += f"{curr_a}{next_a}acrossfade=d={fade_dur}{out_a};"
            curr_v, curr_a = out_v, out_a

        filter_complex = filter_complex.rstrip(";")
        cmd = [
            "ffmpeg", "-y", *inputs, "-filter_complex", filter_complex,
            "-map", "[outv]", "-map", "[outa]",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
            "-c:a", "aac", "-b:a", "192k", "-pix_fmt", "yuv420p", batch_out
        ]
        subprocess.run(cmd, check=True)
        batch_files.append(batch_out)

    list_file = "build/batch_list.txt"
    with open(list_file, "w") as f:
        for bf in batch_files:
            f.write(f"file '{os.path.abspath(bf)}'\n")

    subprocess.run([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", list_file,
        "-c", "copy", final_output
    ], check=True)

def upload_to_youtube(video_path, thumb_path, script_data):
    print("6. Uploading 5-minute Pro Max video & thumbnail to YouTube...")
    oauth_base = "https://" + "https://googleapis.com"
    creds = Credentials(
        token=None,
        refresh_token=YT_REFRESH_TOKEN,
        token_uri=f"{oauth_base}/token",
        client_id=YT_CLIENT_ID,
        client_secret=YT_CLIENT_SECRET,
    )
    youtube = build("youtube", "v3", credentials=creds)

    body = {
        "snippet": {
            "title": script_data["video_title"][:100],
            "description": script_data["description"],
            "tags": script_data.get("tags", []),
            "categoryId": "27",
        },
        "status": {
            "privacyStatus": "public",
            "selfDeclaredMadeForKids": False,
        },
    }

    media = MediaFileUpload(video_path, chunksize=-1, resumable=True, mimetype="video/mp4")
    request = youtube.videos().insert(part="snippet,status", body=body, media_body=media)
    response = request.execute()
    video_id = response["id"]
    print(f"Uploaded Video ID: {video_id}")

    youtube.thumbnails().set(
        videoId=video_id,
        media_body=MediaFileUpload(thumb_path, mimetype="image/jpeg")
    ).execute()
    print("Thumbnail uploaded successfully!")

async def main():
    script_data = generate_script()
    segment_info = []
    chapter_first_images = []
    scene_counter = 0
    total_scenes = sum(len(ch["scenes"]) for ch in script_data["chapters"])

    print(f"2. Generating {total_scenes} mascot illustrations & ElevenLabs voiceovers...")
    for ch_idx, chapter in enumerate(script_data["chapters"]):
        ch_name = chapter["chapter_name"]
        for sc_idx, scene in enumerate(chapter["scenes"]):
            scene_counter += 1
            print(f"Scene {scene_counter}/{total_scenes} [{ch_name}]...")

            audio_path = f"build/audio_{scene_counter}.mp3"
            raw_img_path = f"build/raw_{scene_counter}.jpg"
            slide_path = f"build/slide_{scene_counter}.jpg"
            seg_path = f"build/seg_{scene_counter}.mp4"

            await generate_tts(scene["narration"], audio_path)
            duration = get_audio_duration(audio_path)

            download_illustration(scene["image_prompt"], raw_img_path)
            if sc_idx == 0:
                chapter_first_images.append(raw_img_path)

            compose_pro_slide(raw_img_path, ch_name, scene_counter, total_scenes, slide_path)

            frames = int(duration * 30) + 1
            cam_filter = get_camera_filter(scene_counter, frames)

            cmd = [
                "ffmpeg", "-y", "-loop", "1", "-i", slide_path, "-i", audio_path,
                "-vf", cam_filter, "-c:v", "libx264", "-preset", "veryfast",
                "-c:a", "aac", "-b:a", "192k", "-shortest", "-pix_fmt", "yuv420p", seg_path
            ]
            subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
            segment_info.append((seg_path, duration))

    final_video = "build/final_explainer.mp4"
    final_thumb = "build/thumbnail.jpg"

    build_grid_thumbnail(script_data, chapter_first_images, final_thumb)
    render_with_smooth_transitions(segment_info, final_video)
    upload_to_youtube(final_video, final_thumb, script_data)

if __name__ == "__main__":
    asyncio.run(main())
