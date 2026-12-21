// Writes the OBS scene collections for the stream overlay v2 (public/overlay/stream/obs/):
//   GreMi-Normal.json, GreMi-Christmas.json                     landscape 1920 x 1080 (main OBS canvas)
//   GreMi-Normal-TikTok.json, GreMi-Christmas-TikTok.json       TikTok 1080 x 1920 (an OBS profile / instance with a 1080 x 1920 canvas)
//   masks/cam-square.png, masks/game-results.png                the cut corners of the cam square and the squeezed game
// Import in OBS: Scene Collection > Import. The masks are read from C:/GreMi-OBS/masks (OBS needs a file on disk; see obs/README.md).
// Run: node scripts/obs-collections.mjs [maskDir]
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";

const OUT = path.resolve("public/overlay/stream/obs");
const MASKS = (process.argv[2] || "C:/GreMi-OBS/masks").replace(/\\/g, "/");
const BASE = "https://gremigaming.github.io/race-stats/overlay/stream/scene.html";
const LRV = "https://gremigaming.github.io/race-stats/obs?tower=0";
fs.mkdirSync(path.join(OUT, "masks"), { recursive: true });

// ---------- masks (RGBA PNG: opaque where the picture shows)
function png(w, h, inside) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; for (let x = 0; x < w; x++) { const o = y * (w * 4 + 1) + 1 + x * 4; raw.fill(255, o, o + 3); raw[o + 3] = inside(x, y) ? 255 : 0; } }
  const crc = (b) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
// "Cam square" scene: the cam fills 0..1080 x 0..1080; top-right corner cut (26 px at 320 / 380 on screen = ~80 px here)
fs.writeFileSync(path.join(OUT, "masks/cam-square.png"), png(1920, 1080, (x, y) => x < 1080 && !(x > 1080 - 80 + y)));
// "Game results" scene: full game; top-right and bottom-left corners cut (22 px at 1088 wide = 39 px here)
const G = 39;
fs.writeFileSync(path.join(OUT, "masks/game-results.png"), png(1920, 1080, (x, y) => !(x > 1920 - G + y) && !(y > 1080 - G + x)));

// ---------- OBS JSON
const uuid = () => crypto.randomUUID();
const SRC_DEF = { flags: 0, enabled: true, mixers: 255, sync: 0, volume: 1.0, balance: 0.5, muted: false, push_to_mute: false, push_to_talk: false,
  "push-to-mute-delay": 0, "push-to-talk-delay": 0, monitoring_type: 0, deinterlace_mode: 0, deinterlace_field_order: 0, private_settings: {}, hotkeys: {} };
const source = (id, name, settings = {}, filters = []) => ({ ...SRC_DEF, id, versioned_id: id === "browser_source" || id === "dshow_input" || id === "game_capture" ? id : id, name, uuid: uuid(), settings, filters });
const browser = (name, url, w, h) => source("browser_source", name, { url, width: w, height: h, fps_custom: false, reroute_audio: false, restart_when_active: false, shutdown: false,
  webpage_control_level: 2, css: "body { background-color: rgba(0, 0, 0, 0); margin: 0px auto; overflow: hidden; }" });
const mask = (file) => ({ ...SRC_DEF, id: "mask_filter_v2", versioned_id: "mask_filter_v2", name: "Cut corners", uuid: uuid(), settings: { type: "mask_alpha_filter.effect", image_path: `${MASKS}/${file}` } });
function item(src, id, o = {}) {
  return { name: src.name, source_uuid: src.uuid, visible: true, locked: o.locked ?? false, rot: 0, pos: { x: o.x || 0, y: o.y || 0 }, scale: { x: o.sx || 1, y: o.sy || 1 }, align: 5,
    bounds_type: o.bw ? 2 : 0, bounds_align: 0, bounds_crop: false, bounds: { x: o.bw || 0, y: o.bh || 0 },
    crop_left: o.cl || 0, crop_top: o.ct || 0, crop_right: o.cr || 0, crop_bottom: o.cb || 0, id, group_item_backup: false, scale_filter: "disable",
    blend_method: "default", blend_type: "normal", show_transition: { duration: 0 }, hide_transition: { duration: 0 }, private_settings: {} };
}
const scene = (name, items, filters = []) => ({ ...source("scene", name, { id_counter: items.length, custom_size: false, items: items.map((it, i) => ({ ...it, id: i + 1 })) }, filters) });

// The webcam is assumed 1920 x 1080. Zoom 1.15 on a square, aimed a bit above the middle (canvas: 50% 28%).
const CAM = { w: 1920, h: 1080 };
const zoomSquare = (() => { const vis = Math.round(CAM.h / 1.15), extra = CAM.h - vis; return { cl: Math.floor((CAM.w - CAM.h + extra) / 2), cr: Math.ceil((CAM.w - CAM.h + extra) / 2), ct: Math.round(extra * .28), cb: extra - Math.round(extra * .28) }; })();
const cover = (bw, bh, py = .5) => {   // crop the 1920 x 1080 cam to the box's shape ("object-fit: cover"), aimed at py from the top
  const ar = bw / bh;
  if (ar > CAM.w / CAM.h) { const h = Math.round(CAM.w / ar), c = CAM.h - h; return { ct: Math.round(c * py), cb: c - Math.round(c * py), bw, bh }; }
  const w = Math.round(CAM.h * ar), c = CAM.w - w; return { cl: Math.round(c / 2), cr: c - Math.round(c / 2), bw, bh };
};

function collection(theme, tall) {
  const label = theme === "xmas" ? "Christmas" : "Normal";
  const q = `?theme=${theme}${tall ? "&v=tiktok" : ""}`;
  const W = tall ? 1080 : 1920, H = tall ? 1920 : 1080;
  const cam = source("dshow_input", "Webcam", { last_video_device_id: "", video_device_id: "" });
  const game = source("game_capture", "Game", { capture_mode: "any_fullscreen", capture_cursor: false, allow_transparency: false });
  const overlay = browser(`Overlay · ${label}${tall ? " · TikTok" : ""}`, BASE + q, W, H);
  const sources = [cam, game, overlay];
  const scenes = [];
  const NAMES = [["intro", "Starting soon"], ["fullcam", "Full webcam"], ["lobby", "Lobby"], ["racing", "Racing"], ["results", "Results"], ["between", "Between races"], ["brb", "BRB"], ["ending", "Ending"]];
  const pre = tall ? "TikTok · " : "";
  if (!tall) {
    const backdrop = browser(`Backdrop · ${label}`, BASE + q + "&layer=bg", W, H); sources.push(backdrop);
    const camSq = scene("· Cam square (keep)", [item(cam, 1, { ...zoomSquare, bw: 1080, bh: 1080 })], [mask("cam-square.png")]);
    const gameR = scene("· Game results (keep)", [item(game, 1, { bw: 1920, bh: 1080 })], [mask("game-results.png")]);
    const camAt = (x, y, s) => item(camSq, 0, { x, y, cr: 840, bw: s, bh: s });
    const layouts = {
      intro: [item(overlay, 0)],
      fullcam: [item(cam, 0, { bw: 1920, bh: 1080 }), item(overlay, 0)],
      lobby: [item(game, 0, { bw: 1920, bh: 1080 }), camAt(10, 640, 380), item(overlay, 0)],
      racing: [item(game, 0, { bw: 1920, bh: 1080 }), camAt(10, 700, 320), item(overlay, 0)],
      results: [item(backdrop, 0), item(gameR, 0, { x: 10, y: 10, bw: 1088, bh: 612 }), camAt(10, 640, 380), item(overlay, 0)],
      between: [item(game, 0, { bw: 1920, bh: 1080 }), camAt(10, 640, 380), item(overlay, 0)],
      brb: [item(overlay, 0)],
      ending: [item(overlay, 0)],
    };
    for (const [k, n] of NAMES) scenes.push(scene(pre + n, layouts[k]));
    scenes.push(camSq, gameR);
  } else {
    const lrv = browser("Live Race Viewer", LRV, 1080, 744); sources.push(lrv);
    const top = item(cam, 0, cover(1080, 560, .32)), mid = item(game, 0, { y: 564, bw: 1080, bh: 608 }), low = item(lrv, 0, { y: 1176 });
    const layouts = {
      intro: [item(overlay, 0)],
      fullcam: [item(overlay, 0), { ...item(cam, 0, cover(1080, 1150, .3)) }],
      lobby: [top, mid, low, item(overlay, 0)], racing: [top, mid, low, item(overlay, 0)], results: [top, mid, low, item(overlay, 0)], between: [top, mid, low, item(overlay, 0)],
      brb: [item(overlay, 0)], ending: [item(overlay, 0)],
    };
    // full webcam: the overlay draws the backdrop below the cam, so the cam goes on top of it, under the overlay's own parts
    layouts.fullcam = [item(cam, 0, cover(1080, 1150, .3)), item(overlay, 0)];
    for (const [k, n] of NAMES) scenes.push(scene(pre + n, layouts[k]));
  }
  const name = `GreMi · ${label}${tall ? " · TikTok" : ""}`;
  return {
    name, current_scene: pre + "Starting soon", current_program_scene: pre + "Starting soon",
    scene_order: scenes.map((s) => ({ name: s.name })),
    sources: [...scenes, ...sources],
    DesktopAudioDevice1: { ...source("wasapi_output_capture", "Desktop Audio", { device_id: "default" }) },
    AuxAudioDevice1: { ...source("wasapi_input_capture", "Mic/Aux", { device_id: "default" }) },
    groups: [], quick_transitions: [], transitions: [], saved_projectors: [], current_transition: "Fade", transition_duration: 300,
    preview_locked: false, scaling_enabled: false, scaling_level: 0, scaling_off_x: 0, scaling_off_y: 0, modules: {},
    resolution: { x: W, y: H }, version: 2,
  };
}
for (const [theme, label] of [["normal", "Normal"], ["xmas", "Christmas"]]) for (const tall of [false, true]) {
  const f = `GreMi-${label}${tall ? "-TikTok" : ""}.json`;
  fs.writeFileSync(path.join(OUT, f), JSON.stringify(collection(theme, tall), null, 2) + "\n");
  console.log("wrote", f);
}
