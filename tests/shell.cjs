// Commands live in short menus. Tests open the same menu a person would.
const MENUS={budget:'tools',checks:'tools',annotations:'tools',summary:'tools',events:'tools',scenarios:'tools','menu-route':'tools','power-visibility':'view',detail:'view',types:'view',minimap:'view','menu-new':'file','menu-drafts':'file',revisions:'file',drawing:'file','pen-mode':'pen','draw-ink':'pen','ink-notes':'pen'};
exports.cmd=async(p,name)=>{await p.locator('[data-cmd=menu-'+MENUS[name]+']').click();await p.locator('#menu [data-menu='+name+']').click();await p.waitForTimeout(60);if(name.endsWith('ink')||name==='ink-notes'){await p.waitForSelector('#ink-notes[open]');await p.waitForTimeout(150)}};
// Details is closed until asked for. Pinning keeps it open as boxes are selected.
exports.pin=ctx=>ctx.addInitScript(()=>{for(const a of ['linkboard','sidequest','floorplan'])try{localStorage.setItem(a+'.pin','1')}catch{}});
exports.tab=(p,name)=>p.locator('#insp .ui-tabs [data-ui-tab="'+name+'"]').click();
// Insert fades as soon as something is dragged out of it.
exports.drag=async(p,sel,x,y)=>{await p.locator(sel).first().scrollIntoViewIfNeeded();const b=await p.locator(sel).first().boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width/2+25,b.y+b.height/2+25,{steps:4});await p.waitForSelector('#app.pal-dragging');await p.waitForTimeout(60);await p.mouse.move(x,y,{steps:6});await p.waitForTimeout(60);await p.mouse.up();await p.waitForSelector('#app:not(.pal-dragging)');await p.waitForTimeout(60)};
// Floorplan: Reset sits in the File window, and a plan opens with nothing selected.
exports.reset=async p=>{if(!await p.isVisible('#fileMenu')){await p.click('#moreButton');await p.click('[data-for=fileMenu]')}else await p.click('#fileMenu');await p.click('#reset');await exports.first(p)};
exports.first=p=>p.evaluate(()=>{selected=room.cells?null:room.items[0]?.id;setMode('move')});
