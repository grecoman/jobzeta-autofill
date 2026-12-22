// node tools/build.js                                  -> dist/jobzeta-autofill-<version>.zip, for the Chrome Web Store
// node tools/build.js --origin=http://localhost:3105   -> dist/dev (or --out=folder), an unpacked copy for a local Jobzeta
// Only what the manifest and the popup load goes in, plus the licenses. No dependencies.
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const root = path.join(__dirname, ".."), dist = path.join(root, "dist"), read = (f) => fs.readFileSync(path.join(root, f)), text = (f) => read(f).toString("utf8");
const origin = (process.argv.find((a) => a.startsWith("--origin=")) || "").slice(9).replace(/\/$/, ""), PROD = "https://jobzeta.com";
const manifest = JSON.parse(text("manifest.json"));

const files = [...new Set([
  "manifest.json", "background.js", "popup.html", "popup.js", "LICENSE", "vendor/autograph/LICENSE", "LICENSES/application-autofill-MIT.txt", ...Object.values(manifest.icons),
  ...manifest.content_scripts.flatMap((c) => c.js), ...text("background.js").match(/importScripts\(([^)]*)\)/)[1].match(/[\w/.-]+\.js/g),
])].sort();
const unused = ["shared", "adapters"].flatMap((d) => fs.readdirSync(path.join(root, d)).map((f) => `${d}/${f}`)).filter((f) => !files.includes(f));
if (unused.length) { console.error("Nothing loads:", unused.join(", ")); process.exit(1); }

if (origin) {
  const out = path.resolve((process.argv.find((a) => a.startsWith("--out=")) || "").slice(6) || path.join(dist, "dev")), host = new URL(origin).hostname; // match patterns carry no port
  fs.rmSync(out, { recursive: true, force: true });
  for (const f of files) {
    let b = read(f);
    if (/\.(js|html)$/.test(f)) b = Buffer.from(b.toString("utf8").replaceAll(PROD, origin));
    if (f === "manifest.json") b = Buffer.from(b.toString("utf8").replaceAll(`${PROD}/*`, `${new URL(origin).protocol}//${host}/*`).replace("(Beta)", "(local)"));
    fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true });
    fs.writeFileSync(path.join(out, f), b);
  }
  console.log(`${files.length} files -> ${out}, talking to ${origin}`);
} else {
  const parts = [], central = []; let at = 0;
  for (const f of files) {
    const data = read(f), body = zlib.deflateRawSync(data, { level: 9 }), name = Buffer.from(f), h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x0800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(0x5021, 8); // fixed date: the same source gives the same zip
    h.writeUInt32LE(zlib.crc32(data), 10); h.writeUInt32LE(body.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(name.length, 22);
    const c = Buffer.alloc(14); c.writeUInt32LE(at, 10);
    parts.push(Buffer.from("PK\x03\x04"), h, name, body); central.push(Buffer.from("PK\x01\x02\x14\x00"), h, c, name);
    at += 30 + name.length + body.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(18);
  end.writeUInt16LE(files.length, 4); end.writeUInt16LE(files.length, 6); end.writeUInt32LE(dir.length, 8); end.writeUInt32LE(at, 12);
  const file = path.join(dist, `jobzeta-autofill-${manifest.version}.zip`);
  fs.mkdirSync(dist, { recursive: true });
  fs.writeFileSync(file, Buffer.concat([...parts, dir, Buffer.from("PK\x05\x06"), end]));
  console.log(`${files.length} files, ${Math.round(fs.statSync(file).size / 1024)} KB -> ${file}`);
}
