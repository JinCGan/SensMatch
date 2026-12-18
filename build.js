'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { games } = require('./src/games');
const read = p => fs.readFileSync(path.join(__dirname,p),'utf8');
const files = ['games','engine','library','research','ui','app','desktop','platforms','steam-account','lookup','dialogs'];

// Use original pixels from the publisher's icon. Prefer the embedded 256px
// PNG. For bitmap-only ICOs, keep a single high-DPI frame with its ICO header.
function steamIcon(ico) {
  if (ico.readUInt32LE(0) !== 0x10000) throw new Error('Invalid game ICO');
  const frames = [];
  const count = ico.readUInt16LE(4);
  for (let i=0; i<count; i++) {
    const offset = 6 + i*16;
    const start = ico.readUInt32LE(offset+12);
    const length = ico.readUInt32LE(offset+8);
    const bytes = ico.subarray(start,start+length);
    if (bytes.length !== length) throw new Error('Truncated game icon');
    const size = ico[offset] || 256;
    if (size===256 && bytes.readUInt32BE(0)===0x89504e47)
      return ['png',bytes];
    frames.push({size,offset,bytes});
  }
  const frame = frames.sort((a,b)=>a.size-b.size).find(f=>f.size>=96) || frames.at(-1);
  const single = Buffer.concat([ico.subarray(0,6),ico.subarray(frame.offset,frame.offset+16),frame.bytes]);
  single.writeUInt16LE(1,4);
  single.writeUInt32LE(22,18);
  return ['x-icon',single];
}

function gameImage(key) {
  const ext = key==='val' ? 'png' : key==='fn' ? 'jpg' : 'ico';
  const input = fs.readFileSync(path.join(__dirname,'assets','games',key+'.'+ext));
  const [format,bytes] = ext==='ico' ? steamIcon(input) : [ext==='jpg'?'jpeg':ext,input];
  return 'data:image/'+format+';base64,'+bytes.toString('base64');
}
const icons = {};
for (const game of games) {
  const key = game.pubg ? 'pubg' : game.id;
  icons[key] ??= gameImage(key);
}

const data = {
  icon: fs.readFileSync(path.join(__dirname,'native/icon.png')).toString('base64'),
  style: read('src/style.css'),
  scripts: 'const gameIcons = '+JSON.stringify(icons)+';\n'+files.map(file => read('src/'+file+'.js')).join('\n')+'\nstart();'
};
const html = read('src/template.html').replace(/\{\{(icon|style|scripts)\}\}/g,(_,key)=>data[key]);
fs.writeFileSync(path.join(__dirname,'SensMatch.html'),html);
console.log('Built SensMatch.html ('+Object.keys(icons).length+' game icons, '+Buffer.byteLength(html)+' bytes).');
