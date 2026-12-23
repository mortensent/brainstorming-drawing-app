const $=id=>document.getElementById(id), svg=$('drawing');
const services={
 '240 V':['240','#cf6130'],'110 V':['110','#b78916'],'Network':['N','#3868c2'],
 'Air':['A','#8053ac'],'Water':['W','#078eae']
};
// One set of specifications supplies the preview, placement and inspector.
const catalogue={
 Furniture:{
  Table:[1600,850,'Rectangular table for dining, meetings or project work.'],
  Sofa:[2100,850,'Three-seat sofa with arms and a padded back.'],
  Bed:[2000,1500,'Double bed with pillows at the head end.'],
  Chair:[550,550,'Single chair for a desk or dining table.'],
  Desk:[1400,700,'Writing desk with a drawer pedestal on the right.'],
  Cabinet:[1200,600,'Two-door storage unit for supplies or household items.'],
  Shelving:[1600,500,'Open shelving divided into four bays.'],
  Wardrobe:[1800,650,'Wide cupboard with three hanging sections.']
 },
 Tools:{
  Workbench:[2200,900,'Large work surface for assembly, repairs and fabrication.'],
  Machine:[1000,850,'General equipment footprint. Adjust to match your machine.'],
  'Table saw':[1200,900,'Saw table with a blade slot and rip fence. Allow extra feed space.'],
  'Drill press':[650,800,'Floor-standing pillar drill with a work table.'],
  Lathe:[1800,750,'Metalworking lathe with headstock, bed and tailstock.'],
  'Tool trolley':[850,500,'Mobile drawer chest for hand tools.'],
  'Air compressor':[1100,500,'Horizontal receiver tank with a motor and pump.']
 },
 Infrastructure:{
  Wall:[2000,120,'Draw from corner to corner. Ends snap to other walls, and doors and windows fit into it.'],
  Window:[1500,120,'Glazed opening. Snaps into a drawn wall or the outside wall.'],
  Door:[900,900,'Hinged door with a quarter-circle swing. Place on any wall to cut an opening.'],
  'Double doors':[1800,900,'Two 900 mm leaves hinged at opposite ends. Place on a shared wall or on the plan.'],
  'Sliding door':[1000,180,'Wall-mounted panel. Leave one opening width of clear wall on the slide side.'],
  'Garage door':[2500,2100,'Sectional overhead door. Dashed lines show the track area above the floor.'],
  Walkway:[3000,1000,'Marked aisle that flags obstructions and reports the remaining width.'],
  '240 V':[0,0,'240 V electrical outlet for mains-powered equipment.'],
  '110 V':[0,0,'110 V electrical outlet for workshop tools.'],
  Network:[0,0,'Wired Ethernet data point for a computer or machine.'],
  Air:[0,0,'Compressed air connection for pneumatic tools and hoses.'],
  Water:[0,0,'Water supply point for a sink, tap or equipment.']
 }
};
const types=Object.assign({},...Object.values(catalogue));
const defaultHeight=1100;
const doorTypes={door:'Door',double:'Double doors',sliding:'Sliding door',garage:'Garage door'};
const doorStyle=d=>d.kind||(d.double?'double':'door');
const doorPart=type=>Object.values(doorTypes).includes(type);
function doorSpec(type){
 if(type===doorTypes.double)return {double:true};
 if(type===doorTypes.sliding)return {kind:'sliding'};
 if(type===doorTypes.garage)return {kind:'garage',travel:types[type][1]};
 return {};
}
function partSpec(type){
 return doorPart(type)?{type:'Door',...doorSpec(type)}:{type};
}
const partName=type=>type==='Air'?'Compressed air':type;
let chosenPart=null,category='All',placementAngle=0;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const metres=n=>(n/1000).toFixed(2)+' m';
let serial=0;
function item(type,x,y,w=types[type][0],h=types[type][1],name=type){
 return {id:++serial,...partSpec(type),x,y,w,h,name,angle:0,locked:!!services[type],height:services[type]?defaultHeight:0};
}
