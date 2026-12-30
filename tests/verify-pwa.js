'use strict';

var fs = require('fs');
var path = require('path');

var rootDir = path.resolve(__dirname, '..');
var passed = 0;
var failed = 0;

function assert(condition, label) {
  if (condition) {
    passed = passed + 1;
    console.log('PASS: ' + label);
  } else {
    failed = failed + 1;
    console.error('FAIL: ' + label);
  }
}

function readText(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), 'utf8');
}

function checkJsonFile(relPath) {
  try {
    var raw = readText(relPath);
    JSON.parse(raw);
    assert(true, relPath + ' is valid JSON');
    return JSON.parse(raw);
  } catch (err) {
    assert(false, relPath + ' is valid JSON (' + err.message + ')');
    return null;
  }
}

// 1. Validate JSON & Manifest
var manifest = checkJsonFile('site.webmanifest');
if (manifest) {
  assert(Boolean(manifest.name && manifest.short_name), 'site.webmanifest has name and short_name');
  assert(manifest.theme_color === '#090A0C', 'site.webmanifest theme_color is #090A0C');
  assert(manifest.background_color === '#090A0C', 'site.webmanifest background_color is #090A0C');
  assert(manifest.display === 'standalone', 'site.webmanifest display is standalone');
}

checkJsonFile('band-data.json');
checkJsonFile('videos-data.json');
checkJsonFile('press-data.json');
checkJsonFile('blog-data.json');

// 2. Validate index.html DOM IDs and Plyr removal
var html = readText('index.html');
var requiredIds = [
  'home',
  'videos',
  'editorial',
  'audio-player',
  'mini-player',
  'audio-player-sheet',
  'song-list',
  'album-grid',
  'video-grid',
  'press-list',
  'blog-list',
  'photo-grid',
  'song-details-drawer',
  'fan-playlist-drawer',
  'subscribe-modal',
  'subscribe-form',
  'btn-bookmark-current'
];

requiredIds.forEach(function (id) {
  assert(html.indexOf('id="' + id + '"') !== -1, 'index.html contains #' + id);
});
assert(html.toLowerCase().indexOf('plyr') === -1, 'index.html does not reference Plyr');

// 3. Validate style.css tokens & zero !important
var css = readText('style.css');
assert(css.indexOf('!important') === -1, 'style.css contains zero !important rules');
assert(css.indexOf('--ground: #090A0C') !== -1, 'style.css defines --ground: #090A0C');
assert(css.indexOf('--primary-container: #C81E1E') !== -1, 'style.css defines --primary-container: #C81E1E');

// 4. Validate literal JS rules (zero arrow functions, zero ternaries)
var jsFiles = ['player.js', 'fan-auth.js', 'sw.js'];
jsFiles.forEach(function (file) {
  var src = readText(file);
  assert(src.indexOf('=>') === -1, file + ' contains zero shorthand arrow functions (=>)');
  var withoutComments = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  var withoutStrings = withoutComments.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, '""');
  assert(!/\?[^?:;\n]+:/.test(withoutStrings), file + ' contains zero ternary operators');
});

// 5. Validate Stitch PNG asset
var pngPath = path.join(rootDir, 'assets', 'images', 'image-56027d.png');
var pngExists = fs.existsSync(pngPath);
assert(pngExists, 'assets/images/image-56027d.png exists');
if (pngExists) {
  var buf = fs.readFileSync(pngPath);
  var isPng = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47;
  assert(isPng, 'assets/images/image-56027d.png has valid PNG header');
}

// 6. Validate .gitignore IP & secret exclusions
var gitignore = readText('.gitignore');
['docs/internal/', 'private/', '*BLUEPRINT*.md', '*ARCHITECTURE*.md', 'PROMPTS.md', '.env', '.env.*'].forEach(function (pattern) {
  assert(gitignore.indexOf(pattern) !== -1, '.gitignore excludes ' + pattern);
});

console.log('\nSummary: ' + passed + ' passed, ' + failed + ' failed.');
if (failed > 0) {
  process.exit(1);
}
