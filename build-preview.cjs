const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
function inline(name){return read(name).replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,file)=>'<style>'+read(file)+'</style>').replace(/<script src="([^"]+)"><\/script>/g,(_,file)=>'<script>'+read(file).replace(/<\/script/gi,'<\\/script')+'</script>');}
let overlay=inline('overlay.html').replace('<body>','<body><script>window.DECL_EMBEDDED=true;</script>');
const boot='<script>window.DECL_STANDALONE=true;window.DECL_PREVIEW_HTML='+JSON.stringify(overlay).replace(/</g,'\\u003c')+';</script>';
const preview=inline('control.html').replace('<body>','<body>'+boot);
fs.writeFileSync(path.join(__dirname,'PREVIEW.html'),preview);
console.log('Built interactive PREVIEW.html ('+Buffer.byteLength(preview)+' bytes).');
