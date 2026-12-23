// Ordinary Linkboard edges supply inputs in connection order. Logic-only edges
// are marked so removing a behaviour never deletes existing drawing connections.
function logicWire(from,to){
  return {id:uid('e'),from,to,logicWire:true,arrow:'end',style:'solid',waypoints:[],taps:[]};
}
function logicBox(name,logic,x,y){
  const color=Decisions.controls.includes(logic.op)||logic.op==='pulse'?'blue':Decisions.type(logic.op)==='boolean'?'green':'violet';
  return {id:uid('n'),name,logic,x,y,w:190,h:74,color,shape:'rounded',ports:[],props:[]};
}
function exampleDecisionDrawing(x=0){
  const ns=[], edges=[];
  function add(name,logic,col,row,...sources){
    const n=logicBox(name,logic,x+col*290,row*140);
    ns.push(n);for(const source of sources)edges.push(logicWire(source.id,n.id));
    return n;
  }
  const price=add('Project cost',{op:'slider',min:0,max:20000,value:8000,step:100,unit:'£'},0,0);
  const days=add('Lead time',{op:'number',min:0,max:365,value:14,step:1,unit:'days'},0,1);
  const volts=add('Supply voltage',{op:'slider',min:0,max:36,value:24,step:.1,unit:'V'},0,2);
  const ok=add('Within budget',{op:'threshold',test:'≤',limit:10000},1,0,price);
  const ready=add('On schedule',{op:'threshold',test:'≤',limit:21},1,1,days);
  const supply=add('Voltage valid',{op:'range',min:22,max:26},1,2,volts);
  const guard=add('Approved',{op:'switch',value:true},1,3);
  const result=add('Proceed',{op:'and'},2,1,ok,ready,supply,guard);
  add('Recommendation',{op:'status',yes:'Ready to proceed',no:'Review requirements'},3,1,result);
  return {id:uid('d'),title:'Project approval',nodes:ns,edges,tags:[],decision:result.id,
    logicScenarios:[{name:'Over budget',values:{[price.id]:12500}},{name:'Late delivery',values:{[days.id]:35}}]};
}
