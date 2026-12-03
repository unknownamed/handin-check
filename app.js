import {compare, fingerprint, validate} from "./compare.js";
const el=id=>document.getElementById(id);
const labels={same:"Unchanged",renamed:"Name differs",changed:"Contents differ",missing:"Missing",added:"Added"};
let reference=null, candidate=null, exampleMode=false;
let revisions={reference:0,candidate:0};
function say(message){el("notice").textContent=message;}
function add(parent,tag,text,className){
  const node=document.createElement(tag);
  node.textContent=text;
  if(className)node.className=className;
  parent.append(node);
  return node;
}
function render(){
  el("old-status").textContent=reference?reference.files.length+" reference files":"No reference selected";
  el("new-status").textContent=candidate?candidate.files.length+" hand-in files":"No hand-in files selected";
  el("mode").textContent=exampleMode?"EXAMPLE COMPARISON":"YOUR COMPARISON";
  el("save").disabled=!reference;
  el("rows").replaceChildren();
  if(!reference||!candidate){
    el("summary").textContent="Select both sets to see the comparison.";
    return;
  }
  const rows=compare(reference,candidate);
  const differences=rows.filter(row=>row.kind!=="same").length;
  el("summary").textContent=differences?differences+" differences across the two sets.":"Every name and fingerprint matches.";
  for(const row of rows){
    const line=add(el("rows"),"div","","data-row");
    add(line,"span",labels[row.kind],"status "+row.kind);
    const name=row.kind==="renamed"?row.before.name+" → "+row.after.name:(row.before||row.after).name;
    add(line,"span",name,"filename");
    const before=row.before,after=row.after;
    const size=row.kind==="changed"?before.size+" → "+after.size+" B":(before||after).size+" B";
    add(line,"span",size,"suffix");
  }
}
function clearSets(){
  ++revisions.reference;++revisions.candidate;
  reference=null;candidate=null;exampleMode=false;
  for(const id of ["old-files","new-files","receipt"])el(id).value="";
}
async function select(side,load){
  if(exampleMode)clearSets();
  const ticket=++revisions[side];
  if(side==="reference")reference=null;else candidate=null;
  render();say("Reading the selected files…");
  try{
    const next=await load();
    if(ticket!==revisions[side])return;
    if(side==="reference")reference=next;else candidate=next;
    say("");
  }catch(error){
    if(ticket!==revisions[side])return;
    say(error.message||"The file set could not be read.");
  }
  render();
}
async function example(){
  clearSets();exampleMode=true;
  const refTicket=revisions.reference, candidateTicket=revisions.candidate;
  const old=[["report.txt","Room 214\nMonday 09:00\n"],["notes.txt","Bring ruler and paper."],["slides.txt","Studio notes, week 4."],["poster.txt","Open studio invitation."]];
  const next=[["report.txt","Room 219\nMonday 09:00\n"],["brief.txt","Bring ruler and paper."],["slides.txt","Studio notes, week 4."],["map.txt","Meet by the north door."]];
  const toFiles=arr=>arr.map(([name,data])=>new File([data],name));
  try {
    const results=await Promise.all([fingerprint(toFiles(old)),fingerprint(toFiles(next))]);
    if(refTicket!==revisions.reference||candidateTicket!==revisions.candidate)return;
    [reference,candidate]=results;say("");render();
  }catch{if(refTicket===revisions.reference&&candidateTicket===revisions.candidate)say("Open this app over HTTPS or localhost to use SHA-256.");}
}
for(const [id, side] of [["old-files","reference"],["new-files","candidate"]]){
  el(id).addEventListener("change",event=>{
    const files=Array.from(event.target.files);
    if(files.length)select(side,()=>fingerprint(files));
    event.target.value="";
  });
}
el("receipt").addEventListener("change",event=>{
  const chosen=event.target.files[0];
  event.target.value="";
  if(!chosen)return;
  select("reference",async()=>{
    if(chosen.size>1024*1024)throw new Error("This receipt is larger than 1 MiB.");
    let parsed;
    try{parsed=JSON.parse(await chosen.text());}catch{throw new Error("The selected file is not valid JSON.");}
    return validate(parsed);
  });
});
el("save").addEventListener("click",()=>{
  if(!reference)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(reference,null,2)],{type:"application/json"}));
  const anchor=document.createElement("a");anchor.href=url;anchor.download="handin-check-receipt.json";anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
});
el("reset").addEventListener("click",()=>{clearSets();say("");render();});
el("example").addEventListener("click",example);
render();example();
