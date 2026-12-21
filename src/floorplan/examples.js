function wholeFloor(blank=false){
 const floor={w:12000,h:8000,items:[],cells:[],names:{},openings:[]};
 function space(id,name,x,y,w,h){
  floor.names[id]=name;floor.cells.push({id,x,y,w,h});
 }
 if(blank){space(1,'Room 1',0,0,floor.w,floor.h);return floor}
 space(1,'Office',0,0,3600,3400);
 space(2,'Utility',3600,0,2600,3400);
 space(3,'Workshop',6200,0,5800,8000);
 space(4,'Hall',0,3400,6200,1400);
 space(5,'Living room',0,4800,6200,3200);
 floor.openings=[['y',3400,2250],['y',3400,4250],['x',6200,3650],['y',4800,1600]].map(([axis,pos,start])=>({axis,pos,start,width:900}));
 const put=(...a)=>floor.items.push(item(...a));
 put('Workbench',500,300,2300,800,'Desk');put('Cabinet',3900,250,1950,700,'Laundry');
 put('Workbench',6950,300,3000,900,'Electronics');put('Machine',10200,1750,1400,1450,'Mill');
 put('Workbench',7750,4900,2600,1050,'Assembly bench');
 put('Shelving',7100,7150,3200,550,'Storage');put('Walkway',6500,3540,5000,1100,'Main aisle');
 put('Sofa',550,6750,2600,950);put('Table',4100,6350);
 put('Door',0,3650,900,900);floor.items.at(-1).angle=90;
 for(const [type,x,y] of [['Network',800,0],['240 V',1450,0],['Water',4800,0],['240 V',5500,0],['Network',7750,0],['110 V',8450,0],['240 V',9500,0],['Air',12000,2050],['240 V',12000,2750],['Air',12000,5300],['Network',2700,8000],['240 V',3350,8000]])put(type,x,y);
 return floor;
}
function sample(key){
 if(key==='Whole floor'||key==='Blank floor')return wholeFloor(key==='Blank floor');
 const room={w:8000,h:5500,items:[]}, put=(...args)=>room.items.push(item(...args));
 if(key==='Blank room')return room;
 if(key==='Workshop'){
  put('Workbench',2900,1900,2300,950,'Assembly bench');
  put('Workbench',350,300,2450,800,'Electronics');
  put('Cabinet',3400,250,1400,600,'Tool cabinet');
  put('Machine',6050,450,1450,1200,'Mill');
  put('Shelving',7300,2050,550,950,'Parts');
  put('Shelving',2450,4650,2400,550,'Storage');
  put('Cabinet',5650,4500,1800,750,'Wet bench');
  put('Walkway',500,3100,7200,1100,'Main aisle');
  put('Walkway',500,1250,1000,1850,'Access');
  put('Door',500,4500,1000,1000);
  put('Window',1150,0,1500,100);put('Window',4900,0,1250,100);
  for(const point of [['240 V',500,0],['Network',980,0],['110 V',2900,0],['240 V',5300,0],['Air',8000,750],['240 V',8000,1300],['Water',6650,5500],['110 V',5800,5500],['Air',3800,5500],['Network',0,1850]])put(...point);
 }else{
  put('Table',4350,900);put('Bed',450,350);put('Sofa',4700,4500);
  put('Cabinet',250,2300,1650,550,'Wardrobe');put('Cabinet',7250,300,650,2200,'Kitchen');
  put('Wall',3200,0,120,3000);put('Wall',0,3000,2100,120);put('Wall',3000,3000,320,120);
  put('Door',2100,2100);put('Door',3400,4600);put('Window',750,0);put('Window',4950,0);
  put('Walkway',850,3400,6600,1000,'Hall');
  put('Water',8000,1150);put('Network',5200,5500);put('240 V',6150,5500);put('240 V',0,1100);
 }
 return room;
}
