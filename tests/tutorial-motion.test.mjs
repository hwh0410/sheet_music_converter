import assert from 'node:assert/strict';
import fs from 'node:fs';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';
const source=fs.readFileSync(new URL('../assets/tutorial-motion.js',import.meta.url),'utf8');
test('free travel curves, eases both ends, respects duration and playback speed',()=>{
 const dom=new JSDOM('<div id="app"><div id="p"></div></div>',{runScripts:'outside-only'});
 try{
 const w=dom.window,p=w.document.getElementById('p'),app=w.document.getElementById('app');
 app.getBoundingClientRect=()=>({left:0,top:0,width:1000,height:600});
 p.getBoundingClientRect=()=>({left:100,top:100});
 let frames,options,cancelled=0;
 p.animate=(a,b)=>{frames=a;options=b;return {cancel(){cancelled++}}};
 w.eval(source);const motion=w.pssCreateCursorMotion(p,null,app);
 assert.equal(motion.move({x:500,y:100},{rate:2}),660);
 assert.equal(options.duration,330);
 assert.equal(frames[0].transform,'translate(100px,100px)');
 assert.equal(frames.at(-1).transform,'translate(500px,100px)');
 assert.match(frames[12].transform,/translate\(300px,145px\)/);
 const x=i=>Number(frames[i].transform.match(/translate\(([-\d.]+)/)[1]);
 assert.ok(x(1)-x(0)<x(12)-x(11));
 assert.ok(x(24)-x(23)<x(12)-x(11));
 motion.move({x:520,y:100},{straight:true});assert.equal(cancelled,1);
 assert.equal(p.style.transform,'translate(520px,100px)');
 }finally{dom.window.close()}
});
